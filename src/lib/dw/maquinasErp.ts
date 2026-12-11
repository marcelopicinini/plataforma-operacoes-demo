import { erpSql } from "@/lib/erp/simulado/sql";
import { abrirPerda } from "../producao/perda";

export const chaveDasMaquinas = (ano: number) => `dw.maquinasErp.${ano}.v1`;

export function sqlOperacoesPorMaquina(deISO: string, ateISO: string): string {
  return erpSql("sqlOperacoesPorMaquina", { deISO, ateISO });
}

export function sqlNomesDasMaquinas(): string {
  return erpSql("sqlNomesDasMaquinas", {  });
}

export interface OperacaoLida {
  dia: unknown;
  centro: string;
  op: number | string;
  aprovado: number;
  refugado: number;
  descr: string | null;
  familia: string | null;
}

export interface AnoDasMaquinas {
  ano: number;

  ate: string;

  centros: string[];

  nomes: Record<string, string>;

  itens: [string, string][];

  linhas: [string, number, number, number, number, number][];
}

const duas = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;
const diaIso = (v: unknown): string => {
  const d = v instanceof Date ? v : new Date(String(v));
  return isNaN(+d) ? String(v ?? "").slice(0, 10) : d.toISOString().slice(0, 10);
};

export function compactarMaquinas(
  ano: number,
  ate: string,
  linhas: readonly OperacaoLida[],
  nomes: Record<string, string> = {}
): AnoDasMaquinas {
  const centros: string[] = [];
  const idxCentro = new Map<string, number>();
  const itens: [string, string][] = [];
  const idxItem = new Map<string, number>();
  const saida: AnoDasMaquinas["linhas"] = [];
  for (const l of linhas) {
    const centro = String(l.centro ?? "").trim();
    if (!centro) continue;
    let c = idxCentro.get(centro);
    if (c === undefined) {
      c = centros.length;
      idxCentro.set(centro, c);
      centros.push(centro);
    }
    const descr = String(l.descr ?? "").trim();
    const familia = String(l.familia ?? "").trim();
    const chave = `${descr}\u0000${familia}`;
    let i = idxItem.get(chave);
    if (i === undefined) {
      i = itens.length;
      idxItem.set(chave, i);
      itens.push([descr, familia]);
    }
    saida.push([diaIso(l.dia), c, Number(l.op), i, duas(l.aprovado), duas(l.refugado)]);
  }
  return { ano, ate, centros, nomes, itens, linhas: saida };
}

export interface OperacaoDaMaquina {
  dia: string;
  centro: string;
  op: number;
  descr: string;
  familia: string;
  aprovado: number;
  refugado: number;
}

export function operacoesDoPeriodo(anos: readonly AnoDasMaquinas[], de: string, ate: string): OperacaoDaMaquina[] {
  const out: OperacaoDaMaquina[] = [];
  for (const a of anos) {
    for (const [dia, c, op, i, aprovado, refugado] of a.linhas) {
      if (dia < de || dia > ate) continue;
      const [descr, familia] = a.itens[i] ?? ["", ""];
      out.push({ dia, centro: a.centros[c] ?? "?", op, descr, familia, aprovado, refugado });
    }
  }
  return out;
}

export interface Soma {
  aprovado: number;
  refugado: number;

  ops: number;

  produtos: number;

  dias: number;
}

export const pctRefugo = (s: Pick<Soma, "aprovado" | "refugado">): number | null => abrirPerda(s.aprovado, s.refugado, 0).perda;

export const loteMedioDe = (s: Pick<Soma, "aprovado" | "ops">): number | null => (s.ops > 0 ? s.aprovado / s.ops : null);

function somar(ops: readonly OperacaoDaMaquina[]): Soma {
  let aprovado = 0;
  let refugado = 0;
  const opsSet = new Set<number>();
  const produtos = new Set<string>();
  const dias = new Set<string>();
  for (const o of ops) {
    aprovado += o.aprovado;
    refugado += o.refugado;
    opsSet.add(o.op);
    produtos.add(o.descr);
    dias.add(o.dia);
  }
  return { aprovado, refugado, ops: opsSet.size, produtos: produtos.size, dias: dias.size };
}

function agrupar<K>(ops: readonly OperacaoDaMaquina[], chave: (o: OperacaoDaMaquina) => K): Map<K, OperacaoDaMaquina[]> {
  const m = new Map<K, OperacaoDaMaquina[]>();
  for (const o of ops) {
    const k = chave(o);
    const lista = m.get(k);
    if (lista) lista.push(o);
    else m.set(k, [o]);
  }
  return m;
}

export interface MaquinaNoPeriodo extends Soma {
  centro: string;

  mediaPorDia: number;

  loteMedio: number | null;
  melhorDia: { dia: string; aprovado: number } | null;

  serie: number[];
}

export function resumoPorMaquina(ops: readonly OperacaoDaMaquina[], diasDoPeriodo: readonly string[]): MaquinaNoPeriodo[] {
  const out: MaquinaNoPeriodo[] = [];
  for (const [centro, lista] of agrupar(ops, (o) => o.centro)) {
    const s = somar(lista);
    const porDia = new Map<string, number>();
    for (const o of lista) porDia.set(o.dia, (porDia.get(o.dia) ?? 0) + o.aprovado);
    let melhorDia: MaquinaNoPeriodo["melhorDia"] = null;
    for (const [dia, aprovado] of porDia) if (!melhorDia || aprovado > melhorDia.aprovado) melhorDia = { dia, aprovado };
    out.push({
      centro,
      ...s,
      mediaPorDia: s.dias ? s.aprovado / s.dias : 0,
      loteMedio: loteMedioDe(s),
      melhorDia,
      serie: diasDoPeriodo.map((d) => porDia.get(d) ?? 0),
    });
  }
  return out.sort((a, b) => b.aprovado - a.aprovado);
}

export interface DiaDaMaquina extends Soma {
  dia: string;
}

export function diasDaMaquina(ops: readonly OperacaoDaMaquina[], centro: string): DiaDaMaquina[] {
  const daMaquina = ops.filter((o) => o.centro === centro);
  return [...agrupar(daMaquina, (o) => o.dia)]
    .map(([dia, lista]) => ({ dia, ...somar(lista) }))
    .sort((a, b) => b.dia.localeCompare(a.dia));
}

export interface ProdutoDaMaquina {
  descr: string;
  familia: string;
  aprovado: number;
  refugado: number;
  ops: number;
  dias: number;
}

export function produtosDaMaquina(ops: readonly OperacaoDaMaquina[], centro: string, dia?: string | null): ProdutoDaMaquina[] {
  const recorte = ops.filter((o) => o.centro === centro && (!dia || o.dia === dia));
  return [...agrupar(recorte, (o) => `${o.descr}\u0000${o.familia}`)]
    .map(([, lista]) => {
      const s = somar(lista);
      return { descr: lista[0].descr, familia: lista[0].familia, aprovado: s.aprovado, refugado: s.refugado, ops: s.ops, dias: s.dias };
    })
    .sort((a, b) => b.aprovado - a.aprovado);
}

export function opsDaMaquina(ops: readonly OperacaoDaMaquina[], centro: string, dia?: string | null): OperacaoDaMaquina[] {
  const recorte = ops.filter((o) => o.centro === centro && (!dia || o.dia === dia));
  const porOp = agrupar(recorte, (o) => o.op);
  return [...porOp].map(([op, lista]) => ({
    op,
    centro,
    dia: lista.reduce((m, o) => (o.dia > m ? o.dia : m), lista[0].dia),
    descr: lista[0].descr,
    familia: lista[0].familia,
    aprovado: lista.reduce((s, o) => s + o.aprovado, 0),
    refugado: lista.reduce((s, o) => s + o.refugado, 0),
  })).sort((a, b) => b.aprovado - a.aprovado);
}

export const FAIXAS_DE_LOTE: readonly { ate: number | null; rotulo: string }[] = [
  { ate: 100, rotulo: "até 100 pç" },
  { ate: 200, rotulo: "101 a 200 pç" },
  { ate: 300, rotulo: "201 a 300 pç" },
  { ate: 500, rotulo: "301 a 500 pç" },
  { ate: 1000, rotulo: "501 a 1.000 pç" },
  { ate: null, rotulo: "mais de 1.000 pç" },
];

export interface FaixaDeLote {
  rotulo: string;
  ops: number;
  pecas: number;
  pctOps: number;
  pctAcumulado: number;
  pctPecas: number;
}

export function faixasDeLote(ops: readonly Pick<OperacaoDaMaquina, "aprovado">[]): { faixas: FaixaDeLote[]; ops: number; pecas: number; mediana: number | null } {
  const lotes = ops.map((o) => o.aprovado).filter((m) => m > 0);
  const total = lotes.length;
  const pecas = lotes.reduce((s, m) => s + m, 0);
  let acumulado = 0;
  const faixas = FAIXAS_DE_LOTE.map((f, i) => {
    const de = i === 0 ? -Infinity : (FAIXAS_DE_LOTE[i - 1].ate as number);
    const dentro = lotes.filter((m) => m > de && (f.ate === null || m <= f.ate));
    const mf = dentro.reduce((s, m) => s + m, 0);
    acumulado += dentro.length;
    return {
      rotulo: f.rotulo,
      ops: dentro.length,
      pecas: mf,
      pctOps: total ? dentro.length / total : 0,
      pctAcumulado: total ? acumulado / total : 0,
      pctPecas: pecas ? mf / pecas : 0,
    };
  });
  const ord = [...lotes].sort((a, b) => a - b);
  const mediana = !total ? null : total % 2 ? ord[(total - 1) / 2] : (ord[total / 2 - 1] + ord[total / 2]) / 2;
  return { faixas, ops: total, pecas, mediana };
}

export function diasEntre(de: string, ate: string): string[] {
  const out: string[] = [];
  const d = new Date(`${de}T12:00:00Z`);
  const fim = new Date(`${ate}T12:00:00Z`);
  while (d <= fim && out.length < 800) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function nomeDaMaquina(centro: string, nomes: Record<string, string>): string {
  const n = (nomes[centro] ?? "").trim();
  return n || centro;
}

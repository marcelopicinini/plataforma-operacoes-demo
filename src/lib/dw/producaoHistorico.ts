import {
  familiaDaReuniao,
  resumirJanela,
  type FamiliaReuniao,
  type OpDoPeriodo,
  type OpSaida,
  type ProducaoItemDia,
  type ResumoPorFamilia,
} from "./reuniao";
import { bomDaLinha, somarPerdaPor, type PerdaAberta } from "../producao/perda";
import { ehDiaUtil, type Feriados } from "../datas/diasUteis";

export const ANOS_LIDOS = 3;

export const chaveDoAno = (ano: number) => `dw.producaoHistorico.${ano}.v2`;

export interface AnoDeProducao {
  ano: number;

  ate: string;

  itens: [string, string][];

  linhas: [string, number, number, number, number, number | null, number][];
}

const duas = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function compactarAno(ano: number, ate: string, linhas: readonly OpDoPeriodo[]): AnoDeProducao {
  const indice = new Map<string, number>();
  const itens: [string, string][] = [];
  const saida: AnoDeProducao["linhas"] = [];
  for (const l of linhas) {
    const descr = l.descr ?? "";
    const familia = l.familia ?? "";
    const chave = `${descr}\u0000${familia}`;
    let i = indice.get(chave);
    if (i === undefined) {
      i = itens.length;
      indice.set(chave, i);
      itens.push([descr, familia]);
    }
    const qtd = l.qtdOrdem === null || l.qtdOrdem === undefined ? null : duas(l.qtdOrdem);
    saida.push([String(l.dia).slice(0, 10), Number(l.op), i, duas(l.aprov), duas(l.refug), qtd, duas(l.fora ?? 0)]);
  }
  return { ano, ate, itens, linhas: saida };
}

export interface ProducaoHistoricaDia extends ProducaoItemDia {
  fora: number;
}

export interface BaseDeProducao {
  producao: ProducaoHistoricaDia[];
  ops: OpSaida[];

  familiaDaOp: Map<number, string>;

  anos: number[];

  ate: string | null;
}

export function montarBase(anos: readonly AnoDeProducao[]): BaseDeProducao {
  const producao: ProducaoHistoricaDia[] = [];
  const ops: OpSaida[] = [];
  const familiaDaOp = new Map<number, string>();
  for (const a of anos) {

    for (const [dia, op, i, aprov, refug, qtdOrdem, foraLido] of a.linhas) {
      const [descr, familia] = a.itens[i] ?? ["", ""];
      producao.push({ dia, op, descr, aprov: aprov || 0, refug, fora: Number(foraLido) || 0 });
      ops.push({ dia, op, descr, qtdOrdem });
      familiaDaOp.set(op, familia || "(sem família no cadastro)");
    }
  }
  const ordenados = [...anos].sort((x, y) => y.ano - x.ano);
  return { producao, ops, familiaDaOp, anos: ordenados.map((a) => a.ano), ate: ordenados[0]?.ate ?? null };
}

export type ResumoHistorico = ResumoPorFamilia["geral"];

export type ResumoHistoricoPorSegmento = ResumoPorFamilia;

export function resumirPeriodo(base: BaseDeProducao, de: string, ate: string): ResumoHistoricoPorSegmento {
  return resumirJanela(base.producao, base.ops, de, ate);
}

export interface DiasTrabalhados {

  uteis: number;

  extras: number;

  total: number;
}

export function diasTrabalhados(base: BaseDeProducao, de: string, ate: string, feriados?: Feriados): DiasTrabalhados {
  let uteis = 0;
  const inicio = Date.parse(`${de}T00:00:00Z`);
  const fim = Date.parse(`${ate}T00:00:00Z`);
  for (let t = inicio; t <= fim; t += 86_400_000) if (ehDiaUtil(new Date(t).toISOString().slice(0, 10), feriados)) uteis++;
  const fora = new Set<string>();
  for (const p of base.producao) if (p.dia >= de && p.dia <= ate && p.aprov > 0 && !ehDiaUtil(p.dia, feriados)) fora.add(p.dia);
  return { uteis, extras: fora.size, total: uteis + fora.size };
}

const dois = (n: number) => String(n).padStart(2, "0");

export function fimDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a!, m!, 0)).getUTCDate();
  return `${mes}-${dois(ultimo)}`;
}

export function umAnoAntes(dia: string): string {
  const a = Number(dia.slice(0, 4)) - 1;
  const md = dia.slice(5, 10);
  if (md === "02-29") return `${a}-02-28`;
  return `${a}-${md}`;
}

export function mesmoPeriodoDoAnoAnterior(de: string, ate: string): { de: string; ate: string } {
  return { de: umAnoAntes(de), ate: umAnoAntes(ate) };
}

export type AtalhoDePeriodo = "mes" | "mesPassado" | "ano" | "anoPassado" | "12meses";

export const ATALHOS: { id: AtalhoDePeriodo; rotulo: string }[] = [
  { id: "mes", rotulo: "Este mês" },
  { id: "mesPassado", rotulo: "Mês passado" },
  { id: "ano", rotulo: "Este ano" },
  { id: "anoPassado", rotulo: "Ano passado" },
  { id: "12meses", rotulo: "Últimos 12 meses" },
];

export function periodoDoAtalho(atalho: AtalhoDePeriodo, hoje: string): { de: string; ate: string } {
  const a = Number(hoje.slice(0, 4));
  const m = Number(hoje.slice(5, 7));
  if (atalho === "mes") return { de: `${hoje.slice(0, 7)}-01`, ate: hoje };
  if (atalho === "mesPassado") {
    const mes = m === 1 ? `${a - 1}-12` : `${a}-${dois(m - 1)}`;
    return { de: `${mes}-01`, ate: fimDoMes(mes) };
  }
  if (atalho === "ano") return { de: `${a}-01-01`, ate: hoje };
  if (atalho === "anoPassado") return { de: `${a - 1}-01-01`, ate: `${a - 1}-12-31` };

  const inicio = new Date(Date.UTC(a - 1, m - 1, Number(hoje.slice(8, 10)) + 1));
  return { de: inicio.toISOString().slice(0, 10), ate: hoje };
}

export const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"] as const;

export function mesesDoAno(base: BaseDeProducao, ano: number): (ResumoHistoricoPorSegmento | null)[] {
  const ate = base.ate;
  return MESES_CURTOS.map((_, i) => {
    const mes = `${ano}-${dois(i + 1)}`;
    const de = `${mes}-01`;
    if (!ate || de > ate) return null;
    const fim = fimDoMes(mes);
    return resumirPeriodo(base, de, fim < ate ? fim : ate);
  });
}

export interface LinhaDeFamilia extends PerdaAberta {
  familia: string;

  segmento: FamiliaReuniao;

  aprovado: number;
  refugado: number;

  fora: number;
  ops: number;
}

export function porFamilia(base: BaseDeProducao, de: string, ate: string): LinhaDeFamilia[] {
  const familiaDe = (op: number | string) => base.familiaDaOp.get(Number(op)) ?? "(sem família no cadastro)";
  const totais = somarPerdaPor(base.producao, (p) => familiaDe(p.op), de, ate);

  const seg = new Map<string, Record<FamiliaReuniao, number>>();
  for (const p of base.producao) {
    if (p.dia < de || p.dia > ate) continue;
    const fam = familiaDe(p.op);
    const s = seg.get(fam) ?? { seriados: 0, tecnico: 0, chapa: 0 };
    s[familiaDaReuniao(p.descr)] += bomDaLinha(p);
    seg.set(fam, s);
  }
  return [...totais.entries()]
    .map(([familia, t]) => {
      const s = seg.get(familia) ?? { seriados: 0, tecnico: 0, chapa: 0 };
      const segmento = (Object.entries(s).sort((x, y) => y[1] - x[1])[0]?.[0] ?? "seriados") as FamiliaReuniao;
      return { familia, segmento, aprovado: t.bom, refugado: t.refugo, fora: t.fora, perda: t.perda, perdaRefugo: t.perdaRefugo, perdaFora: t.perdaFora, ops: t.ops };
    })
    .sort((x, y) => y.aprovado - x.aprovado);
}

export function variacao(atual: number | null | undefined, anterior: number | null | undefined): number | null {
  if (atual === null || atual === undefined || anterior === null || anterior === undefined || anterior === 0) return null;
  return atual / anterior - 1;
}

export const ANO_MAIS_ANTIGO = 2011;

export const chaveDoAnoResumido = (ano: number) => `dw.producaoHistorico.resumo.${ano}.v1`;

export interface AnoResumido {
  ano: number;
  ate: string;

  meses: (ResumoHistoricoPorSegmento | null)[];

  inteiro: ResumoHistoricoPorSegmento;
}

export function resumirAno(a: AnoDeProducao): AnoResumido {
  const base = montarBase([a]);
  return { ano: a.ano, ate: a.ate, meses: mesesDoAno(base, a.ano), inteiro: resumirPeriodo(base, `${a.ano}-01-01`, `${a.ano}-12-31`) };
}

export function resumirAnosDaBase(base: BaseDeProducao): AnoResumido[] {
  return base.anos.map((ano) => ({ ano, ate: ano === base.anos[0] ? (base.ate ?? `${ano}-12-31`) : `${ano}-12-31`, meses: mesesDoAno(base, ano), inteiro: resumirPeriodo(base, `${ano}-01-01`, `${ano}-12-31`) }));
}

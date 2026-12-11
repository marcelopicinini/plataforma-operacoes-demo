import { erpSql } from "@/lib/erp/simulado/sql";
import { canalDe, type Canal } from "./comercial";
import { sqlDiasUteis } from "@/lib/datas/diasUteis";
import { HOJE_NA_FABRICA_SQL } from "./hoje";
import { sqlNotaDeVenda } from "./notaDeVenda";

export const JANELAS = [90, 180, 365] as const;
export type Janela = (typeof JANELAS)[number];

export const JANELA_PADRAO: Janela = 180;

export function janelaValida(dias: unknown): Janela {
  const n = Number(dias);
  return (JANELAS as readonly number[]).includes(n) ? (n as Janela) : JANELA_PADRAO;
}

export function filtroDeCliente(coluna: string, cliente?: string | null): string {
  return erpSql("filtroDeCliente", { coluna, cliente });
}

export const RECUO_DA_PRIMEIRA_NOTA_DIAS = 365;

export function sqlLeadTimePedido(dias: number, cliente?: string | null): string {
  return erpSql("sqlLeadTimePedido", { dias, cliente });
}

export function sqlCoberturaPedido(dias: number, cliente?: string | null): string {
  return erpSql("sqlCoberturaPedido", { dias, cliente });
}

export function sqlClientesComNota(dias: number): string {
  return erpSql("sqlClientesComNota", { dias });
}

export function filtroDeOpDoCliente(colunaDoItem: string, dias: number, cliente?: string | null): string {
  return erpSql("filtroDeOpDoCliente", { colunaDoItem, dias, cliente });
}

export function sqlLeadTimeOp(dias: number, cliente?: string | null): string {
  return erpSql("sqlLeadTimeOp", { dias, cliente });
}

export const TETO_DA_LISTA = 2000;

export function sqlListaFaturamentos(dias: number, cliente?: string | null, limite = TETO_DA_LISTA): string {
  return erpSql("sqlListaFaturamentos", { dias, cliente, limite });
}

export function sqlListaOps(
  dias: number,
  cliente?: string | null,
  limite = TETO_DA_LISTA,
  familia?: string | null
): string {
  return erpSql("sqlListaOps", { dias, cliente, limite, familia });
}

export interface LinhaFaturamento {
  nota: string;
  serie: string;
  faturamento: string;
  cliente: string;
  pedido: string;
  sequencia: string;
  item: string;
  descricao: string;
  qtd: number | null;
  entrada: string | null;
  promessa: string | null;

  dias: number | null;

  diasUteis: number | null;

  contraPromessa: number | null;
  usuario: string | null;
}

export interface LinhaOpDaLista {
  op: string;
  item: string;
  descricao: string;
  cliente: string;
  estado: string;
  inicio: string;

  fim: string | null;

  dias: number | null;

  diasUteis: number | null;
  qtdOrdem: number;
  pecas: number;
}

export interface LinhaPedido {

  mes: string;

  usuario: string | null;

  familia: string | null;

  dias: number | null;

  diasUteis?: number | null;
  n: number;
}

export interface LinhaOp {

  mes: string;
  familia: string | null;

  tipo: string | null;

  dias: number | null;

  diasUteis?: number | null;
  ops: number;
  pecas: number;
}

export interface CoberturaPedido {
  linhasNf: number;
  semPedidoCliente: number;
  canceladas: number;

  naoVenda?: number;
}

export const FAIXAS = [
  { rotulo: "no mesmo dia", min: 0, max: 0 },
  { rotulo: "1 a 3 dias", min: 1, max: 3 },
  { rotulo: "4 a 7 dias", min: 4, max: 7 },

  { rotulo: "8 a 10 dias", min: 8, max: 10 },
  { rotulo: "11 a 15 dias", min: 11, max: 15 },
  { rotulo: "16 a 20 dias", min: 16, max: 20 },
  { rotulo: "21 a 30 dias", min: 21, max: 30 },
  { rotulo: "mais de 30 dias", min: 31, max: Number.POSITIVE_INFINITY },
] as const;

export interface FaixaContada {
  rotulo: string;
  n: number;

  percentual: number;
}

export interface Distribuicao {
  n: number;
  mediana: number | null;
  media: number | null;
  p75: number | null;
  p90: number | null;
  minimo: number | null;
  maximo: number | null;

  negativos: number;
  faixas: FaixaContada[];
}

function vazia(): Distribuicao {
  return {
    n: 0,
    mediana: null,
    media: null,
    p75: null,
    p90: null,
    minimo: null,
    maximo: null,
    negativos: 0,
    faixas: FAIXAS.map((f) => ({ rotulo: f.rotulo, n: 0, percentual: 0 })),
  };
}

export function mediana(xs: number[]): number | null {
  if (!xs.length) return null;
  return medianaOrdenada([...xs].sort((a, b) => a - b));
}

function medianaOrdenada(s: number[]): number | null {
  if (!s.length) return null;
  const meio = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[meio] : (s[meio - 1] + s[meio]) / 2;
}

function percentilOrdenado(s: number[], p: number): number | null {
  if (!s.length) return null;
  const posto = Math.ceil((p / 100) * s.length);
  return s[Math.min(s.length, Math.max(1, posto)) - 1];
}

export function percentil(xs: number[], p: number): number | null {
  if (!xs.length) return null;
  return percentilOrdenado([...xs].sort((a, b) => a - b), p);
}

export function media(xs: number[]): number | null {
  if (!xs.length) return null;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function distribuicao(xs: number[]): Distribuicao {
  if (!xs.length) return vazia();
  const s = [...xs].sort((a, b) => a - b);

  const contagem = new Array<number>(FAIXAS.length).fill(0);
  let negativos = 0;
  for (const d of s) {
    if (d < 0) {
      negativos++;
      continue;
    }

    for (let i = 0; i < FAIXAS.length; i++) {
      if (d >= FAIXAS[i].min && d <= FAIXAS[i].max) {
        contagem[i]++;
        break;
      }
    }
  }
  const faixas: FaixaContada[] = FAIXAS.map((f, i) => ({
    rotulo: f.rotulo,
    n: contagem[i],
    percentual: (contagem[i] / s.length) * 100,
  }));

  return {
    n: s.length,

    mediana: medianaOrdenada(s),
    media: media(s),
    p75: percentilOrdenado(s, 75),
    p90: percentilOrdenado(s, 90),
    minimo: s[0],
    maximo: s[s.length - 1],
    negativos,
    faixas,
  };
}

export function expandir(
  raias: { dias: number | null; diasUteis?: number | null; n: number }[],
  campo: "dias" | "diasUteis" = "dias"
): number[] {
  const saida: number[] = [];
  for (const r of raias) {
    const v = r[campo];
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    const vezes = Math.max(0, Math.round(Number(r.n) || 0));
    for (let i = 0; i < vezes; i++) saida.push(Number(v));
  }
  return saida;
}

export function temDiasUteis(raias: { dias: number | null; diasUteis?: number | null }[]): boolean {
  return raias.every(
    (r) => r.dias === null || r.dias === undefined || (typeof r.diasUteis === "number" && Number.isFinite(r.diasUteis))
  );
}

export function distribuicaoUteis(raias: { dias: number | null; diasUteis?: number | null; n: number }[]): Distribuicao | null {
  return temDiasUteis(raias) ? distribuicao(expandir(raias, "diasUteis")) : null;
}

export type TipoDeItem = "acabado" | "revenda" | "base" | "outro";

export function tipoDeItem(familia: string | null | undefined): TipoDeItem {
  const f = (familia ?? "").trim();
  if (f === "700") return "acabado";
  if (f === "711") return "revenda";
  if (f === "500") return "base";
  return "outro";
}

export const ROTULO_TIPO: Record<TipoDeItem, string> = {
  acabado: "produto acabado",
  revenda: "pronto no estoque (711)",
  base: "base pintada (500)",
  outro: "outros itens",
};

export const ROTULO_CANAL: Record<Canal, string> = {
  venda_direta: "venda direta",
  distribuidora: "distribuidora",
};

export interface Recorte {
  chave: string;
  rotulo: string;

  distribuicao: Distribuicao;

  uteis: Distribuicao | null;
}

export interface PontoMes {
  mes: string;
  n: number;
  mediana: number | null;
  p90: number | null;

  medianaUteis: number | null;
  p90Uteis: number | null;
}

export interface AnalistaLeadTime {
  usuario: string;
  canal: Canal;
  distribuicao: Distribuicao;
  uteis: Distribuicao | null;

  mix: { tipo: TipoDeItem; rotulo: string; n: number; percentual: number }[];
}

export interface ResumoPedido {

  n: number;

  semPedido: number;
  geral: Distribuicao;

  geralUteis: Distribuicao | null;
  porCanal: Recorte[];
  porTipoItem: Recorte[];
  porAnalista: AnalistaLeadTime[];
  porMes: PontoMes[];
}

function porMesDe(raias: { mes: string; dias: number | null; diasUteis?: number | null; n: number }[]): PontoMes[] {
  const grupos = new Map<string, { dias: number | null; diasUteis?: number | null; n: number }[]>();
  for (const r of raias) grupos.set(r.mes, [...(grupos.get(r.mes) ?? []), r]);
  const comUteis = temDiasUteis(raias);
  return [...grupos.entries()]
    .map(([mes, lista]) => {
      const xs = expandir(lista);
      const us = comUteis ? expandir(lista, "diasUteis") : [];
      return {
        mes,
        n: xs.length,
        mediana: mediana(xs),
        p90: percentil(xs, 90),
        medianaUteis: comUteis ? mediana(us) : null,
        p90Uteis: comUteis ? percentil(us, 90) : null,
      };
    })
    .sort((a, b) => a.mes.localeCompare(b.mes));
}

export function resumirPedido(linhas: LinhaPedido[]): ResumoPedido {
  const comPedido = linhas.filter((l) => l.dias !== null && l.dias !== undefined);
  const semPedido = linhas
    .filter((l) => l.dias === null || l.dias === undefined)
    .reduce((s, l) => s + (Number(l.n) || 0), 0);

  const todos = expandir(comPedido);

  const porCanal: Recorte[] = (["venda_direta", "distribuidora"] as Canal[]).map((c) => {
    const dele = comPedido.filter((l) => canalDe(l.usuario ?? "") === c);
    return { chave: c, rotulo: ROTULO_CANAL[c], distribuicao: distribuicao(expandir(dele)), uteis: distribuicaoUteis(dele) };
  });

  const tiposPresentes = [...new Set(comPedido.map((l) => tipoDeItem(l.familia)))];
  const ordem: TipoDeItem[] = ["acabado", "revenda", "base", "outro"];
  const porTipoItem: Recorte[] = ordem
    .filter((t) => tiposPresentes.includes(t))
    .map((t) => {
      const dele = comPedido.filter((l) => tipoDeItem(l.familia) === t);
      return { chave: t, rotulo: ROTULO_TIPO[t], distribuicao: distribuicao(expandir(dele)), uteis: distribuicaoUteis(dele) };
    });

  const usuarios = [...new Set(comPedido.map((l) => (l.usuario ?? "").trim()).filter(Boolean))];
  const porAnalista: AnalistaLeadTime[] = usuarios
    .map((u) => {
      const dela = comPedido.filter((l) => (l.usuario ?? "").trim() === u);
      const total = dela.reduce((s, l) => s + (Number(l.n) || 0), 0);
      const mix = ordem
        .map((t) => {
          const n = dela
            .filter((l) => tipoDeItem(l.familia) === t)
            .reduce((s, l) => s + (Number(l.n) || 0), 0);
          return { tipo: t, rotulo: ROTULO_TIPO[t], n, percentual: total ? (n / total) * 100 : 0 };
        })
        .filter((m) => m.n > 0)
        .sort((a, b) => b.n - a.n);
      return { usuario: u, canal: canalDe(u), distribuicao: distribuicao(expandir(dela)), uteis: distribuicaoUteis(dela), mix };
    })

    .sort((a, b) => b.distribuicao.n - a.distribuicao.n);

  return {
    n: todos.length,
    semPedido,
    geral: distribuicao(todos),
    geralUteis: distribuicaoUteis(comPedido),
    porCanal,
    porTipoItem,
    porAnalista,
    porMes: porMesDe(comPedido),
  };
}

export interface CoberturaMedida {
  ops: number;
  pecas: number;
  opsCobertas: number;
  pecasCobertos: number;

  percentualOps: number | null;
  percentualPecas: number | null;
}

export interface RecorteOp extends Recorte {
  cobertura: CoberturaMedida;
}

export interface ResumoOp {
  cobertura: CoberturaMedida;
  geral: Distribuicao;

  geralUteis: Distribuicao | null;
  porTipoItem: RecorteOp[];

  porTipoReport: RecorteOp[];
  porMes: PontoMes[];
}

function comoRaias(linhas: LinhaOp[]): { mes: string; dias: number | null; diasUteis?: number | null; n: number }[] {
  return linhas.map((l) => ({ mes: l.mes, dias: l.dias, diasUteis: l.diasUteis, n: l.ops }));
}

export function coberturaDe(linhas: LinhaOp[]): CoberturaMedida {
  let ops = 0,
    pecas = 0,
    opsCobertas = 0,
    pecasCobertos = 0;
  for (const l of linhas) {
    const q = Number(l.ops) || 0;
    const m = Number(l.pecas) || 0;
    ops += q;
    pecas += m;
    if (l.dias !== null && l.dias !== undefined) {
      opsCobertas += q;
      pecasCobertos += m;
    }
  }
  return {
    ops,
    pecas,
    opsCobertas,
    pecasCobertos,
    percentualOps: ops > 0 ? (opsCobertas / ops) * 100 : null,
    percentualPecas: pecas > 0 ? (pecasCobertos / pecas) * 100 : null,
  };
}

export function resumirOp(linhas: LinhaOp[]): ResumoOp {
  const ordem: TipoDeItem[] = ["acabado", "revenda", "base", "outro"];
  const presentes = [...new Set(linhas.map((l) => tipoDeItem(l.familia)))];

  const porTipoItem: RecorteOp[] = ordem
    .filter((t) => presentes.includes(t))
    .map((t) => {
      const dele = linhas.filter((l) => tipoDeItem(l.familia) === t);
      return {
        chave: t,
        rotulo: ROTULO_TIPO[t],
        distribuicao: distribuicao(expandir(comoRaias(dele))),
        uteis: distribuicaoUteis(comoRaias(dele)),
        cobertura: coberturaDe(dele),
      };
    });

  const tipos = [...new Set(linhas.map((l) => (l.tipo ?? "").trim() || "sem tipo"))].sort();
  const porTipoReport: RecorteOp[] = tipos.map((t) => {
    const dele = linhas.filter((l) => ((l.tipo ?? "").trim() || "sem tipo") === t);
    return {
      chave: t,
      rotulo: t === "sem tipo" ? "sem tipo de report" : `tipo ${t}`,
      distribuicao: distribuicao(expandir(comoRaias(dele))),
      uteis: distribuicaoUteis(comoRaias(dele)),
      cobertura: coberturaDe(dele),
    };
  });

  return {
    cobertura: coberturaDe(linhas),
    geral: distribuicao(expandir(comoRaias(linhas))),
    geralUteis: distribuicaoUteis(comoRaias(linhas)),
    porTipoItem,
    porTipoReport,
    porMes: porMesDe(comoRaias(linhas)),
  };
}

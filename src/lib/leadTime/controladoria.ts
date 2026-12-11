import { diasCorridosEntre, diasUteisEntre, numeroDoDia, type Feriados } from "@/lib/datas/diasUteis";
import { mediana, percentil } from "@/lib/estatistica";

export interface EntradaDaReplica {
  op: string;

  qtdOp: number;

  aprovada: number;

  dtReneg: string | null;

  dtReal: string;

  emissao: string;
}

export type Eficacia = 0 | 0.5 | 1;

export interface OpNaReplica extends EntradaDaReplica {

  exigido: number;
  naQuantidade: boolean;
  noPrazo: boolean;

  eficacia: Eficacia;

  leadTime: number | null;

  periodo: string;
}

export function exigidoDaControladoria(qtdOp: number): number {
  const v = qtdOp * 0.95 - 20;
  return v < 0 ? qtdOp : v;
}

export function diaTrabalhoTotal(aISO: string, bISO: string, feriados: Feriados): number | null {
  const a = numeroDoDia(aISO);
  const b = numeroDoDia(bISO);
  if (a === null || b === null) return null;
  const vespera = (n: number) => new Date(Date.UTC(1900, 0, 1) + (n - 1) * 86_400_000).toISOString().slice(0, 10);
  if (b >= a) return diasUteisEntre(vespera(a), bISO, feriados);
  const r = diasUteisEntre(vespera(b), aISO, feriados);
  return r === null ? null : -r;
}

export function leadTimeDaControladoria(emissaoISO: string, realISO: string, feriados: Feriados): number | null {
  if (emissaoISO === realISO) return 0;
  const n = numeroDoDia(realISO);
  if (n === null) return null;
  const vesperaDoFim = new Date(Date.UTC(1900, 0, 1) + (n - 1) * 86_400_000).toISOString().slice(0, 10);
  return diaTrabalhoTotal(emissaoISO, vesperaDoFim, feriados);
}

export function replicarOp(e: EntradaDaReplica, feriados: Feriados): OpNaReplica {
  const exigido = exigidoDaControladoria(e.qtdOp);
  const naQuantidade = e.aprovada >= exigido;

  const noPrazo = e.dtReneg !== null && e.dtReal <= e.dtReneg;
  const eficacia: Eficacia = naQuantidade && noPrazo ? 1 : !naQuantidade && !noPrazo ? 0 : 0.5;
  return {
    ...e,
    exigido,
    naQuantidade,
    noPrazo,
    eficacia,
    leadTime: leadTimeDaControladoria(e.emissao, e.dtReal, feriados),
    periodo: `${e.emissao.slice(0, 4)}.${e.emissao.slice(5, 7)}`,
  };
}

export interface MesDaReplica {

  periodo: string;
  ops: number;

  eficacia: number;
  noPrazo: number;
  naQuantidade: number;

  leadTimeMedio: number | null;
  somaEficacia: number;

  semDtReneg: number;
}

function resumirMeses(ops: readonly OpNaReplica[]): MesDaReplica[] {
  const por = new Map<string, OpNaReplica[]>();
  for (const o of ops) por.set(o.periodo, [...(por.get(o.periodo) ?? []), o]);
  return [...por.entries()]
    .map(([periodo, lista]) => {
      const n = lista.length;
      const soma = lista.reduce((s, o) => s + o.eficacia, 0);
      const lts = lista.map((o) => o.leadTime).filter((x): x is number => x !== null);
      return {
        periodo,
        ops: n,
        eficacia: (soma / n) * 100,
        noPrazo: (lista.filter((o) => o.noPrazo).length / n) * 100,
        naQuantidade: (lista.filter((o) => o.naQuantidade).length / n) * 100,
        leadTimeMedio: lts.length ? lts.reduce((a, b) => a + b, 0) / lts.length : null,
        somaEficacia: soma,
        semDtReneg: lista.filter((o) => o.dtReneg === null).length,
      };
    })
    .sort((a, b) => a.periodo.localeCompare(b.periodo));
}

export function replicaDaControladoria(
  ops: readonly EntradaDaReplica[],
  feriados: Feriados,
  mes?: string | null
): { ops: OpNaReplica[]; meses: MesDaReplica[] } {
  const alvo = mes ? mes.replace("-", ".").slice(0, 7) : null;
  const linhas = ops.map((o) => replicarOp(o, feriados)).filter((o) => !alvo || o.periodo === alvo);
  return { ops: linhas, meses: resumirMeses(linhas) };
}

export interface OpParaRegua {
  op: string;
  item: string;
  descricao: string;

  loteParcial: boolean;

  terminada: boolean;

  emissao: string | null;
  inicio: string | null;

  dataPcpPrimeira: string | null;
  dataPcpUltima: string | null;

  dtReal: string | null;
  qtdOrdem: number;
  aprovada: number;
}

export interface OpcoesDaReguaCorrigida {
  dataPcp: "primeira" | "ultima";
  incluirLoteParcial: boolean;
  incluirPequenas: boolean;

  limitePequenaM: number;
  toleranciaPct: number;
  toleranciaM: number;

  pisoFracao: number;
}

export const OPCOES_DA_REGUA_CORRIGIDA: OpcoesDaReguaCorrigida = {
  dataPcp: "primeira",
  incluirLoteParcial: true,
  incluirPequenas: true,
  limitePequenaM: 50,
  toleranciaPct: 5,
  toleranciaM: 20,
  pisoFracao: 0.5,
};

export interface OpNaReguaCorrigida extends OpParaRegua {
  pequena: boolean;

  foraDoUniverso: boolean;
  exigido: number;

  naQuantidade: boolean | null;
  noPrazoPrimeira: boolean | null;
  noPrazoUltima: boolean | null;

  noPrazo: boolean | null;

  eficacia: number | null;

  renegociada: boolean;

  diasEmpurrados: number | null;

  empurradaAteOFim: boolean;

  leadTimeUteis: number | null;
  leadTimeCorridos: number | null;

  mes: string | null;
}

export function exigidoContinuo(qtdOrdem: number, o: Pick<OpcoesDaReguaCorrigida, "toleranciaPct" | "toleranciaM" | "pisoFracao"> = OPCOES_DA_REGUA_CORRIGIDA): number {
  const g = Math.max(0, qtdOrdem);
  return Math.max(g * (1 - o.toleranciaPct / 100) - o.toleranciaM, g * o.pisoFracao);
}

export function julgarOpCorrigida(op: OpParaRegua, feriados: Feriados, opcoes: OpcoesDaReguaCorrigida = OPCOES_DA_REGUA_CORRIGIDA): OpNaReguaCorrigida {
  const pequena = op.qtdOrdem < opcoes.limitePequenaM;
  const foraDoUniverso = (!opcoes.incluirLoteParcial && op.loteParcial) || (!opcoes.incluirPequenas && pequena);
  const exigido = exigidoContinuo(op.qtdOrdem, opcoes);
  const fim = op.terminada ? op.dtReal : null;
  const naQuantidade = fim ? op.aprovada >= exigido : null;
  const noPrazoPrimeira = fim && op.dataPcpPrimeira ? fim <= op.dataPcpPrimeira : null;
  const noPrazoUltima = fim && op.dataPcpUltima ? fim <= op.dataPcpUltima : null;
  const noPrazo = opcoes.dataPcp === "primeira" ? noPrazoPrimeira : noPrazoUltima;
  const eficacia = noPrazo !== null && naQuantidade !== null ? ((noPrazo ? 1 : 0) + (naQuantidade ? 1 : 0)) / 2 : null;
  const renegociada = !!op.dataPcpPrimeira && !!op.dataPcpUltima && op.dataPcpPrimeira !== op.dataPcpUltima;
  const diasEmpurrados = op.dataPcpPrimeira && op.dataPcpUltima ? diasCorridosEntre(op.dataPcpPrimeira, op.dataPcpUltima) : null;
  const empurradaAteOFim = !!fim && renegociada && op.dataPcpUltima === fim && (op.dataPcpPrimeira as string) < fim;
  return {
    ...op,
    pequena,
    foraDoUniverso,
    exigido,
    naQuantidade,
    noPrazoPrimeira,
    noPrazoUltima,
    noPrazo,
    eficacia,
    renegociada,
    diasEmpurrados,
    empurradaAteOFim,
    leadTimeUteis: fim && op.emissao ? diasUteisEntre(op.emissao, fim, feriados) : null,
    leadTimeCorridos: fim && op.emissao ? diasCorridosEntre(op.emissao, fim) : null,
    mes: op.emissao ? op.emissao.slice(0, 7) : null,
  };
}

export interface MesDaReguaCorrigida {
  mes: string;

  ops: number;
  terminadas: number;
  abertas: number;

  mesFechado: boolean;

  semData: number;

  noPrazo: number | null;
  noPrazoPrimeira: number | null;
  noPrazoUltima: number | null;
  naQuantidade: number | null;
  eficacia: number | null;

  porMetro: { pecas: number; noPrazo: number | null; naQuantidade: number | null; eficacia: number | null };
  renegociadas: number;
  empurradasAteOFim: number;
  leadTimeUteis: { n: number; mediana: number | null; media: number | null; p90: number | null };
  leadTimeCorridos: { n: number; mediana: number | null; media: number | null; p90: number | null };

  foraDoUniverso: number;
}

const pctDe = (sim: number, base: number) => (base > 0 ? (sim / base) * 100 : null);

function estatistica(xs: number[]) {
  if (!xs.length) return { n: 0, mediana: null, media: null, p90: null };
  return { n: xs.length, mediana: mediana(xs), media: xs.reduce((a, b) => a + b, 0) / xs.length, p90: percentil(xs, 90) };
}

export function resumirReguaCorrigida(ops: readonly OpNaReguaCorrigida[]): MesDaReguaCorrigida[] {
  const por = new Map<string, OpNaReguaCorrigida[]>();
  for (const o of ops) {
    if (!o.mes) continue;
    por.set(o.mes, [...(por.get(o.mes) ?? []), o]);
  }
  return [...por.entries()]
    .map(([mes, todas]) => {
      const lista = todas.filter((o) => !o.foraDoUniverso);
      const terminadas = lista.filter((o) => o.terminada && o.dtReal);
      const comData = terminadas.filter((o) => o.noPrazo !== null);
      const comQtd = terminadas.filter((o) => o.naQuantidade !== null);
      const comEf = terminadas.filter((o) => o.eficacia !== null);
      const m = (xs: OpNaReguaCorrigida[]) => xs.reduce((s, o) => s + Math.max(0, o.qtdOrdem), 0);
      const pecasData = m(comData);
      const pecasQtd = m(comQtd);
      const pecasEf = m(comEf);
      return {
        mes,
        ops: lista.length,
        terminadas: terminadas.length,
        abertas: lista.length - terminadas.length,
        mesFechado: lista.length === terminadas.length,
        semData: terminadas.length - comData.length,
        noPrazo: pctDe(comData.filter((o) => o.noPrazo).length, comData.length),
        noPrazoPrimeira: pctDe(terminadas.filter((o) => o.noPrazoPrimeira).length, terminadas.filter((o) => o.noPrazoPrimeira !== null).length),
        noPrazoUltima: pctDe(terminadas.filter((o) => o.noPrazoUltima).length, terminadas.filter((o) => o.noPrazoUltima !== null).length),
        naQuantidade: pctDe(comQtd.filter((o) => o.naQuantidade).length, comQtd.length),
        eficacia: comEf.length ? (comEf.reduce((s, o) => s + (o.eficacia ?? 0), 0) / comEf.length) * 100 : null,
        porMetro: {
          pecas: m(terminadas),
          noPrazo: pecasData > 0 ? (m(comData.filter((o) => o.noPrazo)) / pecasData) * 100 : null,
          naQuantidade: pecasQtd > 0 ? (m(comQtd.filter((o) => o.naQuantidade)) / pecasQtd) * 100 : null,
          eficacia: pecasEf > 0 ? (comEf.reduce((s, o) => s + (o.eficacia ?? 0) * Math.max(0, o.qtdOrdem), 0) / pecasEf) * 100 : null,
        },
        renegociadas: terminadas.filter((o) => o.renegociada).length,
        empurradasAteOFim: terminadas.filter((o) => o.empurradaAteOFim).length,
        leadTimeUteis: estatistica(terminadas.map((o) => o.leadTimeUteis).filter((x): x is number => x !== null)),
        leadTimeCorridos: estatistica(terminadas.map((o) => o.leadTimeCorridos).filter((x): x is number => x !== null)),
        foraDoUniverso: todas.length - lista.length,
      };
    })
    .sort((a, b) => a.mes.localeCompare(b.mes));
}

export function reguaCorrigida(
  ops: readonly OpParaRegua[],
  feriados: Feriados,
  opcoes: Partial<OpcoesDaReguaCorrigida> = {}
): { opcoes: OpcoesDaReguaCorrigida; ops: OpNaReguaCorrigida[]; meses: MesDaReguaCorrigida[] } {
  const o = { ...OPCOES_DA_REGUA_CORRIGIDA, ...opcoes };
  const julgadas = ops.map((x) => julgarOpCorrigida(x, feriados, o));
  return { opcoes: o, ops: julgadas, meses: resumirReguaCorrigida(julgadas) };
}

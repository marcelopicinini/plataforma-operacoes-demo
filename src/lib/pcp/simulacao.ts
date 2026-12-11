import {
  EntradaRoteiro,
  ResultadoRoteiro,
  RoteiroOp,
} from "./roteiro";
import { montarCenario } from "./cenario";

export interface OpAfetada {
  op: string;
  item: string;
  cliente: string;
  dtTermino: string;
  fimAntes: Date | null;
  fimDepois: Date | null;

  diasDeslocado: number;
  folgaAntes: number | null;
  folgaDepois: number | null;

  quebrou: boolean;

  jaAtrasada: boolean;
}

export interface CenarioUrgencia {
  nivel: number;
  rotulo: string;

  cedemAcimaDe: number | null;
  atende: boolean;
  fimSimulado: Date | null;
  folgaSimulada: number | null;
  afetadas: OpAfetada[];
  quebras: OpAfetada[];
  jaAtrasadas: OpAfetada[];

  paradasExtras: number;
  minutosTrocaExtras: number;
  resultado: ResultadoRoteiro;
}

export interface ResultadoSimulacao {
  op: string;
  item: string;
  cliente: string;
  dataExigida: Date;
  fimOriginal: Date | null;
  folgaOriginal: number | null;

  jaAtendia: boolean;

  escolhido: CenarioUrgencia | null;
  cenarios: CenarioUrgencia[];

  impossivel: boolean;

  melhorPossivel: Date | null;
  baseline: ResultadoRoteiro;
}

const NIVEIS: { cedemAcimaDe: number | null; rotulo: string }[] = [
  { cedemAcimaDe: 10, rotulo: "Só OPs muito folgadas (10+ dias) cedem a vez" },
  { cedemAcimaDe: 5, rotulo: "OPs com 5+ dias de folga cedem a vez" },
  { cedemAcimaDe: 2, rotulo: "OPs com 2+ dias de folga cedem a vez" },
  { cedemAcimaDe: 0, rotulo: "Toda OP com alguma folga cede a vez" },
  { cedemAcimaDe: null, rotulo: "Passa na frente de todo mundo (último recurso)" },
];

function diasEntre(a: Date | null, b: Date | null): number {
  if (!a || !b) return 0;
  return Math.round(((b.getTime() - a.getTime()) / 86400000) * 10) / 10;
}

function diferenca(
  antes: ResultadoRoteiro,
  depois: ResultadoRoteiro,
  opUrgente: string
): OpAfetada[] {
  const lista: OpAfetada[] = [];
  for (const [op, rDepois] of depois.porOp) {
    if (op === opUrgente) continue;
    const rAntes = antes.porOp.get(op);
    if (!rAntes) continue;
    const desloc = diasEntre(rAntes.fimComRevisao, rDepois.fimComRevisao);
    if (Math.abs(desloc) < 0.05) continue;
    const jaAtrasada = rAntes.folgaDias !== null && rAntes.folgaDias < 0;
    const atrasaAgora = rDepois.folgaDias !== null && rDepois.folgaDias < 0;
    lista.push({
      op,
      item: rDepois.item,
      cliente: rDepois.cliente,
      dtTermino: rDepois.dtTermino,
      fimAntes: rAntes.fimComRevisao,
      fimDepois: rDepois.fimComRevisao,
      diasDeslocado: desloc,
      folgaAntes: rAntes.folgaDias,
      folgaDepois: rDepois.folgaDias,
      quebrou: !jaAtrasada && atrasaAgora,
      jaAtrasada,
    });
  }

  lista.sort((a, b) => {
    if (a.quebrou !== b.quebrou) return a.quebrou ? -1 : 1;
    return b.diasDeslocado - a.diasDeslocado;
  });
  return lista;
}

export function simularUrgencia(
  entrada: EntradaRoteiro,
  op: string,
  dataExigida: Date
): ResultadoSimulacao {
  const baseline = montarCenario({ ...entrada, posicoes: {} });
  const original: RoteiroOp | undefined = baseline.porOp.get(op);

  const fimOriginal = original?.fimComRevisao ?? null;
  const folgaOriginal = original?.folgaDias ?? null;
  const jaAtendia = !!fimOriginal && fimOriginal.getTime() <= dataExigida.getTime();

  const resultadoBase: ResultadoSimulacao = {
    op,
    item: original?.item ?? "",
    cliente: original?.cliente ?? "",
    dataExigida,
    fimOriginal,
    folgaOriginal,
    jaAtendia,
    escolhido: null,
    cenarios: [],
    impossivel: false,
    melhorPossivel: null,
    baseline,
  };

  if (!original || jaAtendia) return resultadoBase;

  const filaPorCentro = new Map<string, string[]>();
  for (const maq of entrada.maquinas) {
    filaPorCentro.set(
      maq.centro,
      maq.itens.filter((it) => Number.isFinite(parseInt(it.seq, 10))).map((it) => it.op)
    );
  }
  const centrosDaOp = [...new Set(original.operacoes.map((o) => o.centro))];

  const cenarios: CenarioUrgencia[] = [];
  for (let n = 0; n < NIVEIS.length; n++) {
    const { cedemAcimaDe, rotulo } = NIVEIS[n];

    const folgaDe = (o: string) =>
      baseline.porOp.get(o)?.folgaDias ?? Number.POSITIVE_INFINITY;
    const podeEsperar = (o: string) =>
      cedemAcimaDe === null || folgaDe(o) > cedemAcimaDe;

    const posicoes: Record<string, number> = {};
    for (const centro of centrosDaOp) {
      const fila = filaPorCentro.get(centro) ?? [];

      const alvo = fila.findIndex((o) => o !== op && podeEsperar(o));
      if (alvo === -1) continue;
      const posOriginal = fila.indexOf(op);
      if (posOriginal !== -1 && posOriginal <= alvo) continue;
      posicoes[`${op}|${centro}`] = alvo - 0.5;
    }

    const resultado = montarCenario({ ...entrada, posicoes });
    const rUrgente = resultado.porOp.get(op);
    const fimSimulado = rUrgente?.fimComRevisao ?? null;
    const atende = !!fimSimulado && fimSimulado.getTime() <= dataExigida.getTime();
    const afetadas = diferenca(baseline, resultado, op);

    cenarios.push({
      nivel: n + 1,
      rotulo,
      cedemAcimaDe,
      atende,
      fimSimulado,
      folgaSimulada: rUrgente?.folgaDias ?? null,
      afetadas,
      quebras: afetadas.filter((a) => a.quebrou),
      jaAtrasadas: afetadas.filter((a) => a.jaAtrasada),
      paradasExtras: resultado.paradasTotal - baseline.paradasTotal,
      minutosTrocaExtras: Math.round(resultado.ajusteTotalMin - baseline.ajusteTotalMin),
      resultado,
    });

    if (atende) break;
  }

  const escolhido = cenarios.find((c) => c.atende) ?? null;
  const melhorPossivel = cenarios.reduce<Date | null>((melhor, c) => {
    if (!c.fimSimulado) return melhor;
    if (!melhor || c.fimSimulado.getTime() < melhor.getTime()) return c.fimSimulado;
    return melhor;
  }, null);

  return {
    ...resultadoBase,
    escolhido,
    cenarios,
    impossivel: escolhido === null,
    melhorPossivel,
  };
}

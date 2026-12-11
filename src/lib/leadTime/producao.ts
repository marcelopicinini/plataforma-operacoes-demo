import { calendarioCompleto, calendarioDaPlanilha, FERIADOS_DA_PLANILHA, PLANILHA_COBRE_ATE, type Feriado } from "@/lib/datas/feriados";
import type { OpDoErp, SondaDaProducao } from "@/lib/dw/cumprimento";
import {
  replicaDaControladoria,
  reguaCorrigida,
  type EntradaDaReplica,
  type MesDaReguaCorrigida,
  type MesDaReplica,
  type OpNaReguaCorrigida,
  type OpNaReplica,
  type OpParaRegua,
  type OpcoesDaReguaCorrigida,
} from "./controladoria";
import type { DatasDoPcp } from "./programacao";

export type FonteDaDataPcp = "txt" | "renegociacao" | "prazo_erp" | "nenhuma";
export type FonteDaAprovada = "ti_produzida_menos_refugada" | "produzida_menos_refugo_operacao" | "estoque" | "produzida";
export type AprovadaPor = "ti" | "refugo_operacao" | "estoque" | "produzida";

export interface FontesDaOp {
  ultima: FonteDaDataPcp;
  primeira: FonteDaDataPcp;
  emissao: "ti_ord_prod" | "data_inicio" | "nenhuma";
  fim: "ultima_entrada" | "fim_operacao" | "nenhuma";
  aprovada: FonteDaAprovada;
}

export interface LinhaDaOp {
  op: string;
  item: string;
  descricao: string;
  estado: string;
  terminada: boolean;
  loteParcial: boolean;
  emissao: string | null;
  inicio: string | null;

  prazoErp: string | null;
  pcp: { primeira: string | null; ultima: string | null; datasDoTxt: string[]; vistaDe: string | null; vistaAte: string | null };
  renegociacoes: { n: number; historico: { seq: number | null; antiga: string | null; nova: string | null }[] } | null;
  fimReal: string | null;
  qtdOrdem: number;
  produzida: number;
  aprovada: number;

  candidatasAprovada: { tiMenosRefugada: number | null; produzidaMenosRefugoOperacao: number | null; estoque: number | null; produzida: number };
  refugoOperacao: number | null;
  refugadaTi: number | null;

  candidatasFim: { ultimaEntrada: string | null; ultimaEntradaAprovada: string | null; fimOperacao: string | null; fimRevisao: string | null; terminoOrdProd: string | null; ultimoMovimentoTi: string | null };
  fontes: FontesDaOp;

  replica: OpNaReplica | null;
  corrigida: OpNaReguaCorrigida;
}

const terminou = (estado: string) => /^(terminada|finalizada)$/i.test(estado.trim());

function aprovadaDe(op: OpDoErp, por: AprovadaPor): { valor: number; fonte: FonteDaAprovada; candidatas: LinhaDaOp["candidatasAprovada"] } {
  const tiMenosRefugada = typeof op.produzidaTi === "number" && typeof op.refugadaTi === "number" ? op.produzidaTi - op.refugadaTi : null;
  const produzidaMenosRefugoOperacao = typeof op.refugoOperacao === "number" ? op.produzida - op.refugoOperacao : null;
  const estoque = typeof op.aprovadaEstoque === "number" ? op.aprovadaEstoque : null;
  const candidatas = { tiMenosRefugada, produzidaMenosRefugoOperacao, estoque, produzida: op.produzida };
  const ordem: [number | null, FonteDaAprovada][] =
    por === "estoque"
      ? [[estoque, "estoque"], [tiMenosRefugada, "ti_produzida_menos_refugada"], [produzidaMenosRefugoOperacao, "produzida_menos_refugo_operacao"]]
      : por === "refugo_operacao"
        ? [[produzidaMenosRefugoOperacao, "produzida_menos_refugo_operacao"], [tiMenosRefugada, "ti_produzida_menos_refugada"], [estoque, "estoque"]]
        : por === "produzida"
          ? []
          : [[tiMenosRefugada, "ti_produzida_menos_refugada"], [produzidaMenosRefugoOperacao, "produzida_menos_refugo_operacao"], [estoque, "estoque"]];
  for (const [v, f] of ordem) if (v !== null && Number.isFinite(v)) return { valor: v, fonte: f, candidatas };
  return { valor: op.produzida, fonte: "produzida", candidatas };
}

export function montarOp(op: OpDoErp, pcp: DatasDoPcp | undefined, aprovadaPor: AprovadaPor = "ti") {
  const reneg = Array.isArray(op.renegociacoes) ? op.renegociacoes.filter((r) => r.antiga || r.nova) : null;
  const primeiraReneg = reneg && reneg.length ? reneg[0].antiga ?? reneg[0].nova : null;
  const ultimaReneg = reneg && reneg.length ? reneg[reneg.length - 1].nova ?? reneg[reneg.length - 1].antiga : null;
  const prazo = op.prazo ?? null;

  const ultima = pcp?.ultima ?? ultimaReneg ?? prazo;
  const fUltima: FonteDaDataPcp = pcp?.ultima ? "txt" : ultimaReneg ? "renegociacao" : prazo ? "prazo_erp" : "nenhuma";
  const primeira = primeiraReneg ?? pcp?.primeira ?? prazo;
  const fPrimeira: FonteDaDataPcp = primeiraReneg ? "renegociacao" : pcp?.primeira ? "txt" : prazo ? "prazo_erp" : "nenhuma";
  const emissao = op.emissao ?? op.inicio;
  const fimReal = op.ultimaEntrada ?? op.fimOperacao;
  const ap = aprovadaDe(op, aprovadaPor);
  const fontes: FontesDaOp = {
    ultima: fUltima,
    primeira: fPrimeira,
    emissao: op.emissao ? "ti_ord_prod" : op.inicio ? "data_inicio" : "nenhuma",
    fim: op.ultimaEntrada ? "ultima_entrada" : op.fimOperacao ? "fim_operacao" : "nenhuma",
    aprovada: ap.fonte,
  };
  const paraRegua: OpParaRegua = {
    op: op.op,
    item: op.item,
    descricao: op.descricao,
    loteParcial: /LM\s*$/i.test(op.descricao),
    terminada: terminou(op.estado),
    emissao,
    inicio: op.inicio,
    dataPcpPrimeira: primeira,
    dataPcpUltima: ultima,
    dtReal: fimReal,
    qtdOrdem: op.qtdOrdem,
    aprovada: ap.valor,
  };
  return { paraRegua, fontes, aprovada: ap, reneg, prazo };
}

export interface OpcoesDaProducao extends Partial<OpcoesDaReguaCorrigida> {
  aprovadaPor?: AprovadaPor;

  paradas?: boolean;
}

export interface ResumoDaRenegociacao {

  opsComDataTrocada: number;
  paraFrente: number;
  paraTras: number;
  diasSomadosParaFrente: number;

  empurradasAteOFim: number;

  fonteDaPrimeira: Record<FonteDaDataPcp, number>;
  fonteDaUltima: Record<FonteDaDataPcp, number>;
}

export interface QualidadeDaProducao {
  ops: number;
  terminadas: number;
  abertas: number;
  terminadasSemFim: number;
  terminadasSemDataPcp: number;
  semEmissaoDaTi: number;
  fimAntesDaEmissao: number;
  aprovadaAcimaDaOrdem: number;
  loteParcial: number;
  pequenas: number;

  atrasadasPelaUltima: number;
}

export interface ResumoDaProducao {
  calendario: {
    feriadosDaPlanilha: number;
    feriadosNoCompleto: number;
    planilhaCobreAte: string;
    paradasGeraisContadas: string[];
  };
  opcoes: OpcoesDaReguaCorrigida & { aprovadaPor: AprovadaPor; paradas: boolean };
  replica: { meses: MesDaReplica[]; foraDaReplica: { abertas: number; semFim: number; semEmissao: number } };
  corrigida: { meses: MesDaReguaCorrigida[] };
  renegociacao: ResumoDaRenegociacao;
  qualidade: QualidadeDaProducao;

  linhas: LinhaDaOp[] | null;
  sonda: SondaDaProducao | null;
}

export function resumirProducao(
  ops: readonly OpDoErp[],
  datasPcp: ReadonlyMap<string, DatasDoPcp>,
  feriados: readonly Feriado[],
  opcoes: OpcoesDaProducao = {},
  extras: { paradasGerais?: readonly string[]; sonda?: SondaDaProducao | null; comLinhas?: boolean; filtro?: (l: LinhaDaOp) => boolean } = {}
): ResumoDaProducao {
  const aprovadaPor = opcoes.aprovadaPor ?? "ti";
  const contarParadas = !!opcoes.paradas;
  const paradasContadas = contarParadas ? [...(extras.paradasGerais ?? [])] : [];
  const daPlanilha = feriados.some((f) => f.origem === "planilha_controladoria") ? calendarioDaPlanilha(feriados) : calendarioDaPlanilha(FERIADOS_DA_PLANILHA);
  const completo = calendarioCompleto(feriados, paradasContadas);

  const montadas = ops.map((o) => ({ o, ...montarOp(o, datasPcp.get(o.op), aprovadaPor) }));
  const corr = reguaCorrigida(montadas.map((m) => m.paraRegua), completo, opcoes);

  const entradas: EntradaDaReplica[] = [];
  let abertas = 0, semFim = 0, semEmissao = 0;
  for (const m of montadas) {
    if (!m.paraRegua.terminada) { abertas++; continue; }
    if (!m.paraRegua.dtReal) { semFim++; continue; }
    if (!m.paraRegua.emissao) { semEmissao++; continue; }
    entradas.push({ op: m.o.op, qtdOp: m.o.qtdOrdem, aprovada: m.aprovada.valor, dtReneg: m.paraRegua.dataPcpUltima, dtReal: m.paraRegua.dtReal, emissao: m.paraRegua.emissao });
  }
  const rep = replicaDaControladoria(entradas, daPlanilha);
  const repPorOp = new Map(rep.ops.map((r) => [r.op, r]));

  const vazioF = (): Record<FonteDaDataPcp, number> => ({ txt: 0, renegociacao: 0, prazo_erp: 0, nenhuma: 0 });
  const reneg: ResumoDaRenegociacao = { opsComDataTrocada: 0, paraFrente: 0, paraTras: 0, diasSomadosParaFrente: 0, empurradasAteOFim: 0, fonteDaPrimeira: vazioF(), fonteDaUltima: vazioF() };
  const q: QualidadeDaProducao = { ops: ops.length, terminadas: 0, abertas: 0, terminadasSemFim: 0, terminadasSemDataPcp: 0, semEmissaoDaTi: 0, fimAntesDaEmissao: 0, aprovadaAcimaDaOrdem: 0, loteParcial: 0, pequenas: 0, atrasadasPelaUltima: 0 };

  const linhas: LinhaDaOp[] = [];
  corr.ops.forEach((c, i) => {
    const m = montadas[i];
    if (c.loteParcial) q.loteParcial++;
    if (c.pequena) q.pequenas++;
    if (!m.o.emissao) q.semEmissaoDaTi++;
    if (!c.terminada) q.abertas++;
    else {
      q.terminadas++;
      if (!c.dtReal) q.terminadasSemFim++;
      if (!c.dataPcpUltima) q.terminadasSemDataPcp++;
      if (c.dtReal && c.emissao && c.dtReal < c.emissao) q.fimAntesDaEmissao++;
      if (c.noPrazoUltima === false) q.atrasadasPelaUltima++;
      reneg.fonteDaPrimeira[m.fontes.primeira]++;
      reneg.fonteDaUltima[m.fontes.ultima]++;
      if (c.renegociada) {
        reneg.opsComDataTrocada++;
        if ((c.diasEmpurrados ?? 0) > 0) { reneg.paraFrente++; reneg.diasSomadosParaFrente += c.diasEmpurrados ?? 0; }
        else if ((c.diasEmpurrados ?? 0) < 0) reneg.paraTras++;
      }
      if (c.empurradaAteOFim) reneg.empurradasAteOFim++;
    }
    if (m.aprovada.valor > m.o.qtdOrdem * 1.5 && m.o.qtdOrdem > 0) q.aprovadaAcimaDaOrdem++;
    if (!extras.comLinhas) return;
    const p = datasPcp.get(m.o.op);
    const linha: LinhaDaOp = {
      op: m.o.op, item: m.o.item, descricao: m.o.descricao, estado: m.o.estado, terminada: c.terminada, loteParcial: c.loteParcial,
      emissao: c.emissao, inicio: m.o.inicio, prazoErp: m.prazo,
      pcp: { primeira: c.dataPcpPrimeira, ultima: c.dataPcpUltima, datasDoTxt: p?.datas ?? [], vistaDe: p?.vistaDe ?? null, vistaAte: p?.vistaAte ?? null },
      renegociacoes: m.reneg ? { n: m.reneg.length, historico: m.reneg.map((r) => ({ seq: r.seq, antiga: r.antiga, nova: r.nova })) } : null,
      fimReal: c.dtReal, qtdOrdem: m.o.qtdOrdem, produzida: m.o.produzida, aprovada: m.aprovada.valor,
      candidatasAprovada: m.aprovada.candidatas, refugoOperacao: m.o.refugoOperacao, refugadaTi: m.o.refugadaTi ?? null,
      candidatasFim: {
        ultimaEntrada: m.o.ultimaEntrada, ultimaEntradaAprovada: m.o.ultimaEntradaAprovada, fimOperacao: m.o.fimOperacao,
        fimRevisao: m.o.fimRevisao, terminoOrdProd: m.o.termino, ultimoMovimentoTi: m.o.ultimoMovimento ?? null,
      },
      fontes: m.fontes,
      replica: repPorOp.get(m.o.op) ?? null,
      corrigida: c,
    };
    if (!extras.filtro || extras.filtro(linha)) linhas.push(linha);
  });

  return {
    calendario: {
      feriadosDaPlanilha: daPlanilha.dias.size,
      feriadosNoCompleto: completo.dias.size,
      planilhaCobreAte: PLANILHA_COBRE_ATE,
      paradasGeraisContadas: paradasContadas,
    },
    opcoes: { ...corr.opcoes, aprovadaPor, paradas: contarParadas },
    replica: { meses: rep.meses, foraDaReplica: { abertas, semFim, semEmissao } },
    corrigida: { meses: corr.meses },
    renegociacao: reneg,
    qualidade: q,
    linhas: extras.comLinhas ? linhas : null,
    sonda: extras.sonda ?? null,
  };
}

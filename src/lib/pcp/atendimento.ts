import { diasEntre } from "@/lib/dw/clientes";
import { diasUteisEntre } from "@/lib/datas/diasUteis";
import { donoPeloPronto } from "@/lib/leadTime/prontoDoItem";
import { distribuicao, type Distribuicao } from "@/lib/dw/leadTime";
import { TOLERANCIA_QUANTIDADE, type LinhaAtendimento, type LinhaPanorama } from "@/lib/dw/atendimento";

export { TOLERANCIA_QUANTIDADE };

export const NOME_DO_NA_DATA = "Na data solicitada (primeira nota)";
export const REGRA_DO_NA_DATA =
  "A primeira nota do item saiu até a data solicitada: a que o cliente pediu na planilha do comercial ou, sem ela, a data de entrega do ERP (renegociada). Dias corridos, sem folga; a quantidade é julgada à parte.";

export const DIAS_PRONTO_ANTES = 2;

export type Estado = "cancelado" | "faturado" | "aberto";

export type Origem = "producao" | "estoque" | "sem_elo";
export type DonoDoAtraso = "industria" | "faturamento" | "indefinido";
export type SituacaoAberto = "sem_op" | "em_producao" | "pronto_aguardando_nf";

export type FonteDaData = "planilha" | "erp" | "nenhuma";

export interface Veredito {
  estado: Estado;
  origem: Origem;

  fonteDaData: FonteDaData;

  dataJulgada: string | null;

  empurrouDias: number | null;

  naData: boolean | null;

  atrasoDias: number | null;
  naQuantidade: boolean | null;

  faltouPecas: number | null;
  diasEntradaNf: number | null;

  diasEntradaPronto: number | null;

  diasProntoNf: number | null;

  uteisEntradaNf: number | null;
  uteisEntradaPronto: number | null;
  uteisProntoNf: number | null;

  prontoAteASolicitada: boolean | null;

  dono: DonoDoAtraso | null;

  diasParaSolicitada: number | null;
  situacaoAberto: SituacaoAberto | null;

  frase: string;
}

const ehRevenda = (item: string) => item.trim().startsWith("711");
const dias = (n: number) => `${n} ${Math.abs(n) === 1 ? "dia" : "dias"}`;

function quantidadeJulgada(l: LinhaAtendimento): { naQuantidade: boolean | null; faltouPecas: number | null } {
  const original = typeof l.qtdOriginal === "number" && l.qtdOriginal > 0 ? l.qtdOriginal : null;
  if (original === null) return { naQuantidade: null, faltouPecas: null };
  const entregue = typeof l.faturada === "number" && Number.isFinite(l.faturada) ? l.faturada : l.atendida;
  const naQuantidade = entregue >= original * (1 - TOLERANCIA_QUANTIDADE);
  return { naQuantidade, faltouPecas: naQuantidade ? null : Math.round((original - entregue) * 100) / 100 };
}

export function classificar(l: LinhaAtendimento, hojeISO: string): Veredito {
  const origem: Origem = l.ops > 0 ? "producao" : ehRevenda(l.item) ? "estoque" : "sem_elo";
  const diasEntradaPronto = l.prontoEm ? diasEntre(l.entrada, l.prontoEm) : null;
  const uteisEntradaPronto = l.prontoEm ? diasUteisEntre(l.entrada, l.prontoEm) : null;

  const dataJulgada = l.solicitadaPlanilha ?? l.solicitada;
  const fonteDaData: FonteDaData = l.solicitadaPlanilha ? "planilha" : l.solicitada ? "erp" : "nenhuma";
  const empurrouDias = l.solicitadaPlanilha && l.solicitada ? diasEntre(l.solicitadaPlanilha, l.solicitada) : null;
  const base: Veredito = {
    estado: "aberto", origem, fonteDaData, dataJulgada, empurrouDias,
    naData: null, atrasoDias: null, naQuantidade: null, faltouPecas: null,
    diasEntradaNf: null, diasEntradaPronto, diasProntoNf: null,
    uteisEntradaNf: null, uteisEntradaPronto, uteisProntoNf: null,
    prontoAteASolicitada: null, dono: null,
    diasParaSolicitada: null, situacaoAberto: null, frase: "",
  };

  if (l.cancelada) {
    return { ...base, estado: "cancelado", frase: `Cancelado em ${l.cancelada}.` };
  }

  if (l.primeiraNf) {
    const diasEntradaNf = diasEntre(l.entrada, l.primeiraNf);
    const diasProntoNf = l.prontoEm ? diasEntre(l.prontoEm, l.primeiraNf) : null;
    const uteisEntradaNf = diasUteisEntre(l.entrada, l.primeiraNf);
    const uteisProntoNf = l.prontoEm ? diasUteisEntre(l.prontoEm, l.primeiraNf) : null;
    const atrasoDias = dataJulgada ? diasEntre(dataJulgada, l.primeiraNf) : null;
    const naData = atrasoDias === null ? null : atrasoDias <= 0;
    const { naQuantidade, faltouPecas } = quantidadeJulgada(l);
    const prontoAteASolicitada = l.prontoEm && dataJulgada ? l.prontoEm <= dataJulgada : null;

    const prontoQueDecide = l.prontoDoItem === undefined ? l.prontoEm : l.prontoDoItem;

    let dono: DonoDoAtraso | null = null;
    if (atrasoDias !== null && atrasoDias > 0) {
      if (origem === "estoque") dono = "faturamento";
      else if (origem === "sem_elo") dono = "indefinido";
      else dono = donoPeloPronto(prontoQueDecide, dataJulgada);
    }

    const partes: string[] = [];
    if (naData === true) partes.push(atrasoDias === 0 ? "faturado no dia solicitado" : `faturado ${dias(-(atrasoDias ?? 0))} antes do solicitado`);
    else if (naData === false) {
      partes.push(`faturado ${dias(atrasoDias ?? 0)} depois do solicitado`);
      if (dono === "faturamento") partes.push(prontoQueDecide ? `a fábrica terminou em ${prontoQueDecide}, dentro da data: o atraso é de quem fatura` : "não passou pela fábrica: o atraso é de quem fatura");
      else if (dono === "industria") partes.push(prontoQueDecide ? `a fábrica terminou em ${prontoQueDecide}, depois da data` : "uma OP do elo não tem entrada no estoque fora do CQ: a fábrica não terminou a tempo");
      else partes.push("o elo pedido → OP não existe para este item: não dá para dizer de quem foi");
    } else partes.push("sem data solicitada nem na planilha do comercial nem no pedido: não dá para julgar o prazo");
    if (fonteDaData === "erp") partes.push("a data julgada é a do ERP (renegociada), não a que o cliente pediu");
    if (empurrouDias !== null && empurrouDias !== 0) partes.push(`o prazo no ERP está ${Math.abs(empurrouDias)} ${Math.abs(empurrouDias) === 1 ? "dia" : "dias"} ${empurrouDias > 0 ? "DEPOIS" : "antes"} do que o cliente pediu`);
    if (naQuantidade === false) partes.push(`faltaram ${faltouPecas} pç da quantidade pedida pelo cliente`);
    if (naQuantidade === null) partes.push("quantidade não julgada: sem a quantidade original (o ERP iguala a pedida à atendida quando fecha o item)");
    if (diasProntoNf !== null && diasProntoNf >= DIAS_PRONTO_ANTES) partes.push(`ficou pronto ${dias(diasProntoNf)} antes de faturar`);
    if (origem === "estoque") partes.push("item de revenda, saiu do estoque");
    if (origem === "sem_elo") partes.push("sem OP ligada a este pedido (nem confirmada, nem pela Expedição, nem pelo vínculo automático)");

    return {
      ...base, estado: "faturado", naData, atrasoDias, naQuantidade, faltouPecas, diasEntradaNf, diasProntoNf, uteisEntradaNf, uteisProntoNf, prontoAteASolicitada, dono,
      frase: partes.join("; ") + ".",
    };
  }

  const diasParaSolicitada = dataJulgada ? diasEntre(hojeISO, dataJulgada) : null;
  const situacaoAberto: SituacaoAberto = l.ops === 0 ? "sem_op" : l.prontoEm ? "pronto_aguardando_nf" : "em_producao";
  const partes: string[] = [];
  if (diasParaSolicitada === null) partes.push("sem data solicitada");
  else if (diasParaSolicitada < 0) partes.push(`venceu há ${dias(-diasParaSolicitada)}`);
  else if (diasParaSolicitada === 0) partes.push("vence hoje");
  else partes.push(`vence em ${dias(diasParaSolicitada)}`);
  if (situacaoAberto === "pronto_aguardando_nf") partes.push(`pronto desde ${l.prontoEm}, aguardando faturamento`);
  else if (situacaoAberto === "em_producao") partes.push(l.opInicio ? `em produção desde ${l.opInicio}` : "com OP, sem entrada no estoque ainda");
  else partes.push(ehRevenda(l.item) ? "item de revenda, sem OP" : "sem OP ligada a este pedido");
  if (l.saldo > 0 && l.atendida > 0) partes.push(`parcial: ${l.atendida} de ${l.pedida} já saíram`);
  return { ...base, estado: "aberto", diasParaSolicitada, situacaoAberto, frase: partes.join("; ") + "." };
}

export interface ResumoDoCliente {
  itens: number;
  cancelados: number;
  faturados: number;
  abertos: number;

  naData: { sim: number; nao: number; semData: number; pct: number | null };

  fonteDaData: { planilha: number; erp: number; nenhuma: number };

  empurrados: { itens: number; diasSomados: number };

  naQuantidade: { sim: number; nao: number; pct: number | null; semOriginal: number };
  entradaNf: Distribuicao;
  entradaPronto: Distribuicao;
  prontoNf: Distribuicao;

  entradaNfUteis: Distribuicao;
  entradaProntoUteis: Distribuicao;
  prontoNfUteis: Distribuicao;
  atrasos: { total: number; industria: number; faturamento: number; indefinido: number; diasMedio: number | null; diasMaximo: number | null };

  prontoAntes: { itens: number; diasSomados: number };

  origem: { producao: number; estoque: number; semElo: number };
  abertosVencidos: number;
  abertosProntos: number;
  abertosEmProducao: number;
  abertosSemOp: number;
}

export function resumir(linhas: readonly LinhaAtendimento[], hojeISO: string): ResumoDoCliente {
  const v = linhas.map((l) => classificar(l, hojeISO));
  const faturados = v.filter((x) => x.estado === "faturado");
  const abertos = v.filter((x) => x.estado === "aberto");
  const comData = faturados.filter((x) => x.naData !== null);
  const naDataSim = comData.filter((x) => x.naData).length;
  const comQtd = faturados.filter((x) => x.naQuantidade !== null);
  const naQtdSim = comQtd.filter((x) => x.naQuantidade).length;
  const atrasados = faturados.filter((x) => (x.atrasoDias ?? 0) > 0);
  const atrasoDias = atrasados.map((x) => x.atrasoDias ?? 0);
  const prontoAntes = faturados.filter((x) => (x.diasProntoNf ?? 0) >= DIAS_PRONTO_ANTES);
  const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
  return {
    itens: linhas.length,
    cancelados: v.filter((x) => x.estado === "cancelado").length,
    faturados: faturados.length,
    abertos: abertos.length,
    naData: { sim: naDataSim, nao: comData.length - naDataSim, semData: faturados.length - comData.length, pct: pct(naDataSim, comData.length) },
    fonteDaData: {
      planilha: v.filter((x) => x.fonteDaData === "planilha").length,
      erp: v.filter((x) => x.fonteDaData === "erp").length,
      nenhuma: v.filter((x) => x.fonteDaData === "nenhuma").length,
    },
    empurrados: {
      itens: v.filter((x) => (x.empurrouDias ?? 0) > 0).length,
      diasSomados: v.reduce((s, x) => s + Math.max(0, x.empurrouDias ?? 0), 0),
    },
    naQuantidade: { sim: naQtdSim, nao: comQtd.length - naQtdSim, pct: pct(naQtdSim, comQtd.length), semOriginal: faturados.length - comQtd.length },
    entradaNf: distribuicao(faturados.map((x) => x.diasEntradaNf).filter((d): d is number => d !== null)),
    entradaPronto: distribuicao(v.map((x) => x.diasEntradaPronto).filter((d): d is number => d !== null)),
    prontoNf: distribuicao(faturados.map((x) => x.diasProntoNf).filter((d): d is number => d !== null)),
    entradaNfUteis: distribuicao(faturados.map((x) => x.uteisEntradaNf).filter((d): d is number => d !== null)),
    entradaProntoUteis: distribuicao(v.map((x) => x.uteisEntradaPronto).filter((d): d is number => d !== null)),
    prontoNfUteis: distribuicao(faturados.map((x) => x.uteisProntoNf).filter((d): d is number => d !== null)),
    atrasos: {
      total: atrasados.length,
      industria: atrasados.filter((x) => x.dono === "industria").length,
      faturamento: atrasados.filter((x) => x.dono === "faturamento").length,
      indefinido: atrasados.filter((x) => x.dono === "indefinido").length,
      diasMedio: atrasoDias.length ? atrasoDias.reduce((a, b) => a + b, 0) / atrasoDias.length : null,
      diasMaximo: atrasoDias.length ? Math.max(...atrasoDias) : null,
    },
    prontoAntes: { itens: prontoAntes.length, diasSomados: prontoAntes.reduce((s, x) => s + (x.diasProntoNf ?? 0), 0) },
    origem: {
      producao: v.filter((x) => x.origem === "producao" && x.estado !== "cancelado").length,
      estoque: v.filter((x) => x.origem === "estoque" && x.estado !== "cancelado").length,
      semElo: v.filter((x) => x.origem === "sem_elo" && x.estado !== "cancelado").length,
    },
    abertosVencidos: abertos.filter((x) => (x.diasParaSolicitada ?? 0) < 0).length,
    abertosProntos: abertos.filter((x) => x.situacaoAberto === "pronto_aguardando_nf").length,
    abertosEmProducao: abertos.filter((x) => x.situacaoAberto === "em_producao").length,
    abertosSemOp: abertos.filter((x) => x.situacaoAberto === "sem_op").length,
  };
}

export type FiltroDeEstado = "todos" | "faturados" | "abertos" | "atrasados" | "pronto_antes" | "fora_da_quantidade";

export interface FiltroDoAtendimento {
  estado: FiltroDeEstado;

  busca: string;
}

export const FILTRO_PADRAO: FiltroDoAtendimento = { estado: "todos", busca: "" };

export function filtrar(linhas: readonly LinhaAtendimento[], hojeISO: string, f: FiltroDoAtendimento): { linha: LinhaAtendimento; veredito: Veredito }[] {
  const termo = f.busca.trim().toLowerCase();
  const saida: { linha: LinhaAtendimento; veredito: Veredito }[] = [];
  for (const linha of linhas) {
    const veredito = classificar(linha, hojeISO);
    if (f.estado === "faturados" && veredito.estado !== "faturado") continue;
    if (f.estado === "abertos" && veredito.estado !== "aberto") continue;
    if (f.estado === "atrasados" && !((veredito.atrasoDias ?? 0) > 0 || (veredito.diasParaSolicitada ?? 0) < 0)) continue;
    if (f.estado === "pronto_antes" && !((veredito.diasProntoNf ?? 0) >= DIAS_PRONTO_ANTES || veredito.situacaoAberto === "pronto_aguardando_nf")) continue;
    if (f.estado === "fora_da_quantidade" && veredito.naQuantidade !== false) continue;
    if (termo) {
      const alvo = [linha.pedido, linha.ordemCompra, linha.nota ?? "", linha.item, linha.descricao, linha.listaOps.join(" "), linha.usuario].join(" ").toLowerCase();
      if (!alvo.includes(termo)) continue;
    }
    saida.push({ linha, veredito });
  }
  return saida;
}

export interface ClienteNoPanorama {
  cliente: string;
  itens: number;
  pecasPedidos: number;
  faturados: number;

  comData: number;
  comQtd: number;

  pctNaData: number | null;
  pctNaQtd: number | null;

  mediaDiasNf: number | null;
  mediaDiasPronto: number | null;
  mediaDiasEspera: number | null;

  mediaUteisNf: number | null;
  mediaUteisPronto: number | null;
  mediaUteisEspera: number | null;
  abertos: number;
  abertosVencidos: number;
  meses: LinhaPanorama[];
}

export function panoramaPorCliente(linhas: readonly LinhaPanorama[]): ClienteNoPanorama[] {
  const por = new Map<string, LinhaPanorama[]>();
  for (const l of linhas) por.set(l.cliente, [...(por.get(l.cliente) ?? []), l]);
  const media = (soma: number, n: number) => (n > 0 ? soma / n : null);
  return [...por.entries()]
    .map(([cliente, meses]) => {
      const s = (f: (m: LinhaPanorama) => number) => meses.reduce((a, m) => a + (Number(f(m)) || 0), 0);
      const faturados = s((m) => m.faturados);

      const comData = s((m) => m.comData);
      const comQtd = s((m) => m.comQtd);

      const comUteis = meses.every((m) => typeof m.somaUteisNf === "number" && typeof m.somaUteisPronto === "number" && typeof m.somaUteisEspera === "number");
      return {
        cliente,
        itens: s((m) => m.itens),
        pecasPedidos: s((m) => m.pecasPedidos),
        faturados,
        comData,
        comQtd,
        pctNaData: comData > 0 ? (s((m) => m.naData) / comData) * 100 : null,
        pctNaQtd: comQtd > 0 ? (s((m) => m.naQtd) / comQtd) * 100 : null,
        mediaDiasNf: media(s((m) => m.somaDiasNf), faturados),
        mediaDiasPronto: media(s((m) => m.somaDiasPronto), s((m) => m.comPronto)),
        mediaDiasEspera: media(s((m) => m.somaDiasEspera), s((m) => m.comProntoENf)),
        mediaUteisNf: comUteis ? media(s((m) => m.somaUteisNf ?? 0), faturados) : null,
        mediaUteisPronto: comUteis ? media(s((m) => m.somaUteisPronto ?? 0), s((m) => m.comPronto)) : null,
        mediaUteisEspera: comUteis ? media(s((m) => m.somaUteisEspera ?? 0), s((m) => m.comProntoENf)) : null,
        abertos: s((m) => m.abertos),
        abertosVencidos: s((m) => m.abertosVencidos),
        meses: [...meses].sort((a, b) => a.mes.localeCompare(b.mes)),
      };
    })
    .sort((a, b) => b.itens - a.itens);
}

export const COLUNAS_DA_PLANILHA = [
  "Cliente", "Pedido", "OC", "Seq", "Item", "Material", "Qtd pedida", "Qtd atendida", "Situação",
  "Entrada", "Data pedida pelo cliente", "Data no ERP (renegociada)", "Fonte da data julgada", "Dias empurrados no ERP",
  "Liberada em (planilha)", "OP(s)", "OP início", "Pronto em", "Nota", "Data da nota",
  "Dias entrada→nota", "Dias entrada→pronto (indústria)", "Dias pronto→nota (espera)",
  "Dias úteis entrada→nota", "Dias úteis entrada→pronto (indústria)", "Dias úteis pronto→nota (espera)",
  "Atendeu a data?", "Atraso (dias)", "Atendeu a quantidade?", "De quem foi o atraso", "Leitura",
] as const;

export function linhaDaPlanilha(l: LinhaAtendimento, v: Veredito): (string | number | null)[] {
  const simNao = (b: boolean | null) => (b === null ? "" : b ? "sim" : "não");
  const dono = v.dono === "industria" ? "indústria" : v.dono === "faturamento" ? "faturamento" : v.dono === "indefinido" ? "não dá para saber" : "";
  return [
    l.cliente, l.pedido, l.ordemCompra, l.sequencia, l.item, l.descricao, l.pedida, l.atendida,
    v.estado === "cancelado" ? "cancelado" : v.estado === "faturado" ? "faturado" : "em aberto",
    l.entrada, l.solicitadaPlanilha, l.solicitada,
    v.fonteDaData === "planilha" ? "planilha do comercial" : v.fonteDaData === "erp" ? "ERP (renegociada)" : "",
    v.empurrouDias, l.liberadaEm,
    l.listaOps.join(", "), l.opInicio, l.prontoEm, l.nota ? `${l.nota}${l.serie ? `/${l.serie}` : ""}` : null, l.primeiraNf,
    v.diasEntradaNf, v.diasEntradaPronto, v.diasProntoNf,
    v.uteisEntradaNf, v.uteisEntradaPronto, v.uteisProntoNf,
    simNao(v.naData), v.atrasoDias !== null && v.atrasoDias > 0 ? v.atrasoDias : v.atrasoDias === null ? null : 0, simNao(v.naQuantidade), dono, v.frase,
  ];
}

import { diasCorridosEntre, diasUteisEntre, type Feriados } from "@/lib/datas/diasUteis";
import { mediana, percentil } from "@/lib/estatistica";
import { contagemVazia, percentuais, type ContagemDoCliente, type PercentuaisDoCliente } from "./cliente";
import type { MesDaReguaCorrigida, MesDaReplica, OpcoesDaReguaCorrigida } from "./controladoria";
import type { GrupoDoMes, LinhaDoCumprimento, OpDoElo } from "./cumprimentoAoCliente";
import type { LinhaDaOp } from "./producao";
import { donoPeloPronto, prontoDoItem } from "./prontoDoItem";

export const CENTROS_PARA_PARADA_GERAL = 6;

export const mesIso = (m: string): string => m.slice(0, 7).replace(".", "-");

export function mesesAte(hojeISO: string, n: number): string[] {
  const ano = Number(hojeISO.slice(0, 4));
  const mes = Number(hojeISO.slice(5, 7));
  if (!Number.isFinite(ano) || !Number.isFinite(mes)) return [];
  const saida: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const total = ano * 12 + (mes - 1) - i;
    saida.push(`${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`);
  }
  return saida;
}

export const mesAnterior = (hojeISO: string): string => mesesAte(hojeISO, 2)[0] ?? hojeISO.slice(0, 7);

export function somarContagens(cs: readonly ContagemDoCliente[]): ContagemDoCliente {
  const t = contagemVazia();
  for (const c of cs) for (const k of Object.keys(t) as (keyof ContagemDoCliente)[]) t[k] += c[k] ?? 0;
  return t;
}

export function clienteNoPeriodo(
  meses: readonly GrupoDoMes[],
  familia: "700" | "711",
  alvo: ReadonlySet<string>,
  canal: "todos" | GrupoDoMes["canal"] = "todos"
): { contagem: ContagemDoCliente; pct: PercentuaisDoCliente } {
  const contagem = somarContagens(meses.filter((g) => g.familia === familia && alvo.has(g.mes) && (canal === "todos" || g.canal === canal)).map((g) => g.contagem));
  return { contagem, pct: percentuais(contagem) };
}

export interface ReplicaAgregada {
  ops: number;
  eficacia: number | null;
  noPrazo: number | null;
  naQuantidade: number | null;
  leadTimeMedio: number | null;
  semDtReneg: number;
  meses: number;
}

export function agregarReplica(meses: readonly MesDaReplica[], alvo: ReadonlySet<string>): ReplicaAgregada {
  const lista = meses.filter((m) => alvo.has(mesIso(m.periodo)));
  const ops = lista.reduce((s, m) => s + m.ops, 0);
  const pond = (f: (m: MesDaReplica) => number) => (ops > 0 ? lista.reduce((s, m) => s + f(m) * m.ops, 0) / ops : null);

  const comLt = lista.filter((m) => m.leadTimeMedio !== null);
  const opsLt = comLt.reduce((s, m) => s + m.ops, 0);
  return {
    ops,
    eficacia: ops > 0 ? (lista.reduce((s, m) => s + m.somaEficacia, 0) / ops) * 100 : null,
    noPrazo: pond((m) => m.noPrazo),
    naQuantidade: pond((m) => m.naQuantidade),
    leadTimeMedio: opsLt > 0 ? comLt.reduce((s, m) => s + (m.leadTimeMedio ?? 0) * m.ops, 0) / opsLt : null,
    semDtReneg: lista.reduce((s, m) => s + m.semDtReneg, 0),
    meses: lista.length,
  };
}

export interface CorrigidaAgregada {
  ops: number;
  terminadas: number;
  abertas: number;
  semData: number;

  comData: number;
  noPrazo: number | null;
  naQuantidade: number | null;
  eficacia: number | null;
  renegociadas: number;
  empurradasAteOFim: number;
  foraDoUniverso: number;

  mesesAbertos: string[];
  meses: number;
}

export function agregarCorrigida(meses: readonly MesDaReguaCorrigida[], alvo: ReadonlySet<string>): CorrigidaAgregada {
  const lista = meses.filter((m) => alvo.has(m.mes));
  const soma = (f: (m: MesDaReguaCorrigida) => number) => lista.reduce((s, m) => s + f(m), 0);
  const comDataDe = (m: MesDaReguaCorrigida) => m.terminadas - m.semData;
  const comData = soma(comDataDe);
  const terminadas = soma((m) => m.terminadas);
  const pond = (f: (m: MesDaReguaCorrigida) => number | null, peso: (m: MesDaReguaCorrigida) => number, base: number) =>
    base > 0 ? lista.reduce((s, m) => s + (f(m) ?? 0) * peso(m), 0) / base : null;
  return {
    ops: soma((m) => m.ops),
    terminadas,
    abertas: soma((m) => m.abertas),
    semData: soma((m) => m.semData),
    comData,
    noPrazo: pond((m) => m.noPrazo, comDataDe, comData),
    naQuantidade: pond((m) => m.naQuantidade, (m) => m.terminadas, terminadas),
    eficacia: pond((m) => m.eficacia, comDataDe, comData),
    renegociadas: soma((m) => m.renegociadas),
    empurradasAteOFim: soma((m) => m.empurradasAteOFim),
    foraDoUniverso: soma((m) => m.foraDoUniverso),
    mesesAbertos: lista.filter((m) => !m.mesFechado).map((m) => m.mes),
    meses: lista.length,
  };
}

const pts = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b);
const num1 = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const sinal = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${num1(Math.abs(n))}`;

export function explicarDiferenca(
  rep: ReplicaAgregada,
  corr: CorrigidaAgregada,
  opcoes: Pick<OpcoesDaReguaCorrigida, "dataPcp" | "incluirLoteParcial" | "incluirPequenas">
): string {
  if (rep.eficacia === null || corr.eficacia === null) return "Sem OPs julgadas nas duas réguas neste período: não há diferença para explicar.";
  const total = corr.eficacia - rep.eficacia;
  const dPrazo = pts(corr.noPrazo, rep.noPrazo);
  const dQtd = pts(corr.naQuantidade, rep.naQuantidade);
  const partes: string[] = [];
  partes.push(
    `no prazo ${dPrazo === null ? "sem base" : `${sinal(dPrazo)} pts`} (contra a ${opcoes.dataPcp === "primeira" ? "PRIMEIRA" : "última"} data do PCP` +
      `${corr.semData > 0 ? `, e ${corr.semData} ${corr.semData === 1 ? "OP sem data fica" : "OPs sem data ficam"} fora em vez de levar 0,5` : ""})`
  );
  partes.push(`na quantidade ${dQtd === null ? "sem base" : `${sinal(dQtd)} pts`} (sem o degrau dos 21 pç, mínimo de 50% da OP)`);
  const universo = [!opcoes.incluirLoteParcial ? "sem os lotes parciais" : null, !opcoes.incluirPequenas ? "sem as OPs abaixo de 50 pç" : null].filter(Boolean);
  return (
    `A corrigida dá ${sinal(total)} pts sobre a réplica: ${partes.join("; ")}` +
    `${universo.length ? `; universo ${universo.join(" e ")}` : ""}. A eficácia é sempre a média das duas metades.`
  );
}

export type QuemFicouComOTempo = "no_prazo" | "industria" | "faturamento" | "revenda" | "sem_elo" | "op_fora_do_retrato" | "nao_julgado";

export const ROTULO_DE_QUEM: Record<QuemFicouComOTempo, string> = {
  no_prazo: "no prazo",
  industria: "indústria",
  faturamento: "expedição e faturamento",
  revenda: "revenda (711)",
  sem_elo: "sem elo com OP",
  op_fora_do_retrato: "OP fora do retrato",
  nao_julgado: "não julgado",
};

const temDadoDaOp = (o: OpDoElo | { op: string; fora: true }): o is OpDoElo => !("fora" in o);

export function quemFicouComOTempo(l: Pick<LinhaDoCumprimento, "familia" | "elos" | "opsDoElo" | "veredito">): { quem: QuemFicouComOTempo; frase: string } {
  const v = l.veredito;
  if (v.estado !== "julgado") return { quem: "nao_julgado", frase: v.frase };
  if (v.noPrazo) return { quem: "no_prazo", frase: "Saiu até o limite." };
  if (l.familia === "711") return { quem: "revenda", frase: "Revenda (711): não passa pela fábrica; o atraso é do estoque, da compra ou do faturamento." };
  if (!l.elos.length) return { quem: "sem_elo", frase: "O elo pedido → OP não existe para este item: não dá para dizer se o atraso foi da indústria ou do faturamento." };
  const comDado = l.opsDoElo.filter(temDadoDaOp);
  if (!comDado.length) return { quem: "op_fora_do_retrato", frase: `A OP do elo (${l.elos.map((e) => e.op).join(", ")}) não está no retrato da produção (400 dias de OPs de produto acabado).` };
  const limite = v.limite ?? v.dataComprometida ?? "";
  const item = prontoDoItem(comDado);
  if (item.semPronto.length) return { quem: "industria", frase: `A OP ${item.semPronto.join(", ")} ainda não tinha entrada no estoque fora do CQ: o tempo ficou com a indústria.` };
  if (donoPeloPronto(item.pronto, limite || null) === "faturamento") {
    return { quem: "faturamento", frase: `O material ficou pronto em ${item.pronto} (OP ${item.op}), até o limite ${limite}: o tempo ficou com a expedição e o faturamento.` };
  }
  return { quem: "industria", frase: `A OP ${item.op} ficou pronta em ${item.pronto}, depois do limite ${limite}: o tempo ficou com a indústria.` };
}

export interface Dias {
  corridos: number | null;
  uteis: number | null;
}

const dias = (a: string | null | undefined, b: string | null | undefined, feriados: Feriados): Dias =>
  a && b ? { corridos: diasCorridosEntre(a, b), uteis: diasUteisEntre(a, b, feriados) } : { corridos: null, uteis: null };

export type TrechoDaOp = "emissaoAoInicio" | "inicioARevisao" | "revisaoAoEstoque" | "emissaoAoFim";

export const TRECHOS_DA_OP: { id: TrechoDaOp; rotulo: string; explica: string }[] = [
  { id: "emissaoAoFim", rotulo: "OP inteira (emissão → estoque)", explica: "da emissão da OP à última entrada no estoque: o lead time do indicador oficial, contado em (emissão, fim]" },
  { id: "emissaoAoInicio", rotulo: "emissão → início", explica: "da emissão à Data Início: quanto a OP espera para entrar na fábrica" },
  { id: "inicioARevisao", rotulo: "início → revisão final", explica: "da Data Início ao fim na revisora de produto: a fabricação" },
  { id: "revisaoAoEstoque", rotulo: "revisão → estoque", explica: "do fim da revisão à última entrada no estoque: embalar e dar entrada" },
];

export function trechosDaOp(l: Pick<LinhaDaOp, "emissao" | "inicio" | "fimReal" | "candidatasFim" | "terminada">, feriados: Feriados): Record<TrechoDaOp, Dias> {
  const fim = l.terminada ? l.fimReal : null;
  const revisao = l.candidatasFim.fimRevisao;
  return {
    emissaoAoInicio: dias(l.emissao, l.inicio, feriados),
    inicioARevisao: dias(l.inicio, revisao, feriados),
    revisaoAoEstoque: l.terminada ? dias(revisao, fim, feriados) : { corridos: null, uteis: null },
    emissaoAoFim: dias(l.emissao, fim, feriados),
  };
}

export type TrechoDoItem = "pedidoANota" | "pedidoAOp" | "estoqueANota";

export const TRECHOS_DO_ITEM: { id: TrechoDoItem; rotulo: string; explica: string }[] = [
  { id: "pedidoANota", rotulo: "pedido → nota", explica: "da implantação do pedido à primeira nota" },
  { id: "pedidoAOp", rotulo: "pedido → OP", explica: "da implantação ao início da OP do elo (a primeira, quando são várias)" },
  { id: "estoqueANota", rotulo: "estoque → nota", explica: "da primeira entrada no estoque da OP do elo à primeira nota que veio depois dela" },
];

export function trechosDoItem(l: Pick<LinhaDoCumprimento, "implantacao" | "opsDoElo" | "veredito">, feriados: Feriados): Record<TrechoDoItem, Dias> & { notaAntesDoPronto: boolean } {
  const ops = l.opsDoElo.filter(temDadoDaOp);
  const inicio = ops.map((o) => o.inicio).filter((x): x is string => !!x).sort()[0] ?? null;
  const pronto = ops.map((o) => o.pronto).filter((x): x is string => !!x).sort()[0] ?? null;
  const primeira = l.veredito.primeiraNota;
  const notaAntesDoPronto = !!pronto && !!primeira && primeira < pronto;
  return {
    pedidoANota: dias(l.implantacao, primeira, feriados),
    pedidoAOp: dias(l.implantacao, inicio, feriados),
    estoqueANota: notaAntesDoPronto ? { corridos: null, uteis: null } : dias(pronto, primeira, feriados),
    notaAntesDoPronto,
  };
}

export function leadTimeDoPedido(
  l: Pick<LinhaDoCumprimento, "implantacao" | "cancelada" | "veredito">,
  hojeISO: string
): { dias: number; aberto: boolean; ateUltima: number | null } | null {
  if (!l.implantacao || l.cancelada) return null;
  const primeira = l.veredito.primeiraNota;
  if (primeira && primeira >= l.implantacao) {
    const dias = diasCorridosEntre(l.implantacao, primeira);
    if (dias === null) return null;
    const ultima = l.veredito.ultimaNota;
    const ateUltima = ultima && ultima !== primeira ? diasCorridosEntre(l.implantacao, ultima) : null;
    return { dias, aberto: false, ateUltima };
  }
  if (primeira) return null;
  const dias = diasCorridosEntre(l.implantacao, hojeISO);
  return dias === null ? null : { dias, aberto: true, ateUltima: null };
}

export interface Estatistica {
  n: number;
  mediana: number | null;
  p10: number | null;
  p90: number | null;
  media: number | null;
}

export function estatisticaDe(xs: readonly number[]): Estatistica {
  if (!xs.length) return { n: 0, mediana: null, p10: null, p90: null, media: null };
  return { n: xs.length, mediana: mediana(xs), p10: percentil(xs, 10), p90: percentil(xs, 90), media: xs.reduce((a, b) => a + b, 0) / xs.length };
}

export const FAIXAS_DE_DIAS: { rotulo: string; ate: number }[] = [
  { rotulo: "0", ate: 0 },
  { rotulo: "1", ate: 1 },
  { rotulo: "2", ate: 2 },
  { rotulo: "3", ate: 3 },
  { rotulo: "4-5", ate: 5 },
  { rotulo: "6-7", ate: 7 },
  { rotulo: "8-10", ate: 10 },
  { rotulo: "11-15", ate: 15 },
  { rotulo: "16-20", ate: 20 },
  { rotulo: "21-30", ate: 30 },
  { rotulo: "mais de 30", ate: Number.POSITIVE_INFINITY },
];

export function histograma(xs: readonly number[]): { faixas: { rotulo: string; n: number }[]; negativos: number } {
  const faixas = FAIXAS_DE_DIAS.map((f) => ({ rotulo: f.rotulo, n: 0 }));
  let negativos = 0;
  for (const x of xs) {
    if (x < 0) {
      negativos++;
      continue;
    }
    const i = FAIXAS_DE_DIAS.findIndex((f) => x <= f.ate);
    faixas[i >= 0 ? i : faixas.length - 1].n++;
  }
  return { faixas, negativos };
}

import type { EntregaPendente, OpQueCobre } from "@/lib/comercial/entregasPendentes";
import { somarDiasUteis, type Feriados } from "@/lib/datas/diasUteis";

export const DIAS_A_FRENTE = 2;

export type DiaDaEntrega = "atrasada" | "hoje" | "d1" | "d2" | "cliente_antes";
type DiaDaJanela = Exclude<DiaDaEntrega, "atrasada" | "cliente_antes">;

export interface EtapaDoPlano {
  maquina: string;
  inicio: Date | null;
  fim: Date | null;
}

export interface RoteiroDaOp {
  operacoes: readonly EtapaDoPlano[];
  fimRoteiro: Date | null;
  fimComRevisao: Date | null;
  maquinaCritica: string | null;

  entrega: Date | null;
}

export type OndeEsta =
  | { tipo: "em_maquina"; maquina: string; ate: string | null }
  | { tipo: "proxima"; maquina: string; quando: string | null }
  | { tipo: "revisao"; ate: string | null }
  | { tipo: "plano_ja_terminou"; quando: string | null }
  | { tipo: "fora_do_plano" };

export interface OpDaEntrega {
  op: string;

  pecas: number;

  saldoDaOp: number | null;

  prometidaPelaProducao: string | null;

  prometidaDepoisDoFaturamento: boolean;
  origem: OpQueCobre["origem"];

  prontaEm: string | null;
  fonte: OpQueCobre["fonte"];
  onde: OndeEsta;

  etapas: { maquina: string; inicio: string | null; fim: string | null }[];

  gargalo: string | null;

  atrasaCompromisso: boolean;

  depoisDoFaturamento: boolean;
}

export type TipoDaAcao =
  | "faturar"
  | "abrir_op"
  | "falta_pouco"
  | "sequenciar"
  | "conferir"
  | "vai_atrasar"
  | "depois_do_cliente"
  | "apertado"
  | "no_prazo";

export interface AcaoDaEntrega {
  tipo: TipoDaAcao;
  texto: string;
  tom: "bom" | "neutro" | "atencao" | "ruim";
}

export interface EntregaProxima {
  chave: string;
  dia: DiaDaEntrega;
  cliente: string;
  pedido: string;
  sequencia: number;
  item: string;
  descricao: string;

  compromisso: string;

  origemDoCompromisso: "producao" | "faturamento";

  faturamento: string;
  pendente: number;
  emEstoque: number;
  emProducao: number;
  descoberto: number;

  minimoAceito: number;
  ops: OpDaEntrega[];

  prontoEm: string | null;
  acao: AcaoDaEntrega;

  diasDeAtraso: number;

  prioridade: number;
}

export interface ResumoDoDia {
  dia: DiaDaEntrega;

  data: string | null;
  itens: number;
  pedidos: number;
  pecas: number;
  prontos: number;
  vaoAtrasar: number;

  depoisDoCliente: number;

  conferir: number;
  semCobertura: number;
}

export interface EntregasProximas {
  dias: Record<DiaDaJanela, string>;
  entregas: EntregaProxima[];
  resumo: ResumoDoDia[];

  semData: number;

  noEstoque: { itens: number; pecas: number };

  revendaSemOp: { itens: number; pecas: number };

  retiradas: EntregaRetirada[];
}

export interface RetiradaGravada {
  pendente: number;
  motivo: string;
  por: string | null;
  em: string;
}

export interface EntregaRetirada extends RetiradaGravada {
  chave: string;
  cliente: string;
  pedido: string;
  sequencia: number;
  item: string;
  descricao: string;
  faturamento: string | null;
}

export const ehRevenda = (item: string) => item.trim().startsWith("711");

export const continuaRetirada = (r: RetiradaGravada, pendente: number) => Math.abs(r.pendente - pendente) <= 0.5;

export const DIAS_DE_PEDIDO_PARADO = 30;

const p2 = (n: number) => String(n).padStart(2, "0");

export const dataHora = (d: Date | null): string | null =>
  d ? `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}` : null;

export function diasDaTela(hoje: string, feriados?: Feriados): Record<DiaDaJanela, string> {
  return {
    hoje,
    d1: somarDiasUteis(hoje, 1, feriados) ?? hoje,
    d2: somarDiasUteis(hoje, DIAS_A_FRENTE, feriados) ?? hoje,
  };
}

export function diaDaEntrega(data: string, dias: Record<DiaDaJanela, string>): Exclude<DiaDaEntrega, "cliente_antes"> | null {
  if (data < dias.hoje) return "atrasada";
  if (data === dias.hoje) return "hoje";
  if (data <= dias.d1) return "d1";
  if (data <= dias.d2) return "d2";
  return null;
}

export function ondeEsta(rot: RoteiroDaOp | null, agora: Date): OndeEsta {
  if (!rot) return { tipo: "fora_do_plano" };
  for (const o of rot.operacoes) {
    if (!o.fim || o.fim.getTime() <= agora.getTime()) continue;
    if (o.inicio && o.inicio.getTime() <= agora.getTime()) return { tipo: "em_maquina", maquina: o.maquina, ate: dataHora(o.fim) };
    return { tipo: "proxima", maquina: o.maquina, quando: dataHora(o.inicio) };
  }
  if (rot.fimComRevisao && rot.fimComRevisao.getTime() > agora.getTime()) return { tipo: "revisao", ate: dataHora(rot.fimComRevisao) };
  return { tipo: "plano_ja_terminou", quando: dataHora(rot.fimComRevisao ?? rot.fimRoteiro) };
}

const diaDe = (quando: string | null) => (quando ? quando.slice(0, 10) : null);
const brDia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const brQuando = (q: string) => (q.length > 10 ? `${brDia(q)} ${q.slice(11, 16)}` : brDia(q));
const m = (n: number) => `${Math.round(n).toLocaleString("pt-BR")} pç`;

export function acaoDaEntrega(
  e: Pick<EntregaProxima, "compromisso" | "faturamento" | "pendente" | "emEstoque" | "emProducao" | "descoberto" | "minimoAceito" | "ops" | "prontoEm" | "dia">,
  hoje: string
): { acao: AcaoDaEntrega; prioridade: number } {
  const promessaTarde = e.ops.filter((o) => o.prometidaDepoisDoFaturamento);
  const extra =
    (e.emEstoque > 0 && e.emEstoque < e.pendente ? ` Separe já os ${m(e.emEstoque)} do estoque.` : "") +
    (promessaTarde.length
      ? ` A produção prometeu ${promessaTarde.map((o) => `a ${o.op} para ${brDia(o.prometidaPelaProducao as string)}`).join(", ")}, depois do faturamento que o cliente espera (${brDia(e.faturamento)}): ver se a programação antecipa.`
      : "");

  if (e.descoberto > 0 && e.emEstoque + e.emProducao >= e.minimoAceito - 0.5) {
    return {
      acao: { tipo: "falta_pouco", texto: `Faltam ${m(e.descoberto)} sem OP nem estoque, mas o cliente aceita a partir de ${m(e.minimoAceito)}: faturar o que tem.${extra}`, tom: "atencao" },
      prioridade: 7,
    };
  }
  if (e.descoberto > 0) {
    return { acao: { tipo: "abrir_op", texto: `Faltam ${m(e.descoberto)} sem OP nem estoque (o cliente aceita a partir de ${m(e.minimoAceito)}): abrir OP ou combinar com o comercial.${extra}`, tom: "ruim" }, prioridade: 1 };
  }
  if (e.emEstoque >= e.pendente) {
    return {
      acao: { tipo: "faturar", texto: e.faturamento < hoje ? "Está no estoque e o faturamento já passou: separar e faturar hoje." : "Está no estoque: separar e faturar.", tom: "bom" },
      prioridade: e.faturamento < hoje ? 4 : 10,
    };
  }
  const semPrevisao = e.ops.filter((o) => !o.prontaEm);
  if (semPrevisao.length) {
    return {
      acao: { tipo: "sequenciar", texto: `OP ${semPrevisao.map((o) => o.op).join(", ")} sem previsão: não está na programação nem tem término no ERP. Sequenciar.${extra}`, tom: "ruim" },
      prioridade: 2,
    };
  }
  const vencidas = e.ops.filter((o) => !!o.prontaEm && o.prontaEm.slice(0, 10) < hoje && (o.onde.tipo === "fora_do_plano" || o.onde.tipo === "plano_ja_terminou"));
  if (vencidas.length) {
    const quais = vencidas.map((o) => `${o.op} (pronta em ${brDia(o.prontaEm as string)}${o.saldoDaOp !== null ? `, saldo ${m(o.saldoDaOp)}` : ""})`).join(", ");
    const um = vencidas.length === 1;
    return {
      acao: {
        tipo: "conferir",
        texto: `${um ? "A OP" : "As OPs"} ${quais} já ${um ? "devia estar pronta e segue aberta" : "deviam estar prontas e seguem abertas"} no ERP, fora da programação: conferir se falta apontar ou dar entrada no estoque, ou se precisa voltar para a fila.${extra}`,
        tom: "atencao",
      },
      prioridade: 3,
    };
  }
  const pronto = diaDe(e.prontoEm);
  const onde = (lista: OpDaEntrega[]) => lista.map((o) => (o.onde.tipo === "proxima" ? `${o.op} (próxima: ${o.onde.maquina})` : o.gargalo ? `${o.op} (gargalo: ${o.gargalo})` : o.op)).join(", ");
  if (pronto && pronto > e.compromisso) {
    return {
      acao: { tipo: "vai_atrasar", texto: `Fica pronto ${brQuando(e.prontoEm as string)}, depois do compromisso da produção (${brDia(e.compromisso)}). Antecipar ${onde(e.ops.filter((o) => o.atrasaCompromisso))} ou avisar o comercial.${extra}`, tom: "ruim" },
      prioridade: 2,
    };
  }
  if (pronto && pronto > e.faturamento) {
    return {
      acao: {
        tipo: "depois_do_cliente",
        texto: `Fica pronto ${brQuando(e.prontoEm as string)}: dentro do compromisso da produção (${brDia(e.compromisso)}), mas depois do faturamento que o cliente espera (${brDia(e.faturamento)}). Antecipar ${onde(e.ops.filter((o) => o.depoisDoFaturamento))} se a programação permitir.${extra}`,
        tom: "atencao",
      },
      prioridade: 5,
    };
  }
  if (pronto && pronto === e.compromisso) {
    return { acao: { tipo: "apertado", texto: `Fica pronto no próprio dia do compromisso (${brQuando(e.prontoEm as string)}): acompanhar e não deixar a fila mudar.${extra}`, tom: "atencao" }, prioridade: 6 };
  }
  return { acao: { tipo: "no_prazo", texto: `No prazo: pronto ${e.prontoEm ? brQuando(e.prontoEm) : ""}.${extra}`, tom: "neutro" }, prioridade: 8 };
}

export function montarEntregasProximas(
  pendentes: readonly EntregaPendente[],
  roteiroDe: (op: string) => RoteiroDaOp | null,
  infoDe: (op: string) => { saldo: number | null; termino: string | null },
  minimoDe: (cliente: string, pendente: number) => number,
  hoje: string,
  agora: Date,
  feriados?: Feriados,

  retiradasGravadas: ReadonlyMap<string, RetiradaGravada> = new Map()
): EntregasProximas {
  const dias = diasDaTela(hoje, feriados);
  let semData = 0;
  const noEstoque = { itens: 0, pecas: 0 };
  const revendaSemOp = { itens: 0, pecas: 0 };
  const retiradas: EntregaRetirada[] = [];
  const entregas: EntregaProxima[] = [];
  for (const p of pendentes) {
    const tirada = retiradasGravadas.get(p.chave);
    if (tirada && continuaRetirada(tirada, p.pendente)) {
      retiradas.push({ ...tirada, chave: p.chave, cliente: p.cliente, pedido: p.pedido, sequencia: p.sequencia, item: p.item, descricao: p.descricao, faturamento: p.entrega });
      continue;
    }
    if (ehRevenda(p.item) && p.ops.length === 0) {
      revendaSemOp.itens++;
      revendaSemOp.pecas += p.pendente;
      continue;
    }
    if (!p.entrega) {
      semData++;
      continue;
    }

    if (p.emEstoque >= p.pendente - 0.5 && p.descoberto <= 0.5) {
      if (diaDaEntrega(p.entrega, dias)) {
        noEstoque.itens++;
        noEstoque.pecas += p.pendente;
      }
      continue;
    }
    const faturamento = p.entrega;
    const ops: OpDaEntrega[] = p.ops.map((o) => {
      const rot = roteiroDe(o.op);
      const prontaEm = (o.fonte === "plano" ? dataHora(rot?.fimComRevisao ?? null) : null) ?? o.fim;
      const info = infoDe(o.op);
      const prometida = (rot?.entrega ? dataHora(rot.entrega)?.slice(0, 10) : null) ?? info.termino?.slice(0, 10) ?? null;
      const pronta = prontaEm?.slice(0, 10) ?? null;
      return {
        op: o.op,
        pecas: o.pecas,
        saldoDaOp: info.saldo,
        prometidaPelaProducao: prometida,
        prometidaDepoisDoFaturamento: !!prometida && prometida > faturamento,
        origem: o.origem,
        prontaEm,
        fonte: o.fonte,
        onde: ondeEsta(o.fonte === "plano" ? rot : null, agora),
        etapas: (o.fonte === "plano" && rot ? rot.operacoes : [])
          .filter((x) => !x.fim || x.fim.getTime() > agora.getTime())
          .map((x) => ({ maquina: x.maquina, inicio: dataHora(x.inicio), fim: dataHora(x.fim) })),
        gargalo: o.fonte === "plano" ? (rot?.maquinaCritica ?? null) : null,
        atrasaCompromisso: !!pronta && pronta > (prometida ?? faturamento),
        depoisDoFaturamento: !!pronta && pronta > faturamento,
      };
    });
    const prometidas = ops.map((o) => o.prometidaPelaProducao).filter((x): x is string => !!x);
    const compromisso = prometidas.length ? prometidas.reduce((u, x) => (x > u ? x : u)) : faturamento;
    const origemDoCompromisso: EntregaProxima["origemDoCompromisso"] = prometidas.length ? "producao" : "faturamento";
    const diaDoCompromisso = diaDaEntrega(compromisso, dias);
    const dia: DiaDaEntrega | null = diaDoCompromisso ?? (diaDaEntrega(faturamento, dias) ? "cliente_antes" : null);
    if (!dia) continue;
    const prontoEm = ops.length === 0 || ops.some((o) => !o.prontaEm) ? null : ops.reduce((u, o) => ((o.prontaEm as string) > u ? (o.prontaEm as string) : u), "");
    const minimoAceito = minimoDe(p.cliente, p.pendente);
    const base = { compromisso, faturamento, pendente: p.pendente, emEstoque: p.emEstoque, emProducao: p.emProducao, descoberto: p.descoberto, minimoAceito, ops, prontoEm, dia };
    const calculada = acaoDaEntrega(base, hoje);

    const { acao, prioridade } = ehRevenda(p.item)
      ? {
          acao: { tipo: "conferir" as const, texto: `O item ${p.item} é revenda (711), pronto de estoque, e está com OP vinculada (${p.ops.map((o) => o.op).join(", ")}): conferir o vínculo ou a OP no ERP.`, tom: "ruim" as const },
          prioridade: 3,
        }
      : calculada;
    const diasDeAtraso = Math.max(0, Math.round((new Date(`${hoje}T12:00:00Z`).getTime() - new Date(`${faturamento}T12:00:00Z`).getTime()) / 86_400_000));
    entregas.push({
      chave: p.chave,
      dia,
      cliente: p.cliente,
      pedido: p.pedido,
      sequencia: p.sequencia,
      item: p.item,
      descricao: p.descricao,
      compromisso,
      origemDoCompromisso,
      faturamento,
      pendente: p.pendente,
      emEstoque: p.emEstoque,
      emProducao: p.emProducao,
      descoberto: p.descoberto,
      minimoAceito,
      ops,
      prontoEm,
      acao,
      diasDeAtraso,
      prioridade,
    });
  }
  const ORDEM_DO_DIA: Record<DiaDaEntrega, number> = { atrasada: 0, hoje: 1, d1: 2, d2: 3, cliente_antes: 4 };
  entregas.sort(
    (a, b) =>
      ORDEM_DO_DIA[a.dia] - ORDEM_DO_DIA[b.dia] ||
      a.prioridade - b.prioridade ||
      a.compromisso.localeCompare(b.compromisso) ||
      a.faturamento.localeCompare(b.faturamento) ||
      (a.prontoEm ?? "").localeCompare(b.prontoEm ?? "") ||
      a.cliente.localeCompare(b.cliente) ||
      a.pedido.localeCompare(b.pedido)
  );
  const resumo: ResumoDoDia[] = (["atrasada", "hoje", "d1", "d2", "cliente_antes"] as const).map((d) => {
    const doDia = entregas.filter((e) => e.dia === d);
    return {
      dia: d,
      data: d === "atrasada" || d === "cliente_antes" ? null : dias[d],
      itens: doDia.length,
      pedidos: new Set(doDia.map((e) => e.pedido)).size,
      pecas: doDia.reduce((s, e) => s + e.pendente, 0),
      prontos: doDia.filter((e) => e.acao.tipo === "faturar").length,
      vaoAtrasar: doDia.filter((e) => e.acao.tipo === "vai_atrasar" || e.acao.tipo === "sequenciar").length,
      depoisDoCliente: doDia.filter((e) => e.acao.tipo === "depois_do_cliente").length,
      conferir: doDia.filter((e) => e.acao.tipo === "conferir").length,
      semCobertura: doDia.filter((e) => e.acao.tipo === "abrir_op").length,
    };
  });
  return {
    dias,
    entregas,
    resumo,
    semData,
    noEstoque: { itens: noEstoque.itens, pecas: Math.round(noEstoque.pecas) },
    revendaSemOp: { itens: revendaSemOp.itens, pecas: Math.round(revendaSemOp.pecas) },
    retiradas: retiradas.sort((a, b) => b.em.localeCompare(a.em)),
  };
}

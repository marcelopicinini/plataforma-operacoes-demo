import { erpSql } from "@/lib/erp/simulado/sql";
import { ANALISTAS_DE_VENDA_DIRETA } from "./producao";
import { DEPOSITOS_VENDAVEIS } from "./estoque";
import { itemUsaDistribuidora } from "./producao";

export function estoqueQueConta(item: string, e: Pick<EstoqueDoItem, "fab" | "dst" | "pro" | "separado">): number {
  return e.fab + e.pro + (e.separado ?? 0) + (itemUsaDistribuidora(item) ? e.dst : 0);
}

export const SITUACOES_EM_ABERTO = ["ABERTO", "PARCIAL"] as const;

export const SITUACOES_JA_ENTREGUE = ["TOTAL", "PARCIAL"] as const;

export function filtroDePrefixoDeItem(coluna: string, prefixos: readonly string[]): string {
  if (!prefixos.length) {
    throw new Error("filtro de item sem prefixo: quem chama tem de declarar o recorte");
  }
  const p = prefixos.map((x) => `'${x}'`);
  return p.length === 1
    ? `left(${coluna}, 3) = ${p[0]}`
    : `left(${coluna}, 3) in (${p.join(", ")})`;
}

export function filtroDeCarteira(o: {
  prefixos: readonly string[];
  alias?: string;
  situacoes?: readonly string[];
  recuo?: string;
}): string {
  const c = o.alias ? `${o.alias}.` : "";
  const situacoes = (o.situacoes ?? SITUACOES_EM_ABERTO).map((s) => `'${s}'`).join(", ");
  const r = o.recuo ?? "      ";
  return [
    `${c}[Situação Item Pedido] in (${situacoes})`,
    `${r}and ${filtroDePrefixoDeItem(`${c}[Cód Item]`, o.prefixos)}`,
    `${r}and ${c}[Data Cancelamento Sequência] is null`,
  ].join("\n");
}

export const FORA_DA_SEPARACAO = ["DOC", "EXP", "REV"] as const;

export const DEPOSITOS_JA_SEPARADOS = ["DOC", "EXP"] as const;

export const DEPOSITOS_DE_SEPARACAO = DEPOSITOS_VENDAVEIS.filter(
  (d) => !(FORA_DA_SEPARACAO as readonly string[]).includes(d)
);

export function sqlPedidosAbertos(): string {
  return erpSql("sqlPedidosAbertos", {  });
}

export function sqlEstoqueVendavel(): string {
  return erpSql("sqlEstoqueVendavel", {  });
}

export function sqlOpsAbertasPorItem(diasDeOpViva: number): string {
  return erpSql("sqlOpsAbertasPorItem", { diasDeOpViva });
}

export interface OpAbertaDoItem {
  item: string;
  op: string;
  saldo: number;

  termino: string | null;
}

export interface PedidoAberto {
  cliente: string;
  pedido: string;
  sequencia: number;
  item: string;
  referencia: string;

  descricao: string | null;
  pedida: number;
  atendida: number;
  saldo: number;
  alocada: number;
  situacao: string;

  entrada: string | null;

  entrega: string | null;
  precoUnitario: number;
  valorTotal: number;
  usuario: string;
  ordemCompra: string;
  unidade: string;

  representante?: string | null;

  obsPedido?: string | null;

  itemCliente?: string | null;

  ultimaNota?: string | null;
  ultimaNotaEm?: string | null;

  canalVenda?: string | null;

  codCliente?: string | null;

  dataOriginal?: string | null;
}

export interface EstoqueDoItem {
  item: string;
  fab: number;
  dst: number;
  pro: number;

  separado?: number;
}

export type Canal = "venda_direta" | "distribuidora";

export function canalDe(usuario: string): Canal {
  return (ANALISTAS_DE_VENDA_DIRETA as readonly string[]).includes(usuario.trim())
    ? "venda_direta"
    : "distribuidora";
}

export function canalDoPedido(p: Pick<PedidoAberto, "usuario" | "canalVenda">): Canal {
  const c = (p.canalVenda ?? "").trim();
  if (c === "500") return "venda_direta";
  if (c) return "distribuidora";
  return canalDe(p.usuario);
}

export type StatusDoItem = "separar" | "parcial" | "em_producao" | "sem_cobertura";

export interface ItemClassificado extends PedidoAberto {
  canal: Canal;

  pendente: number;
  estoque: EstoqueDoItem;
  estoqueTotal: number;

  reservado: number;

  jaVendido: number;

  estoqueLivre: number;
  programado: number;

  ops: OpAbertaDoItem[];
  status: StatusDoItem;
}

export function pendenteDe(p: Pick<PedidoAberto, "saldo" | "pedida" | "atendida">): number {
  if (Number.isFinite(p.saldo) && p.saldo > 0) return p.saldo;
  return Math.max(0, (p.pedida ?? 0) - (p.atendida ?? 0));
}

export function classificarItem(
  p: PedidoAberto,
  estoque: EstoqueDoItem | undefined,
  programado: number,
  reservado?: number,
  jaVendido?: number,
  ops: OpAbertaDoItem[] = []
): ItemClassificado {
  const e = estoque ?? { item: p.item, fab: 0, dst: 0, pro: 0 };
  const total = estoqueQueConta(p.item, e);
  const pendente = pendenteDe(p);

  const meu = reservado ?? Math.min(total, pendente);
  const vendido = jaVendido ?? meu;

  let status: StatusDoItem;
  if (meu >= pendente && pendente > 0) status = "separar";
  else if (meu > 0) status = "parcial";
  else if (programado > 0) status = "em_producao";
  else status = "sem_cobertura";

  return {
    ...p,
    canal: canalDoPedido(p),
    pendente,
    estoque: e,
    estoqueTotal: total,
    reservado: meu,
    jaVendido: vendido,
    estoqueLivre: Math.max(0, total - vendido),
    programado,

    ops: [...ops].sort((a, b) => (a.termino ?? "9999").localeCompare(b.termino ?? "9999")),
    status,
  };
}

export function ordemDeReserva(a: PedidoAberto, b: PedidoAberto): number {
  const da = a.entrada ?? "9999-99-99";
  const db = b.entrada ?? "9999-99-99";
  if (da !== db) return da.localeCompare(db);
  if (a.pedido !== b.pedido) return a.pedido.localeCompare(b.pedido);
  return a.sequencia - b.sequencia;
}

export function classificarTudo(
  pedidos: PedidoAberto[],
  estoques: EstoqueDoItem[],
  opsAbertas: OpAbertaDoItem[]
): ItemClassificado[] {
  const porItem = new Map(estoques.map((e) => [e.item, e]));

  const opsPorItem = new Map<string, OpAbertaDoItem[]>();
  for (const o of opsAbertas) opsPorItem.set(o.item, [...(opsPorItem.get(o.item) ?? []), o]);
  const progPorItem = new Map(
    [...opsPorItem.entries()].map(([item, l]) => [item, l.reduce((s, x) => s + x.saldo, 0)])
  );

  const grupos = new Map<string, PedidoAberto[]>();
  for (const p of pedidos) grupos.set(p.item, [...(grupos.get(p.item) ?? []), p]);

  const resultado: ItemClassificado[] = [];
  for (const [item, doItem] of grupos) {
    const e = porItem.get(item);
    const total = e ? estoqueQueConta(item, e) : 0;
    const fila = [...doItem].sort(ordemDeReserva);

    let livre = total;
    const reservas = new Map<PedidoAberto, number>();
    for (const p of fila) {
      const quinhao = Math.max(0, Math.min(livre, pendenteDe(p)));
      reservas.set(p, quinhao);
      livre -= quinhao;
    }
    const jaVendido = total - livre;

    for (const p of doItem) {
      resultado.push(
        classificarItem(
          p,
          e,
          progPorItem.get(item) ?? 0,
          reservas.get(p) ?? 0,
          jaVendido,
          opsPorItem.get(item) ?? []
        )
      );
    }
  }
  return resultado;
}

export function itensDisputados(lista: ItemClassificado[]): Set<string> {
  const vistos = new Map<string, number>();
  for (const l of lista) vistos.set(l.item, (vistos.get(l.item) ?? 0) + 1);
  return new Set([...vistos.entries()].filter(([, n]) => n > 1).map(([k]) => k));
}

export interface LoteVendavel {
  item: string;
  dep: string;

  local: string;
  lote: string;
  qtd: number;

  fabricacao?: string | null;

  descricao?: string | null;
}

export function sqlLotesVendaveis(): string {
  return erpSql("sqlLotesVendaveis", {  });
}


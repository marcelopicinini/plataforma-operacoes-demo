export type FonteDoElo = "pedido_op" | "expedicao" | "automatico";

export interface EloDoItem {
  op: string;
  fonte: FonteDoElo;

  pecas: number | null;

  forca: string | null;
}

export interface LinhaPedidoOp { pedido: unknown; sequencia: unknown; item: unknown; op: unknown; pecas?: unknown }
export interface LinhaExpedicaoVinculo { entrega: unknown; cliente: unknown; item: unknown; op: unknown }
export interface LinhaDoRastrear { pedido?: unknown; cliente?: unknown; item?: unknown; entrega?: unknown; op?: unknown; vinculo?: unknown }

export interface ElosLidos {
  porPedido: ReadonlyMap<string, { op: string; pecas: number | null }[]>;
  porEntrega: ReadonlyMap<string, string[]>;
  automaticos: ReadonlyMap<string, { op: string; forca: string }>;
}

export const FORCAS_ACEITAS = ["confirmada", "automatica", "alta"] as const;

const t = (v: unknown) => String(v ?? "").trim();
const T = (v: unknown) => t(v).toUpperCase();
const soDigitos = (v: unknown) => t(v).replace(/\D/g, "");
const dia = (v: unknown) => (/^\d{4}-\d{2}-\d{2}/.test(t(v)) ? t(v).slice(0, 10) : "");

const seqDe = (v: unknown) => {
  const n = Number(t(v));
  return Number.isFinite(n) ? String(n) : t(v);
};

export const chavePedido = (pedido: unknown, sequencia: unknown, item: unknown) => `${t(pedido)}|${seqDe(sequencia)}|${T(item)}`;
export const chaveEntrega = (entrega: unknown, cliente: unknown, item: unknown) => `${dia(entrega)}|${T(cliente)}|${T(item)}`;
export const chaveAutomatica = (cliente: unknown, pedido: unknown, item: unknown, entrega: unknown) =>
  `${T(cliente)}|${t(pedido)}|${T(item)}|${dia(entrega)}`;

export function montarElos(
  pedidoOp: readonly LinhaPedidoOp[],
  expedicao: readonly LinhaExpedicaoVinculo[],
  rastrear: readonly LinhaDoRastrear[]
): ElosLidos {
  const porPedido = new Map<string, { op: string; pecas: number | null }[]>();
  for (const l of pedidoOp) {
    const op = soDigitos(l.op);
    if (!op) continue;
    const k = chavePedido(l.pedido, l.sequencia, l.item);
    const m = Number(l.pecas);
    const lista = porPedido.get(k) ?? [];
    if (!lista.some((x) => x.op === op)) lista.push({ op, pecas: Number.isFinite(m) && m > 0 ? m : null });
    porPedido.set(k, lista);
  }
  const porEntrega = new Map<string, string[]>();
  for (const l of expedicao) {
    const op = soDigitos(l.op);
    if (!op) continue;
    const k = chaveEntrega(l.entrega, l.cliente, l.item);
    const lista = porEntrega.get(k) ?? [];
    if (!lista.includes(op)) lista.push(op);
    porEntrega.set(k, lista);
  }
  const automaticos = new Map<string, { op: string; forca: string }>();
  for (const l of rastrear) {
    const op = soDigitos(l.op);
    const forca = t(l.vinculo);
    if (!op || !(FORCAS_ACEITAS as readonly string[]).includes(forca)) continue;
    automaticos.set(chaveAutomatica(l.cliente, l.pedido, l.item, l.entrega), { op, forca });
  }
  return { porPedido, porEntrega, automaticos };
}

export function elosDoItem(
  elos: ElosLidos,
  item: { cliente: string; pedido: string; sequencia: string; item: string; entrega: string | null }
): EloDoItem[] {
  const confirmados = elos.porPedido.get(chavePedido(item.pedido, item.sequencia, item.item));
  if (confirmados?.length) return confirmados.map((c) => ({ op: c.op, fonte: "pedido_op", pecas: c.pecas, forca: null }));
  if (item.entrega) {
    const daExpedicao = elos.porEntrega.get(chaveEntrega(item.entrega, item.cliente, item.item));
    if (daExpedicao?.length) return daExpedicao.map((op) => ({ op, fonte: "expedicao", pecas: null, forca: null }));
    const auto = elos.automaticos.get(chaveAutomatica(item.cliente, item.pedido, item.item, item.entrega));
    if (auto) return [{ op: auto.op, fonte: "automatico", pecas: null, forca: auto.forca }];
  }
  return [];
}

export const SEM_ELOS: ElosLidos = { porPedido: new Map(), porEntrega: new Map(), automaticos: new Map() };

import { pendenteDe, type PedidoAberto } from "@/lib/dw/comercial";
import { cadastroParaCliente, minimoAceito, reguaDeEntregaDe, type LinhaDeCliente } from "./tolerancia";

export interface ResiduoFaturado {
  cliente: string;
  pedido: string;
  sequencia: number;
  item: string;
  descricao: string | null;
  pedida: number;
  atendida: number;

  residuo: number;
  ultimaNota: string | null;
  ultimaNotaEm: string | null;

  canalVenda?: string | null;
}

export function ehResiduoFaturado(p: Pick<PedidoAberto, "pedida" | "atendida" | "saldo" | "ultimaNota">, minimo: number): boolean {
  if (!p.ultimaNota || !((p.atendida ?? 0) > 0)) return false;
  if (pendenteDe(p as PedidoAberto) <= 0) return false;
  return p.atendida + 1e-6 >= minimo;
}

export function separarResiduos<P extends PedidoAberto>(
  pedidos: readonly P[],
  clientes: readonly LinhaDeCliente[]
): { abertos: P[]; residuos: ResiduoFaturado[] } {
  const comNome = clientes.filter((c): c is LinhaDeCliente & { cliente: string } => !!c.cliente);
  const abertos: P[] = [];
  const residuos: ResiduoFaturado[] = [];
  for (const p of pedidos) {
    const minimo = minimoAceito(p.pedida, reguaDeEntregaDe(cadastroParaCliente(comNome, p.cliente)));
    if (!ehResiduoFaturado(p, minimo)) {
      abertos.push(p);
      continue;
    }
    residuos.push({
      cliente: String(p.cliente ?? "").trim(),
      pedido: String(p.pedido ?? "").trim(),
      sequencia: Number(p.sequencia),
      item: String(p.item ?? "").trim(),
      descricao: p.descricao ?? null,
      pedida: p.pedida,
      atendida: p.atendida,
      residuo: pendenteDe(p),
      ultimaNota: p.ultimaNota ?? null,
      ultimaNotaEm: p.ultimaNotaEm ?? null,
      canalVenda: p.canalVenda ? String(p.canalVenda).trim() : null,
    });
  }
  residuos.sort((a, b) => (b.ultimaNotaEm ?? "").localeCompare(a.ultimaNotaEm ?? "") || a.cliente.localeCompare(b.cliente));
  return { abertos, residuos };
}

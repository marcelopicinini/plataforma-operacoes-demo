import type { SupabaseClient } from "@supabase/supabase-js";
import { chaveOp } from "@/lib/dw/producao";
import { lerEntregasDoErp } from "./entregasDoErp";
import { lerVinculos } from "./vinculos";
import { montarEntregasPendentes, type EntregaPendente } from "./entregasPendentes";

export async function entregasPendentesNoServidor(
  servico: SupabaseClient,
  empresaId: string,

  previsoes: Readonly<Record<string, string>>,
  agora: Date
): Promise<EntregaPendente[] | null> {
  const doCache = await lerEntregasDoErp(servico, empresaId);
  if (!doCache.dado.ok) return null;
  const vinculos = await lerVinculos(servico, empresaId);
  const p = (n: number) => String(n).padStart(2, "0");
  const hoje = `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
  return montarEntregasPendentes(doCache.dado.itens, (op) => previsoes[chaveOp(op)] ?? null, hoje, vinculos.porPedido);
}

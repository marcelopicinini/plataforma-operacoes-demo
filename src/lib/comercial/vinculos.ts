import type { SupabaseClient } from "@supabase/supabase-js";
import { chaveOp } from "@/lib/dw/producao";

export interface Vinculo {
  id: string;
  pedido: string;
  sequencia: number;
  item: string;

  op: string;
  pecas: number;
  observacao: string | null;
  criado_em: string;
}

export const chaveDoPedido = (p: { pedido: string; sequencia: number }) => `${p.pedido}|${p.sequencia}`;

export interface VinculosLidos {
  lista: Vinculo[];

  porPedido: Map<string, Vinculo[]>;

  porOp: Map<string, Vinculo[]>;

  semTabela: boolean;
  erro: string | null;
}

export function agruparVinculos(lista: readonly Vinculo[]): Pick<VinculosLidos, "porPedido" | "porOp"> {
  const porPedido = new Map<string, Vinculo[]>();
  const porOp = new Map<string, Vinculo[]>();
  for (const v of lista) {
    const kp = chaveDoPedido(v);
    porPedido.set(kp, [...(porPedido.get(kp) ?? []), v]);
    porOp.set(v.op, [...(porOp.get(v.op) ?? []), v]);
  }
  return { porPedido, porOp };
}

export async function gravarVinculo(
  sb: SupabaseClient,
  v: { pedido: string; sequencia: number; item: string; op: string; pecas: number; criadoPor?: string | null }
): Promise<string | null> {
  const r = await sb
    .from("pedido_op")
    .insert({ pedido: v.pedido, sequencia: v.sequencia, item: v.item, op: chaveOp(v.op), pecas: v.pecas, criado_por: v.criadoPor ?? null })
    .select("id");
  if (r.error) {
    if (r.error.code === "23505") return "Esse pedido já está vinculado a essa OP.";
    if (r.error.code === "42P01" || r.error.code === "PGRST205") return "A tabela do vínculo ainda não existe: rode a migração 184.";
    return r.error.message;
  }
  if (!r.data?.length) return "O vínculo não foi gravado: o seu acesso não permite escrever aqui.";
  return null;
}

export async function lerVinculos(sb: SupabaseClient, empresaId?: string): Promise<VinculosLidos> {

  let q = sb.from("pedido_op").select("id, pedido, sequencia, item, op, pecas, observacao, criado_em");
  if (empresaId) q = q.eq("empresa_id", empresaId);
  const r = await q.order("criado_em", { ascending: true });
  const vazio = { lista: [] as Vinculo[], porPedido: new Map<string, Vinculo[]>(), porOp: new Map<string, Vinculo[]>() };
  if (r.error) {
    const semTabela = r.error.code === "42P01" || r.error.code === "PGRST205";
    return { ...vazio, semTabela, erro: semTabela ? "A tabela do vínculo pedido × OP ainda não existe: rode a migração 184." : r.error.message };
  }
  const lista: Vinculo[] = (r.data ?? []).map((v) => ({
    id: String(v.id),
    pedido: String(v.pedido),
    sequencia: Number(v.sequencia),
    item: String(v.item),
    op: chaveOp(v.op),
    pecas: Number(v.pecas) || 0,
    observacao: (v.observacao as string | null) ?? null,
    criado_em: String(v.criado_em),
  }));
  return { lista, ...agruparVinculos(lista), semTabela: false, erro: null };
}

export function sugerirPecas(faltas: number[], sobraDaOp: number | null): number[] {
  let resta = sobraDaOp;
  return faltas.map((falta) => {
    const m = resta === null ? falta : Math.max(0, Math.min(falta, resta));
    if (resta !== null) resta -= m;
    return Math.round(m);
  });
}

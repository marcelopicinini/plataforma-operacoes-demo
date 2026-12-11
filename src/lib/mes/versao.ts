import type { SupabaseClient } from "@supabase/supabase-js";

export const CHAVE_DA_VERSAO = "mes.versao";

export async function lerVersaoDoMes(servico: SupabaseClient, empresaId: string): Promise<string | null> {
  try {
    const r = await servico
      .from("cache_consulta")
      .select("dado")
      .eq("empresa_id", empresaId)
      .eq("chave", CHAVE_DA_VERSAO)
      .maybeSingle();
    if (r.error || !r.data) return null;
    const valor = (r.data as { dado: string }).dado;

    return typeof valor === "string" && valor.length > 0 ? valor : null;
  } catch {
    return null;
  }
}

export async function marcarVersaoDoMes(admin: SupabaseClient, empresaId: string): Promise<void> {
  const agora = new Date().toISOString();
  try {
    await admin
      .from("cache_consulta")
      .upsert({ empresa_id: empresaId, chave: CHAVE_DA_VERSAO, dado: agora, gravado_em: agora }, { onConflict: "empresa_id,chave" });
  } catch {

  }
}

export function chaveDoCache(versao: string | null, coleta: string | null): string | null {
  return versao ?? coleta;
}

import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function clienteDeServico(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return null;
  return createClient(url, chave, { auth: { persistSession: false } });
}

export interface ResolucaoEmpresa {
  id: string | null;
  erro: string | null;
}

export async function empresaUnica(sb: SupabaseClient): Promise<ResolucaoEmpresa> {
  const { data, error } = await sb.from("empresas").select("id").limit(2);

  if (error) {

    return {
      id: null,
      erro: `não consegui ler empresas (${error.message}). Se for permissão, rodar supabase/27-grant-empresas-service-role.sql`,
    };
  }
  if (!data || data.length === 0) return { id: null, erro: "nenhuma empresa cadastrada" };
  if (data.length > 1) {
    return { id: null, erro: "mais de uma empresa cadastrada, a rota precisa ser ajustada" };
  }
  return { id: data[0].id as string, erro: null };
}

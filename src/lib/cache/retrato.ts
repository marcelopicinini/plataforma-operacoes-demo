import type { SupabaseClient } from "@supabase/supabase-js";
import { lerRetratoDaTabela } from "./memoriaDeRetratos";

export async function lerRetrato(
  sb: SupabaseClient,
  empresaId: string,
  chave: string
): Promise<{ dado: Record<string, unknown>; gravadoEm: string } | null> {
  try {

    let linha = await lerRetratoDaTabela(sb, empresaId, chave);

    const familia = chave.replace(/v\d+$/, "");
    if (!linha && familia !== chave) {
      const r = await sb.from("cache_consulta").select("chave").eq("empresa_id", empresaId).like("chave", `${familia}v%`).not("chave", "like", "%.atualizando").order("gravado_em", { ascending: false }).limit(1).maybeSingle();
      const irma = (r.data as { chave?: string } | null)?.chave;
      if (!r.error && irma) linha = await lerRetratoDaTabela(sb, empresaId, irma);
    }
    if (!linha || linha.texto === null) return null;
    return { dado: JSON.parse(linha.texto) as Record<string, unknown>, gravadoEm: linha.gravadoEm };
  } catch {
    return null;
  }
}

export const CHAVE_DO_RETRATO_DAS_ABERTAS = "dw.ordensAbertas.120d.v2";

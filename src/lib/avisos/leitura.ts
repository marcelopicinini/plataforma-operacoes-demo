import type { SupabaseClient } from "@supabase/supabase-js";
import { mensagemErroBanco } from "../supabase/erros";

export interface DesfechoDaLeitura {
  deuCerto: boolean;

  frase: string | null;
}

export async function marcarAvisosLidos(
  sb: SupabaseClient,
  ids: readonly string[],
  usuarioId: string | null | undefined
): Promise<DesfechoDaLeitura> {
  if (!ids.length) return { deuCerto: true, frase: null };
  if (!usuarioId) {
    return {
      deuCerto: false,
      frase: "Sua sessão expirou. Entre de novo para marcar como lido.",
    };
  }
  const { error } = await sb.from("aviso_leitura").upsert(
    ids.map((id) => ({ aviso_id: id, usuario_id: usuarioId })),
    { onConflict: "aviso_id,usuario_id", ignoreDuplicates: true }
  );
  if (error) {
    return { deuCerto: false, frase: mensagemErroBanco(error, "Não consegui marcar como lido") };
  }
  return { deuCerto: true, frase: null };
}

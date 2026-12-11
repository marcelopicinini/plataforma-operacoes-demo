import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { endpointDePushPermitido } from "./endpoint";

export type TemaDoAviso = "manutencao.chamado_novo";

export interface AvisoNoCelular {
  titulo: string;
  texto: string;

  url: string;

  tag?: string;
}

export function pushConfigurado(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_CHAVE_PUBLICA && process.env.VAPID_CHAVE_PRIVADA && process.env.VAPID_CONTATO);
}

export async function avisarNoCelular(
  servico: SupabaseClient,
  empresaId: string,
  tema: TemaDoAviso,
  aviso: AvisoNoCelular
): Promise<{ enviados: number; apagados: number; erro: string | null }> {
  if (!pushConfigurado()) return { enviados: 0, apagados: 0, erro: "notificações sem chaves neste ambiente" };
  webpush.setVapidDetails(process.env.VAPID_CONTATO!, process.env.NEXT_PUBLIC_VAPID_CHAVE_PUBLICA!, process.env.VAPID_CHAVE_PRIVADA!);

  const r = await servico.from("push_inscricao").select("id, endpoint, p256dh, auth, falhas").eq("empresa_id", empresaId).eq("tema", tema);
  if (r.error) return { enviados: 0, apagados: 0, erro: r.error.message };

  const corpo = JSON.stringify(aviso);
  let enviados = 0;
  let apagados = 0;
  await Promise.all(
    (r.data ?? []).map(async (i) => {

      if (!endpointDePushPermitido(String(i.endpoint))) return;
      try {
        await webpush.sendNotification({ endpoint: String(i.endpoint), keys: { p256dh: String(i.p256dh), auth: String(i.auth) } }, corpo, { TTL: 60 * 60 * 12, timeout: 8000 });
        enviados++;
        await servico.from("push_inscricao").update({ ultimo_envio: new Date().toISOString(), falhas: 0 }).eq("id", i.id).select("id");
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          apagados++;
          await servico.from("push_inscricao").delete().eq("id", i.id).select("id");
        } else {
          await servico.from("push_inscricao").update({ falhas: Number(i.falhas ?? 0) + 1 }).eq("id", i.id).select("id");
        }
      }
    })
  );
  return { enviados, apagados, erro: null };
}

export function avisoDeChamadoNovo(c: { local: string | null; descricao: string | null; urgencia?: string | null; tipo?: string | null }): AvisoNoCelular {

  const urgente = c.urgencia === "Alta" || c.urgencia === "Máquina parada";
  return {
    titulo: `${urgente ? "🔴 " : ""}Chamado novo: ${c.local || "sem local"}${c.urgencia === "Máquina parada" ? " (máquina parada)" : ""}`,
    texto: (c.descricao ?? "").slice(0, 160),
    url: "/manutencao/tecnico",
  };
}

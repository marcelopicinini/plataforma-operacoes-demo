import type { SupabaseClient } from "@supabase/supabase-js";
import { resumirPorDia, resumirPorOpDia } from "@/lib/mes/eficiencia";
import { diaDaTv, type DiaDaTv } from "@/lib/mes/hoje";
import { comoEventosDoMes } from "./comoMes";
import { dispositivoAtivo, lerIntervalos, ultimosIntervalos } from "./leituraDoSensor";
import { comoAgoraDoMes, estadoAgora } from "./terminal";

export type AgoraDoSensor = ReturnType<typeof comoAgoraDoMes>;

export async function painelDoSensor(
  sb: SupabaseClient,
  empresaId: string,
  maquina: string,
  hoje: string,
  inicioIso: string,
  agoraMs: number = Date.now()
): Promise<
  | null
  | { ok: false; mensagem: string }
  | { ok: true; painel: DiaDaTv; ultimaColeta: { quando: string; ok: boolean } | null; serial: string }
> {
  const d = await dispositivoAtivo(sb, empresaId, maquina);
  if (!d.ok) return { ok: false, mensagem: `não consegui ler o sensor: ${d.erro}` };
  if (!d.dispositivo) return null;

  const nome = d.dispositivo.maquina;
  const lidos = await lerIntervalos(sb, empresaId, nome, { deIso: inicioIso });
  if (!lidos.ok) return { ok: false, mensagem: `não consegui ler o sensor: ${lidos.erro}` };

  const { eventos } = comoEventosDoMes(lidos.linhas, { agora: agoraMs, de: new Date(inicioIso).getTime() });
  const painel = diaDaTv(resumirPorDia(eventos), resumirPorOpDia(eventos), nome.trim(), hoje, eventos);
  const agora = estadoAgora(lidos.linhas, d.dispositivo.ultimo_contato, agoraMs);
  return {
    ok: true,
    painel: { ...painel, agora: agora ? comoAgoraDoMes(agora) : null },

    ultimaColeta: d.dispositivo.ultimo_contato ? { quando: d.dispositivo.ultimo_contato, ok: true } : null,
    serial: d.dispositivo.serial,
  };
}

export async function agoraDoSensor(
  sb: SupabaseClient,
  empresaId: string,
  maquina: string,
  agoraMs: number = Date.now()
): Promise<null | { ok: false; mensagem: string } | { ok: true; agora: AgoraDoSensor | null }> {
  const d = await dispositivoAtivo(sb, empresaId, maquina);
  if (!d.ok) return { ok: false, mensagem: `não consegui ler o sensor: ${d.erro}` };
  if (!d.dispositivo) return null;
  const ultimos = await ultimosIntervalos(sb, empresaId, d.dispositivo.maquina, 1);
  if (!ultimos.ok) return { ok: false, mensagem: `não consegui ler o sensor: ${ultimos.erro}` };
  const agora = estadoAgora(ultimos.linhas, d.dispositivo.ultimo_contato, agoraMs);
  return { ok: true, agora: agora ? comoAgoraDoMes(agora) : null };
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { faltaTabela } from "@/lib/supabase/erros";
import { lerPaginado } from "@/lib/supabase/paginar";
import { dispositivoDaMaquina, type DispositivoDoSensor, type IntervaloDoSensor } from "./terminal";

export const COLUNAS_DISPOSITIVO = "id, maquina, serial, mac, modelo, ativo, ip, ultimo_contato";
export const COLUNAS_INTERVALO = "id, maquina, estado, inicio, fim, motivo, motivo_em";

export const SENSOR_SEM_MIGRACAO = "sensor ainda não ligado (migração 199)";

export type LeituraDeDispositivos =
  | { ok: true; semTabela: boolean; dispositivos: DispositivoDoSensor[] }
  | { ok: false; erro: string };

export async function lerDispositivos(sb: SupabaseClient, empresaId: string | null): Promise<LeituraDeDispositivos> {

  let q = sb.from("sensor_dispositivo").select(COLUNAS_DISPOSITIVO);
  if (empresaId) q = q.eq("empresa_id", empresaId);
  const { data, error } = await q.limit(500);
  if (error) {
    if (faltaTabela(error.code)) return { ok: true, semTabela: true, dispositivos: [] };
    return { ok: false, erro: error.message };
  }
  return { ok: true, semTabela: false, dispositivos: (data ?? []) as DispositivoDoSensor[] };
}

export async function dispositivoAtivo(
  sb: SupabaseClient,
  empresaId: string | null,
  maquina: string
): Promise<{ ok: true; semTabela: boolean; dispositivo: DispositivoDoSensor | null } | { ok: false; erro: string }> {
  const r = await lerDispositivos(sb, empresaId);
  if (!r.ok) return r;
  return { ok: true, semTabela: r.semTabela, dispositivo: dispositivoDaMaquina(r.dispositivos, { descricao: maquina }) };
}

export type LeituraDeIntervalos =
  | { ok: true; semTabela: boolean; linhas: IntervaloDoSensor[] }
  | { ok: false; erro: string };

export async function lerIntervalos(
  sb: SupabaseClient,
  empresaId: string | null,
  maquina: string,
  janela: { deIso: string; ateIso?: string }
): Promise<LeituraDeIntervalos> {
  const lidos = await lerPaginado<IntervaloDoSensor>((de, ate, comContagem) => {
    let q = sb
      .from("sensor_evento")
      .select(COLUNAS_INTERVALO, comContagem ? { count: "exact" } : undefined)
      .eq("maquina", maquina)
      .or(`fim.is.null,fim.gte."${janela.deIso}"`);
    if (empresaId) q = q.eq("empresa_id", empresaId);
    if (janela.ateIso) q = q.lte("inicio", janela.ateIso);
    return q.order("inicio", { ascending: true }).range(de, ate) as unknown as PromiseLike<{
      data: IntervaloDoSensor[] | null;
      count?: number | null;
      error: { code?: string; message: string } | null;
    }>;
  });
  if (!lidos.ok) {
    if (faltaTabela(lidos.erro.code)) return { ok: true, semTabela: true, linhas: [] };
    return { ok: false, erro: lidos.erro.message };
  }
  return { ok: true, semTabela: false, linhas: lidos.linhas };
}

export async function ultimosIntervalos(
  sb: SupabaseClient,
  empresaId: string | null,
  maquina: string,
  quantos = 1
): Promise<LeituraDeIntervalos> {
  let q = sb.from("sensor_evento").select(COLUNAS_INTERVALO).eq("maquina", maquina);
  if (empresaId) q = q.eq("empresa_id", empresaId);
  const { data, error } = await q.order("inicio", { ascending: false }).limit(quantos);
  if (error) {
    if (faltaTabela(error.code)) return { ok: true, semTabela: true, linhas: [] };
    return { ok: false, erro: error.message };
  }
  return { ok: true, semTabela: false, linhas: (data ?? []) as IntervaloDoSensor[] };
}

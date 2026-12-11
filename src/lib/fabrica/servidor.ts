import { clienteDeServico } from "@/lib/supabase/admin";
import { EQUIPAMENTO_DA_LINHA, HORAS_ATRAS_DO_UTC, simular, type ParadaDeManutencao, type Simulacao } from "./modelo";

export const EMPRESA_DEMO = "00000000-0000-4000-8000-000000000001";
const VALIDADE_MS = 60_000;
let paradasLidas: { em: number; paradas: ParadaDeManutencao[] } | null = null;

const RECURSO_DO_EQUIPAMENTO = Object.fromEntries(Object.entries(EQUIPAMENTO_DA_LINHA).map(([r, e]) => [e.toLowerCase(), r]));

export async function paradasDeManutencao(): Promise<ParadaDeManutencao[]> {
  if (paradasLidas && Date.now() - paradasLidas.em < VALIDADE_MS) return paradasLidas.paradas;
  const sb = clienteDeServico();
  if (!sb) return [];
  const { data, error } = await sb
    .from("manutencao_chamados")
    .select("local, aberto_em, iniciado_em, fechado_em, estado, descricao, urgencia")
    .eq("empresa_id", EMPRESA_DEMO)
    .eq("urgencia", "Máquina parada")
    .in("local", Object.values(EQUIPAMENTO_DA_LINHA));
  if (error) return paradasLidas?.paradas ?? [];
  const deslocamento = HORAS_ATRAS_DO_UTC * 3_600_000;
  const agora = Date.now();
  const paradas: ParadaDeManutencao[] = [];
  for (const c of data ?? []) {
    if (c.estado === "cancelado") continue;
    const recurso = RECURSO_DO_EQUIPAMENTO[String(c.local ?? "").toLowerCase()];
    const inicio = Date.parse(c.aberto_em);
    if (!recurso || !Number.isFinite(inicio)) continue;
    const fimReal = c.fechado_em ? Date.parse(c.fechado_em) : agora + 3_600_000;
    paradas.push({ recurso, inicio: inicio - deslocamento, fim: Math.max(inicio + 10 * 60_000, fimReal) - deslocamento, descricao: c.descricao ?? "" });
  }
  paradasLidas = { em: Date.now(), paradas };
  return paradas;
}

export async function simulacaoAtual(): Promise<Simulacao> {
  return simular(await paradasDeManutencao());
}

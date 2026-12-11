import type { SupabaseClient } from "@supabase/supabase-js";
import type { CorpoDosRecebidos } from "@/app/api/dw/recebidos/route";
import { FOLGA_DO_DE_PARA, montarRecebidos, type RecebidoParaOCq, type RegistroDoCq } from "./recebidos";

export type RecebidosLidos = { ok: true; desde: string; lista: RecebidoParaOCq[] } | { ok: false; mensagem: string };

export async function lerRecebidosDoCq(sb: SupabaseClient): Promise<RecebidosLidos> {
  let corpo: CorpoDosRecebidos;
  try {
    const r = await fetch("/api/dw/recebidos", { cache: "no-store" });
    corpo = (await r.json()) as CorpoDosRecebidos;
    if (!r.ok && corpo.ok !== false) return { ok: false, mensagem: `A rota respondeu ${r.status}.` };
  } catch (e) {
    return { ok: false, mensagem: `Não consegui falar com o ERP: ${(e as Error).message}` };
  }
  if (!corpo.ok) return { ok: false, mensagem: [corpo.mensagem, corpo.oQueFazer].filter(Boolean).join(" ") };

  const desde = new Date(`${corpo.desde}T12:00:00`);
  desde.setDate(desde.getDate() - FOLGA_DO_DE_PARA.antes);
  const { data, error } = await sb
    .from("ensaios")
    .select("op, produto, tipo_material, numero, ano, testado, criado_em")
    .or("tipo_material.is.null,tipo_material.neq.Produzido")
    .gte("criado_em", desde.toISOString())
    .range(0, 2999);
  if (error) return { ok: false, mensagem: `Não consegui ler os laudos: ${error.message}` };
  const registros: RegistroDoCq[] = ((data ?? []) as Record<string, unknown>[]).map((e) => ({
    op: (e.op as string | null) ?? null,
    produto: (e.produto as string | null) ?? null,
    tipoMaterial: (e.tipo_material as string | null) ?? null,
    numero: (e.numero as string | number | null) ?? null,
    ano: (e.ano as number | null) ?? null,
    testado: (e.testado as boolean | null) ?? null,
    criadoEm: (e.criado_em as string | null) ?? null,
  }));
  return { ok: true, desde: corpo.desde, lista: montarRecebidos(corpo.linhas, new Map(Object.entries(corpo.antes)), registros) };
}

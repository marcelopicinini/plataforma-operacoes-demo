import type { SupabaseClient } from "@supabase/supabase-js";

export interface CarteiraDoCorpo {
  programada: { ops: number; saldo: number };
  aSequenciar: { ops: number; saldo: number };
}

export interface LinhaCarteiraDiaria {
  dia: string;
  ops: number;
  pecas: number;
  programada_pecas: number;
  a_sequenciar_pecas: number;
  fonte: string;
  gravado_em: string;
}

export function diaDeBrasilia(iso: string): string {
  return new Date(Date.parse(iso) - 3 * 3_600_000).toISOString().slice(0, 10);
}

export function linhaDaCarteira(corpo: unknown): LinhaCarteiraDiaria | null {
  const c = corpo as { ok?: unknown; geradoEm?: unknown; carteira?: CarteiraDoCorpo | null } | null;
  if (!c || c.ok !== true || !c.carteira || typeof c.geradoEm !== "string" || !Number.isFinite(Date.parse(c.geradoEm))) return null;
  const p = c.carteira.programada;
  const s = c.carteira.aSequenciar;
  const pm = Number(p?.saldo) || 0;
  const sm = Number(s?.saldo) || 0;
  return {
    dia: diaDeBrasilia(c.geradoEm),
    ops: (Number(p?.ops) || 0) + (Number(s?.ops) || 0),
    pecas: pm + sm,
    programada_pecas: pm,
    a_sequenciar_pecas: sm,
    fonte: "dw.producao (saldo das programadas + recém-liberadas)",
    gravado_em: c.geradoEm,
  };
}

export async function gravarCarteiraDoDia(servico: SupabaseClient, empresaId: string, corpo: unknown): Promise<void> {
  const linha = linhaDaCarteira(corpo);
  if (!linha) return;
  try {
    await servico.from("carteira_diaria").upsert({ empresa_id: empresaId, ...linha }, { onConflict: "empresa_id,dia" });
  } catch {

  }
}

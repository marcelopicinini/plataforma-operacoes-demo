"use client";

import { criarClienteNavegador } from "@/lib/supabase/client";

export const LIMITE_DE_LENTIDAO_MS = 3000;

export interface RegistroDaTela {

  tela: string;
  tipo: "erro" | "lento";
  mensagem?: string | null;
  ms?: number | null;

  detalhe?: Record<string, unknown> | null;
}

export async function registrarNaTela(r: RegistroDaTela): Promise<void> {
  try {
    const sb = criarClienteNavegador();

    await sb.from("tela_registro").insert({
      tela: r.tela,
      tipo: r.tipo,
      mensagem: r.mensagem ? String(r.mensagem).slice(0, 500) : null,
      ms: r.ms === null || r.ms === undefined ? null : Math.max(0, Math.round(r.ms)),
      detalhe: r.detalhe ?? null,
      navegador: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : null,
    });
  } catch {

  }
}

export function registrarSeLento(tela: string, inicio: number, detalhe?: Record<string, unknown>): number {
  const ms = Date.now() - inicio;
  if (ms > LIMITE_DE_LENTIDAO_MS) void registrarNaTela({ tela, tipo: "lento", ms, detalhe });
  return ms;
}

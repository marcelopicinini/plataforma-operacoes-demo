"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { MOTIVOS_CANCELAMENTO } from "./tipos";

let promessa: Promise<string[]> | null = null;

async function lerDoCadastro(): Promise<string[]> {
  try {
    const sb = criarClienteNavegador();
    const r = await sb
      .from("projetos_cadastro")
      .select("nome")
      .eq("tipo", "motivo_cancelamento")
      .eq("ativo", true)
      .order("nome");
    const nomes = (r.data ?? []).map((l) => String(l.nome).trim()).filter(Boolean);
    return nomes.length > 0 ? nomes : [...MOTIVOS_CANCELAMENTO];
  } catch {
    return [...MOTIVOS_CANCELAMENTO];
  }
}

export function motivosDeCancelamento(): Promise<string[]> {
  promessa ??= lerDoCadastro();
  return promessa;
}

export function esquecerMotivos(): void {
  promessa = null;
}

export function useMotivosDeCancelamento(): string[] {
  const [motivos, setMotivos] = useState<string[]>(() => [...MOTIVOS_CANCELAMENTO]);
  useEffect(() => {
    let vivo = true;
    motivosDeCancelamento().then((m) => {
      if (vivo) setMotivos(m);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return motivos;
}

export const MOTIVO_OUTRO = "__outro__";

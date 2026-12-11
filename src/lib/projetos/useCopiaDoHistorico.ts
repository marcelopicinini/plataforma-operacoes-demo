"use client";

import { useCopiaDeTabela } from "@/lib/app/useCopiaDeTabela";
import type { Ficha } from "./tipos";
import { COPIA_DO_HISTORICO } from "./copiaDoHistorico";

export type { FaseDaCopia } from "@/lib/app/useCopiaDeTabela";

export function useCopiaDoHistorico({ automatico }: { automatico: boolean }) {
  const c = useCopiaDeTabela<Ficha>(COPIA_DO_HISTORICO, { automatico, esperaAntesDeBaixarMs: 1500 });
  return { ...c, fichas: c.linhas };
}

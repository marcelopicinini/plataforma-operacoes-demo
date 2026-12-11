"use client";

import { useCallback, useMemo } from "react";
import { useCopiaDeTabela } from "@/lib/app/useCopiaDeTabela";
import type { EnsaioRealizado } from "./types";
import { COPIA_DOS_ENSAIOS, camposDoEnsaio, ensaiosDaCopia, type LinhaDeEnsaio } from "./copiaDosEnsaios";

export function useCopiaDosEnsaios({ automatico, soTestados }: { automatico: boolean; soTestados: boolean }) {

  const copia = useCopiaDeTabela<LinhaDeEnsaio>(COPIA_DOS_ENSAIOS, { automatico, esperaAntesDeBaixarMs: 0 });
  const { fase, linhas, erro, remendar, tirar, sincronizar } = copia;

  const ensaios = useMemo(
    () => (fase === "pronta" && linhas ? ensaiosDaCopia(linhas as unknown as Record<string, unknown>[], { soTestados }) : null),
    [fase, linhas, soTestados]
  );

  const usarBanco = fase !== "pronta" && (!automatico || fase === "indisponivel" || (fase === "sem" && !!erro));

  const aoSalvar = useCallback(
    (e: EnsaioRealizado) => {
      if (!e.id) return;
      if (remendar(e.id, camposDoEnsaio(e))) void sincronizar();
    },
    [remendar, sincronizar]
  );

  const aoExcluir = useCallback(
    (id: string) => {
      if (tirar(id)) void sincronizar();
    },
    [tirar, sincronizar]
  );

  const aoMudarCaixa = useCallback(
    (id: string, caixa: string | null) => {
      if (remendar(id, { caixa })) void sincronizar();
    },
    [remendar, sincronizar]
  );

  return {
    fase,
    ensaios,
    usarBanco,
    progresso: copia.progresso,
    sincronizadaEm: copia.sincronizadaEm,

    erro: fase === "pronta" ? erro : null,
    aoSalvar,
    aoExcluir,
    aoMudarCaixa,
  };
}

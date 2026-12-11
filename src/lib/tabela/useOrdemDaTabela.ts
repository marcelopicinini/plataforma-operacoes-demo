"use client";

import { useCallback, useMemo, useState } from "react";
import { ordenarPor, proximaOrdem, valorComparavel, type Ordem } from "./ordem";

export interface OpcoesDaOrdem<T> {

  valorDe?: (linha: T, coluna: string) => unknown;

  ordemNatural?: string;

  inicial?: Ordem | null;
}

export function useOrdemDaTabela<T>(linhas: readonly T[], opcoes: OpcoesDaOrdem<T> = {}) {
  const [ordem, setOrdem] = useState<Ordem | null>(opcoes.inicial ?? null);
  const valorDe = opcoes.valorDe;

  const ordenadas = useMemo(
    () =>
      ordem
        ? ordenarPor(linhas, ordem, (l, coluna) =>
            valorComparavel(valorDe ? valorDe(l, coluna) : (l as Record<string, unknown>)[coluna])
          )
        : (linhas as T[]),
    [linhas, ordem, valorDe]
  );
  const ordenar = useCallback((coluna: string, texto?: boolean) => setOrdem((o) => proximaOrdem(o, coluna, texto)), []);
  const ordemNatural = opcoes.ordemNatural ?? "da tela";

  const cabecalho = useCallback(
    (coluna: string, texto = false) => ({ coluna, ordem, ordenar, ordemNatural, texto }),
    [ordem, ordenar, ordemNatural]
  );

  return { linhas: ordenadas, ordem, setOrdem, ordenar, cabecalho };
}

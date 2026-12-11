"use client";

import type { ReactNode } from "react";
import { useOrdemDaTabela, type OpcoesDaOrdem } from "@/lib/tabela/useOrdemDaTabela";

export default function Ordenavel<T>({
  linhas,
  valorDe,
  ordemNatural,
  children,
}: {
  linhas: readonly T[];
  valorDe?: OpcoesDaOrdem<T>["valorDe"];
  ordemNatural?: string;
  children: (o: ReturnType<typeof useOrdemDaTabela<T>>) => ReactNode;
}) {
  const o = useOrdemDaTabela(linhas, { valorDe, ordemNatural });
  return <>{children(o)}</>;
}

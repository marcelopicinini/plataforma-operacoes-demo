"use client";

import { useMemo } from "react";
import { useProjetos } from "./useProjetos";
import { useRepeticoes } from "./useRepeticoes";
import { filaComRepeticoes, type LinhaDaFila } from "./filaComRepeticoes";
import { NA_PROGRAMACAO, ordenarFila } from "./fila";

export { NA_PROGRAMACAO } from "./fila";

export function useFilaDaProgramacao() {
  const projetos = useProjetos("trabalho");
  const reps = useRepeticoes();

  const { fila, semMae } = useMemo(() => {
    const daFila = projetos.fichas.filter((f) => NA_PROGRAMACAO.includes(f.estado));
    const r = filaComRepeticoes(daFila, reps.repeticoes, [...projetos.fichas, ...reps.maes]);
    return { fila: ordenarFila(r.fila) as LinhaDaFila[], semMae: r.semMae };
  }, [projetos.fichas, reps.repeticoes, reps.maes]);

  return {
    ...projetos,
    fila,
    semMae,
    reps,

    carregado: projetos.carregado && reps.carregado,
    erro: [projetos.erro, reps.erro].filter(Boolean).join(" · ") || null,
  };
}

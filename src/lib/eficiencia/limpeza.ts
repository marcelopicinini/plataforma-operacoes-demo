import type { Apontamento } from "./tipos";

export const FAIXA_VELOCIDADE = { min: 5, max: 17 };
export const FAIXA_HORAS = { min: 2, max: 40 };

export const COMPETENCIAS_ATIPICAS = new Set(["2025-12", "2026-04"]);

export interface Descarte {
  motivo: string;
  quantidade: number;
}

export interface ResultadoLimpeza {

  paraHoras: Apontamento[];

  paraVelocidade: Apontamento[];

  brutos: number;
  descartes: Descarte[];
  totalDescartado: number;
}

const naFaixa = (v: number, f: { min: number; max: number }) => v >= f.min && v <= f.max;

export function limpar(apontamentos: Apontamento[]): ResultadoLimpeza {
  const descartes = new Map<string, number>();
  const conta = (motivo: string) => descartes.set(motivo, (descartes.get(motivo) ?? 0) + 1);

  const paraHoras: Apontamento[] = [];
  for (const a of apontamentos) {

    if (a.unidade !== "M") {
      conta("medido em quilo");
      continue;
    }
    if (!(a.quantidade > 0)) {
      conta("quantidade zerada");
      continue;
    }
    if (!(a.tempoProdMin > 0) || !(a.tempoTotalMin > 0)) {
      conta("sem tempo apontado");
      continue;
    }

    if (a.ordem.replace(/\D/g, "").length < 5) {
      conta("número de ordem inválido (é passo de roteiro, não OP)");
      continue;
    }
    if (!naFaixa(a.velReal, FAIXA_HORAS)) {
      conta("velocidade absurda (fora de 2 a 40 pç/min)");
      continue;
    }

    if (a.tempoTotalMin < a.tempoProdMin) {
      conta("tempo total menor que o tempo produzindo");
      continue;
    }
    paraHoras.push(a);
  }

  const paraVelocidade = paraHoras.filter((a) => naFaixa(a.velReal, FAIXA_VELOCIDADE));
  const foraDaVelocidade = paraHoras.length - paraVelocidade.length;
  if (foraDaVelocidade > 0) {
    conta("fora da faixa de velocidade (5 a 17 pç/min), só no cálculo de ritmo");
  }

  const lista = [...descartes.entries()]
    .map(([motivo, quantidade]) => ({ motivo, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade);

  return {
    paraHoras,
    paraVelocidade,
    brutos: apontamentos.length,
    descartes: lista,
    totalDescartado: apontamentos.length - paraHoras.length,
  };
}

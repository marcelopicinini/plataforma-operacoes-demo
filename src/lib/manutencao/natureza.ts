import { tipoNormalizado, tipoReconhecido, type TipoDemanda } from "./tipo";

export type Natureza = TipoDemanda | "outra";

export const ROTULO_NATUREZA: Record<Natureza, string> = {
  industrial: "Máquina",
  predial: "Predial",
  melhoria: "Melhoria",
  preventiva: "Preventiva",
  outra: "Sem tipo",
};

export const ORDEM_DAS_NATUREZAS: Natureza[] = [
  "industrial",
  "predial",
  "melhoria",
  "preventiva",
  "outra",
];

export function naturezaDaDemanda(tipo: string | null | undefined): Natureza {
  const t = String(tipo ?? "");
  if (!t.trim() || !tipoReconhecido(t)) return "outra";
  return tipoNormalizado(t);
}

export function contarPorNatureza<T extends { tipo: string }>(
  chamados: readonly T[]
): { natureza: Natureza; rotulo: string; quantos: number }[] {
  const conta = new Map<Natureza, number>();
  for (const c of chamados) {
    const n = naturezaDaDemanda(c.tipo);
    conta.set(n, (conta.get(n) ?? 0) + 1);
  }
  return ORDEM_DAS_NATUREZAS.filter((n) => (conta.get(n) ?? 0) > 0).map((n) => ({
    natureza: n,
    rotulo: ROTULO_NATUREZA[n],
    quantos: conta.get(n) ?? 0,
  }));
}

export function grafiasPorNatureza<T extends { tipo: string }>(
  chamados: readonly T[]
): Map<Natureza, string[]> {
  const m = new Map<Natureza, Set<string>>();
  for (const c of chamados) {
    const n = naturezaDaDemanda(c.tipo);
    const t = String(c.tipo ?? "").trim();
    if (!t) continue;
    if (!m.has(n)) m.set(n, new Set());
    m.get(n)!.add(t);
  }
  return new Map([...m].map(([n, s]) => [n, [...s].sort()]));
}

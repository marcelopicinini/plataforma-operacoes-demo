export const ORDEM_CENTRAL_DE_PADROES: readonly string[] = [
  "CTLA",
  "CTLB",
  "CTMU",
  "CTGF3",
  "CTAC",
  "CTGF1",
];

export const ORDEM_GESTAO_A_VISTA: readonly string[] = [
  "CTLA",
  "CTLB",
  "CTRV2",
  "CTGF3",
  "CTAC",
  "CTGF1",
  "CTCL",
  "CTMU",
  "CTRV3",
];

export interface TemCentro {
  centro: string;
  descricao?: string;
}

function posicao(centro: string, ordem: readonly string[]): number {
  const i = ordem.indexOf(centro.trim().toUpperCase());
  return i === -1 ? ordem.length : i;
}

export function ordenarMaquinas<T extends TemCentro>(
  maquinas: readonly T[],
  ordem: readonly string[]
): T[] {
  return [...maquinas].sort((a, b) => {
    const pa = posicao(a.centro, ordem);
    const pb = posicao(b.centro, ordem);
    if (pa !== pb) return pa - pb;
    const porNome = (a.descricao ?? a.centro).localeCompare(b.descricao ?? b.centro, "pt-BR");
    if (porNome !== 0) return porNome;

    return a.centro.localeCompare(b.centro, "pt-BR");
  });
}

import type { Ficha } from "./tipos";

export const FONTE_OFICIAL_DESDE = "2026-09-01";

export const FONTE_OFICIAL_MES = "setembro de 2026";

export const FONTE_OFICIAL_TEXTO =
  `A partir de ${FONTE_OFICIAL_MES} a plataforma e a fonte oficial do Engenharia de Variantes.`;

export const CORTE_VIROU = false;

export function ehHistorico(f: Pick<Ficha, "origem">): boolean {
  return f.origem === "planilha";
}

export function escondeHistorico(): boolean {
  return CORTE_VIROU;
}

export function semHistorico<T extends Pick<Ficha, "origem">>(fichas: T[]): T[] {
  if (!escondeHistorico()) return fichas;
  return fichas.filter((f) => !ehHistorico(f));
}

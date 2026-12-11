export const CENTRO_DO_DW: Record<string, string> = {
  CTGF1: "PR-01",
  CTGF3: "PR-03",
  CTGF2: "PR-02",
  CTRV1: "PT-01",
  CTRV2: "PT-03",
  CTRV3: "PT-02",
  CTCL: "CL-01",
  CTLA: "LA-01",
  CTLB: "LB-01",
  CTMU: "MU-01",
  CTAC: "AC-01",
  CTCO: "CO-01",
  CTES1: "ES-01",
  CTES2: "ES-02",
  CTPM: "PM-01",
  CTPO: "PO-01",
  CTPR: "PR-01",
  CTIN3: "IN-03",
  CTIN5: "IN-05",
  CTIN5B: "IN-05",
  CTIN4: "IN-04",
  CTIN1: "IN-01",
  CTIN1A: "IN-01",
  CTIN1B: "IN-01",
  CTIN1C: "IN-01",
  CTIN2: "IN-02",
};

export const CENTROS_COM_MES = new Set(["CTLA", "CTLB"]);

export function centroDoDw(centroDaProgramacao: string): string | null {
  return CENTRO_DO_DW[centroDaProgramacao.trim().toUpperCase()] ?? null;
}

export function temMes(centroDaProgramacao: string): boolean {
  return CENTROS_COM_MES.has(centroDaProgramacao.trim().toUpperCase());
}

const CENTROS_LOTE_PARCIAL = new Set(["PT-02", "IN-04", "MU-01", "PR-02"]);

export function ehLoteParcial(centroDoDw: string | null): boolean {
  return centroDoDw !== null && CENTROS_LOTE_PARCIAL.has(centroDoDw.trim().toUpperCase());
}

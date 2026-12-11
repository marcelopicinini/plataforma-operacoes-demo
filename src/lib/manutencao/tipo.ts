export type TipoDemanda = "preventiva" | "industrial" | "predial" | "melhoria";

export function tipoNormalizado(tipo: string): TipoDemanda {
  const t = (tipo ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  if (t.includes("preventiv")) return "preventiva";
  if (t.includes("predial")) return "predial";
  if (t.includes("melhoria")) return "melhoria";
  return "industrial";
}

export function ehPreventiva(tipo: string): boolean {
  return tipoNormalizado(tipo) === "preventiva";
}

export function tipoReconhecido(tipo: string): boolean {
  const t = (tipo ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  return (
    t.includes("preventiv") ||
    t.includes("predial") ||
    t.includes("melhoria") ||
    t.includes("industrial") ||
    t.includes("maquina") ||
    t.includes("equipamento")
  );
}

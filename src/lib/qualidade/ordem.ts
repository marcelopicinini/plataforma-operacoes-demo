export const ROTULO_ORDEM_NEUTRO = "OP / PO";

export function rotuloOrdem(tipoMaterial?: string | null, op?: string | null): string {

  if (/^NF\s/i.test(String(op ?? "").trim())) return "NF";
  const tipo = String(tipoMaterial ?? "").trim();
  if (tipo === "") return ROTULO_ORDEM_NEUTRO;
  return tipo === "Produzido" ? "OP" : "PO";
}

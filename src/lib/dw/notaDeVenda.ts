import { erpSql } from "@/lib/erp/simulado/sql";
export const PREFIXOS_DE_CFOP_DE_VENDA = ["51", "61", "71"] as const;

export type TipoDaNota = "venda" | "nao_venda" | "desconhecida";

export function tipoDaNota(natureza: string | null | undefined): TipoDaNota {
  const n = String(natureza ?? "").trim();
  if (!n) return "desconhecida";
  return (PREFIXOS_DE_CFOP_DE_VENDA as readonly string[]).includes(n.slice(0, 2)) ? "venda" : "nao_venda";
}

export function ehNotaDeVenda(natureza: string | null | undefined): boolean {
  return tipoDaNota(natureza) !== "nao_venda";
}

export function sqlNotaDeVenda(coluna: string): string {
  return erpSql("sqlNotaDeVenda", { coluna });
}

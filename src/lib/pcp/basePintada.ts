import { erpSql } from "@/lib/erp/simulado/sql";
export const PREFIXO_INTERMEDIARIO = "5";

export const sqlSemIntermediario = (colunaDoItem: string): string =>
  erpSql("sqlSemIntermediario", { colunaDoItem });

export const PREFIXO_PRODUTO = "7";

export const sqlSoProduto = (colunaDoItem: string): string =>
  erpSql("sqlSoProduto", { colunaDoItem });

export const ehCodigoForaDaCarteira = (codigo: unknown): boolean => {
  const c = String(codigo ?? "").trim();
  return c !== "" && !c.startsWith(PREFIXO_PRODUTO);
};

export const ehCodigoIntermediario = (codigo: unknown): boolean =>
  String(codigo ?? "").trim().startsWith(PREFIXO_INTERMEDIARIO);

export type ReconhecidaPor = "codigo" | "descricao";

export function basePintada(codigo: string | null | undefined, descricao: string | null | undefined): ReconhecidaPor | null {
  const c = (codigo ?? "").trim();

  if (c) return ehCodigoForaDaCarteira(c) ? "codigo" : null;
  return /\bBASE\s+PINTADA\b/i.test(descricao ?? "") ? "descricao" : null;
}

export interface SeparacaoDaBase<T> {
  ficam: T[];

  saem: { linha: T; por: ReconhecidaPor }[];
}

export function separarBasePintada<T extends { op: string; item: string }>(
  linhas: readonly T[],
  codigoDaOp: (op: string) => string | null = () => null
): SeparacaoDaBase<T> {
  const ficam: T[] = [];
  const saem: { linha: T; por: ReconhecidaPor }[] = [];
  for (const l of linhas) {
    const por = basePintada(codigoDaOp(l.op), l.item);
    if (por) saem.push({ linha: l, por });
    else ficam.push(l);
  }
  return { ficam, saem };
}

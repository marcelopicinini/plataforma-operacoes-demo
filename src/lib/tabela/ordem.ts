export type Direcao = "desc" | "asc";

export interface Ordem {
  coluna: string;
  direcao: Direcao;
}

export function numeroDaData(s: string): number | null {
  const t = s.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(t);
  if (m) return Number(m[1]) * 1e8 + Number(m[2]) * 1e6 + Number(m[3]) * 1e4 + Number(m[4] ?? 0) * 100 + Number(m[5] ?? 0);
  m = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})(?:[ ,]+(\d{2}):(\d{2}))?$/.exec(t);
  if (m) {
    const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return ano * 1e8 + Number(m[2]) * 1e6 + Number(m[1]) * 1e4 + Number(m[4] ?? 0) * 100 + Number(m[5] ?? 0);
  }
  m = /^(\d{2})\/(\d{2})$/.exec(t);
  if (m) return Number(m[2]) * 1e6 + Number(m[1]) * 1e4;
  return null;
}

export function valorDaColuna(linha: unknown, coluna: string): number | string | null {
  const v = (linha as Record<string, unknown>)[coluna];
  return valorComparavel(v);
}

export function valorComparavel(v: unknown): number | string | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    if (v.trim() === "") return null;
    return numeroDaData(v) ?? v;
  }
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.getTime();
  return null;
}

export function compararValores(va: number | string | null, vb: number | string | null, direcao: Direcao): number {
  if (va === null && vb === null) return 0;
  if (va === null) return 1;
  if (vb === null) return -1;
  const sinal = direcao === "asc" ? 1 : -1;
  if (typeof va === "string" || typeof vb === "string") {

    return sinal * String(va).localeCompare(String(vb), "pt-BR", { sensitivity: "base", numeric: true });
  }
  return sinal * (va - vb);
}

export function ordenarPor<T>(
  linhas: readonly T[],
  ordem: Ordem | null,
  valorDe: (linha: T, coluna: string) => number | string | null = valorDaColuna
): T[] {
  if (!ordem) return [...linhas];
  return [...linhas].sort((a, b) => compararValores(valorDe(a, ordem.coluna), valorDe(b, ordem.coluna), ordem.direcao));
}

export function proximaOrdem(atual: Ordem | null, coluna: string, texto = false): Ordem | null {
  const primeira: Direcao = texto ? "asc" : "desc";
  if (!atual || atual.coluna !== coluna) return { coluna, direcao: primeira };
  if (atual.direcao === primeira) return { coluna, direcao: primeira === "desc" ? "asc" : "desc" };
  return null;
}

export function dicaDaOrdem(ordem: Ordem | null, coluna: string, ordemNatural: string): string {
  if (ordem?.coluna !== coluna) return "clique para ordenar por esta coluna";
  return ordem.direcao === "desc"
    ? "do maior ao menor; clique para inverter"
    : `do menor ao maior; clique para voltar à ordem ${ordemNatural}`;
}

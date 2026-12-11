import { erpSql } from "@/lib/erp/simulado/sql";
import { identidadeDaOp, identidadeDoCentro } from "@/lib/pcp/identidade";

export interface ApontamentoDaEtapa {
  centro: string;
  op: string;

  pecas: number;
  reportes: number;

  ultimo: string;
}

export function sqlApontamentoDesde(desdeISO: string): string {
  return erpSql("sqlApontamentoDesde", { desdeISO });
}

export const chaveDoApontamento = (centro: string, op: string | number): string =>
  `${identidadeDoCentro(centro)}|${identidadeDaOp(op)}`;

export type ApontadoPorEtapa = ReadonlyMap<string, { pecas: number; reportes: number; ultimo: string }>;

export function mapaDeApontamentos(linhas: readonly ApontamentoDaEtapa[]): Map<string, { pecas: number; reportes: number; ultimo: string }> {
  const m = new Map<string, { pecas: number; reportes: number; ultimo: string }>();
  for (const l of linhas) {
    const k = chaveDoApontamento(l.centro, l.op);
    const a = m.get(k) ?? { pecas: 0, reportes: 0, ultimo: "" };
    a.pecas += Number(l.pecas) || 0;
    a.reportes += Number(l.reportes) || 0;
    if (l.ultimo > a.ultimo) a.ultimo = l.ultimo;
    m.set(k, a);
  }
  return m;
}

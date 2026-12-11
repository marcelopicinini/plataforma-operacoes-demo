import { erpSql } from "@/lib/erp/simulado/sql";
export interface PadraoDaOp {
  op: string;

  itemCodigo: string;

  itemNome: string;

  previstoM: number;

  velocidadeMMin: number | null;

  setupMin: number | null;
}

const soDigitos = (v: unknown): string => String(v ?? "").replace(/\D/g, "");

export function sqlPadraoDasOps(ops: readonly string[], recurso: string): string {
  return erpSql("sqlPadraoDasOps", { ops, recurso });
}

export interface LinhaPadrao {
  op: unknown;
  itemCodigo: unknown;
  itemNome: unknown;
  previsto: unknown;
  padOperac: unknown;
  padSetup: unknown;
}

export function padraoPorOp(linhas: readonly LinhaPadrao[]): Map<string, PadraoDaOp> {
  const mapa = new Map<string, PadraoDaOp>();
  for (const l of linhas) {
    const op = soDigitos(l.op);
    if (op === "") continue;
    const previstoM = Number(l.previsto ?? 0);
    const segundos = Number(l.padOperac ?? 0);
    const setupSeg = Number(l.padSetup ?? 0);
    mapa.set(op, {
      op,
      itemCodigo: String(l.itemCodigo ?? "").trim(),
      itemNome: String(l.itemNome ?? "").trim(),
      previstoM,

      velocidadeMMin:
        previstoM > 0 && segundos > 0 ? Math.round((previstoM / (segundos / 60)) * 10) / 10 : null,
      setupMin: setupSeg > 0 ? Math.round((setupSeg / 60) * 10) / 10 : null,
    });
  }
  return mapa;
}

import { erpSql } from "@/lib/erp/simulado/sql";
import type { MapaDeFamilias } from "./familiaDoDw";

export const DIAS_ENTRE_LEITURAS_COMPLETAS = 7;

export interface RetratoDeFamilias {
  familias: MapaDeFamilias;
  geradoEm: string;

  completoEm?: string;
}

export interface PlanoDeLeitura {

  completa: boolean;

  perguntar: string[];

  base: MapaDeFamilias;

  completoEm: string;
}

const DIA_MS = 24 * 60 * 60 * 1000;

export function planejarLeitura(ops: readonly string[], anterior: RetratoDeFamilias | null, agora: Date = new Date()): PlanoDeLeitura {
  const agoraIso = agora.toISOString();
  const ultimaCompleta = anterior ? Date.parse(anterior.completoEm ?? anterior.geradoEm) : NaN;
  const idade = agora.getTime() - ultimaCompleta;
  const completa =
    !anterior || !anterior.familias || !Number.isFinite(ultimaCompleta) || idade < 0 || idade >= DIAS_ENTRE_LEITURAS_COMPLETAS * DIA_MS;
  if (completa) return { completa: true, perguntar: [...ops], base: {}, completoEm: agoraIso };
  return {
    completa: false,
    perguntar: ops.filter((op) => !(op in anterior!.familias)),
    base: { ...anterior!.familias },
    completoEm: anterior!.completoEm ?? anterior!.geradoEm,
  };
}

const MAIOR_OP = 2_147_483_647;

export function opsComoNumero(ops: readonly string[]): string[] {
  const saida: string[] = [];
  for (const op of ops) {
    const d = String(op ?? "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
    if (!d || d.length > 10 || Number(d) > MAIOR_OP) continue;
    saida.push(d);
  }
  return [...new Set(saida)];
}

export function sqlFamiliasDasOps(lote: readonly string[]): string | null {
  return erpSql("sqlFamiliasDasOps", { lote });
}

import { erpSql } from "@/lib/erp/simulado/sql";
import { ESTABELECIMENTO } from "./ordensAbertas";
import type { OpDoDw } from "@/lib/pcp/leadTimeCarteira";

const REVISAO_FINAL = ["IN-01", "IN-04"];

export function sqlLeadTimeCarteira(dias: number): string {
  return erpSql("sqlLeadTimeCarteira", { dias });
}

const texto = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const t = String(v).trim();
  return t === "" ? null : t;
};

export function opDaLinha(l: Record<string, unknown>): OpDoDw {
  const data = (v: unknown) => {
    const t = texto(v);
    return t && /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null;
  };
  return {
    op: texto(l.op) ?? "",
    estado: texto(l.estado) ?? "",
    inicio: data(l.inicio) ?? "",
    qtdOrdem: Number(l.qtdOrdem) || 0,
    produzida: Number(l.produzida) || 0,
    fimOperacao: data(l.fimOperacao),
    fimRevisao: data(l.fimRevisao),
    fimEstoque: data(l.fimEstoque),
  };
}

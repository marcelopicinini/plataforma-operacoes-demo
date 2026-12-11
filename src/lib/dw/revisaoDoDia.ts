import { erpSql } from "@/lib/erp/simulado/sql";
import { itemEhLoteParcial } from "../loteParcial";

export const REVISORAS_DO_PRODUTO = ["IN-01", "IN-04"] as const;

export function diaSeguinte(diaISO: string): string {
  const d = new Date(`${diaISO.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function sqlRevisadasNoDia(diaISO: string): string {
  return erpSql("sqlRevisadasNoDia", { diaISO });
}

export function sqlMotivosDaRevisaoNoDia(diaISO: string): string {
  return erpSql("sqlMotivosDaRevisaoNoDia", { diaISO });
}

export interface OpRevisada {
  op: string;
  descr: string;
  aprov: number;
  refug: number;
}

export interface MotivoDaRevisao {
  op: string;
  motivo: string;
  perda: number;
}

export interface ResumoDaRevisaoDoDia {

  pecas: number;

  refugo: number;

  ops: number;

  opsDeLoteParcial: number;

  motivos: { motivo: string; perda: number }[];

  porOp?: { op: string; pecas: number }[];
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function resumirRevisaoDoDia(ops: OpRevisada[], motivos: MotivoDaRevisao[] = []): ResumoDaRevisaoDoDia {

  const porOp = new Map<string, { meia: boolean; aprov: number; refug: number }>();
  for (const o of ops) {
    const chave = String(o.op).trim();
    const atual = porOp.get(chave) ?? { meia: itemEhLoteParcial(o.descr), aprov: 0, refug: 0 };
    atual.aprov += num(o.aprov);
    atual.refug += num(o.refug);
    porOp.set(chave, atual);
  }
  let pecas = 0;
  let refugo = 0;
  let opsDeLoteParcial = 0;
  const listaPorOp: { op: string; pecas: number }[] = [];
  for (const [op, v] of porOp) {
    const fator = v.meia ? 0.5 : 1;
    pecas += v.aprov * fator;
    refugo += v.refug * fator;
    if (v.meia) opsDeLoteParcial++;
    listaPorOp.push({ op, pecas: v.aprov * fator });
  }
  const porMotivo = new Map<string, number>();
  for (const m of motivos) {
    const fator = porOp.get(String(m.op).trim())?.meia ? 0.5 : 1;
    const nome = String(m.motivo ?? "").trim() || "(sem motivo apontado)";
    porMotivo.set(nome, (porMotivo.get(nome) ?? 0) + num(m.perda) * fator);
  }
  return {
    pecas,
    refugo,
    ops: porOp.size,
    opsDeLoteParcial,
    motivos: [...porMotivo.entries()]
      .map(([motivo, perda]) => ({ motivo, perda }))
      .filter((m) => m.perda > 0)
      .sort((a, b) => b.perda - a.perda),
    porOp: listaPorOp,
  };
}

export function pecasEmMil(m: number): string {
  if (!Number.isFinite(m) || m <= 0) return "0 pç";
  if (m < 1000) return `${Math.round(m).toLocaleString("pt-BR")} pç`;
  return `${(m / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mil m`;
}

export function porcentagem(p: number | null): string {
  if (p === null || !Number.isFinite(p)) return "-";
  return `${(p * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

import { FERIADOS_NACIONAIS } from "../datas/feriados";

const FUSO_DA_FABRICA_MS = 3 * 3_600_000;
const FERIADO = new Set(FERIADOS_NACIONAIS.map((f) => f.dia));

export function diaDaMarca(marcadoEm: string | null | undefined): string | null {
  if (!marcadoEm) return null;
  const t = Date.parse(marcadoEm);
  if (!Number.isFinite(t)) return null;
  return new Date(t - FUSO_DA_FABRICA_MS).toISOString().slice(0, 10);
}

export function diaDaBase(base: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${base.getFullYear()}-${p(base.getMonth() + 1)}-${p(base.getDate())}`;
}

const ehDiaUtil = (dia: string) => {
  const sem = new Date(`${dia}T12:00:00Z`).getUTCDay();
  return sem !== 0 && sem !== 6 && !FERIADO.has(dia);
};
const diaSeguinte = (dia: string) => new Date(Date.parse(`${dia}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export function somarDiasUteis(dia: string, n: number): string {
  let d = dia;
  while (!ehDiaUtil(d)) d = diaSeguinte(d);
  for (let k = 0; k < n; k++) {
    d = diaSeguinte(d);
    while (!ehDiaUtil(d)) d = diaSeguinte(d);
  }
  return d;
}

export interface DataDaMarca {

  marcadoEm?: string | null;

  criadoEm?: string | null;

  diaCalculado?: number | null;
}

export function ultimoDiaDaMarca(m: DataDaMarca): string | null {
  const feita = diaDaMarca(m.criadoEm ?? m.marcadoEm);
  const renovada = diaDaMarca(m.marcadoEm);
  const n = typeof m.diaCalculado === "number" && m.diaCalculado >= 1 ? Math.floor(m.diaCalculado) - 1 : 0;
  const fecha = feita ? somarDiasUteis(feita, n) : null;
  const candidatos = [fecha, renovada].filter((x): x is string => !!x);
  return candidatos.length ? candidatos.sort().pop()! : null;
}

export function marcaValeNoDia(m: DataDaMarca, base: Date): boolean {
  const ultimo = ultimoDiaDaMarca(m);
  return ultimo === null || diaDaBase(base) <= ultimo;
}

import { erpSql } from "@/lib/erp/simulado/sql";
export const DEFINICAO_DIAS_UTEIS = "Dias úteis: segunda a sexta, sem feriados.";

export const DEFINICAO_DIAS_UTEIS_COM_FERIADOS = "Dias úteis: segunda a sexta, menos os feriados e paradas do calendário.";

export const UTEIS_NA_PROXIMA_LEITURA = "dias úteis na próxima leitura do ERP";

const nSql = (x: string) => erpSql("nSql", { x });

function wSql(x: string): string {
  const m = `(${nSql(x)} + 1)`;
  return `((${m} / 7) * 5 + (case when ${m} % 7 > 5 then 5 else ${m} % 7 end))`;
}

export function sqlDiasUteis(inicio: string, fim: string): string {
  return `(${wSql(fim)} - ${wSql(inicio)})`;
}

const DIA_MS = 86_400_000;
const ANCORA_MS = Date.UTC(1900, 0, 1);

export function numeroDoDia(iso: string | null | undefined): number | null {
  if (typeof iso !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  const a = Number(m[1]);
  const me = Number(m[2]);
  const d = Number(m[3]);
  const ms = Date.UTC(a, me - 1, d);
  const volta = new Date(ms);
  if (volta.getUTCFullYear() !== a || volta.getUTCMonth() !== me - 1 || volta.getUTCDate() !== d) return null;
  const n = Math.round((ms - ANCORA_MS) / DIA_MS);
  return n >= 0 ? n : null;
}

function w(n: number): number {
  const m = n + 1;
  const resto = m % 7;
  return Math.trunc(m / 7) * 5 + (resto > 5 ? 5 : resto);
}

export interface CalendarioDeFeriados {
  readonly dias: ReadonlySet<string>;
  readonly uteisOrdenados: readonly number[];
}

export type Feriados = CalendarioDeFeriados | ReadonlySet<string> | readonly string[];

const ehDiaDeSemana = (n: number) => n % 7 < 5;

export function calendarioDeFeriados(dias: Iterable<string>): CalendarioDeFeriados {
  const todos = new Set<string>();
  const uteis = new Set<number>();
  for (const d of dias) {
    const n = numeroDoDia(d);
    if (n === null) continue;
    todos.add(d.slice(0, 10));
    if (ehDiaDeSemana(n)) uteis.add(n);
  }
  return { dias: todos, uteisOrdenados: [...uteis].sort((a, b) => a - b) };
}

const ehCalendario = (f: Feriados): f is CalendarioDeFeriados =>
  typeof f === "object" && f !== null && "uteisOrdenados" in f && Array.isArray((f as CalendarioDeFeriados).uteisOrdenados);

const jaMontados = new WeakMap<object, CalendarioDeFeriados>();
function comoCalendario(f: Feriados): CalendarioDeFeriados {
  if (ehCalendario(f)) return f;
  const pronto = jaMontados.get(f as object);
  if (pronto) return pronto;
  const c = calendarioDeFeriados(f as Iterable<string>);
  jaMontados.set(f as object, c);
  return c;
}

function quantosAte(ordenados: readonly number[], x: number): number {
  let lo = 0;
  let hi = ordenados.length;
  while (lo < hi) {
    const meio = (lo + hi) >> 1;
    if (ordenados[meio] <= x) lo = meio + 1;
    else hi = meio;
  }
  return lo;
}

function feriadosUteisEm(cal: CalendarioDeFeriados, a: number, b: number): number {
  return quantosAte(cal.uteisOrdenados, b) - quantosAte(cal.uteisOrdenados, a);
}

export function ehDiaUtil(iso: string | null | undefined, feriados?: Feriados): boolean | null {
  const n = numeroDoDia(iso);
  if (n === null) return null;
  if (!ehDiaDeSemana(n)) return false;
  if (!feriados) return true;
  return !comoCalendario(feriados).dias.has(String(iso).slice(0, 10));
}

export function diasUteisEntre(
  inicioISO: string | null | undefined,
  fimISO: string | null | undefined,
  feriados?: Feriados
): number | null {
  const a = numeroDoDia(inicioISO);
  const b = numeroDoDia(fimISO);
  if (a === null || b === null) return null;
  const semFeriado = w(b) - w(a);
  if (!feriados) return semFeriado;
  const cal = comoCalendario(feriados);
  return a <= b ? semFeriado - feriadosUteisEm(cal, a, b) : semFeriado + feriadosUteisEm(cal, b, a);
}

export function somarDiasUteis(iso: string | null | undefined, n: number, feriados?: Feriados): string | null {
  const inicio = numeroDoDia(iso);
  if (inicio === null || !Number.isFinite(n)) return null;
  let falta = Math.max(0, Math.round(n));
  let d = inicio;
  while (falta > 0) {
    d++;
    const texto = new Date(ANCORA_MS + d * DIA_MS).toISOString().slice(0, 10);
    if (ehDiaUtil(texto, feriados)) falta--;
  }
  return new Date(ANCORA_MS + d * DIA_MS).toISOString().slice(0, 10);
}

export function sqlDiasUteisMenosFeriados(inicio: string, fim: string, feriados: Iterable<string>): string {
  return erpSql("sqlDiasUteisMenosFeriados", { inicio, fim, feriados });
}

export function diasCorridosEntre(inicioISO: string | null | undefined, fimISO: string | null | undefined): number | null {
  const a = numeroDoDia(inicioISO);
  const b = numeroDoDia(fimISO);
  return a === null || b === null ? null : b - a;
}

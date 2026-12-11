import { calendarioDeFeriados, type CalendarioDeFeriados } from "./diasUteis";

export type OrigemDoFeriado = "planilha_controladoria" | "nacional" | "estadual_rs" | "facultativo" | "admin";

export interface Feriado {

  dia: string;
  nome: string;
  origem: OrigemDoFeriado;
}

const PARADA = "Parada programada (calendário fictício da demonstração)";
const FERIAS = "Férias coletivas (calendário fictício da demonstração)";

export const FERIADOS_DA_PLANILHA: readonly Feriado[] = (
  [
    ...["22", "23", "24", "26", "29", "30", "31"].map((d) => [`2025-12-${d}`, FERIAS] as const),
    ["2026-01-02", FERIAS],
    ["2026-04-20", PARADA],
    ["2026-06-05", PARADA],
  ] as readonly (readonly [string, string])[]
).map(([dia, nome]) => ({ dia, nome, origem: "planilha_controladoria" as const }));

export const PLANILHA_COBRE_ATE = "2026-06-05";

const DIA_MS = 86_400_000;
const isoUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function pascoa(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return isoUtc(Date.UTC(ano, mes - 1, dia));
}

export function feriadosNacionaisDoAno(ano: number): Feriado[] {
  const p = Date.parse(`${pascoa(ano)}T00:00:00Z`);
  const movel = (dias: number) => isoUtc(p + dias * DIA_MS);
  const lista: [string, string, OrigemDoFeriado][] = [
    [`${ano}-01-01`, "Confraternização Universal", "nacional"],
    [movel(-48), "Carnaval", "facultativo"],
    [movel(-47), "Carnaval", "facultativo"],
    [movel(-2), "Sexta-feira Santa", "nacional"],
    [`${ano}-04-21`, "Tiradentes", "nacional"],
    [`${ano}-05-01`, "Dia do Trabalho", "nacional"],
    [movel(60), "Corpus Christi", "facultativo"],
    [`${ano}-09-07`, "Independência do Brasil", "nacional"],
    [`${ano}-10-12`, "Nossa Senhora Aparecida", "nacional"],
    [`${ano}-11-02`, "Finados", "nacional"],
    [`${ano}-11-15`, "Proclamação da República", "nacional"],
    ...(ano >= 2024 ? [[`${ano}-11-20`, "Dia Nacional de Zumbi e da Consciência Negra", "nacional"] as [string, string, OrigemDoFeriado]] : []),
    [`${ano}-12-25`, "Natal", "nacional"],
  ];

  const porDia = new Map<string, Feriado>();
  for (const [dia, nome, origem] of lista) {
    const ja = porDia.get(dia);
    if (ja) ja.nome = `${ja.nome} e ${nome}`;
    else porDia.set(dia, { dia, nome, origem });
  }
  return [...porDia.values()].sort((x, y) => (x.dia < y.dia ? -1 : x.dia > y.dia ? 1 : 0));
}

export function feriadosNacionaisEntre(deAno: number, ateAno: number): Feriado[] {
  const saida: Feriado[] = [];
  for (let a = deAno; a <= ateAno; a++) saida.push(...feriadosNacionaisDoAno(a));
  return saida;
}

export const ANOS_CALCULADOS_A_FRENTE = 2;

export function completarComNacionais<T extends { dia: string }>(
  linhas: readonly T[],
  opcoes: { anoAtual?: number } = {}
): (T | Feriado)[] {
  const anoAtual = opcoes.anoAtual ?? new Date().getFullYear();
  const anos = linhas.map((l) => Number(String(l.dia).slice(0, 4))).filter((a) => Number.isInteger(a) && a > 1900);
  const deAno = Math.min(anoAtual, ...anos);
  const ateAno = Math.max(anoAtual + ANOS_CALCULADOS_A_FRENTE, ...anos);
  const naTabela = new Set(linhas.map((l) => String(l.dia).slice(0, 10)));
  const acrescentar: Feriado[] = [];
  for (let a = deAno; a <= ateAno; a++) {
    const doAno = feriadosNacionaisDoAno(a);
    if (doAno.some((f) => naTabela.has(f.dia))) continue;
    acrescentar.push(...doAno);
  }
  if (!acrescentar.length) return [...linhas];
  return [...linhas, ...acrescentar].sort((x, y) => (x.dia < y.dia ? -1 : x.dia > y.dia ? 1 : 0));
}

export const DIAS_DE_COBERTURA = 90;

export function coberturaDaTabela(ultimoDia: string | null, hoje: string, dias: number = DIAS_DE_COBERTURA): { cobre: boolean; limite: string } {
  const h = Date.parse(`${hoje.slice(0, 10)}T00:00:00Z`);
  const limite = Number.isNaN(h) ? hoje.slice(0, 10) : isoUtc(h + dias * DIA_MS);
  return { cobre: !!ultimoDia && ultimoDia.slice(0, 10) >= limite, limite };
}

export const FERIADOS_NACIONAIS: readonly Feriado[] = feriadosNacionaisEntre(2024, 2027);

export const FERIADOS_SEMENTE: readonly Feriado[] = [...FERIADOS_DA_PLANILHA, ...FERIADOS_NACIONAIS];

export function calendarioDaPlanilha(lista: readonly Feriado[] = FERIADOS_SEMENTE): CalendarioDeFeriados {
  return calendarioDeFeriados(lista.filter((f) => f.origem === "planilha_controladoria").map((f) => f.dia));
}

export function calendarioCompleto(lista: readonly Feriado[] = FERIADOS_SEMENTE, extras: Iterable<string> = []): CalendarioDeFeriados {
  return calendarioDeFeriados([...lista.map((f) => f.dia), ...extras]);
}

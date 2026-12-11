import { semDataDefinida } from "./fila";

export interface FichaNaFila {
  ficha: number;
  versao: number;
  seq: number;

  repeticao?: number | null;

  entrega_no_dia?: boolean | null;

  entrega_a_partir_de?: string | null;
}

export interface Capacidade {

  padrao: number;

  excecoes: ReadonlyMap<string, number>;
}

export interface LugarNaFila {

  dia: number;

  data: string;

  posicaoNoDia: number;
}

export interface DiaDaFila {
  dia: number;
  data: string;

  fichas: FichaNaFila[];

  capacidade: number;

  fechadoPor: "capacidade" | "marca" | "fim-da-fila";

  jaEntregues?: number;
}

export interface FilaEmDias {
  dias: DiaDaFila[];

  lugarDe: Map<string, LugarNaFila>;
}

export const chaveDaFicha = (f: FichaNaFila): string =>
  f.repeticao ? `${f.ficha}|${f.versao}|${f.seq}|r${f.repeticao}` : `${f.ficha}|${f.versao}|${f.seq}`;

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function ehDiaUtil(d: Date, feriados: ReadonlySet<string>): boolean {
  const semana = d.getDay();
  if (semana === 0 || semana === 6) return false;
  return !feriados.has(iso(d));
}

export function dividirEmDias(
  fila: readonly FichaNaFila[],
  capacidade: Capacidade,
  cortes: ReadonlySet<string>,
  opcoes: { de: string; feriados?: ReadonlySet<string>; entreguesHoje?: number }
): FilaEmDias {
  const feriados = opcoes.feriados ?? new Set<string>();
  const dias: DiaDaFila[] = [];
  const lugarDe = new Map<string, LugarNaFila>();
  if (fila.length === 0) return { dias, lugarDe };

  const cursor = new Date(`${opcoes.de}T12:00:00`);
  if (Number.isNaN(cursor.getTime())) return { dias, lugarDe };

  const MAXIMO_DIAS = 400;
  let numeroDoDia = 0;

  const pendentes = [...fila];
  const valeNoDia = (f: FichaNaFila, data: string) =>
    !f.entrega_a_partir_de || entregaPelaFila(data, { entrega_no_dia: f.entrega_no_dia }, feriados).data >= f.entrega_a_partir_de;
  let voltas = 0;

  while (pendentes.length > 0 && numeroDoDia < MAXIMO_DIAS && voltas++ < MAXIMO_DIAS * 3) {
    while (!ehDiaUtil(cursor, feriados)) cursor.setDate(cursor.getDate() + 1);
    const data = iso(cursor);
    const capacidadeDoDia = capacidade.excecoes.get(data) ?? capacidade.padrao;

    const jaEntregues = numeroDoDia === 0 && data === opcoes.de ? Math.max(0, opcoes.entreguesHoje ?? 0) : 0;
    const cabe = Math.max(0, capacidadeDoDia - jaEntregues);
    const algumaVale = pendentes.some((f) => valeNoDia(f, data));
    if (cabe > 0 && !algumaVale) {
      cursor.setDate(cursor.getDate() + 1);
      continue;
    }
    numeroDoDia++;

    const doDia: FichaNaFila[] = [];
    let fechadoPor: DiaDaFila["fechadoPor"] = "fim-da-fila";

    if (cabe > 0) {
      let k = 0;
      while (k < pendentes.length && doDia.length < cabe) {
        const f = pendentes[k];
        if (!valeNoDia(f, data)) {
          k++;
          continue;
        }
        pendentes.splice(k, 1);
        doDia.push(f);
        lugarDe.set(chaveDaFicha(f), {
          dia: numeroDoDia,
          data,
          posicaoNoDia: doDia.length,
        });

        if (cortes.has(chaveDaFicha(f))) {
          fechadoPor = "marca";
          break;
        }
      }
      if (fechadoPor !== "marca" && doDia.length >= cabe && pendentes.length > 0) {
        fechadoPor = "capacidade";
      }
    } else {
      fechadoPor = "capacidade";
    }

    dias.push({ dia: numeroDoDia, data, fichas: doDia, capacidade: cabe, fechadoPor, ...(jaEntregues ? { jaEntregues } : {}) });
    cursor.setDate(cursor.getDate() + 1);
  }

  return { dias, lugarDe };
}

export const HORA_PADRAO_DE_ENTREGA = "08:30";

export function entregaPelaFila(
  diaProgramado: string,
  f: { entrega_no_dia?: boolean | null; entrega_hora?: string | null },
  feriados: ReadonlySet<string> = new Set()
): { data: string; hora: string | null; mesmoDia: boolean } {
  if (f.entrega_no_dia) {
    return { data: diaProgramado, hora: f.entrega_hora?.trim() || null, mesmoDia: true };
  }
  const d = new Date(`${diaProgramado}T12:00:00`);
  if (Number.isNaN(d.getTime())) return { data: diaProgramado, hora: HORA_PADRAO_DE_ENTREGA, mesmoDia: false };
  do {
    d.setDate(d.getDate() + 1);
  } while (!ehDiaUtil(d, feriados));
  return { data: iso(d), hora: HORA_PADRAO_DE_ENTREGA, mesmoDia: false };
}

export function entregaDaFicha(
  lugar: { data: string } | null | undefined,
  f: { entrega_no_dia?: boolean | null; entrega_hora?: string | null; sem_data_motivo?: string | null },
  feriados: ReadonlySet<string> = new Set()
): { data: string; hora: string | null; mesmoDia: boolean } | null {
  if (!lugar || semDataDefinida(f)) return null;
  return entregaPelaFila(lugar.data, f, feriados);
}

export function conflitoDePrazo(
  pedida: string | null,
  pelaCapacidade: string | null
): { atrasa: boolean; dias: number } {
  if (!pedida || !pelaCapacidade) return { atrasa: false, dias: 0 };
  const a = new Date(`${pedida}T12:00:00`).getTime();
  const b = new Date(`${pelaCapacidade}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return { atrasa: false, dias: 0 };
  const dias = Math.round((b - a) / 86_400_000);
  return { atrasa: dias > 0, dias };
}

export function ordemComAPartirDe<T extends FichaNaFila>(
  fila: readonly T[],
  marcada: T,
  capacidade: Capacidade,
  cortes: ReadonlySet<string>,
  opcoes: { de: string; feriados?: ReadonlySet<string>; entreguesHoje?: number }
): T[] {
  const chave = chaveDaFicha(marcada);
  const { lugarDe } = dividirEmDias(fila, capacidade, cortes, opcoes);
  const dia = lugarDe.get(chave)?.dia;
  if (dia === undefined) return [...fila];
  const sem = fila.filter((f) => chaveDaFicha(f) !== chave);
  const atual = fila.find((f) => chaveDaFicha(f) === chave) ?? marcada;
  let k = sem.findIndex((f) => (lugarDe.get(chaveDaFicha(f))?.dia ?? Infinity) >= dia);
  if (k < 0) k = sem.length;
  return [...sem.slice(0, k), atual, ...sem.slice(k)];
}

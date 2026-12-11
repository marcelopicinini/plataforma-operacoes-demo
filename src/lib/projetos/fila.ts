import type { Estado, Ficha } from "./tipos";
import { FONTE_OFICIAL_DESDE } from "./corte";
import { diasCorridos, faixaComOCliente } from "./cabecalhoDoEngenharia";

export const NA_PROGRAMACAO: Estado[] = ["aguardando", "desenvolvendo"];

export const semDataDefinida = (f: { sem_data_motivo?: string | null }): boolean =>
  (f.sem_data_motivo ?? "").trim() !== "";

export function entregaPrevista(
  entrada: string,
  diasUteis: number,
  feriados: Set<string> = new Set()
): string {
  const d = new Date(`${entrada}T12:00:00`);
  if (Number.isNaN(d.getTime())) return entrada;

  let restam = Math.max(0, Math.round(diasUteis));
  if (restam === 0) return entrada;
  while (restam > 0) {
    d.setDate(d.getDate() + 1);
    if (ehDiaUtil(d, feriados)) restam--;
  }
  return iso(d);
}

export function diasUteisEntre(de: string, ate: string, feriados: Set<string> = new Set()): number {
  const a = new Date(`${de}T12:00:00`);
  const b = new Date(`${ate}T12:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  const sinal = b < a ? -1 : 1;
  let conta = 0;
  const passo = new Date(a);
  while (iso(passo) !== iso(b)) {
    passo.setDate(passo.getDate() + sinal);
    if (ehDiaUtil(passo, feriados)) conta++;
  }
  return conta * sinal;
}

function ehDiaUtil(d: Date, feriados: Set<string>): boolean {
  const semana = d.getDay();
  if (semana === 0 || semana === 6) return false;
  return !feriados.has(iso(d));
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const hojeLocal = (agora: Date = new Date()) =>
  new Date(agora.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);

export type SituacaoDoPrazo = "sem_prazo" | "no_prazo" | "hoje" | "atrasada";

export function situacaoDoPrazo(
  f: { entrega_prevista: string | null; estado: Estado },
  hoje: string,
  aberto: (e: Estado) => boolean
): SituacaoDoPrazo {
  if (!aberto(f.estado)) return "sem_prazo";
  if (!f.entrega_prevista) return "sem_prazo";
  if (f.entrega_prevista < hoje) return "atrasada";
  if (f.entrega_prevista === hoje) return "hoje";
  return "no_prazo";
}

export function ordenarFila<T extends {
  prioridade: number | null;
  entrega_prevista: string | null;
  entrada_em: string;
  ficha: number;
  seq: number;
  sem_data_motivo?: string | null;
}>(fichas: T[]): T[] {
  return [...fichas].sort((a, b) => {

    const sa = (a.sem_data_motivo ?? "").trim() !== "";
    const sb2 = (b.sem_data_motivo ?? "").trim() !== "";
    if (sa !== sb2) return sa ? 1 : -1;
    const pa = a.prioridade ?? Number.MAX_SAFE_INTEGER;
    const pb = b.prioridade ?? Number.MAX_SAFE_INTEGER;
    if (pa !== pb) return pa - pb;

    const da = a.entrega_prevista ?? "9999-12-31";
    const db = b.entrega_prevista ?? "9999-12-31";
    if (da !== db) return da < db ? -1 : 1;
    if (a.entrada_em !== b.entrada_em) return a.entrada_em < b.entrada_em ? -1 : 1;
    if (a.ficha !== b.ficha) return a.ficha - b.ficha;
    return a.seq - b.seq;
  });
}

export type ContadoresDaFila = {
  total: number;
  atrasadas: number;
  paraHoje: number;
  naBancada: number;
  porMotivo: { motivo: string; quantas: number }[];
};

export function contadoresDaFila(
  fichas: { motivo: string; estado: Estado; entrega_prevista: string | null }[],
  hoje: string,
  aberto: (e: Estado) => boolean
): ContadoresDaFila {
  const porMotivo = new Map<string, number>();
  let atrasadas = 0;
  let paraHoje = 0;
  let naBancada = 0;
  for (const f of fichas) {
    porMotivo.set(f.motivo, (porMotivo.get(f.motivo) ?? 0) + 1);
    if (f.estado === "desenvolvendo") naBancada++;
    const s = situacaoDoPrazo(f, hoje, aberto);
    if (s === "atrasada") atrasadas++;
    if (s === "hoje") paraHoje++;
  }
  return {
    total: fichas.length,
    atrasadas,
    paraHoje,
    naBancada,
    porMotivo: [...porMotivo.entries()]
      .map(([motivo, quantas]) => ({ motivo, quantas }))
      .sort((a, b) => b.quantas - a.quantas),
  };
}

export function esperandoCliente<T extends { enviada_em: string | null; estado: Estado }>(
  fichas: T[],
  hoje: string,
  desdeEnvio: string | null = null
): { cobrar: { ficha: T; diasEsperando: number }[]; decidir: { ficha: T; diasEsperando: number }[]; foraDoCorte: number } {
  const comOCliente = fichas.filter((f) => f.estado === "aguardando_retorno" && f.enviada_em);
  const noCorte = desdeEnvio
    ? comOCliente.filter((f) => (f.enviada_em as string) >= desdeEnvio)
    : comOCliente;

  const naFaixa = (faixa: "cobrar" | "decidir") =>
    noCorte
      .filter((f) => faixaComOCliente(f, hoje) === faixa)
      .map((f) => ({ ficha: f, diasEsperando: diasCorridos(f.enviada_em, hoje) as number }))
      .sort((a, b) => b.diasEsperando - a.diasEsperando);

  return { cobrar: naFaixa("cobrar"), decidir: naFaixa("decidir"), foraDoCorte: comOCliente.length - noCorte.length };
}

export const COBRANCA_VALE_DESDE = FONTE_OFICIAL_DESDE;

export function separarNoCorte<T extends { entrada_em: string }>(
  fichas: T[],
  desde: string = COBRANCA_VALE_DESDE
): { recentes: T[]; antigas: T[] } {
  const recentes: T[] = [];
  const antigas: T[] = [];
  for (const f of fichas) (f.entrada_em >= desde ? recentes : antigas).push(f);
  return { recentes, antigas };
}

export function pendenciaDoPassado(
  f: { estado: Estado; enviada_em: string | null; entrada_em: string },
  desde: string = COBRANCA_VALE_DESDE
): boolean {
  return f.estado === "aguardando_retorno" && (f.enviada_em ?? f.entrada_em) < desde;
}

export function cicloDoEngenharia(f: Ficha, feriados?: Set<string>): number | null {
  if (!f.enviada_em) return null;
  return diasUteisEntre(f.entrada_em, f.enviada_em, feriados);
}

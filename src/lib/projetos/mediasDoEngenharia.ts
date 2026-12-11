import { juntarSeries, mediaMovel, tendencia, type DiaES } from "@/lib/dw/producao";
import { diaNoEngenharia } from "./indicadoresGestao";

export const JANELAS_DA_MEDIA = [7, 30, 90] as const;
export type JanelaDaMedia = (typeof JANELAS_DA_MEDIA)[number];
export const JANELA_PADRAO: JanelaDaMedia = 30;

export interface FichaDaMedia {
  entrada_em: string;
  eng_fim: string | null;
  enviada_em: string | null;
}

export interface RepeticaoDaMedia {
  entrada_em: string;
  eng_fim?: string | null;
  entregue_em?: string | null;
  estado: string;
}

const somarDias = (iso: string, n: number): string => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function janelaDe(hoje: string, dias: number): { de: string; ate: string } {
  const ate = somarDias(hoje, -1);
  return { de: somarDias(ate, -(dias - 1)), ate };
}

export function diaDoDesenvolvimento(f: FichaDaMedia): string | null {
  if (f.eng_fim) return diaNoEngenharia(f.eng_fim);
  if (f.enviada_em) return f.enviada_em.slice(0, 10);
  return null;
}

export function diaDaRepeticaoFeita(r: RepeticaoDaMedia): string | null {
  if (r.estado === "cancelado") return null;
  if (r.eng_fim) return diaNoEngenharia(r.eng_fim);
  if (r.entregue_em) return r.entregue_em.slice(0, 10);
  return null;
}

export function serieDoEngenharia(
  fichas: readonly FichaDaMedia[],
  repeticoes: readonly RepeticaoDaMedia[],
  janela: { de: string; ate: string }
): DiaES[] {
  const entrou = new Map<string, number>();
  const saiu = new Map<string, number>();
  const cabe = (d: string | null): d is string => !!d && d >= janela.de && d <= janela.ate;
  const mais = (m: Map<string, number>, d: string) => m.set(d, (m.get(d) ?? 0) + 1);
  for (const f of fichas) {
    const e = (f.entrada_em ?? "").slice(0, 10);
    if (cabe(e)) mais(entrou, e);
    const s = diaDoDesenvolvimento(f);
    if (cabe(s)) mais(saiu, s);
  }
  for (const r of repeticoes) {
    const e = (r.entrada_em ?? "").slice(0, 10);
    if (cabe(e)) mais(entrou, e);
    const s = diaDaRepeticaoFeita(r);
    if (cabe(s)) mais(saiu, s);
  }

  for (let d = janela.de; d <= janela.ate; d = somarDias(d, 1)) if (!entrou.has(d)) entrou.set(d, 0);
  return juntarSeries(entrou, saiu);
}

export interface MediasDoEngenharia {
  solicitacoesPorDia: number;
  desenvolvimentosPorDia: number;

  tendencia: number;
  diasComAtividade: number;
  diasNaJanela: number;
  solicitacoes: number;
  desenvolvimentos: number;
}

export function mediasDoEngenharia(serie: DiaES[]): MediasDoEngenharia {
  const n = serie.length;
  return {
    solicitacoesPorDia: mediaMovel(serie, "entrou", n),
    desenvolvimentosPorDia: mediaMovel(serie, "saiu", n),
    tendencia: tendencia(serie, n),
    diasComAtividade: serie.filter((d) => d.entrou > 0 || d.saiu > 0).length,
    diasNaJanela: n,
    solicitacoes: serie.reduce((s, d) => s + d.entrou, 0),
    desenvolvimentos: serie.reduce((s, d) => s + d.saiu, 0),
  };
}

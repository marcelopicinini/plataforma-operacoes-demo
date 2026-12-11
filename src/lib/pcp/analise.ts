import { ItemProgramacao } from "./parse";
import { ItemEstimado, ParamsLinha } from "./estimativa";

export function parseDataBR(s: string, base: Date): Date | null {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (!m) return null;
  const dia = parseInt(m[1], 10);
  const mes = parseInt(m[2], 10) - 1;
  let ano = m[3] ? parseInt(m[3], 10) : base.getFullYear();
  if (ano < 100) ano += 2000;
  const d = new Date(ano, mes, dia, 0, 0, 0, 0);

  if (!m[3]) {
    const diffDias = (d.getTime() - base.getTime()) / 86_400_000;
    if (diffDias < -120) d.setFullYear(ano + 1);
  }
  return d;
}

export type Risco = "verde" | "amarelo" | "vermelho" | "sem-data";

export interface RiscoEntrega {
  indice: number;
  op: string;
  item: string;
  entrega: string;
  fimEstimado: string;
  diasFolga: number | null;
  risco: Risco;
}

export interface ResumoRisco {
  linhas: RiscoEntrega[];
  verde: number;
  amarelo: number;
  vermelho: number;
  semData: number;
}

export function analisarEntregas(
  itens: ItemProgramacao[],
  estimativas: ItemEstimado[],
  base: Date
): ResumoRisco {
  const linhas: RiscoEntrega[] = itens.map((it, i) => {
    const est = estimativas[i];
    const prometida = parseDataBR(it.dtTermino, base);
    const fim = est ? parseDataBR(est.fim, base) : null;

    let diasFolga: number | null = null;
    let risco: Risco = "sem-data";
    if (prometida && fim) {
      diasFolga = Math.round((prometida.getTime() - fim.getTime()) / 86_400_000);
      risco = diasFolga < 0 ? "vermelho" : diasFolga <= 1 ? "amarelo" : "verde";
    }

    return {
      indice: i,
      op: it.op,
      item: it.item,
      entrega: it.dtTermino,
      fimEstimado: est?.fim ?? "",
      diasFolga,
      risco,
    };
  });

  return {
    linhas,
    verde: linhas.filter((l) => l.risco === "verde").length,
    amarelo: linhas.filter((l) => l.risco === "amarelo").length,
    vermelho: linhas.filter((l) => l.risco === "vermelho").length,
    semData: linhas.filter((l) => l.risco === "sem-data").length,
  };
}

export interface FerramentaFragmentada {
  ferramenta: string;
  blocos: number;
  setupsExtras: number;
}

export interface AnaliseSetups {
  setupsAtuais: number;
  setupsMinimos: number;
  setupsEvitaveis: number;
  minutosEvitaveis: number | null;
  fragmentadas: FerramentaFragmentada[];
}

export function analisarSetups(
  itens: ItemProgramacao[],
  params: ParamsLinha | null
): AnaliseSetups {
  const blocosPorFerr = new Map<string, number>();
  let setupsAtuais = 0;
  let anterior: string | null = null;

  for (const it of itens) {
    const f = it.ferramenta.trim();
    if (f === "") continue;
    if (f !== anterior) {
      setupsAtuais++;
      blocosPorFerr.set(f, (blocosPorFerr.get(f) ?? 0) + 1);
    }
    anterior = f;
  }

  const setupsMinimos = blocosPorFerr.size;
  const setupsEvitaveis = Math.max(0, setupsAtuais - setupsMinimos);

  const fragmentadas: FerramentaFragmentada[] = [...blocosPorFerr.entries()]
    .map(([ferramenta, blocos]) => ({ ferramenta, blocos, setupsExtras: blocos - 1 }))
    .filter((f) => f.setupsExtras > 0)
    .sort((a, b) => b.setupsExtras - a.setupsExtras);

  const economiaPorTroca = params ? Math.max(0, params.paradaMin - params.setupMin) : 0;

  return {
    setupsAtuais,
    setupsMinimos,
    setupsEvitaveis,
    minutosEvitaveis: params ? setupsEvitaveis * economiaPorTroca : null,
    fragmentadas,
  };
}

export interface CargaDia {
  dia: number;
  ops: number;
  pecas: number;
  minutos: number;
}

export function cargaPorDia(
  itens: ItemProgramacao[],
  estimativas: ItemEstimado[]
): CargaDia[] {
  const mapa = new Map<number, CargaDia>();
  estimativas.forEach((est, i) => {
    const atual = mapa.get(est.dia) ?? { dia: est.dia, ops: 0, pecas: 0, minutos: 0 };
    atual.ops += 1;
    atual.pecas += itens[i]?.qtdPrev ?? 0;
    atual.minutos += est.duracaoMin;
    mapa.set(est.dia, atual);
  });
  return [...mapa.values()].sort((a, b) => a.dia - b.dia);
}

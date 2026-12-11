export type SituacaoPrazo =
  | "sem-data"
  | "no-prazo"
  | "atencao"
  | "possivel-atraso"
  | "vai-atrasar";

export const FAIXA_ATENCAO_DIAS = 0.5;
export const FAIXA_POSSIVEL_DIAS = 1;

export function situacaoDoPrazo(folgaDias: number | null | undefined): SituacaoPrazo {
  if (folgaDias === null || folgaDias === undefined || !Number.isFinite(folgaDias)) {
    return "sem-data";
  }
  if (folgaDias >= 0) return "no-prazo";
  const atraso = -folgaDias;
  if (atraso <= FAIXA_ATENCAO_DIAS) return "atencao";
  if (atraso <= FAIXA_POSSIVEL_DIAS) return "possivel-atraso";
  return "vai-atrasar";
}

export interface AparenciaPrazo {

  rotulo: string;

  curto: string;

  classe: string;

  borda: string;

  explica: string;
}

export const PRAZO: Record<SituacaoPrazo, AparenciaPrazo> = {
  "sem-data": {
    rotulo: "sem data",
    curto: "sem data",
    classe: "text-slate-400",
    borda: "border-l-slate-300 dark:border-l-slate-600",
    explica: "O ERP não mandou data de entrega desta OP. Não é o mesmo que estar no prazo.",
  },
  "no-prazo": {
    rotulo: "no prazo",
    curto: "no prazo",
    classe: "text-emerald-700 dark:text-emerald-400",
    borda: "border-l-emerald-500",
    explica: "Termina antes da data prometida.",
  },
  atencao: {
    rotulo: "atenção",
    curto: "atenção",
    classe: "text-sky-700 dark:text-sky-400",
    borda: "border-l-sky-400",
    explica:
      `Termina no dia prometido, até meio dia depois da virada (${FAIXA_ATENCAO_DIAS} d). ` +
      "Cumpre a promessa; só não sobra folga.",
  },
  "possivel-atraso": {
    rotulo: "possível atraso",
    curto: "possível atraso",
    classe: "text-amber-700 dark:text-amber-400",
    borda: "border-l-amber-400",
    explica:
      `Passa de ${FAIXA_ATENCAO_DIAS} d e não chega a ${FAIXA_POSSIVEL_DIAS} d além do prometido. ` +
      "Um turno bom resolve; um imprevisto atrasa.",
  },
  "vai-atrasar": {
    rotulo: "vão atrasar",
    curto: "vão atrasar",
    classe: "text-red-600 dark:text-red-400",
    borda: "border-l-red-500",
    explica:
      `Passa de ${FAIXA_POSSIVEL_DIAS} dia além do prometido. Não fecha sem alguém decidir algo: ` +
      "furar a fila, hora extra ou renegociar a data.",
  },
};

export const ORDEM_DAS_FAIXAS: SituacaoPrazo[] = [
  "vai-atrasar",
  "possivel-atraso",
  "atencao",
  "no-prazo",
  "sem-data",
];

export function folgaCurta(folgaDias: number | null | undefined): string {
  if (situacaoDoPrazo(folgaDias) === "sem-data") return "—";
  const abs = Math.abs(folgaDias as number);
  if (abs < 1) return `${Math.round(abs * 24)} h`;
  return `${abs.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} d`;
}

export function folgaEmPalavras(folgaDias: number | null | undefined): string {
  const s = situacaoDoPrazo(folgaDias);
  if (s === "sem-data") return "sem data";
  const d = folgaDias as number;
  if (d >= 0) {
    if (d < 1) return `folga ${Math.round(d * 24)} h`;
    return `folga ${d.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} d`;
  }
  const atraso = -d;
  if (atraso < 1) return `${Math.round(atraso * 24)} h além do prazo`;
  return `${atraso.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} d além do prazo`;
}

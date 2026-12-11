export type RegraDaPerda = "real_com_piso" | "real" | "cadastro" | "linha";

export const REGRA_DA_PERDA_PADRAO: RegraDaPerda = "cadastro";

export interface PerdaReal {
  familia: string;

  realizado: number;

  refugo: number;

  fora: number;
  ops: number;

  pct: number | null;
}

export const FAIXAS_DE_LOTE: readonly { de: number; ate: number; rotulo: string }[] = [
  { de: 0, ate: 300, rotulo: "até 300 pç" },
  { de: 300, ate: 600, rotulo: "300 a 600 pç" },
  { de: 600, ate: 1200, rotulo: "600 a 1.200 pç" },
  { de: 1200, ate: 2500, rotulo: "1.200 a 2.500 pç" },
  { de: 2500, ate: Infinity, rotulo: "acima de 2.500 pç" },
];

export interface PerdaDaFaixa {
  rotulo: string;
  de: number;
  ate: number;
  ops: number;
  realizado: number;
  refugo: number;
  fora: number;
  pct: number | null;
}

export function ajustarPeloLote(perdaFamilia: number, lote: number | null, faixas: { faixas: PerdaDaFaixa[]; geral: number | null } | null): number {
  if (lote === null || !(lote > 0) || !faixas || !faixas.geral) return perdaFamilia;
  const f = faixas.faixas.find((x) => lote >= x.de && lote < x.ate);
  if (!f || f.pct === null) return perdaFamilia;
  return perdaFamilia * (f.pct / faixas.geral);
}

export interface CandidatasDePerda {

  realFamilia: number | null;

  realSimilar: number | null;

  realAjustada: number | null;

  cadastro: number | null;

  piso: number | null;

  ped: number | null;

  linha: number | null;
}

export interface PerdaEscolhida {
  valor: number;

  qual: keyof CandidatasDePerda | "nenhuma";
  fonte: string;
}

const ROTULO: Record<keyof CandidatasDePerda, string> = {
  realFamilia: "perda real da família no ERP",
  realSimilar: "perda real da família similar no ERP",
  realAjustada: "perda real ajustada pelo lote do cliente",
  cadastro: "perda do cadastro da família de preço",
  piso: "piso de perda da família de preço",
  ped: "perda estimada pelo P&D",
  linha: "perda da linha da tabela (planilha)",
};

const valida = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0 && x < 1;

export function escolherPerda(c: CandidatasDePerda, regra: RegraDaPerda): PerdaEscolhida {
  const pega = (k: keyof CandidatasDePerda): PerdaEscolhida | null => (valida(c[k]) ? { valor: c[k] as number, qual: k, fonte: ROTULO[k] } : null);
  const real = pega("realAjustada") ?? pega("realFamilia") ?? pega("realSimilar");
  const reserva = () => pega("cadastro") ?? pega("ped") ?? pega("linha");
  let r: PerdaEscolhida | null = null;
  if (regra === "real_com_piso") {
    if (real && valida(c.piso) && c.piso > real.valor) r = { valor: c.piso, qual: "piso", fonte: `${ROTULO.piso} (a real, ${(real.valor * 100).toFixed(1)} %, ficou abaixo)` };
    else r = real ?? reserva();
  } else if (regra === "real") r = real ?? reserva();
  else if (regra === "cadastro") r = pega("cadastro") ?? pega("linha") ?? pega("ped") ?? real;
  else r = pega("linha") ?? pega("cadastro") ?? pega("ped") ?? real;
  return r ?? { valor: 0, qual: "nenhuma", fonte: "sem perda conhecida (nem real, nem cadastro, nem P&D)" };
}

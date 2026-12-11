import { SEM_FIM_DE_SEMANA } from "./calendario";

export const JORNADA_PADRAO = { horaInicio: "07:30", jornadaHoras: 8.5 };

export const DIA_PADRAO = {
  inicioDeDiaMin: 0,
  fimDeDiaMin: 0,
  intercalaIntervalo: true,
  intervaloMin: 60,

  calendario: SEM_FIM_DE_SEMANA,
};

export function horaParaMinutos(hhmm: string): number {
  const [h, m] = (hhmm ?? "").split(":").map((x) => parseInt(x, 10));
  return (Number.isFinite(h) ? h : 7) * 60 + (Number.isFinite(m) ? m : 30);
}

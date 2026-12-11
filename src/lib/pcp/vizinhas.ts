import type { OperacaoRoteiro } from "./roteiro";
import type { EtapaFeita } from "./etapaFeita";

export type Vizinha = {

  operacao: OperacaoRoteiro;

  impossivel: boolean;

  horas: number | null;
};

export type Vizinhas = {
  anterior: Vizinha | null;
  seguinte: Vizinha | null;

  semRoteiro: boolean;

  anteriorFeita: boolean;

  anteriorFeitaNa?: EtapaFeita | null;
};

export const PRIMEIRA_SEQ_DE_PRODUCAO = 20;

const HORA = 1000 * 60 * 60;

export function vizinhasNoRoteiro(
  roteiro: OperacaoRoteiro[],
  seq: number
): Vizinhas {
  const ordenado = [...roteiro].sort((a, b) => a.seq - b.seq);
  const eu = ordenado.find((o) => o.seq === seq) ?? null;
  const antes = ordenado.filter((o) => o.seq < seq);
  const depois = ordenado.filter((o) => o.seq > seq);

  const anterior = antes.length > 0 ? antes[antes.length - 1] : null;
  const seguinte = depois.length > 0 ? depois[0] : null;

  return {
    semRoteiro: ordenado.length === 0,
    anteriorFeita: ordenado.length > 0 && !anterior && seq > PRIMEIRA_SEQ_DE_PRODUCAO,
    anterior: anterior
      ? {
          operacao: anterior,

          impossivel: Boolean(
            anterior.fim && eu?.inicio && anterior.fim.getTime() > eu.inicio.getTime()
          ),
          horas:
            anterior.fim && eu?.inicio
              ? (eu.inicio.getTime() - anterior.fim.getTime()) / HORA
              : null,
        }
      : null,
    seguinte: seguinte
      ? {
          operacao: seguinte,

          impossivel: Boolean(
            eu?.fim && seguinte.inicio && eu.fim.getTime() > seguinte.inicio.getTime()
          ),
          horas:
            eu?.fim && seguinte.inicio
              ? (seguinte.inicio.getTime() - eu.fim.getTime()) / HORA
              : null,
        }
      : null,
  };
}

export function folgaEmTexto(horas: number | null): string {
  if (horas === null) return "—";
  const abs = Math.abs(horas);
  const sinal = horas < 0 ? "−" : "";
  if (abs < 1) return `${sinal}${Math.round(abs * 60)} min`;
  if (abs < 48) return `${sinal}${abs.toFixed(abs < 10 ? 1 : 0)} h`;
  return `${sinal}${Math.round(abs / 24)} d`;
}

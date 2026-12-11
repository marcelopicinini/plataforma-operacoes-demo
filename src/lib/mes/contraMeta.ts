export const TOLERANCIA_DA_META = 0.05;

export function metaDeVelocidade(
  padraoDoMixDeHoje: number | null | undefined,
  cadastradaNaAba: number | null | undefined
): number | null {
  if (padraoDoMixDeHoje !== null && padraoDoMixDeHoje !== undefined && padraoDoMixDeHoje > 0) {
    return padraoDoMixDeHoje;
  }
  return cadastradaNaAba ?? null;
}

export type SituacaoContraMeta = "melhor" | "na_meta" | "pior";

export type VereditoContraMeta = {
  situacao: SituacaoContraMeta;

  desvio: number;

  frase: string;
};

export function contraMeta(
  real: number,
  meta: number | null | undefined,
  menorEhMelhor: boolean,
  formatar: (n: number) => string
): VereditoContraMeta | null {
  if (meta === null || meta === undefined || meta === 0) return null;
  const desvioComSinal = (real - meta) / meta;
  const desvio = Math.abs(desvioComSinal);
  if (desvio < TOLERANCIA_DA_META) {
    return { situacao: "na_meta", desvio, frase: "na meta" };
  }
  const ruim = menorEhMelhor ? desvioComSinal > 0 : desvioComSinal < 0;
  const palavra = desvioComSinal > 0 ? "acima" : "abaixo";
  return {
    situacao: ruim ? "pior" : "melhor",
    desvio,

    frase: `${formatar(Math.abs(real - meta))} ${palavra} da meta (${Math.round(desvio * 100)}%)`,
  };
}

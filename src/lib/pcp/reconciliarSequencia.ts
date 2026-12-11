import { conciliar, chaveDaOperacao, type OperacaoConciliada } from "./conciliar";
import type { MaquinaProgramacao } from "./parse";
import type { OperacaoSequencia } from "./useSequencia";

const soDigitos = (v: unknown): string => String(v ?? "").replace(/\D/g, "");

export type NovaParaGravar = OperacaoConciliada & {

  roteiroMudou: boolean;
};

export interface Reconciliacao {

  paraGravar: NovaParaGravar[];

  movidas: number;

  concluidasPeloTxt: OperacaoSequencia[];

  orfasDeVerdade: OperacaoSequencia[];
}

export function reconciliarSequencia(
  maquinas: MaquinaProgramacao[],
  sequencia: OperacaoSequencia[]
): Reconciliacao {
  const { operacoes, orfas } = conciliar(maquinas, sequencia);

  const opsNoTxt = new Set<string>();
  for (const m of maquinas) for (const i of m.itens) opsNoTxt.add(soDigitos(i.op));
  const opsNaFila = new Set(sequencia.map((o) => soDigitos(o.op)));
  const chavesNaFila = new Set(sequencia.map((o) => chaveDaOperacao(o.op, o.seq)));

  const paraGravar: NovaParaGravar[] = operacoes
    .filter((o) => o.nova)
    .map((o) => ({ ...o, roteiroMudou: opsNaFila.has(soDigitos(o.op)) }));

  const chavesMovidas = new Set(
    paraGravar
      .map((o) => chaveDaOperacao(o.op, o.seq))
      .filter((k) => chavesNaFila.has(k))
  );

  const concluidasPeloTxt = orfas.filter(
    (o) => opsNoTxt.has(soDigitos(o.op)) && !chavesMovidas.has(chaveDaOperacao(o.op, o.seq))
  );
  const orfasDeVerdade = orfas.filter((o) => !opsNoTxt.has(soDigitos(o.op)));

  return { paraGravar, movidas: chavesMovidas.size, concluidasPeloTxt, orfasDeVerdade };
}

export const DIAS_DO_CARIMBO_DE_ROTEIRO = 3;

export function roteiroMudouHaPouco(iso: string | null | undefined, agora = Date.now()): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return false;
  return agora - t <= DIAS_DO_CARIMBO_DE_ROTEIRO * 86_400_000;
}

import { planoDaFabrica } from "./plano";
import { prazoPeloPlano } from "./prazoDoPlano";
import { situacaoDoPrazo } from "./prazo";
import { montarRoteiros, type EntradaRoteiro, type ResultadoRoteiro, type RoteiroOp } from "./roteiro";
import type { MaquinaProgramacao } from "./parse";

export interface EntradaCenario extends EntradaRoteiro {

  prazo?: "plano" | "roteiro";
}

export function aplicarPosicoes(
  maquinas: MaquinaProgramacao[],
  posicoes: Record<string, number>
): MaquinaProgramacao[] {
  if (Object.keys(posicoes).length === 0) return maquinas;
  return maquinas.map((m) => {
    const comPosicao = m.itens.map((it, i) => ({ it, i, p: posicoes[`${it.op}|${m.centro}`] ?? i }));
    if (!comPosicao.some((x) => x.p !== x.i)) return m;
    comPosicao.sort((a, b) => a.p - b.p || a.i - b.i);
    return { ...m, itens: comPosicao.map((x) => x.it) };
  });
}

export function montarCenario(entrada: EntradaCenario): ResultadoRoteiro {
  const r = montarRoteiros(entrada);
  if ((entrada.regra ?? "fila") !== "fila" || entrada.prazo === "roteiro") return r;

  const plano = planoDaFabrica(aplicarPosicoes(entrada.maquinas, entrada.posicoes ?? {}), entrada.configDe, {
    base: entrada.base,
    cortesPorCentro: entrada.cortes,
  });

  for (const ro of r.roteiros) {
    if (ro.emCiclo) continue;
    const p = prazoPeloPlano(plano, ro.op, entrada.configDe, entrada.base);

    if (!p) continue;
    const etapa = new Map(p.etapas.map((e) => [`${e.centro}|${e.seq}`, e]));
    for (const o of ro.operacoes) {
      const e = etapa.get(`${o.centro}|${o.seq}`);
      if (!e) continue;
      o.inicio = e.naFila.inicio;
      o.fim = e.naFila.fim;
      o.furouFila = e.furo;
    }
    ro.fimRoteiro = p.fimProducao;
    ro.fimComRevisao = p.fimComRevisao;
    ro.folgaDias = p.folgaDias;
    ro.furouFila = ro.operacoes.some((o) => o.furouFila);
  }

  const roteiros = [...r.roteiros].sort(ordemDoDiagnostico);
  const atrasadas = roteiros.filter((x) => x.folgaDias !== null && x.folgaDias < 0);
  const datas = r.operacoes.flatMap((o) => [o.inicio, o.fim]).filter((d): d is Date => d !== null);
  return {
    ...r,
    roteiros,
    porOp: new Map(roteiros.map((x) => [x.op, x])),
    furouFila: roteiros.filter((x) => x.furouFila).length,
    atrasadas: atrasadas.length,

    vaoAtrasar: roteiros.filter((x) => situacaoDoPrazo(x.folgaDias) === "vai-atrasar").length,
    somaAtrasoDias: Math.round(atrasadas.reduce((s, x) => s + Math.abs(x.folgaDias!), 0) * 10) / 10,
    inicioJanela: datas.length ? new Date(Math.min(...datas.map((d) => d.getTime()))) : null,
    fimJanela: datas.length ? new Date(Math.max(...datas.map((d) => d.getTime()))) : null,
  };
}

function ordemDoDiagnostico(a: RoteiroOp, b: RoteiroOp): number {
  const pa = a.emCiclo ? 0 : a.conflitos.length > 0 ? 1 : 2;
  const pb = b.emCiclo ? 0 : b.conflitos.length > 0 ? 1 : 2;
  if (pa !== pb) return pa - pb;
  return (a.folgaDias ?? 9999) - (b.folgaDias ?? 9999);
}


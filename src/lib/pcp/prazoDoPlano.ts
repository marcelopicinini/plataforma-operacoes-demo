import type { PlanoDaFabrica } from "./plano";
import {
  dataParaOffset,
  fimComRevisaoDe,
  folgaEmDias,
  horaParaMin,
  jornadaUtilMin,
  offsetParaData,
  parseEntrega,
  VEL_REVISAO_FINAL,
} from "./roteiro";
import type { ConfigMaquina } from "./useParametros";

export interface EtapaDoPrazo {
  seq: number;
  centro: string;
  maquina: string;
  ferramenta: string;
  qtd: number;

  posicao: number;
  duracaoMin: number;
  ajusteMin: number;
  trocouFerramenta: boolean;

  naFila: { inicio: Date; fim: Date };

  inicio: Date;
  fim: Date;

  esperaDias: number;

  furo: boolean;
}

export interface PrazoDaOp {
  op: string;
  etapas: EtapaDoPrazo[];

  fimProducao: Date | null;
  revisaoFinalMin: number;
  fimComRevisao: Date | null;
  entrega: Date | null;

  folgaDias: number | null;

  quemSegura: EtapaDoPrazo | null;
  furos: number;
}

const DIA = 86_400_000;

export function prazoPeloPlano(
  plano: PlanoDaFabrica,
  op: string,
  configDe: (centro: string, descricao: string) => ConfigMaquina | null,
  base: Date
): PrazoDaOp | null {
  const ops = plano.roteiroDe(op).filter((o) => o.inicio && o.fim);
  if (ops.length === 0) return null;

  const etapas: EtapaDoPrazo[] = [];
  for (const o of ops) {
    const naFila = { inicio: o.inicio!, fim: o.fim! };
    const anterior = etapas[etapas.length - 1];
    let inicio = naFila.inicio;
    let fim = naFila.fim;
    if (anterior && anterior.fim.getTime() > naFila.inicio.getTime()) {

      const cfg = configDe(o.centro, o.maquina);
      if (cfg) {
        const jornada = jornadaUtilMin(cfg);
        const hora = horaParaMin(cfg.horaInicio);
        const off = dataParaOffset(base, hora, jornada, anterior.fim, cfg.calendario);
        inicio = offsetParaData(base, hora, jornada, off, cfg.calendario);
        fim = offsetParaData(base, hora, jornada, off + o.duracaoMin, cfg.calendario);
      } else {
        inicio = anterior.fim;
        fim = new Date(anterior.fim.getTime() + (naFila.fim.getTime() - naFila.inicio.getTime()));
      }
    }
    etapas.push({
      seq: o.seq,
      centro: o.centro,
      maquina: o.maquina,
      ferramenta: o.ferramenta,
      qtd: o.qtd,
      posicao: o.posicao + 1,
      duracaoMin: o.duracaoMin,
      ajusteMin: o.ajusteMin,
      trocouFerramenta: o.trocouFerramenta,
      naFila,
      inicio,
      fim,
      esperaDias: Math.max(0, Math.round(((inicio.getTime() - naFila.inicio.getTime()) / DIA) * 10) / 10),
      furo: !!anterior && anterior.naFila.fim.getTime() > naFila.inicio.getTime(),
    });
  }

  const ultima = etapas[etapas.length - 1];
  const pecas = Math.max(...etapas.map((e) => e.qtd), 0);
  const fimProducao = ultima.fim;
  const fimComRevisao = fimComRevisaoDe(fimProducao, pecas, base);
  const entrega = parseEntrega(ops[0].dtTermino, base);

  let segura: EtapaDoPrazo | null = null;
  for (let k = etapas.length - 1; k >= 0; k--) {
    if (etapas[k].esperaDias === 0 || k === 0) {
      segura = etapas[k];
      break;
    }
  }

  return {
    op: ops[0].op,
    etapas,
    fimProducao,
    revisaoFinalMin: pecas / VEL_REVISAO_FINAL,
    fimComRevisao,
    entrega,
    folgaDias: entrega ? folgaEmDias(entrega, fimComRevisao) : null,
    quemSegura: segura,
    furos: etapas.filter((e) => e.furo).length,
  };
}

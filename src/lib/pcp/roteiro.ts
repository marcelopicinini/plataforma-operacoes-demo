import {
  posicionarNoCalendario,
  dataParaOffsetNoCalendario,
  fimDoDiaNoOffset,
  SEM_FIM_DE_SEMANA,
  type CalendarioDaMaquina,
} from "./calendario";
import type { CorteDoDia } from "./estimativa";
import { situacaoDoPrazo } from "./prazo";
import { JORNADA_PADRAO } from "./jornada";
import { corteDaLinha, porCentro } from "./identidade";
import type { MaquinaProgramacao } from "./parse";
import type { ConfigMaquina } from "./useParametros";

export const VEL_REVISAO_FINAL = 10;

export const ehRevisaoFinal = (centroOuMaquina: string): boolean =>
  /REVIS/i.test(centroOuMaquina);

export function pecasProntosAte(
  r: ResultadoRoteiro,
  corte: Date
): { pecas: number; ops: number } {
  let pecas = 0;
  let ops = 0;
  for (const rot of r.roteiros) {
    if (!rot.fimComRevisao) continue;
    if (rot.fimComRevisao.getTime() > corte.getTime()) continue;
    pecas += Math.max(...rot.operacoes.map((o) => o.qtd), 0);
    ops++;
  }
  return { pecas: Math.round(pecas), ops };
}

const JORNADA_REVISAO = JORNADA_PADRAO;

export function fimComRevisaoDe(fimProducao: Date, pecas: number, base: Date): Date {
  const jornadaMin = Math.max(1, JORNADA_REVISAO.jornadaHoras) * 60;
  const hIni = horaParaMin(JORNADA_REVISAO.horaInicio);
  const off = dataParaOffset(base, hIni, jornadaMin, fimProducao);
  return offsetParaData(base, hIni, jornadaMin, off + pecas / VEL_REVISAO_FINAL);
}

export const folgaEmDias = (entrega: Date, fim: Date): number =>
  Math.round(((entrega.getTime() - fim.getTime()) / 86400000) * 10) / 10;

export function jornadaUtilMin(cfg: ConfigMaquina): number {
  const bruta = Math.max(1, cfg.jornadaHoras) * 60;
  const bordas = Math.max(0, cfg.inicioDeDiaMin ?? 0) + Math.max(0, cfg.fimDeDiaMin ?? 0);
  const almoco =
    cfg.intercalaIntervalo !== false ? 0 : Math.max(0, cfg.intervaloMin ?? 0) + bordas;
  return Math.max(60, bruta - bordas - almoco);
}

export interface OperacaoRoteiro {
  op: string;
  seq: number;
  centro: string;
  maquina: string;
  item: string;
  cliente: string;
  ferramenta: string;
  qtd: number;
  dtTermino: string;
  posicao: number;
  duracaoMin: number;
  ajusteMin: number;
  trocouFerramenta: boolean;
  erpInicio: string;
  erpFim: string;
  inicio: Date | null;
  fim: Date | null;

  furouFila: boolean;

  fechaODia?: boolean;
}

export interface ConflitoErp {
  seqAnterior: number;
  maquinaAnterior: string;
  fimAnterior: string;
  seqSeguinte: number;
  maquinaSeguinte: string;
  inicioSeguinte: string;
  diasDeAtraso: number;
}

export interface RoteiroOp {
  op: string;
  item: string;
  cliente: string;
  dtTermino: string;
  operacoes: OperacaoRoteiro[];
  multiMaquina: boolean;
  conflitos: ConflitoErp[];
  emCiclo: boolean;
  furouFila: boolean;
  fimRoteiro: Date | null;
  revisaoFinalMin: number;
  fimComRevisao: Date | null;
  entrega: Date | null;
  folgaDias: number | null;

  maquinaCritica: string | null;

  prazoVencido: boolean;

  diasVencido: number;
}

export function offsetParaData(
  base: Date,
  horaInicioMin: number,
  jornadaMin: number,
  offset: number,
  cal: CalendarioDaMaquina = SEM_FIM_DE_SEMANA
): Date {

  return posicionarNoCalendario(base, offset, jornadaMin, horaInicioMin, cal).quando;
}

export function dataParaOffset(
  base: Date,
  horaInicioMin: number,
  jornadaMin: number,
  data: Date,
  cal: CalendarioDaMaquina = SEM_FIM_DE_SEMANA
): number {

  return dataParaOffsetNoCalendario(base, data, jornadaMin, horaInicioMin, cal);
}

export function horaParaMin(hhmm: string): number {
  const [h, m] = (hhmm ?? "").split(":").map((x) => parseInt(x, 10));
  return (Number.isFinite(h) ? h : 7) * 60 + (Number.isFinite(m) ? m : 30);
}

export function parseEntrega(dt: string, base: Date): Date | null {
  const m = (dt ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return null;
  let ano = base.getFullYear();
  let d = new Date(ano, mes - 1, dia);
  if (d.getTime() < base.getTime() - 120 * 86400000) {
    ano += 1;
    d = new Date(ano, mes - 1, dia);
  }
  return d;
}

function parseErp(txt: string, base: Date): Date | null {
  const m = (txt ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const [, d, mo, h, mi] = m;
  let ano = base.getFullYear();
  let data = new Date(ano, Number(mo) - 1, Number(d), Number(h), Number(mi));
  if (data.getTime() < base.getTime() - 120 * 86400000) {
    ano += 1;
    data = new Date(ano, Number(mo) - 1, Number(d), Number(h), Number(mi));
  }
  return data;
}

export function formatarData(d: Date | null): string {
  if (!d) return "—";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${mi}`;
}

export function formatarDia(d: Date | null): string {
  if (!d) return "—";
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

interface OperacaoBase {
  op: string;
  seq: number;
  centro: string;
  maquina: string;
  item: string;
  cliente: string;
  ferramenta: string;
  qtd: number;
  dtTermino: string;
  posicao: number;
  erpInicio: string;
  erpFim: string;
}

export interface EntradaRoteiro {
  maquinas: MaquinaProgramacao[];

  configDe: (centro: string, descricao: string) => ConfigMaquina | null;
  base: Date;

  posicoes?: Record<string, number>;

  regra?: RegraDespacho;

  cortes?: ReadonlyMap<string, ReadonlyMap<string, CorteDoDia>>;
}

function corteDe(
  cortes: EntradaRoteiro["cortes"],
  centro: string,
  op: string,
  seq: number
): CorteDoDia | undefined {
  return corteDaLinha(porCentro(cortes, centro), op, seq);
}

export type RegraDespacho = "fila" | "entrega" | "equilibrado" | "produtividade";

const PESOS_ATCS: Record<Exclude<RegraDespacho, "fila">, [number, number]> = {
  entrega: [5, 3],
  equilibrado: [3, 0.6],
  produtividade: [10, 0.3],
};

interface ResultadoEscalonamento {
  operacoes: OperacaoRoteiro[];
  emCiclo: Set<number>;

  ajustePorCentro: Map<string, number>;
  paradasPorCentro: Map<string, number>;
}

function achatar(
  maquinas: MaquinaProgramacao[],
  posicoes: Record<string, number>
): OperacaoBase[] {
  const lista: OperacaoBase[] = [];
  for (const maq of maquinas) {

    if (ehRevisaoFinal(maq.centro) || ehRevisaoFinal(maq.descricao)) continue;
    maq.itens.forEach((it, i) => {
      const seq = parseInt(it.seq, 10);
      if (!Number.isFinite(seq)) return;
      lista.push({
        op: it.op,
        seq,
        centro: maq.centro,
        maquina: maq.descricao,
        item: it.item,
        cliente: it.cliente.trim(),
        ferramenta: it.ferramenta.trim(),
        qtd: it.qtdPrev ?? 0,
        dtTermino: it.dtTermino,
        posicao: posicoes[`${it.op}|${maq.centro}`] ?? i,
        erpInicio: it.erpInicio,
        erpFim: it.erpFim,
      });
    });
  }
  return lista;
}

function escalonar(
  bases: OperacaoBase[],
  cfgPorCentro: Map<string, ConfigMaquina>,
  base: Date,
  regra: RegraDespacho = "fila",
  cortes?: EntradaRoteiro["cortes"]
): ResultadoEscalonamento {
  const operacoes: OperacaoRoteiro[] = bases.map((b) => ({
    ...b,
    duracaoMin: 0,
    ajusteMin: 0,
    trocouFerramenta: false,
    inicio: null,
    fim: null,
    furouFila: false,
  }));

  const porOp = new Map<string, number[]>();
  operacoes.forEach((o, i) => {
    if (!porOp.has(o.op)) porOp.set(o.op, []);
    porOp.get(o.op)!.push(i);
  });
  const anteriorRoteiro = new Map<number, number>();
  for (const indices of porOp.values()) {
    indices.sort((a, b) => operacoes[a].seq - operacoes[b].seq);
    for (let k = 1; k < indices.length; k++) {
      if (operacoes[indices[k]].seq > operacoes[indices[k - 1]].seq) {
        anteriorRoteiro.set(indices[k], indices[k - 1]);
      }
    }
  }

  const restante = new Map<string, number[]>();
  operacoes.forEach((o, i) => {
    if (!restante.has(o.centro)) restante.set(o.centro, []);
    restante.get(o.centro)!.push(i);
  });
  restante.forEach((lista) =>
    lista.sort((a, b) => operacoes[a].posicao - operacoes[b].posicao)
  );

  const cursorCentro = new Map<string, number>();
  const ferramentaAtual = new Map<string, string>();
  const ajustePorCentro = new Map<string, number>();
  const paradasPorCentro = new Map<string, number>();
  const agendada = new Set<number>();

  const entregaPorOp = new Map<string, Date | null>();
  const processoAFrente = new Map<number, number>();
  const mediaProcesso = new Map<string, number>();
  const mediaAjuste = new Map<string, number>();
  if (regra !== "fila") {
    for (const [op, indices] of porOp) {
      entregaPorOp.set(op, parseEntrega(operacoes[indices[0]].dtTermino, base));

      let acumulado = 0;
      for (let k = indices.length - 1; k >= 0; k--) {
        processoAFrente.set(indices[k], acumulado);
        const o = operacoes[indices[k]];
        const cfg = cfgPorCentro.get(o.centro);
        acumulado += cfg && cfg.vel > 0 ? o.qtd / cfg.vel : 0;
      }
    }
    for (const [centro, lista] of restante) {
      const cfg = cfgPorCentro.get(centro)!;
      const procs = lista.map((i) =>
        cfg.vel > 0 ? operacoes[i].qtd / cfg.vel : 0
      );
      mediaProcesso.set(
        centro,
        Math.max(1, procs.reduce((a, b) => a + b, 0) / Math.max(1, procs.length))
      );
      mediaAjuste.set(centro, Math.max(1, (cfg.setupMin + cfg.paradaMin) / 2));
    }
  }

  const [K1, K2] = regra === "fila" ? [1, 1] : PESOS_ATCS[regra];

  for (;;) {
    let progrediu = false;
    for (const [centro, lista] of restante) {
      if (lista.length === 0) continue;

      const cfgM = cfgPorCentro.get(centro)!;
      let escolhido = -1;

      if (regra === "fila") {

        let melhor = Number.POSITIVE_INFINITY;
        for (let k = 0; k < lista.length; k++) {
          const i = lista[k];
          const ant = anteriorRoteiro.get(i);
          if (ant !== undefined && !agendada.has(ant)) continue;
          if (operacoes[i].posicao < melhor) {
            melhor = operacoes[i].posicao;
            escolhido = k;
          }
        }
      } else {

        const jornadaMin = jornadaUtilMin(cfgM);
        const hIni = horaParaMin(cfgM.horaInicio);
        const agora = offsetParaData(
          base,
          hIni,
          jornadaMin,
          cursorCentro.get(centro) ?? 0,
          cfgM.calendario
        );
        const pMedia = mediaProcesso.get(centro) ?? 1;
        const sMedia = mediaAjuste.get(centro) ?? 1;
        const ferrAtual = ferramentaAtual.get(centro);

        let melhorIndice = -1;
        for (let k = 0; k < lista.length; k++) {
          const i = lista[k];
          const ant = anteriorRoteiro.get(i);
          if (ant !== undefined && !agendada.has(ant)) continue;
          const o = operacoes[i];

          const mesma =
            ferrAtual !== undefined && o.ferramenta !== "" && o.ferramenta === ferrAtual;
          const s = mesma ? cfgM.setupMin : cfgM.paradaMin;
          const p = (cfgM.vel > 0 ? o.qtd / cfgM.vel : 0) + s;

          const entrega = entregaPorOp.get(o.op) ?? null;
          let folgaMin: number;
          if (entrega) {
            const restanteDepois = processoAFrente.get(i) ?? 0;
            folgaMin =
              (entrega.getTime() - agora.getTime()) / 60000 - p - restanteDepois;
          } else {
            folgaMin = 10 * 24 * 60;
          }

          const urgencia = Math.exp(-Math.max(folgaMin, 0) / (K1 * pMedia));
          const troca = Math.exp(-s / (K2 * sMedia));
          const indice = (urgencia * troca) / Math.max(p, 1);

          if (indice > melhorIndice) {
            melhorIndice = indice;
            escolhido = k;
          }
        }
      }
      if (escolhido === -1) continue;

      const i = lista[escolhido];

      if (escolhido > 0) operacoes[i].furouFila = true;
      lista.splice(escolhido, 1);

      const o = operacoes[i];
      const jornadaMin = jornadaUtilMin(cfgM);
      const horaInicioMin = horaParaMin(cfgM.horaInicio);

      const anterior = ferramentaAtual.get(centro);
      const mesmaFerramenta =
        anterior !== undefined && o.ferramenta !== "" && o.ferramenta === anterior;
      const ajusteMin = mesmaFerramenta ? cfgM.setupMin : cfgM.paradaMin;
      const producaoMin = cfgM.vel > 0 ? o.qtd / cfgM.vel : 0;
      o.ajusteMin = ajusteMin;
      o.trocouFerramenta = !mesmaFerramenta;
      o.duracaoMin = producaoMin + ajusteMin;
      ferramentaAtual.set(centro, o.ferramenta);
      ajustePorCentro.set(centro, (ajustePorCentro.get(centro) ?? 0) + ajusteMin);
      if (!mesmaFerramenta) {
        paradasPorCentro.set(centro, (paradasPorCentro.get(centro) ?? 0) + 1);
      }

      let inicioOffset = cursorCentro.get(centro) ?? 0;
      const ant = anteriorRoteiro.get(i);
      if (ant !== undefined) {
        const fimAnt = operacoes[ant].fim;
        if (fimAnt) {
          const off = dataParaOffset(base, horaInicioMin, jornadaMin, fimAnt, cfgM.calendario);
          if (off > inicioOffset) inicioOffset = off;
        }
      }

      const fimOffset = inicioOffset + o.duracaoMin;
      o.inicio = offsetParaData(base, horaInicioMin, jornadaMin, inicioOffset, cfgM.calendario);
      o.fim = offsetParaData(base, horaInicioMin, jornadaMin, fimOffset, cfgM.calendario);
      cursorCentro.set(centro, fimOffset);

      const corte = corteDe(cortes, centro, o.op, o.seq);
      if (corte) {
        o.fechaODia = true;
        const pecasAmanha = Math.max(0, Math.min(corte.pecasParaAmanha, o.qtd));
        const minAmanha = cfgM.vel > 0 ? pecasAmanha / cfgM.vel : 0;

        const fimDoDia = fimDoDiaNoOffset(
          base,
          Math.max(inicioOffset, fimOffset - minAmanha),
          jornadaMin,
          cfgM.calendario ?? SEM_FIM_DE_SEMANA,
          true
        );
        cursorCentro.set(centro, Math.max(fimOffset, fimDoDia + minAmanha));
      }
      agendada.add(i);
      progrediu = true;
    }
    if (!progrediu) break;
  }

  const emCiclo = new Set<number>();
  operacoes.forEach((_, i) => {
    if (!agendada.has(i)) emCiclo.add(i);
  });

  return { operacoes, emCiclo, ajustePorCentro, paradasPorCentro };
}

export interface ResultadoRoteiro {
  roteiros: RoteiroOp[];
  porOp: Map<string, RoteiroOp>;
  operacoes: OperacaoRoteiro[];
  maquinas: { centro: string; descricao: string }[];
  totalOps: number;
  multiMaquina: number;
  comConflito: number;
  emCiclo: number;
  furouFila: number;

  atrasadas: number;

  vaoAtrasar: number;

  prazoVencido: number;

  somaAtrasoDias: number;

  ajusteTotalMin: number;
  paradasTotal: number;
  inicioJanela: Date | null;
  fimJanela: Date | null;

  semParametro: string[];
}

export function montarRoteiros({
  maquinas,
  configDe,
  base,
  posicoes = {},
  regra = "fila",
  cortes,
}: EntradaRoteiro): ResultadoRoteiro {

  const semParametro: string[] = [];
  const cfgPorCentro = new Map<string, ConfigMaquina>();
  for (const m of maquinas) {
    const cfg = configDe(m.centro, m.descricao);
    if (cfg === null) semParametro.push(m.centro);
    else cfgPorCentro.set(m.centro, cfg);
  }
  const comParametro = maquinas.filter((m) => cfgPorCentro.has(m.centro));
  const bases = achatar(comParametro, posicoes);

  const { operacoes, emCiclo, ajustePorCentro, paradasPorCentro } = escalonar(
    bases,
    cfgPorCentro,
    base,
    regra,
    cortes
  );

  const porOpIdx = new Map<string, number[]>();
  operacoes.forEach((o, i) => {
    if (!porOpIdx.has(o.op)) porOpIdx.set(o.op, []);
    porOpIdx.get(o.op)!.push(i);
  });

  const roteiros: RoteiroOp[] = [];
  for (const [op, indices] of porOpIdx) {
    const ops = indices.map((i) => operacoes[i]).sort((a, b) => a.seq - b.seq);
    const temCiclo = indices.some((i) => emCiclo.has(i));

    const conflitos: ConflitoErp[] = [];
    for (let k = 1; k < ops.length; k++) {
      const ant = ops[k - 1];
      const cur = ops[k];
      const fimAnt = parseErp(ant.erpFim, base);
      const iniCur = parseErp(cur.erpInicio, base);
      if (fimAnt && iniCur && iniCur.getTime() < fimAnt.getTime()) {
        conflitos.push({
          seqAnterior: ant.seq,
          maquinaAnterior: ant.maquina,
          fimAnterior: ant.erpFim,
          seqSeguinte: cur.seq,
          maquinaSeguinte: cur.maquina,
          inicioSeguinte: cur.erpInicio,
          diasDeAtraso:
            Math.round(((fimAnt.getTime() - iniCur.getTime()) / 86400000) * 10) / 10,
        });
      }
    }

    const ultima = ops[ops.length - 1];
    const fimRoteiro = temCiclo ? null : ultima.fim;

    const pecas = Math.max(...ops.map((o) => o.qtd), 0);
    const revisaoFinalMin = pecas / VEL_REVISAO_FINAL;
    const fimComRevisao = fimRoteiro ? fimComRevisaoDe(fimRoteiro, pecas, base) : null;

    const entrega = parseEntrega(ops[0].dtTermino, base);
    const folgaDias = entrega && fimComRevisao ? folgaEmDias(entrega, fimComRevisao) : null;

    const maisLonga = ops.reduce(
      (a, b) => (b.duracaoMin > a.duracaoMin ? b : a),
      ops[0]
    );

    roteiros.push({
      op,
      item: ops[0].item,
      cliente: ops.find((o) => o.cliente)?.cliente ?? "",
      dtTermino: ops[0].dtTermino,
      operacoes: ops,
      multiMaquina: ops.length > 1,
      conflitos,
      emCiclo: temCiclo,
      furouFila: ops.some((o) => o.furouFila),
      fimRoteiro,
      revisaoFinalMin,
      fimComRevisao,
      entrega,
      folgaDias,
      maquinaCritica: maisLonga?.maquina ?? null,
      prazoVencido: !!entrega && entrega.getTime() < base.getTime(),
      diasVencido: entrega
        ? Math.max(
            0,
            Math.round(((base.getTime() - entrega.getTime()) / 86400000) * 10) / 10
          )
        : 0,
    });
  }

  roteiros.sort((a, b) => {
    const pa = a.emCiclo ? 0 : a.conflitos.length > 0 ? 1 : 2;
    const pb = b.emCiclo ? 0 : b.conflitos.length > 0 ? 1 : 2;
    if (pa !== pb) return pa - pb;
    return (a.folgaDias ?? 9999) - (b.folgaDias ?? 9999);
  });

  const datas = operacoes
    .flatMap((o) => [o.inicio, o.fim])
    .filter((d): d is Date => d !== null);

  let ajusteTotalMin = 0;
  ajustePorCentro.forEach((v) => (ajusteTotalMin += v));
  let paradasTotal = 0;
  paradasPorCentro.forEach((v) => (paradasTotal += v));

  return {
    roteiros,
    porOp: new Map(roteiros.map((r) => [r.op, r])),
    operacoes,
    maquinas: maquinas.map((m) => ({ centro: m.centro, descricao: m.descricao })),
    totalOps: roteiros.length,
    multiMaquina: roteiros.filter((r) => r.multiMaquina).length,
    comConflito: roteiros.filter((r) => r.conflitos.length > 0).length,
    emCiclo: roteiros.filter((r) => r.emCiclo).length,
    furouFila: roteiros.filter((r) => r.furouFila).length,
    atrasadas: roteiros.filter((r) => r.folgaDias !== null && r.folgaDias < 0).length,
    vaoAtrasar: roteiros.filter((r) => situacaoDoPrazo(r.folgaDias) === "vai-atrasar").length,
    prazoVencido: roteiros.filter((r) => r.prazoVencido).length,
    somaAtrasoDias:
      Math.round(
        roteiros
          .filter((r) => r.folgaDias !== null && r.folgaDias < 0)
          .reduce((s, r) => s + Math.abs(r.folgaDias!), 0) * 10
      ) / 10,
    ajusteTotalMin,
    paradasTotal,
    inicioJanela: datas.length ? new Date(Math.min(...datas.map((d) => d.getTime()))) : null,
    fimJanela: datas.length ? new Date(Math.max(...datas.map((d) => d.getTime()))) : null,
    semParametro,
  };
}

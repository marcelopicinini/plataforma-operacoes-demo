import {
  posicionarNoCalendario,
  dataParaOffsetNoCalendario,
  formatarQuando,
  SEM_FIM_DE_SEMANA,
  type CalendarioDaMaquina,
} from "./calendario";

import { ItemProgramacao } from "./parse";
import { corteDaLinha } from "./identidade";

export interface ParamsLinha {
  vel: number;
  setupMin: number;
  paradaMin: number;
}

export const PARAMS_LINHA: Record<string, ParamsLinha> = {
  "LINHA ALFA": { vel: 11.2, setupMin: 13.2, paradaMin: 23.3 },
  "LINHA BETA": { vel: 8.1, setupMin: 16.8, paradaMin: 31.9 },
};

export const PARAMS_PADRAO: ParamsLinha = { vel: 10, setupMin: 15, paradaMin: 25 };

export function paramsDaMaquina(descricao: string): ParamsLinha {
  return PARAMS_LINHA[descricao.trim().toUpperCase()] ?? PARAMS_PADRAO;
}

export interface ItemEstimado {
  duracaoMin: number;
  dia: number;
  inicio: string;
  fim: string;

  velUsada: number;

  velMedida: boolean;

  inicioEm: Date;
  fimEm: Date;

  ajusteMin: number;

  trocouFerramenta: boolean;

  naoAntesDe?: Date;

  esperaDaMarcaMin?: number;

  cortadaManualmente?: boolean;

  pecasParaAmanha?: number;

  diaSemCorte?: number;

  antecipada?: boolean;

  fatorDoAnalista?: number;

  duracaoCalculadaMin?: number;

  faltamMin?: number;
}

export type CorteDoDia = {

  op: string;

  seq?: string;

  pecasParaAmanha: number;

  diaCalculado?: number | null;

  marcadoEm?: string | null;

  criadoEm?: string | null;
};

export interface OpcoesEstimativa {

  calendario?: CalendarioDaMaquina;
  horasPorDia: number;
  horaInicioMin: number;

  base: Date;

  velDoItem?: (item: string) => number | null;

  cortes?: Map<string, CorteDoDia>;
}

function ondeCai(
  base: Date,
  horaInicioMin: number,
  jornadaMin: number,
  cal: CalendarioDaMaquina,
  offset: number,
  ehFim = false
) {
  return posicionarNoCalendario(base, offset, jornadaMin, horaInicioMin, cal, ehFim);
}

export function ordemDeExecucao(duracoes: readonly number[], marca: readonly (number | null)[], partidaMin: number): number[] {
  const livres: number[] = [];
  const marcadas: number[] = [];
  duracoes.forEach((_, i) => (marca[i] !== null && marca[i] !== undefined && marca[i]! > partidaMin ? marcadas : livres).push(i));
  if (!marcadas.length) return duracoes.map((_, i) => i);
  marcadas.sort((a, b) => marca[a]! - marca[b]! || a - b);
  const ordem: number[] = [];
  let t = partidaMin;
  let l = 0;
  let m = 0;
  while (l < livres.length || m < marcadas.length) {
    if (m < marcadas.length && (l >= livres.length || t >= marca[marcadas[m]]!)) {
      const i = marcadas[m++];
      t = Math.max(t, marca[i]!) + duracoes[i];
      ordem.push(i);
    } else {
      const i = livres[l++];
      t += duracoes[i];
      ordem.push(i);
    }
  }
  return ordem;
}

export function estimarProducao(
  itens: ItemProgramacao[],
  params: ParamsLinha,
  opcoes: OpcoesEstimativa
): ItemEstimado[] {
  const jornadaMin = Math.max(1, opcoes.horasPorDia) * 60;

  const calendario = opcoes.calendario ?? SEM_FIM_DE_SEMANA;
  const cai = (offset: number, ehFim = false) =>
    ondeCai(opcoes.base, opcoes.horaInicioMin, jornadaMin, calendario, offset, ehFim);

  const partidaMin = dataParaOffsetNoCalendario(opcoes.base, opcoes.base, jornadaMin, opcoes.horaInicioMin, calendario);

  const marcaEm = itens.map((it) => (it.naoAntesDe && Number.isFinite(Date.parse(it.naoAntesDe)) ? new Date(it.naoAntesDe) : null));
  const marca = marcaEm.map((d) => (d ? dataParaOffsetNoCalendario(opcoes.base, d, jornadaMin, opcoes.horaInicioMin, calendario) : null));

  const duracaoDe = (anterior: (i: number) => number | null) => itens.map((it, i) => {
    const qtd = it.qtdPrev ?? 0;

    const daFamilia = opcoes.velDoItem ? opcoes.velDoItem(it.item ?? "") : null;
    const velMedida = daFamilia !== null && daFamilia > 0;
    const vel = velMedida ? daFamilia : params.vel;
    const producaoMin = vel > 0 ? qtd / vel : 0;

    const ferr = it.ferramenta.trim();
    const a = anterior(i);
    const ferrAnterior = a !== null ? itens[a].ferramenta.trim() : "";
    const mesmaFerramenta = a !== null && ferr !== "" && ferr === ferrAnterior;
    const ajusteMin = mesmaFerramenta ? params.setupMin : params.paradaMin;
    return { qtd, vel, velMedida, ajusteMin, mesmaFerramenta, duracaoMin: producaoMin + ajusteMin };
  });

  const preliminar = duracaoDe((i) => (i > 0 ? i - 1 : null));
  const ordem = ordemDeExecucao(preliminar.map((b) => b.duracaoMin), marca, partidaMin);
  const anteriorNaOrdem = new Map<number, number | null>(ordem.map((i, k) => [i, k > 0 ? ordem[k - 1] : null]));
  const base = marca.some((x) => x !== null) ? duracaoDe((i) => anteriorNaOrdem.get(i) ?? null) : preliminar;

  const pos = base.map((b) => ({
    inicio: 0,
    fim: 0,
    duracao: b.duracaoMin,
    fator: 1,
  }));

  const faltou = new Map<number, number>();

  let cursor = partidaMin;

  const esperou = new Map<number, number>();

  let inicioDoBloco = partidaMin;
  let primeiroDoBloco = 0;

  for (let k = 0; k < ordem.length; k++) {
    const i = ordem[k];

    const m = marca[i];
    if (m !== null && m > cursor) {
      esperou.set(i, m - cursor);
      cursor = m;
      inicioDoBloco = cursor;
      primeiroDoBloco = k;
    }
    pos[i].inicio = cursor;
    pos[i].fim = cursor + pos[i].duracao;
    cursor = pos[i].fim;

    const corte = corteDaLinha(opcoes.cortes, itens[i].op, itens[i].seq);
    if (!corte) continue;

    const pecasParaAmanha = Math.max(0, Math.min(corte.pecasParaAmanha, base[i].qtd));

    const minParaAmanha = base[i].vel > 0 ? pecasParaAmanha / base[i].vel : 0;
    const pontoDeCorte = pos[i].fim - minParaAmanha;

    const diaDoBloco = Math.floor(inicioDoBloco / jornadaMin + 1e-6) + 1;
    const alvo = diaDoBloco * jornadaMin;

    const precisa = pontoDeCorte - inicioDoBloco;
    const cabe = alvo - inicioDoBloco;

    if (precisa > cabe && cabe > 0) {

      const fator = cabe / precisa;
      let c = inicioDoBloco;
      for (let jk = primeiroDoBloco; jk <= k; jk++) {
        const j = ordem[jk];
        pos[j].duracao = base[j].duracaoMin * fator;
        pos[j].fator = fator;
        pos[j].inicio = c;
        pos[j].fim = c + pos[j].duracao;
        c = pos[j].fim;
      }

      pos[i].fim = alvo + minParaAmanha * fator;
      pos[i].duracao = pos[i].fim - pos[i].inicio;
      cursor = pos[i].fim;
      faltou.set(i, precisa - cabe);
    } else {

      cursor = Math.max(alvo + minParaAmanha, pos[i].fim);
      faltou.set(i, Math.max(0, precisa - cabe));
    }

    inicioDoBloco = cursor;
    primeiroDoBloco = k + 1;
  }

  const inicioSemCorteDe = new Map<number, number>();
  let cursorSemCorte = partidaMin;
  for (const i of ordem) {
    const m = marca[i];
    if (m !== null && m > cursorSemCorte) cursorSemCorte = m;
    inicioSemCorteDe.set(i, cursorSemCorte);
    cursorSemCorte += base[i].duracaoMin;
  }

  return itens.map((it, i) => {
    const b = base[i];
    const inicioSemCorte = inicioSemCorteDe.get(i) ?? partidaMin;

    const corte = corteDaLinha(opcoes.cortes, it.op, it.seq);
    const antecipada = pos[i].fator < 1;
    const ini = cai(pos[i].inicio);
    const fimNoDia = cai(pos[i].fim, true);

    return {
      duracaoMin: pos[i].duracao,
      dia: ini.diaProdutivo,
      inicio: formatarQuando(ini.quando),
      fim: formatarQuando(fimNoDia.quando),
      inicioEm: ini.quando,
      fimEm: fimNoDia.quando,
      ajusteMin: b.ajusteMin,
      trocouFerramenta: !b.mesmaFerramenta,
      velUsada: b.vel,
      velMedida: b.velMedida,
      ...(corte
        ? {
            cortadaManualmente: true,
            pecasParaAmanha: Math.max(0, Math.min(corte.pecasParaAmanha, b.qtd)),
            faltamMin: faltou.get(i) ?? 0,
          }
        : {}),
      ...(antecipada
        ? {
            antecipada: true,
            fatorDoAnalista: pos[i].fator,
            duracaoCalculadaMin: b.duracaoMin,
          }
        : {}),
      diaSemCorte: cai(inicioSemCorte).diaProdutivo,
      ...(marcaEm[i] ? { naoAntesDe: marcaEm[i]!, ...(esperou.get(i) ? { esperaDaMarcaMin: esperou.get(i)! } : {}) } : {}),
    };
  });
}

export function formatarDuracao(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h <= 0) return `${m} min`;
  return m > 0 ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

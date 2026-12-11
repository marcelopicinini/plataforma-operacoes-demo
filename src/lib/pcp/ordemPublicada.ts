import type { MaquinaProgramacao, ItemProgramacao } from "./parse";
import type { OperacaoSequencia } from "./useSequencia";

export type ModoDeOrdem = "erp" | "plataforma";

export function chaveDaOperacao(op: string, seq: string | number): string {
  const d = (x: string | number) => String(x ?? "").replace(/\D/g, "");
  return `${d(op)}|${d(seq)}`;
}

export interface ResumoDaOrdem {
  centro: string;
  descricao: string;

  mantidas: number;

  novas: number;

  saidas: number;
  total: number;
}

export interface ProgramacaoOrdenada {
  maquinas: MaquinaProgramacao[];
  porMaquina: ResumoDaOrdem[];
  totalMantidas: number;
  totalNovas: number;
  totalSaidas: number;
}

export function ordenarPelaPlataforma(
  doTxt: MaquinaProgramacao[],
  ordemAtual: MaquinaProgramacao[]
): ProgramacaoOrdenada {
  const norm = (c: string) => c.trim().toUpperCase();
  const posicaoPorCentro = new Map<string, Map<string, number>>();
  for (const m of ordemAtual) {
    const mapa = new Map<string, number>();
    m.itens.forEach((it, i) => mapa.set(chaveDaOperacao(it.op, it.seq), i));
    posicaoPorCentro.set(norm(m.centro), mapa);
  }

  const porMaquina: ResumoDaOrdem[] = [];
  const maquinas = doTxt.map((m) => {
    const conhecidas = posicaoPorCentro.get(norm(m.centro)) ?? new Map<string, number>();

    const antigas: { it: ItemProgramacao; pos: number }[] = [];
    const novas: ItemProgramacao[] = [];
    for (const it of m.itens) {
      const pos = conhecidas.get(chaveDaOperacao(it.op, it.seq));
      if (pos === undefined) novas.push(it);
      else antigas.push({ it, pos });
    }
    antigas.sort((a, b) => a.pos - b.pos);

    const vistas = new Set(m.itens.map((it) => chaveDaOperacao(it.op, it.seq)));
    const saidas = [...conhecidas.keys()].filter((k) => !vistas.has(k)).length;

    porMaquina.push({
      centro: m.centro,
      descricao: m.descricao,
      mantidas: antigas.length,
      novas: novas.length,
      saidas,
      total: m.itens.length,
    });

    return { ...m, itens: [...antigas.map((a) => a.it), ...novas] };
  });

  return {
    maquinas,
    porMaquina,
    totalMantidas: porMaquina.reduce((s, m) => s + m.mantidas, 0),
    totalNovas: porMaquina.reduce((s, m) => s + m.novas, 0),
    totalSaidas: porMaquina.reduce((s, m) => s + m.saidas, 0),
  };
}

export function ordenarPelaSequencia(
  programacao: MaquinaProgramacao[],
  sequencia: OperacaoSequencia[]
): MaquinaProgramacao[] {
  const norm = (c: string) => c.trim().toUpperCase();
  const posicaoDe = new Map<string, number>();

  const marcaDe = new Map<string, string | null>();
  for (const o of sequencia) {
    const k = `${norm(o.centro)}|${chaveDaOperacao(o.op, o.seq)}`;
    posicaoDe.set(k, o.posicao);
    marcaDe.set(k, o.naoAntesDe ?? null);
  }

  return programacao.map((m) => {
    const comPos = m.itens.map((it, i) => ({
      it,
      i,
      pos: posicaoDe.get(`${norm(m.centro)}|${chaveDaOperacao(it.op, it.seq)}`),
    }));
    comPos.sort((a, b) => {

      if (a.pos !== undefined && b.pos !== undefined) return a.pos - b.pos || a.i - b.i;
      if (a.pos !== undefined) return -1;
      if (b.pos !== undefined) return 1;
      return a.i - b.i;
    });
    return {
      ...m,
      itens: comPos.map((x) => {
        const k = `${norm(m.centro)}|${chaveDaOperacao(x.it.op, x.it.seq)}`;
        if (!marcaDe.has(k)) return x.it;
        const marca = marcaDe.get(k);
        const { naoAntesDe: _velha, ...sem } = x.it;
        void _velha;
        return marca ? { ...sem, naoAntesDe: marca } : sem;
      }),
    };
  });
}

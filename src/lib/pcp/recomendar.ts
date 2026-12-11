import { montarCenario } from "./cenario";
import type { CorteDoDia } from "./estimativa";
import type { ItemProgramacao, MaquinaProgramacao } from "./parse";
import { planoDaFabrica } from "./plano";
import { montarRoteiros, parseEntrega, type RegraDespacho } from "./roteiro";
import type { ConfigMaquina } from "./useParametros";

export type PresetDaRecomendacao = Exclude<RegraDespacho, "fila">;

export interface EntradaDaRecomendacao {

  maquinas: MaquinaProgramacao[];
  configDe: (centro: string, descricao: string) => ConfigMaquina | null;
  base: Date;
  cortes?: ReadonlyMap<string, ReadonlyMap<string, CorteDoDia>>;

  fixas?: ReadonlySet<string>;

  protegerDias?: number;

  centros?: ReadonlySet<string>;
}

export const DIAS_PROTEGIDOS = 2;

export function protecaoDoComeco(e: EntradaDaRecomendacao): { fixas: Set<string>; primeiroLivre: Map<string, number>; quantas: number } {
  const dias = e.protegerDias ?? DIAS_PROTEGIDOS;
  const fixas = new Set<string>();
  const primeiroLivre = new Map<string, number>();
  if (dias <= 0) return { fixas, primeiroLivre, quantas: 0 };
  const plano = planoDaFabrica(e.maquinas, e.configDe, { base: e.base, cortesPorCentro: e.cortes });
  for (const m of e.maquinas) {
    const est = plano.porCentro.get(m.centro) ?? [];
    let ultimo = -1;
    m.itens.forEach((it, i) => {
      const d = est[i]?.dia;
      if (d !== undefined && d !== null && d <= dias) {
        fixas.add(chaveDaOperacao(it.op, it.seq, m.centro));
        ultimo = i;
      }
    });
    primeiroLivre.set(m.centro, ultimo + 1);
  }
  return { fixas, primeiroLivre, quantas: fixas.size };
}

function comProtecao(e: EntradaDaRecomendacao) {
  const prot = protecaoDoComeco(e);
  const fixas = new Set<string>([...(e.fixas ?? []), ...prot.fixas]);
  return { e: { ...e, fixas }, prot };
}

export const chaveDaOperacao = (op: string, seq: string | number, centro: string): string => `${op}|${String(seq).trim()}|${centro}`;

export interface Placar {
  atrasadas: number;
  somaAtrasoDias: number;

  paradas: number;
  furos: number;
}

export interface Movimento {
  centro: string;
  maquina: string;
  op: string;
  seq: string;
  item: string;
  ferramenta: string;

  de: number;
  para: number;

  folgaAntes: number | null;
  folgaDepois: number | null;
  motivo: string;
}

export interface Recomendacao {
  preset: PresetDaRecomendacao;
  placarAntes: Placar;
  placarDepois: Placar;

  melhora: boolean;
  movimentos: Movimento[];

  filas: Record<string, ItemProgramacao[]>;

  protegidas: number;
}

function placarDe(maquinas: MaquinaProgramacao[], e: EntradaDaRecomendacao) {
  const cenario = montarCenario({ maquinas, configDe: e.configDe, base: e.base, cortes: e.cortes });
  const plano = planoDaFabrica(maquinas, e.configDe, { base: e.base, cortesPorCentro: e.cortes });
  const placar: Placar = {
    atrasadas: cenario.atrasadas,
    somaAtrasoDias: cenario.somaAtrasoDias,
    paradas: plano.paradas,
    furos: cenario.furouFila,
  };
  return { placar, cenario };
}

export function melhorQue(a: Placar, b: Placar): boolean {
  if (a.atrasadas !== b.atrasadas) return a.atrasadas < b.atrasadas;
  if (a.somaAtrasoDias !== b.somaAtrasoDias) return a.somaAtrasoDias < b.somaAtrasoDias;
  if (a.paradas !== b.paradas) return a.paradas < b.paradas;
  return a.furos < b.furos;
}

function respeitarFixas(original: ItemProgramacao[], nova: ItemProgramacao[], centro: string, fixas: ReadonlySet<string> | undefined): ItemProgramacao[] {
  if (!fixas || fixas.size === 0) return nova;
  const ehFixa = (it: ItemProgramacao) => fixas.has(chaveDaOperacao(it.op, it.seq, centro));
  const livres = nova.filter((it) => !ehFixa(it));
  const saida: ItemProgramacao[] = [];
  let k = 0;
  original.forEach((it, i) => {
    if (ehFixa(it)) saida[i] = it;
  });
  for (let i = 0; i < original.length; i++) {
    if (saida[i] === undefined) saida[i] = livres[k++];
  }
  return saida;
}

function textoDaFolga(d: number | null): string {
  if (d === null) return "sem data";
  const v = Math.abs(d).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return d < 0 ? `${v} d de atraso` : `${v} d de folga`;
}

export function recomendarSequencia(entrada: EntradaDaRecomendacao, preset: PresetDaRecomendacao = "equilibrado", maximoDeMovimentos = 12): Recomendacao {
  const { e, prot } = comProtecao(entrada);
  const antes = placarDe(e.maquinas, e);
  const roteiro = montarRoteiros({ maquinas: e.maquinas, configDe: e.configDe, base: e.base, cortes: e.cortes, regra: preset });

  const filasAlvo: Record<string, ItemProgramacao[]> = {};
  const alvo: MaquinaProgramacao[] = e.maquinas.map((m) => {

    const agendadas = roteiro.operacoes
      .filter((o) => o.centro === m.centro && o.inicio)
      .sort((a, b) => a.inicio!.getTime() - b.inicio!.getTime());
    const porChave = new Map(m.itens.map((it) => [chaveDaOperacao(it.op, it.seq, m.centro), it]));
    const usados = new Set<string>();
    const ordenados: ItemProgramacao[] = [];
    for (const o of agendadas) {
      const chave = chaveDaOperacao(o.op, o.seq, m.centro);
      const it = porChave.get(chave);
      if (it && !usados.has(chave)) {
        ordenados.push(it);
        usados.add(chave);
      }
    }

    const nova: ItemProgramacao[] = [];
    let k = 0;
    m.itens.forEach((it) => {
      if (usados.has(chaveDaOperacao(it.op, it.seq, m.centro))) nova.push(ordenados[k++]);
      else nova.push(it);
    });
    const comFixas = respeitarFixas(m.itens, nova, m.centro, e.fixas);
    filasAlvo[m.centro] = comFixas;
    return { ...m, itens: comFixas };
  });
  const noAlvo = placarDe(alvo, e);

  const candidatos: { centro: string; it: ItemProgramacao; ganho: number }[] = [];
  for (const m of e.maquinas) {
    if (e.centros && !e.centros.has(m.centro)) continue;
    const fila = filasAlvo[m.centro];
    m.itens.forEach((it, i) => {
      const j = fila.indexOf(it);
      if (j === i || j < 0) return;
      const fa = antes.cenario.porOp.get(it.op)?.folgaDias ?? null;
      const fd = noAlvo.cenario.porOp.get(it.op)?.folgaDias ?? null;
      const ganho = fa !== null && fd !== null ? Math.min(0, fd) - Math.min(0, fa) + (fd - fa) / 100 : 0;
      candidatos.push({ centro: m.centro, it, ganho });
    });
  }
  candidatos.sort((a, b) => b.ganho - a.ganho);

  let atual: MaquinaProgramacao[] = e.maquinas.map((m) => ({ ...m, itens: [...m.itens] }));
  let placarAtual = antes;
  const movimentos: Movimento[] = [];
  for (const c of candidatos.slice(0, 60)) {
    if (movimentos.length >= maximoDeMovimentos) break;
    const m = atual.find((x) => x.centro === c.centro)!;
    const i = m.itens.indexOf(c.it);
    const j = Math.min(filasAlvo[c.centro].indexOf(c.it), m.itens.length - 1);
    if (i < 0 || j < 0 || i === j) continue;
    const sem = m.itens.filter((x) => x !== c.it);
    const movida = [...sem.slice(0, j), c.it, ...sem.slice(j)];
    const fila = respeitarFixas(e.maquinas.find((x) => x.centro === c.centro)!.itens, movida, c.centro, e.fixas);
    const jFinal = fila.indexOf(c.it);
    if (jFinal === i) continue;
    const tentativa = atual.map((x) => (x.centro === c.centro ? { ...x, itens: fila } : x));
    const p = placarDe(tentativa, e);
    if (!melhorQue(p.placar, placarAtual.placar)) continue;
    const folgaAntes = placarAtual.cenario.porOp.get(c.it.op)?.folgaDias ?? null;
    const folgaDepois = p.cenario.porOp.get(c.it.op)?.folgaDias ?? null;
    const anterior = jFinal > 0 ? fila[jFinal - 1] : null;
    const ferr = c.it.ferramenta.trim();
    const mesmaFerramenta = !!anterior && ferr !== "" && anterior.ferramenta.trim() === ferr;
    const eraMesma = i > 0 && ferr !== "" && m.itens[i - 1].ferramenta.trim() === ferr;
    let motivo: string;
    if (folgaAntes !== null && folgaDepois !== null && folgaDepois > folgaAntes + 0.05) motivo = `entrega passa de ${textoDaFolga(folgaAntes)} para ${textoDaFolga(folgaDepois)}`;
    else if (mesmaFerramenta && !eraMesma) motivo = `junta com a ${anterior!.op} (mesma ferramenta ${ferr}): uma troca a menos`;
    else {
      const d = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
      const ganho =
        p.placar.atrasadas !== placarAtual.placar.atrasadas
          ? `a fábrica fica com ${p.placar.atrasadas} atrasada(s) em vez de ${placarAtual.placar.atrasadas}`
          : p.placar.somaAtrasoDias !== placarAtual.placar.somaAtrasoDias
            ? `${d(p.placar.somaAtrasoDias)} dias de atraso na fábrica em vez de ${d(placarAtual.placar.somaAtrasoDias)}`
            : `${p.placar.paradas} trocas de ferramenta em vez de ${placarAtual.placar.paradas}`;
      motivo = jFinal > i ? `desce para dar passagem: ${ganho}` : `sobe pelo foco: ${ganho}`;
    }
    movimentos.push({ centro: c.centro, maquina: m.descricao, op: c.it.op, seq: String(c.it.seq).trim(), item: c.it.item, ferramenta: ferr, de: i + 1, para: jFinal + 1, folgaAntes, folgaDepois, motivo });
    atual = tentativa;
    placarAtual = p;
  }

  const filas: Record<string, ItemProgramacao[]> = {};
  for (const m of atual) filas[m.centro] = m.itens;
  return {
    preset,
    placarAntes: antes.placar,
    placarDepois: placarAtual.placar,
    melhora: movimentos.length > 0 && melhorQue(placarAtual.placar, antes.placar),
    movimentos,
    filas,
    protegidas: prot.quantas,
  };
}

export interface Colocacao {
  centro: string;
  maquina: string;
  op: string;
  seq: string;
  item: string;
  ferramenta: string;

  de: number;
  para: number;

  depoisDe: string | null;
  folgaDepois: number | null;
  motivo: string;

  ficaNoFim: boolean;
}

export interface RecomendacaoDasNovas {
  placarAntes: Placar;
  placarDepois: Placar;
  melhora: boolean;
  colocacoes: Colocacao[];
  filas: Record<string, ItemProgramacao[]>;

  protegidas: number;
}

function candidatosDe(fila: ItemProgramacao[], nova: ItemProgramacao, base: Date, minimo = 0): number[] {
  const c = new Set<number>([Math.min(minimo, fila.length), fila.length]);
  const ferr = nova.ferramenta.trim();

  if (ferr) {
    for (let i = 0; i < fila.length; i++) {
      if (fila[i].ferramenta.trim() === ferr && (i === fila.length - 1 || fila[i + 1].ferramenta.trim() !== ferr)) c.add(i + 1);
    }
  }

  const entrega = parseEntrega(nova.dtTermino, base);
  if (entrega) {
    const i = fila.findIndex((it) => {
      const d = parseEntrega(it.dtTermino, base);
      return d !== null && d.getTime() > entrega.getTime();
    });
    if (i >= 0) {
      c.add(i);
      c.add(Math.min(fila.length, i + 1));
    }
  }

  if (fila.length <= 12) for (let i = 0; i <= fila.length; i++) c.add(i);

  return [...c].filter((i) => i >= Math.min(minimo, fila.length)).sort((a, b) => a - b);
}

export function recomendarNovas(entrada: EntradaDaRecomendacao, novas: ReadonlySet<string>): RecomendacaoDasNovas {
  const { e, prot } = comProtecao(entrada);
  const antes = placarDe(e.maquinas, e);
  let atual: MaquinaProgramacao[] = e.maquinas.map((m) => ({ ...m, itens: [...m.itens] }));
  const colocacoes: Colocacao[] = [];

  const lista: { centro: string; it: ItemProgramacao }[] = [];
  for (const m of e.maquinas) {
    if (e.centros && !e.centros.has(m.centro)) continue;
    for (const it of m.itens) if (novas.has(chaveDaOperacao(it.op, it.seq, m.centro))) lista.push({ centro: m.centro, it });
  }
  lista.sort((a, b) => (parseEntrega(a.it.dtTermino, e.base)?.getTime() ?? Infinity) - (parseEntrega(b.it.dtTermino, e.base)?.getTime() ?? Infinity));

  for (const { centro, it } of lista) {
    const m = atual.find((x) => x.centro === centro)!;
    const de = m.itens.indexOf(it);
    if (de < 0 || (e.fixas && e.fixas.has(chaveDaOperacao(it.op, it.seq, centro)))) continue;
    const sem = m.itens.filter((x) => x !== it);
    let melhor: { indice: number; placar: Placar; folga: number | null } | null = null;
    for (const indice of candidatosDe(sem, it, e.base, prot.primeiroLivre.get(centro) ?? 0)) {
      const fila = [...sem.slice(0, indice), it, ...sem.slice(indice)];
      const tentativa = atual.map((x) => (x.centro === centro ? { ...x, itens: fila } : x));
      const r = placarDe(tentativa, e);
      const folga = r.cenario.porOp.get(it.op)?.folgaDias ?? null;
      if (!melhor || melhorQue(r.placar, melhor.placar) || (!melhorQue(melhor.placar, r.placar) && indice > melhor.indice)) melhor = { indice, placar: r.placar, folga };
    }
    if (!melhor) continue;
    const fila = [...sem.slice(0, melhor.indice), it, ...sem.slice(melhor.indice)];
    atual = atual.map((x) => (x.centro === centro ? { ...x, itens: fila } : x));
    const anterior = melhor.indice > 0 ? fila[melhor.indice - 1] : null;
    const mesmaFerr = !!anterior && it.ferramenta.trim() !== "" && anterior.ferramenta.trim() === it.ferramenta.trim();
    const motivo = mesmaFerr
      ? `logo depois da ${anterior!.op}, mesma ferramenta ${it.ferramenta.trim()}: sem troca a mais, ${textoDaFolga(melhor.folga)}`
      : melhor.indice === sem.length
        ? `no fim mesmo: qualquer lugar antes atrasaria outra OP ou custaria uma troca (${textoDaFolga(melhor.folga)})`
        : `pela data de entrega: ${textoDaFolga(melhor.folga)} sem atrasar ninguém`;
    colocacoes.push({ centro, maquina: m.descricao, op: it.op, seq: String(it.seq).trim(), item: it.item, ferramenta: it.ferramenta.trim(), de: de + 1, para: melhor.indice + 1, depoisDe: anterior?.op ?? null, folgaDepois: melhor.folga, motivo, ficaNoFim: melhor.indice === sem.length || melhor.indice === de });
  }

  const depois = placarDe(atual, e);
  const filas: Record<string, ItemProgramacao[]> = {};
  for (const m of atual) filas[m.centro] = m.itens;
  return {
    placarAntes: antes.placar,
    placarDepois: depois.placar,
    melhora: colocacoes.some((c) => !c.ficaNoFim) && !melhorQue(antes.placar, depois.placar),
    colocacoes,
    filas,
    protegidas: prot.quantas,
  };
}

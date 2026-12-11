import { familiaDoItemMes } from "@/lib/mes/eficiencia";
import { assumidoPeloRoteiro, atributosDaOp, MINIMO_TROCAS_POR_TIPO, tipoDaTroca, type LinhaDaMatriz, type TipoDeTroca } from "@/lib/mes/matrizDeSetup";
import type { CorteDoDia } from "./estimativa";
import { identidadeDaOp, identidadeDoCentro } from "./identidade";
import type { ItemProgramacao, MaquinaProgramacao } from "./parse";
import { planoDaFabrica, type PlanoDaFabrica } from "./plano";
import { prazoPeloPlano, type PrazoDaOp } from "./prazoDoPlano";
import { chaveDaOperacao, DIAS_PROTEGIDOS, protecaoDoComeco } from "./recomendar";
import { dataParaOffset, ehRevisaoFinal, fimComRevisaoDe, horaParaMin, jornadaUtilMin, offsetParaData, parseEntrega, type OperacaoRoteiro } from "./roteiro";
import type { ConfigMaquina } from "./useParametros";
import type { Pendencia } from "@/lib/pendencias/tipos";

export const PESO_DO_ATRASO = 1;

export const ALTERNATIVAS_PADRAO = 2;

export const GANHO_MINIMO_PARA_MOVER_MIN = 5;

const DISTANCIA_MINIMA_DA_ALTERNATIVA = 2;

const MIN_POR_DIA = 1440;

export interface TrocaMedidaDoTipo {
  n: number;
  mediaMin: number;
}

export type SetupMedido = Record<string, Partial<Record<TipoDeTroca, TrocaMedidaDoTipo>>>;

export function resumoDaMatriz(linhas: readonly LinhaDaMatriz[]): Partial<Record<TipoDeTroca, TrocaMedidaDoTipo>> {
  const r: Partial<Record<TipoDeTroca, TrocaMedidaDoTipo>> = {};
  for (const l of linhas) if (l.total.media !== null && l.total.n > 0) r[l.tipo] = { n: l.total.n, mediaMin: l.total.media };
  return r;
}

export interface CustoDaTroca {
  minutos: number;

  tipo: TipoDeTroca | null;

  fonte: "medido" | "regra";

  n: number | null;
}

export const TEXTO_DA_TROCA: Record<TipoDeTroca, string> = {
  mesmo_acabamento: "mesma ferramenta, mesma família e mesmo acabamento",
  acabamento_para_escuro: "mesma ferramenta e família, o acabamento muda para um mais pesado",
  acabamento_para_claro: "mesma ferramenta e família, o acabamento muda para um mais leve",
  acabamento_mesma_classe: "mesma ferramenta e família, outra cor",
  familia: "mesma ferramenta, outra família",
  matriz: "troca a ferramenta, mesma família",
  matriz_e_familia: "troca a ferramenta e a família",
  base: "entra ou sai de base pintada",
  sem_dado: "sem a ferramenta de uma das duas",
};

export type FamiliaDe = (op: string, item: string) => string;

export const familiaPeloNome: FamiliaDe = (_op, item) => familiaDoItemMes(item);

export function custoDaTroca(
  antes: ItemProgramacao | null,
  depois: ItemProgramacao,
  cfg: ConfigMaquina,
  medido: Partial<Record<TipoDeTroca, TrocaMedidaDoTipo>> | undefined,
  familiaDe: FamiliaDe = familiaPeloNome
): CustoDaTroca {
  if (!antes) return { minutos: cfg.paradaMin, tipo: null, fonte: "regra", n: null };
  const at = (it: ItemProgramacao) => atributosDaOp({ ferramenta: it.ferramenta, itemCompleto: it.item, itemDoMes: it.item, familia: familiaDe(it.op, it.item) });
  const tipo = tipoDaTroca(at(antes), at(depois));
  const m = tipo !== "sem_dado" ? medido?.[tipo] : undefined;
  if (m && m.n >= MINIMO_TROCAS_POR_TIPO) return { minutos: m.mediaMin, tipo, fonte: "medido", n: m.n };
  return { minutos: assumidoPeloRoteiro(antes.ferramenta, depois.ferramenta, { setupMin: cfg.setupMin, paradaMin: cfg.paradaMin }), tipo, fonte: "regra", n: null };
}

export function setupDaFila(itens: readonly ItemProgramacao[], cfg: ConfigMaquina, medido?: Partial<Record<TipoDeTroca, TrocaMedidaDoTipo>>, familiaDe?: FamiliaDe): number {
  let t = 0;
  itens.forEach((it, i) => (t += custoDaTroca(i > 0 ? itens[i - 1] : null, it, cfg, medido, familiaDe).minutos));
  return t;
}

export interface EntradaDaSugestao {

  maquinas: MaquinaProgramacao[];
  configDe: (centro: string, descricao: string) => ConfigMaquina | null;
  base: Date;
  cortes?: ReadonlyMap<string, ReadonlyMap<string, CorteDoDia>>;

  novas: ReadonlySet<string>;

  fixas?: ReadonlySet<string>;

  protegerDias?: number;
  setupMedido?: SetupMedido;
  familiaDe?: FamiliaDe;
  alternativas?: number;
}

export interface QuemAtrasa {
  op: string;
  item: string;

  antesMin: number;
  depoisMin: number;
}

export interface PosicaoAvaliada {

  indice: number;
  depoisDe: ItemProgramacao | null;
  antesDe: ItemProgramacao | null;
  noFim: boolean;
  setup: {

    entra: CustoDaTroca;

    sai: CustoDaTroca | null;

    desfeita: CustoDaTroca | null;
    aMaisMin: number;
  };

  inicio: Date | null;
  fim: Date | null;

  prontaEm: Date | null;
  entrega: Date | null;

  atrasoPropriaMin: number;
  atrasam: QuemAtrasa[];
  atrasoOutrasMin: number;
  custoMin: number;

  furo: boolean;

  esperaMin: number;
  frase: string;
}

export interface SugestaoDaEtapa {
  chave: string;
  centro: string;
  maquina: string;
  op: string;
  seq: string;
  item: string;
  ferramenta: string;
  dtTermino: string;
  qtd: number;

  atual: PosicaoAvaliada;
  melhor: PosicaoAvaliada;
  alternativas: PosicaoAvaliada[];

  mudaDeLugar: boolean;

  aviso: string | null;

  testadas: PosicaoAvaliada[];

  filaSem: ItemProgramacao[];
}

export interface EtapaSemSugestao {
  chave: string;
  centro: string;
  maquina: string;
  op: string;
  seq: string;
  item: string;
  motivo: string;
}

export interface ResultadoDaSugestao {

  ops: SugestaoDaOp[];

  sugestoes: SugestaoDaEtapa[];
  semSugestao: EtapaSemSugestao[];
}

function planoComFila(base: PlanoDaFabrica, maquina: MaquinaProgramacao, entrada: Pick<EntradaDaSugestao, "configDe" | "base" | "cortes">): PlanoDaFabrica {
  const soEsta = planoDaFabrica([maquina], entrada.configDe, { base: entrada.base, cortesPorCentro: entrada.cortes });
  const centro = identidadeDoCentro(maquina.centro);
  const roteiroDe = (op: string): OperacaoRoteiro[] =>
    [...base.roteiroDe(op).filter((o) => identidadeDoCentro(o.centro) !== centro), ...soEsta.roteiroDe(op)].sort((a, b) => a.seq - b.seq);
  return { ...base, roteiroDe };
}

function atrasoDe(p: PrazoDaOp | null): number {
  return p ? atrasoEntre(p.fimComRevisao, p.entrega) : 0;
}
function atrasoEntre(pronta: Date | null, entrega: Date | null): number {
  if (!pronta || !entrega) return 0;
  return Math.max(0, (pronta.getTime() - (entrega.getTime() + MIN_POR_DIA * 60_000)) / 60_000);
}

function prontaComAsSeguintes(p: PrazoDaOp | null, seguintes: readonly EtapaSeguinte[], base: Date): Date | null {
  if (!p || !p.fimProducao) return p?.fimComRevisao ?? null;
  if (seguintes.length === 0) return p.fimComRevisao;
  let t = p.fimProducao;
  for (const s of seguintes) {
    const jornada = jornadaUtilMin(s.cfg);
    const hora = horaParaMin(s.cfg.horaInicio);
    const off = dataParaOffset(base, hora, jornada, t, s.cfg.calendario);
    t = offsetParaData(base, hora, jornada, off + s.duracaoMin, s.cfg.calendario);
  }
  const pecas = Math.max(0, ...p.etapas.map((x) => x.qtd), ...seguintes.map((x) => x.qtd));
  return fimComRevisaoDe(t, pecas, base);
}

const ddmm = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
const num = (v: number, casas = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: 0 });

export function duracaoCurta(min: number): string {
  const m = Math.round(min);
  if (Math.abs(m) >= MIN_POR_DIA) return `${num(m / MIN_POR_DIA, 1)} d`;
  if (Math.abs(m) >= 60) return `${Math.trunc(m / 60)} h${Math.abs(m % 60) ? ` ${Math.abs(m % 60)} min` : ""}`;
  return `${m} min`;
}

function textoDaTroca(c: CustoDaTroca): string {
  const oQue = c.tipo ? TEXTO_DA_TROCA[c.tipo] : "primeira da fila";
  return oQue;
}

export function fraseDaPosicao(p: Omit<PosicaoAvaliada, "frase">, maquina: string): string {
  const onde = p.noFim
    ? `no fim da fila da ${maquina}` + (p.depoisDe ? `, depois da OP ${p.depoisDe.op}` : "")
    : p.depoisDe
      ? `depois da OP ${p.depoisDe.op} na ${maquina}`
      : `no começo da ${maquina}`;
  const setup =
    p.setup.aMaisMin <= 0.5
      ? `${textoDaTroca(p.setup.entra)}, sem setup a mais`
      : `${textoDaTroca(p.setup.entra)}, setup de ${duracaoCurta(p.setup.aMaisMin)}${p.setup.entra.fonte === "medido" ? "" : " pela regra da máquina"}`;
  const entrega = !p.entrega
    ? p.prontaEm
      ? `pronta em ${ddmm(p.prontaEm)}, sem data de entrega`
      : "sem data de entrega"
    : p.atrasoPropriaMin <= 0
      ? `entrega em ${ddmm(p.entrega)}, dentro da data`
      : `entrega em ${ddmm(p.entrega)}, fica pronta ${duracaoCurta(p.atrasoPropriaMin)} depois`;
  const outras =
    p.atrasam.length === 0
      ? "ninguém atrasa"
      : p.atrasam.length === 1
        ? `atrasa a OP ${p.atrasam[0].op} em ${duracaoCurta(p.atrasam[0].depoisMin - p.atrasam[0].antesMin)}`
        : `atrasa ${p.atrasam.length} OPs, somando ${duracaoCurta(p.atrasoOutrasMin)}`;
  const furo = p.furo ? `; fura o roteiro da OP${p.esperaMin >= 1 ? ` (espera de ${duracaoCurta(p.esperaMin)} entre as etapas)` : ""}` : "";
  return `${onde}: ${setup}; ${entrega}; ${outras}${furo}`;
}

interface EtapaSeguinte {
  centro: string;
  maquina: string;
  seq: number;
  cfg: ConfigMaquina;
  duracaoMin: number;
  qtd: number;
}

interface Contexto {
  e: EntradaDaSugestao;
  base: PlanoDaFabrica;

  atrasoBase: Map<string, number>;
  primeiroLivreEstabelecido: Map<string, number>;
  prazoBase: Map<string, PrazoDaOp | null>;

  seguintes: EtapaSeguinte[];
}

function prazoBaseDe(ctx: Contexto, op: string): PrazoDaOp | null {
  const k = identidadeDaOp(op);
  if (!ctx.prazoBase.has(k)) ctx.prazoBase.set(k, prazoPeloPlano(ctx.base, op, ctx.e.configDe, ctx.e.base));
  return ctx.prazoBase.get(k) ?? null;
}
function atrasoBaseDe(ctx: Contexto, op: string): number {
  const k = identidadeDaOp(op);
  if (!ctx.atrasoBase.has(k)) ctx.atrasoBase.set(k, atrasoDe(prazoBaseDe(ctx, op)));
  return ctx.atrasoBase.get(k)!;
}

function montarContexto(e: EntradaDaSugestao, maquinas: MaquinaProgramacao[], seguintes: EtapaSeguinte[] = []): Contexto {

  const estabelecidas = maquinas.map((m) => ({ ...m, itens: m.itens.filter((it) => !e.novas.has(chaveDaOperacao(it.op, it.seq, m.centro))) }));
  const prot = protecaoDoComeco({ maquinas: estabelecidas, configDe: e.configDe, base: e.base, cortes: e.cortes, protegerDias: e.protegerDias ?? DIAS_PROTEGIDOS });
  return {
    e,
    base: planoDaFabrica(maquinas, e.configDe, { base: e.base, cortesPorCentro: e.cortes }),
    atrasoBase: new Map(),
    prazoBase: new Map(),
    primeiroLivreEstabelecido: prot.primeiroLivre,
    seguintes,
  };
}

function primeiroIndiceLivre(ctx: Contexto, m: MaquinaProgramacao, sem: ItemProgramacao[]): number {
  const livresEst = ctx.primeiroLivreEstabelecido.get(m.centro) ?? 0;
  let est = 0;
  let minimo = sem.length;
  for (let i = 0; i <= sem.length; i++) {
    if (est >= livresEst) {
      minimo = i;
      break;
    }
    if (i < sem.length && !ctx.e.novas.has(chaveDaOperacao(sem[i].op, sem[i].seq, m.centro))) est++;
  }
  sem.forEach((it, i) => {
    if (ctx.e.fixas?.has(chaveDaOperacao(it.op, it.seq, m.centro))) minimo = Math.max(minimo, i + 1);
  });
  return Math.min(minimo, sem.length);
}

function avaliar(ctx: Contexto, m: MaquinaProgramacao, cfg: ConfigMaquina, sem: ItemProgramacao[], it: ItemProgramacao, indice: number): PosicaoAvaliada {
  const e = ctx.e;
  const medido = e.setupMedido ? (e.setupMedido[m.centro] ?? e.setupMedido[identidadeDoCentro(m.centro)]) : undefined;
  const antes = indice > 0 ? sem[indice - 1] : null;
  const depois = indice < sem.length ? sem[indice] : null;
  const entra = custoDaTroca(antes, it, cfg, medido, e.familiaDe);
  const sai = depois ? custoDaTroca(it, depois, cfg, medido, e.familiaDe) : null;
  const desfeita = depois ? custoDaTroca(antes, depois, cfg, medido, e.familiaDe) : null;
  const aMaisMin = entra.minutos + (sai?.minutos ?? 0) - (desfeita?.minutos ?? 0);

  const itens = [...sem.slice(0, indice), it, ...sem.slice(indice)];
  const maq = { ...m, itens };
  const plano = planoComFila(ctx.base, maq, e);

  const minha = prazoPeloPlano(plano, it.op, e.configDe, e.base);
  const seqNum = Number(String(it.seq).replace(/\D/g, "")) || 0;
  const k = minha ? minha.etapas.findIndex((x) => identidadeDoCentro(x.centro) === identidadeDoCentro(m.centro) && x.seq === seqNum) : -1;
  const etapa = k >= 0 ? minha!.etapas[k] : null;
  const seguinte = k >= 0 ? (minha!.etapas[k + 1] ?? null) : null;
  const furo = !!etapa && (etapa.furo || !!seguinte?.furo);

  const esperaDe = (x: typeof etapa) => (x ? Math.max(0, (x.inicio.getTime() - x.naFila.inicio.getTime()) / 60_000) : 0);
  const esperaMin = esperaDe(etapa) + esperaDe(seguinte);

  const atrasam: QuemAtrasa[] = [];
  const vistas = new Set<string>([identidadeDaOp(it.op)]);
  for (let j = indice + 1; j < itens.length; j++) {
    const o = itens[j];
    const k2 = identidadeDaOp(o.op);
    if (vistas.has(k2)) continue;
    vistas.add(k2);
    const antesMin = atrasoBaseDe(ctx, o.op);
    const depoisMin = atrasoDe(prazoPeloPlano(plano, o.op, e.configDe, e.base));
    if (depoisMin > antesMin + 0.5) atrasam.push({ op: o.op, item: o.item, antesMin, depoisMin });
  }
  const atrasoOutrasMin = atrasam.reduce((s, x) => s + (x.depoisMin - x.antesMin), 0);
  const prontaEm = prontaComAsSeguintes(minha, ctx.seguintes, e.base);
  const atrasoPropriaMin = atrasoEntre(prontaEm, minha?.entrega ?? null);
  const sem_ = {
    indice,
    depoisDe: antes,
    antesDe: depois,
    noFim: depois === null,
    setup: { entra, sai, desfeita, aMaisMin },
    inicio: etapa?.naFila.inicio ?? null,
    fim: etapa?.naFila.fim ?? null,
    prontaEm,
    entrega: minha?.entrega ?? null,
    atrasoPropriaMin,
    atrasam,
    atrasoOutrasMin,
    esperaMin,
    custoMin: aMaisMin + PESO_DO_ATRASO * (atrasoPropriaMin + atrasoOutrasMin + esperaMin),
    furo,
  };
  return { ...sem_, frase: fraseDaPosicao(sem_, m.descricao) };
}

function melhorPrimeiro(a: PosicaoAvaliada, b: PosicaoAvaliada): number {
  if (Math.abs(a.custoMin - b.custoMin) > 0.01) return a.custoMin - b.custoMin;
  return b.indice - a.indice;
}

function sugerirEtapa(ctx: Contexto, maquinas: MaquinaProgramacao[], centro: string, it: ItemProgramacao): SugestaoDaEtapa | EtapaSemSugestao {
  const e = ctx.e;
  const m = maquinas.find((x) => x.centro === centro)!;
  const chave = chaveDaOperacao(it.op, it.seq, centro);
  const ident = { chave, centro, maquina: m.descricao, op: it.op, seq: String(it.seq).trim(), item: it.item };
  const cfg = e.configDe(m.centro, m.descricao);
  if (ehRevisaoFinal(m.centro) || ehRevisaoFinal(m.descricao)) return { ...ident, motivo: "revisão final: as revisoras trabalham em paralelo e a fila delas não é sequenciada" };
  if (!cfg) return { ...ident, motivo: "a máquina não tem tempos cadastrados: sem eles a plataforma não calcula horário (abra \"tempos\" na fila)" };
  if (e.fixas?.has(chave)) return { ...ident, motivo: "a etapa está fixada: a plataforma não a move" };
  const de = m.itens.indexOf(it);
  const sem = m.itens.filter((x) => x !== it);
  const minimo = primeiroIndiceLivre(ctx, m, sem);
  const atual = avaliar(ctx, m, cfg, sem, it, de);
  const candidatas: PosicaoAvaliada[] = [];
  for (let i = minimo; i <= sem.length; i++) candidatas.push(i === de ? atual : avaliar(ctx, m, cfg, sem, it, i));
  if (candidatas.length === 0) candidatas.push(atual);
  candidatas.sort(melhorPrimeiro);

  const atualNaFaixa = candidatas.find((c) => c.indice === de);
  const melhor = atualNaFaixa && atualNaFaixa.custoMin - candidatas[0].custoMin < GANHO_MINIMO_PARA_MOVER_MIN ? atualNaFaixa : candidatas[0];
  const alternativas: PosicaoAvaliada[] = [];
  const quantas = e.alternativas ?? ALTERNATIVAS_PADRAO;
  for (const c of candidatas) {
    if (c === melhor) continue;
    if (alternativas.length >= quantas) break;
    if ([melhor, ...alternativas].some((x) => Math.abs(x.indice - c.indice) < DISTANCIA_MINIMA_DA_ALTERNATIVA)) continue;
    alternativas.push(c);
  }

  return {
    ...ident,
    ferramenta: it.ferramenta.trim(),
    dtTermino: it.dtTermino,
    qtd: it.qtdPrev ?? 0,
    atual,
    melhor,
    alternativas,
    mudaDeLugar: melhor.indice !== de,
    aviso: minimo >= sem.length && de >= sem.length ? "a fila inteira cai em hoje e amanhã, que a sugestão não mexe: fica no fim" : null,
    testadas: candidatas,
    filaSem: sem,
  };
}

const seqDe = (it: ItemProgramacao) => Number(String(it.seq).replace(/\D/g, "")) || 0;

function semAsSeguintesNovas(e: EntradaDaSugestao, maquinas: MaquinaProgramacao[], it: ItemProgramacao): MaquinaProgramacao[] {
  const k = identidadeDaOp(it.op);
  const s = seqDe(it);
  return maquinas.map((m) => {
    const itens = m.itens.filter((x) => !(identidadeDaOp(x.op) === k && seqDe(x) > s && e.novas.has(chaveDaOperacao(x.op, x.seq, m.centro))));
    return itens.length === m.itens.length ? m : { ...m, itens };
  });
}

function sugerirNoEstado(e: EntradaDaSugestao, maquinas: MaquinaProgramacao[], centro: string, it: ItemProgramacao): SugestaoDaEtapa | EtapaSemSugestao {
  const reduzidas = semAsSeguintesNovas(e, maquinas, it);
  return sugerirEtapa(montarContexto(e, reduzidas, seguintesDe(e, maquinas, it)), reduzidas, centro, it);
}

function seguintesDe(e: EntradaDaSugestao, maquinas: MaquinaProgramacao[], it: ItemProgramacao): EtapaSeguinte[] {
  const k = identidadeDaOp(it.op);
  const lista: { m: MaquinaProgramacao; x: ItemProgramacao }[] = [];
  for (const m of maquinas) for (const x of m.itens) if (identidadeDaOp(x.op) === k && seqDe(x) > seqDe(it) && e.novas.has(chaveDaOperacao(x.op, x.seq, m.centro))) lista.push({ m, x });
  if (lista.length === 0) return [];
  const plano = planoDaFabrica(maquinas, e.configDe, { base: e.base, cortesPorCentro: e.cortes });
  const saida: EtapaSeguinte[] = [];
  for (const { m, x } of lista) {
    const cfg = e.configDe(m.centro, m.descricao);
    const est = plano.estimativaDe(m.centro, x.op, x.seq);
    if (!cfg || !est || ehRevisaoFinal(m.centro) || ehRevisaoFinal(m.descricao)) continue;
    saida.push({ centro: m.centro, maquina: m.descricao, seq: seqDe(x), cfg, duracaoMin: est.duracaoMin, qtd: x.qtdPrev ?? 0 });
  }
  return saida.sort((a, b) => a.seq - b.seq);
}

export function filaComEtapa(fila: readonly ItemProgramacao[], it: ItemProgramacao, depoisDe: ItemProgramacao | null): ItemProgramacao[] {
  const sem = fila.filter((x) => x !== it);
  const i = depoisDe ? sem.indexOf(depoisDe) : -1;
  return [...sem.slice(0, i + 1), it, ...sem.slice(i + 1)];
}

export function moverEtapa(maquinas: MaquinaProgramacao[], centro: string, it: ItemProgramacao, depoisDe: ItemProgramacao | null): MaquinaProgramacao[] {
  return maquinas.map((m) => (m.centro === centro ? { ...m, itens: filaComEtapa(m.itens, it, depoisDe) } : m));
}

function prontaDaOp(e: EntradaDaSugestao, maquinas: MaquinaProgramacao[], op: string): Date | null {
  const plano = planoDaFabrica(maquinas, e.configDe, { base: e.base, cortesPorCentro: e.cortes });
  return prazoPeloPlano(plano, op, e.configDe, e.base)?.fimComRevisao ?? null;
}

function avisoDaAnteriorParada(e: EntradaDaSugestao, maquinas: MaquinaProgramacao[], centro: string, it: ItemProgramacao, jaPosicionadas: ReadonlySet<string>): string | null {
  for (const outra of maquinas) {
    if (outra.centro === centro) continue;
    for (const x of outra.itens) {
      const k = chaveDaOperacao(x.op, x.seq, outra.centro);
      if (identidadeDaOp(x.op) === identidadeDaOp(it.op) && seqDe(x) < seqDe(it) && e.novas.has(k) && !jaPosicionadas.has(k)) {
        return `a etapa ${seqDe(x)} (${outra.descricao}) também é nova e continua no fim da fila dela: esta sugestão conta com ela lá; posicione-a primeiro e esta se refaz`;
      }
    }
  }
  return null;
}

export interface SugestaoDaOp {
  op: string;
  item: string;
  dtTermino: string;
  etapas: SugestaoDaEtapa[];

  filas: Record<string, ItemProgramacao[]>;

  prontaAtual: Date | null;
  prontaSugerida: Date | null;
  entrega: Date | null;
  mudaDeLugar: boolean;
}

export function sugerirPosicoes(e: EntradaDaSugestao): ResultadoDaSugestao {
  const porOp = new Map<string, { centro: string; it: ItemProgramacao }[]>();
  for (const m of e.maquinas) {
    for (const it of m.itens) {
      if (!e.novas.has(chaveDaOperacao(it.op, it.seq, m.centro))) continue;
      const k = identidadeDaOp(it.op);
      porOp.set(k, [...(porOp.get(k) ?? []), { centro: m.centro, it }]);
    }
  }
  const ops: SugestaoDaOp[] = [];
  const semSugestao: EtapaSemSugestao[] = [];
  for (const etapas of porOp.values()) {
    etapas.sort((a, b) => seqDe(a.it) - seqDe(b.it));
    let maquinas = e.maquinas;
    const feitas: SugestaoDaEtapa[] = [];
    const posicionadas = new Set<string>();
    for (const [n, { centro, it }] of etapas.entries()) {
      const r = sugerirNoEstado(e, maquinas, centro, it);
      if ("motivo" in r) {
        semSugestao.push(r);
        continue;
      }
      const anterior = feitas.length ? feitas[feitas.length - 1] : null;
      r.aviso =
        avisoDaAnteriorParada(e, maquinas, centro, it, posicionadas) ??
        (anterior && anterior.mudaDeLugar ? `conta com a etapa ${anterior.seq} (${anterior.maquina}) na posição sugerida para ela` : null) ??
        (etapas[n + 1]
          ? `a data conta com a etapa ${seqDe(etapas[n + 1].it)} (${e.maquinas.find((m) => m.centro === etapas[n + 1].centro)?.descricao ?? etapas[n + 1].centro}) logo em seguida: a sugestão dela vem junto`
          : null) ??
        r.aviso;
      feitas.push(r);
      posicionadas.add(r.chave);
      maquinas = moverEtapa(maquinas, centro, it, r.melhor.depoisDe);
    }
    if (feitas.length === 0) continue;
    const filas: Record<string, ItemProgramacao[]> = {};
    for (const s of feitas) filas[s.centro] = maquinas.find((m) => m.centro === s.centro)!.itens;
    ops.push({
      op: feitas[0].op,
      item: feitas[0].item,
      dtTermino: feitas[0].dtTermino,
      etapas: feitas,
      filas,
      prontaAtual: prontaDaOp(e, e.maquinas, feitas[0].op),
      prontaSugerida: prontaDaOp(e, maquinas, feitas[0].op),
      entrega: feitas[0].atual.entrega,
      mudaDeLugar: feitas.some((s) => s.mudaDeLugar),
    });
  }
  ops.sort((a, b) => (a.entrega?.getTime() ?? Infinity) - (b.entrega?.getTime() ?? Infinity));
  return { ops, sugestoes: ops.flatMap((o) => o.etapas), semSugestao };
}

export function faixaDaEtapa(e: EntradaDaSugestao, centro: string, op: string, seq: string): { sem: ItemProgramacao[]; minimo: number } | null {
  const m0 = e.maquinas.find((x) => x.centro === centro);
  const it = m0?.itens.find((x) => identidadeDaOp(x.op) === identidadeDaOp(op) && String(x.seq).trim() === String(seq).trim());
  if (!m0 || !it) return null;
  const reduzidas = semAsSeguintesNovas(e, e.maquinas, it);
  const m = reduzidas.find((x) => x.centro === centro)!;
  const sem = m.itens.filter((x) => x !== it);
  return { sem, minimo: primeiroIndiceLivre(montarContexto(e, reduzidas), m, sem) };
}

export function avaliarPosicoes(e: EntradaDaSugestao, centro: string, op: string, seq: string, indices: readonly number[]): PosicaoAvaliada[] | null {
  const m0 = e.maquinas.find((x) => x.centro === centro);
  const it = m0?.itens.find((x) => identidadeDaOp(x.op) === identidadeDaOp(op) && String(x.seq).trim() === String(seq).trim());
  const cfg = m0 ? e.configDe(m0.centro, m0.descricao) : null;
  if (!m0 || !it || !cfg) return null;
  const reduzidas = semAsSeguintesNovas(e, e.maquinas, it);
  const m = reduzidas.find((x) => x.centro === centro)!;
  const ctx = montarContexto(e, reduzidas, seguintesDe(e, e.maquinas, it));
  const sem = m.itens.filter((x) => x !== it);
  return indices.filter((i) => i >= 0 && i <= sem.length).map((i) => avaliar(ctx, m, cfg, sem, it, i));
}

export interface PlacarDaMaquina {

  setupMin: number;

  atrasadas: number;
  atrasoMin: number;
}

export interface ColocacaoNaMaquina {
  chave: string;
  op: string;
  seq: string;
  item: string;

  de: number;
  para: number;
  frase: string;

  aviso: string | null;
}

export interface SugestaoDaMaquina {
  centro: string;
  maquina: string;
  colocacoes: ColocacaoNaMaquina[];

  fila: ItemProgramacao[];
  antes: PlacarDaMaquina;
  depois: PlacarDaMaquina;
  semSugestao: EtapaSemSugestao[];

  ficam: { op: string; seq: string; aviso: string | null }[];
}

function placar(e: EntradaDaSugestao, maquinas: MaquinaProgramacao[], centro: string): PlacarDaMaquina {
  const plano = planoDaFabrica(maquinas, e.configDe, { base: e.base, cortesPorCentro: e.cortes });
  const ops = new Set<string>();
  for (const m of maquinas) for (const it of m.itens) ops.add(it.op);
  let atrasadas = 0;
  let atrasoMin = 0;
  for (const op of ops) {
    const a = atrasoDe(prazoPeloPlano(plano, op, e.configDe, e.base));
    if (a > 0) {
      atrasadas++;
      atrasoMin += a;
    }
  }
  const m = maquinas.find((x) => x.centro === centro);
  const cfg = m ? e.configDe(m.centro, m.descricao) : null;
  const medido = e.setupMedido?.[centro];
  return { setupMin: m && cfg ? setupDaFila(m.itens, cfg, medido, e.familiaDe) : 0, atrasadas, atrasoMin };
}

export function sugerirParaAMaquina(e: EntradaDaSugestao, centro: string): SugestaoDaMaquina | null {
  const m0 = e.maquinas.find((x) => x.centro === centro);
  if (!m0) return null;
  const novasDaMaquina = m0.itens.filter((it) => e.novas.has(chaveDaOperacao(it.op, it.seq, centro)));
  const entrega = (it: ItemProgramacao) => parseEntrega(it.dtTermino, e.base)?.getTime() ?? Infinity;
  novasDaMaquina.sort((a, b) => entrega(a) - entrega(b));

  let maquinas = e.maquinas;
  const colocacoes: ColocacaoNaMaquina[] = [];
  const semSugestao: EtapaSemSugestao[] = [];
  const ficam: SugestaoDaMaquina["ficam"] = [];
  const pendentes = new Set(novasDaMaquina.map((it) => chaveDaOperacao(it.op, it.seq, centro)));
  for (const it of novasDaMaquina) {

    const novas = new Set([...e.novas].filter((k) => !k.endsWith(`|${centro}`) || pendentes.has(k)));
    const r = sugerirNoEstado({ ...e, novas }, maquinas, centro, it);
    pendentes.delete(chaveDaOperacao(it.op, it.seq, centro));
    if ("motivo" in r) {
      semSugestao.push(r);
      continue;
    }

    if (!r.mudaDeLugar) {
      ficam.push({ op: r.op, seq: r.seq, aviso: avisoDaAnteriorParada(e, maquinas, centro, it, new Set()) ?? r.aviso });
      continue;
    }
    const de = maquinas.find((x) => x.centro === centro)!.itens.indexOf(it);
    maquinas = moverEtapa(maquinas, centro, it, r.melhor.depoisDe);
    const para = maquinas.find((x) => x.centro === centro)!.itens.indexOf(it);
    colocacoes.push({
      chave: r.chave,
      op: r.op,
      seq: r.seq,
      item: r.item,
      de: de + 1,
      para: para + 1,
      frase: r.melhor.frase,
      aviso: avisoDaAnteriorParada(e, maquinas, centro, it, new Set()),
    });
  }
  return {
    centro,
    maquina: m0.descricao,
    colocacoes,
    fila: maquinas.find((x) => x.centro === centro)!.itens,
    antes: placar(e, e.maquinas, centro),
    depois: placar(e, maquinas, centro),
    semSugestao,
    ficam,
  };
}

export const TOLERANCIA_DA_IMPORTACAO_MIN = 15;

export function ehNovaSemPosicao(
  o: { id: string; origem?: string | null; estado?: string | null; criadoEm?: string | null },
  importadoEm?: string | null
): boolean {
  if (o.estado === "concluida") return false;
  if (o.id.startsWith("nova:")) return true;
  if ((o.origem ?? "erp") !== "erp") return false;
  const importacao = importadoEm ? Date.parse(importadoEm) : NaN;
  const criada = o.criadoEm ? Date.parse(o.criadoEm) : NaN;
  if (!Number.isFinite(importacao) || !Number.isFinite(criada)) return true;
  return criada >= importacao - TOLERANCIA_DA_IMPORTACAO_MIN * 60_000;
}

export interface ResumoDasNovas {

  ops: number;
  etapas: number;

  opsComSugestao: number;
}

export function resumoDasNovas(
  etapas: readonly { op: string; centro: string; descricao: string; fixada?: boolean }[],

  configDe: (centro: string, descricao: string) => unknown
): ResumoDasNovas {
  const ops = new Set<string>();
  const com = new Set<string>();
  for (const x of etapas) {
    const k = identidadeDaOp(x.op);
    ops.add(k);
    if (podeSugerir(x, configDe)) com.add(k);
  }
  return { ops: ops.size, etapas: etapas.length, opsComSugestao: com.size };
}

function podeSugerir(x: { centro: string; descricao: string; fixada?: boolean }, configDe: (centro: string, descricao: string) => unknown): boolean {
  const revisao = ehRevisaoFinal(x.centro) || ehRevisaoFinal(x.descricao);
  const cfg = configDe(x.centro, x.descricao);
  return !revisao && !x.fixada && cfg !== null && cfg !== undefined && cfg !== false;
}

export const DIAS_PARA_NOVA_URGENTE = 7;

export function pendenciasDasNovas(
  etapas: readonly { op: string; centro: string; descricao: string; fixada?: boolean; dtTermino: string }[],
  configDe: (centro: string, descricao: string) => unknown,
  hoje: string
): Pendencia[] {
  const base = new Date(`${hoje}T00:00:00`);
  const porMaquina = new Map<string, { descricao: string; ops: Set<string>; com: Set<string>; entrega: number }>();
  for (const x of etapas) {
    const m = porMaquina.get(x.centro) ?? { descricao: x.descricao, ops: new Set<string>(), com: new Set<string>(), entrega: Infinity };
    m.ops.add(identidadeDaOp(x.op));
    if (podeSugerir(x, configDe)) m.com.add(identidadeDaOp(x.op));
    m.entrega = Math.min(m.entrega, parseEntrega(x.dtTermino, base)?.getTime() ?? Infinity);
    porMaquina.set(x.centro, m);
  }
  return [...porMaquina.entries()].map(([centro, m]) => {
    const dias = Number.isFinite(m.entrega) ? Math.round((m.entrega - base.getTime()) / 86_400_000) : null;
    const n = m.ops.size;
    const sugestao = m.com.size === n ? (n === 1 ? "a plataforma tem sugestão para ela" : "a plataforma tem sugestão para todas") : `a plataforma tem sugestão para ${m.com.size}`;
    const entrega = dias === null ? "" : dias < 0 ? `, a mais apertada já venceu (${ddmm(new Date(m.entrega))})` : `, a mais apertada entrega em ${ddmm(new Date(m.entrega))}`;
    return {
      id: `pcp:novas:${centro}`,
      verbo: "Posicionar as OPs novas na",
      alvo: m.descricao,
      detalhe: `${n === 1 ? "1 OP nova" : `${n} OPs novas`} no fim da fila, onde a importação as pôs${entrega}; ${sugestao}.`,
      urgencia: dias !== null && dias <= DIAS_PARA_NOVA_URGENTE ? "agora" : "esta_semana",
      dias: null,
      modulo: "pcp",
      link: "/pcp/visualizar",
      peso: n,
    } satisfies Pendencia;
  });
}

export function fraseDoResumo(r: ResumoDasNovas): string {
  if (r.ops === 0) return "Nenhuma OP nova sem posição";
  const novas = r.ops === 1 ? "1 OP nova sem posição" : `${r.ops} OPs novas sem posição`;
  if (r.opsComSugestao === r.ops) return `${novas}; a plataforma tem sugestão para ${r.ops === 1 ? "ela" : "todas"}`;
  return `${novas}; a plataforma tem sugestão para ${r.opsComSugestao}`;
}

export { chaveDaOperacao };

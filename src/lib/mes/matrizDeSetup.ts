import type { EventoCru } from "./eficiencia";
import { baldeDe, ehOrdemReal } from "./paradas";
import { chaveDaOp, familiaDaOp, type MapaDeFamilias } from "./familiaDoDw";
import { mediana, percentil } from "../estatistica";

export const MINIMO_PRODUCAO_REAL_MIN = 1;

export const MINIMO_TROCAS_POR_TIPO = 5;

export const MINIMO_TROCAS_PARA_SUGERIR = 20;

export const DESVIO_QUE_IMPORTA = 0.2;

const MOTIVOS_DO_TURNO = ["FIM DE TURNO", "INTERVALO"];

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const diaDoInstante = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function ehParadaDeTroca(motivo: string, tipo: string): boolean {
  const m = motivo.toUpperCase();
  return (
    tipo.toLowerCase().includes("setup") ||
    m.includes("SETUP") ||
    m.includes("TROCA DE FERRAMENTA") ||
    m.includes("AJUSTE DE PRENSA") ||
    m.includes("LUBRIFICA") ||
    m.includes("LIMPEZA")
  );
}

function ehDoTurno(e: EventoCru): boolean {
  const balde = baldeDe({ parada: { nomeParada: e.parada_nome ?? "", tipoParada: { nomeTipoParada: e.parada_tipo ?? "" } } });
  if (balde !== "producao") return true;
  const m = (e.parada_nome ?? "").toUpperCase();
  return MOTIVOS_DO_TURNO.some((t) => m.includes(t));
}

export interface TrocaMedida {
  maquina: string;

  dia: string;
  opAntes: string;
  opDepois: string;

  itemAntes: string;
  itemDepois: string;

  setupMin: number;

  outrasNaTrocaMin: number;

  duranteMin: number;
}

export const totalDaTroca = (t: Pick<TrocaMedida, "setupMin" | "outrasNaTrocaMin" | "duranteMin">): number =>
  t.setupMin + t.outrasNaTrocaMin + t.duranteMin;

export interface TrocasDaMaquina {
  trocas: TrocaMedida[];

  foraDaConta: { viradaDeDia: number; turnoNoMeio: number; intercaladas: number };
}

type Intervalo = { ini: number; fim: number };

export function trocasDaMaquina(eventos: readonly EventoCru[], maquina: string): TrocasDaMaquina {
  type Op = { ordem: string; producoes: Intervalo[]; itens: Map<string, number> };
  const ops = new Map<string, Op>();
  const paradas: (Intervalo & { e: EventoCru })[] = [];

  for (const e of eventos) {
    if ((e.recurso ?? "").trim() !== maquina) continue;
    const dur = num(e.duracao_min);
    if (dur <= 0) continue;
    const ini = Date.parse(e.inicio);
    if (!Number.isFinite(ini)) continue;
    const fim = ini + dur * 60_000;
    const estado = (e.estado ?? "").toUpperCase();
    if (estado === "PARADA") {
      paradas.push({ ini, fim, e });
      continue;
    }
    if (estado !== "PRODUCAO" || dur < MINIMO_PRODUCAO_REAL_MIN) continue;
    const ordem = String(e.ordem ?? "").trim();
    if (!ehOrdemReal(ordem)) continue;
    let op = ops.get(ordem);
    if (!op) {
      op = { ordem, producoes: [], itens: new Map() };
      ops.set(ordem, op);
    }
    op.producoes.push({ ini, fim });
    const item = (e.item ?? "").trim();
    if (item) op.itens.set(item, (op.itens.get(item) ?? 0) + dur);
  }

  paradas.sort((a, b) => a.ini - b.ini);

  function dentro(a: number, b: number): { minutos: number; e: EventoCru }[] {

    let lo = 0;
    let hi = paradas.length;
    while (lo < hi) {
      const meio = (lo + hi) >> 1;
      if (paradas[meio].ini < a - 60_000) lo = meio + 1;
      else hi = meio;
    }
    const saida: { minutos: number; e: EventoCru }[] = [];
    for (let i = lo; i < paradas.length && paradas[i].ini < b; i++) {
      const p = paradas[i];
      const sobra = Math.min(p.fim, b) - Math.max(p.ini, a);
      if (sobra > 0) saida.push({ minutos: sobra / 60_000, e: p.e });
    }
    return saida;
  }

  const itemDe = (op: Op) => {
    let melhor = "";
    let maior = -1;
    for (const [item, min] of op.itens) {
      if (min > maior) {
        maior = min;
        melhor = item;
      }
    }
    return melhor;
  };

  const ordenadas = [...ops.values()]
    .map((op) => {
      op.producoes.sort((a, b) => a.ini - b.ini);
      return { op, ini: op.producoes[0].ini, fim: Math.max(...op.producoes.map((p) => p.fim)) };
    })
    .sort((a, b) => a.ini - b.ini);

  const trocas: TrocaMedida[] = [];
  const foraDaConta = { viradaDeDia: 0, turnoNoMeio: 0, intercaladas: 0 };

  for (let i = 0; i + 1 < ordenadas.length; i++) {
    const a = ordenadas[i];
    const b = ordenadas[i + 1];
    if (b.ini < a.fim) {
      foraDaConta.intercaladas++;
      continue;
    }
    if (diaDoInstante(a.fim) !== diaDoInstante(b.ini)) {
      foraDaConta.viradaDeDia++;
      continue;
    }
    let setupMin = 0;
    let outras = 0;
    let doTurno = false;
    for (const { minutos, e } of dentro(a.fim, b.ini)) {
      if (ehDoTurno(e)) {
        doTurno = true;
        break;
      }
      if (ehParadaDeTroca(e.parada_nome ?? "", e.parada_tipo ?? "")) setupMin += minutos;
      else outras += minutos;
    }
    if (doTurno) {
      foraDaConta.turnoNoMeio++;
      continue;
    }

    let durante = 0;
    const prod = b.op.producoes;
    for (let k = 0; k + 1 < prod.length; k++) {
      if (diaDoInstante(prod[k].fim) !== diaDoInstante(prod[k + 1].ini)) continue;
      for (const { minutos, e } of dentro(prod[k].fim, prod[k + 1].ini)) {
        if (!ehDoTurno(e)) durante += minutos;
      }
    }
    const arred = (v: number) => Math.round(v * 10) / 10;
    trocas.push({
      maquina,
      dia: diaDoInstante(b.ini),
      opAntes: a.op.ordem,
      opDepois: b.op.ordem,
      itemAntes: itemDe(a.op),
      itemDepois: itemDe(b.op),
      setupMin: arred(setupMin),
      outrasNaTrocaMin: arred(outras),
      duranteMin: arred(durante),
    });
  }
  return { trocas, foraDaConta };
}

export type ClasseDoAcabamento = "claro" | "medio" | "escuro";

// Classe do acabamento: trocar de um acabamento claro para um escuro exige menos limpeza
// do que o contrário, e é isso que a matriz de setup mede.
const TOM: Record<string, ClasseDoAcabamento> = {
  BRUTO: "claro", DECAPADO: "claro", NATURAL: "claro", TEMPERADO: "claro",
  ZINCADO: "medio", GALVANIZADO: "medio", NIQUELADO: "medio", CROMADO: "medio", ANODIZADO: "medio",
  FOSFATIZADO: "escuro", OXIDADO: "escuro", PINTADO: "escuro", PRETO: "escuro",
};

const MODIFICADOR: Record<string, ClasseDoAcabamento> = { DARK: "escuro", ESCURO: "escuro", LIGHT: "claro", CLARO: "claro" };

const tokens = (item: string) =>
  item
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .split(/[^A-Z0-9.]+/)
    .filter(Boolean);

export function acabamentoDoItem(item: string): { cor: string; tom: ClasseDoAcabamento } | null {
  const t = tokens(item);
  for (let i = 0; i < t.length; i++) {
    const tom = TOM[t[i]];
    if (!tom) continue;
    const mod = i > 0 ? MODIFICADOR[t[i - 1]] : undefined;
    return { cor: mod ? `${t[i - 1]} ${t[i]}` : t[i], tom: mod ?? tom };
  }
  return null;
}

export interface AtributosDaOp {

  ferramenta: string | null;

  item: string;

  familia: string;
  ehBase: boolean;
}

export const chaveDaFerramenta = (f: string | null | undefined): string | null => {
  const k = String(f ?? "").replace(/\s+/g, " ").trim().toUpperCase();
  return k || null;
};

const ehBasePintada = (item: string) => /BASE\s+PINTADA/i.test(item);

export function atributosDaOp(dados: { ferramenta?: string | null; itemCompleto?: string | null; itemDoMes: string; familia: string }): AtributosDaOp {
  const item = (dados.itemCompleto ?? "").trim() || dados.itemDoMes.trim();
  return { ferramenta: chaveDaFerramenta(dados.ferramenta), item, familia: dados.familia.trim(), ehBase: ehBasePintada(item) };
}

export type TipoDeTroca =
  | "mesmo_acabamento"
  | "acabamento_para_escuro"
  | "acabamento_para_claro"
  | "acabamento_mesma_classe"
  | "familia"
  | "matriz"
  | "matriz_e_familia"
  | "base"
  | "sem_dado";

export const TIPOS_DE_TROCA: { id: TipoDeTroca; nome: string; explica: string }[] = [
  { id: "mesmo_acabamento", nome: "Mesmo acabamento", explica: "mesma ferramenta, mesma família e mesmo acabamento (ou o mesmo item)" },
  { id: "acabamento_para_escuro", nome: "Acabamento mais pesado", explica: "mesma ferramenta e família; o acabamento muda para um mais pesado" },
  { id: "acabamento_mesma_classe", nome: "Acabamento equivalente", explica: "mesma ferramenta e família; outro acabamento equivalente" },
  { id: "acabamento_para_claro", nome: "Acabamento mais leve", explica: "mesma ferramenta e família; o acabamento muda para um mais leve" },
  { id: "familia", nome: "Família", explica: "mesma ferramenta, outra família" },
  { id: "matriz", nome: "Ferramenta", explica: "troca a ferramenta, mesma família" },
  { id: "matriz_e_familia", nome: "Ferramenta e família", explica: "troca a ferramenta e a família" },
  { id: "base", nome: "Peça tratada", explica: "entra ou sai de uma OP de peça com tratamento" },
  { id: "sem_dado", nome: "Sem dado", explica: "uma das duas OPs não tem ferramenta na programação" },
];

const ORDEM_DA_CLASSE: Record<ClasseDoAcabamento, number> = { claro: 0, medio: 1, escuro: 2 };

export function tipoDaTroca(a: AtributosDaOp, b: AtributosDaOp): TipoDeTroca {
  if (!a.ferramenta || !b.ferramenta) return "sem_dado";
  if (a.ehBase !== b.ehBase) return "base";
  const outraFamilia = a.familia !== "" && b.familia !== "" && a.familia !== b.familia;
  if (a.ferramenta !== b.ferramenta) return outraFamilia ? "matriz_e_familia" : "matriz";
  if (outraFamilia) return "familia";
  if (a.item.toUpperCase() === b.item.toUpperCase()) return "mesmo_acabamento";
  const ca = acabamentoDoItem(a.item);
  const cb = acabamentoDoItem(b.item);
  if (ca && cb && ca.cor === cb.cor) return "mesmo_acabamento";
  if (ca && cb && ca.tom !== cb.tom) return ORDEM_DA_CLASSE[cb.tom] > ORDEM_DA_CLASSE[ca.tom] ? "acabamento_para_escuro" : "acabamento_para_claro";
  return "acabamento_mesma_classe";
}

export interface PremissaDoRoteiro {

  setupMin: number;

  paradaMin: number;
}

export function assumidoPeloRoteiro(ferramentaAntes: string | null, ferramentaDepois: string | null, premissa: PremissaDoRoteiro): number {
  const a = chaveDaFerramenta(ferramentaAntes);
  const b = chaveDaFerramenta(ferramentaDepois);
  return a !== null && a === b ? premissa.setupMin : premissa.paradaMin;
}

export interface Estatistica {
  n: number;
  mediana: number | null;

  p75: number | null;

  media: number | null;
}

export function estatisticaDe(valores: readonly number[]): Estatistica {
  const n = valores.length;
  return {
    n,
    mediana: mediana(valores),
    p75: percentil(valores, 75),
    media: n > 0 ? valores.reduce((s, v) => s + v, 0) / n : null,
  };
}

export interface TrocaClassificada extends TrocaMedida {
  tipo: TipoDeTroca;

  assumido: number | null;
}

export interface LinhaDaMatriz {
  tipo: TipoDeTroca;
  nome: string;
  explica: string;

  setup: Estatistica;

  total: Estatistica;

  assumido: number | null;

  desvioMin: number | null;

  desvioRel: number | null;

  fora: boolean;
}

export function matrizDeSetup(trocas: readonly TrocaClassificada[]): LinhaDaMatriz[] {
  return TIPOS_DE_TROCA.map((t) => {
    const doTipo = trocas.filter((x) => x.tipo === t.id);
    const assumidos = doTipo.map((x) => x.assumido).filter((v): v is number => v !== null);
    const total = estatisticaDe(doTipo.map(totalDaTroca));
    const assumido = assumidos.length > 0 ? assumidos.reduce((s, v) => s + v, 0) / assumidos.length : null;
    const desvioMin = total.media !== null && assumido !== null ? total.media - assumido : null;
    const desvioRel = total.media !== null && assumido !== null && assumido > 0 ? total.media / assumido - 1 : null;
    return {
      tipo: t.id,
      nome: t.nome,
      explica: t.explica,
      setup: estatisticaDe(doTipo.map((x) => x.setupMin)),
      total,
      assumido,
      desvioMin,
      desvioRel,
      fora: total.n >= MINIMO_TROCAS_POR_TIPO && desvioRel !== null && Math.abs(desvioRel) > DESVIO_QUE_IMPORTA,
    };
  }).filter((l) => l.total.n > 0);
}

export interface SugestaoDeSetup {

  mesmaFerramenta: Estatistica | null;

  trocaDeFerramenta: Estatistica | null;
}

export function sugestaoParaOsParametros(
  trocas: readonly (TrocaMedida & { ferramentaAntes: string | null; ferramentaDepois: string | null })[]
): SugestaoDeSetup {
  const mesma: number[] = [];
  const troca: number[] = [];
  for (const t of trocas) {
    const a = chaveDaFerramenta(t.ferramentaAntes);
    const b = chaveDaFerramenta(t.ferramentaDepois);
    if (a === null || b === null) continue;
    (a === b ? mesma : troca).push(totalDaTroca(t));
  }
  const ou = (v: number[]) => (v.length >= MINIMO_TROCAS_PARA_SUGERIR ? estatisticaDe(v) : null);
  return { mesmaFerramenta: ou(mesma), trocaDeFerramenta: ou(troca) };
}

export type TrocaDaRota = TrocaMedida & {
  ferramentaAntes: string | null;
  ferramentaDepois: string | null;
  itemCompletoAntes: string | null;
  itemCompletoDepois: string | null;

  assumido: number | null;
};

export type MaquinaDaRota = {
  trocas: TrocaDaRota[];
  foraDaConta: TrocasDaMaquina["foraDaConta"];
  premissa: (PremissaDoRoteiro & { velocidade: number | null }) | null;
  sugestao: SugestaoDeSetup;
};

export function classificarTrocas(
  trocas: readonly TrocaDaRota[],
  mapa: MapaDeFamilias | null,
  de: string,
  ate: string
): (TrocaClassificada & TrocaDaRota)[] {
  return trocas
    .filter((t) => t.dia >= de && t.dia <= ate)
    .map((t) => {
      const a = atributosDaOp({
        ferramenta: t.ferramentaAntes,
        itemCompleto: t.itemCompletoAntes,
        itemDoMes: t.itemAntes,
        familia: familiaDaOp(mapa, t.opAntes, t.itemCompletoAntes || t.itemAntes).familia,
      });
      const b = atributosDaOp({
        ferramenta: t.ferramentaDepois,
        itemCompleto: t.itemCompletoDepois,
        itemDoMes: t.itemDepois,
        familia: familiaDaOp(mapa, t.opDepois, t.itemCompletoDepois || t.itemDepois).familia,
      });
      return { ...t, tipo: tipoDaTroca(a, b) };
    });
}

export type RespostaSetupReal =
  | {
      ok: true;
      janela: { de: string; ate: string };
      programacaoDesde: string | null;
      maquinas: Record<string, MaquinaDaRota>;

      ultimaColeta: { quando: string; ok: boolean; novos: number; mensagem: string | null } | null;
    }
  | { ok: false; mensagem: string; oQueFazer?: string };

export interface OpNaProgramacao {
  item: string;
  ferramenta: string;
}

export function mapaDaProgramacao(
  fotos: readonly { itens: readonly { op?: unknown; item?: unknown; ferramenta?: unknown }[] | null }[]
): Map<string, OpNaProgramacao> {
  const mapa = new Map<string, OpNaProgramacao>();
  for (const f of fotos) {
    for (const it of f.itens ?? []) {
      const op = chaveDaOp(it.op);
      if (!op) continue;
      const ferramenta = String(it.ferramenta ?? "").trim();
      const item = String(it.item ?? "").trim();
      const antes = mapa.get(op);

      mapa.set(op, { item: item || antes?.item || "", ferramenta: ferramenta || antes?.ferramenta || "" });
    }
  }
  return mapa;
}

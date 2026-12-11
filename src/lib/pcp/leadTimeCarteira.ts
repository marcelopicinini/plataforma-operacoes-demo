import { mediana, percentil } from "@/lib/estatistica";
import { basePintada } from "./basePintada";
import { ESTADOS_ENCERRADOS } from "@/lib/dw/ordensAbertas";
import { diasUteisEntre } from "@/lib/datas/diasUteis";

export const JANELA_DIAS = 180;

export const MARGEM_DIAS = 60;

export const CORTE_CENSURA_DIAS = 30;

export const JANELA_MEDIA_MOVEL = 4;
export const MINIMO_DA_MEDIA_MOVEL = 2;

export const DIAS_DE_RECEM_LIBERADA = 7;

export const DIAS_DE_ABERTA_VIVA_SEM_PROGRAMACAO = 60;

export const FOLGA_DA_FOTO_DIAS = 4;

const ENCERRADOS: readonly string[] = ESTADOS_ENCERRADOS;

const DIA_MS = 86_400_000;
const emMs = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

export function diasEntre(de: string, ate: string): number {
  return Math.round((emMs(ate) - emMs(de)) / DIA_MS);
}

export function somarDias(iso: string, n: number): string {
  return new Date(emMs(iso) + n * DIA_MS).toISOString().slice(0, 10);
}

export function semanaDe(iso: string): string {
  const dow = (new Date(emMs(iso)).getUTCDay() + 6) % 7;
  return somarDias(iso, -dow);
}

const ehData = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);

export interface OpDoDw {
  op: string;
  inicio: string;
  estado: string;
  qtdOrdem: number;
  produzida: number;

  fimOperacao: string | null;

  fimRevisao: string | null;

  fimEstoque: string | null;
}

export interface LeadTimeDaOp {
  op: string;
  inicio: string;
  fim: string;

  dias: number;

  diasUteis: number;

  pecas: number;
  fonteDoFim: "operacao" | "estoque" | "revisao";
}

export interface ExclusoesDaMedida {

  abertas: number;

  semProducao: number;

  semFinalizacao: number;

  fimInvalido: number;
}

export interface PontoCarteira {
  dia: string;
  ops: number;
  pecas: number;
}

export interface OpComCarteira extends LeadTimeDaOp {

  carteira: number | null;
  opsNaCarteira: number | null;
}

export function finalizacaoDa(o: Pick<OpDoDw, "fimOperacao" | "fimEstoque">): { fim: string; fonte: "operacao" | "estoque" } | null {
  if (ehData(o.fimOperacao)) return { fim: o.fimOperacao.slice(0, 10), fonte: "operacao" };
  if (ehData(o.fimEstoque)) return { fim: o.fimEstoque.slice(0, 10), fonte: "estoque" };
  return null;
}

const encerrada = (estado: string) => ENCERRADOS.includes(String(estado ?? "").trim());

export function medirLeadTimes(linhas: readonly OpDoDw[], hoje: string): { medidas: LeadTimeDaOp[]; exclusoes: ExclusoesDaMedida } {
  const exclusoes: ExclusoesDaMedida = { abertas: 0, semProducao: 0, semFinalizacao: 0, fimInvalido: 0 };
  const medidas: LeadTimeDaOp[] = [];
  for (const o of linhas) {
    if (!ehData(o.inicio)) continue;
    if (!encerrada(o.estado)) {
      exclusoes.abertas++;
      continue;
    }
    if (!(Number(o.produzida) > 0)) {
      exclusoes.semProducao++;
      continue;
    }
    const f = finalizacaoDa(o);
    if (!f) {
      exclusoes.semFinalizacao++;
      continue;
    }
    const inicio = o.inicio.slice(0, 10);
    const dias = diasEntre(inicio, f.fim);
    const diasUteis = diasUteisEntre(inicio, f.fim);
    if (dias < 0 || f.fim > hoje || diasUteis === null) {
      exclusoes.fimInvalido++;
      continue;
    }
    medidas.push({ op: o.op, inicio, fim: f.fim, dias, diasUteis, pecas: Number(o.qtdOrdem) || 0, fonteDoFim: f.fonte });
  }
  return { medidas, exclusoes };
}

export interface IntervaloNaCarteira {
  op: string;
  de: string;
  ate: string | null;
  pecas: number;
}

export interface RegraDaCarteira {
  hoje: string;

  programadasHoje: ReadonlySet<string> | null;
}

export function intervalosNaCarteira(
  linhas: readonly OpDoDw[],
  regra: RegraDaCarteira
): { intervalos: IntervaloNaCarteira[]; medidas: LeadTimeDaOp[]; exclusoes: ExclusoesDaMedida; abertasNaCarteira: number; zumbis: number } {
  const { medidas, exclusoes } = medirLeadTimes(linhas, regra.hoje);
  const intervalos: IntervaloNaCarteira[] = medidas.map((m) => ({ op: m.op, de: m.inicio, ate: m.fim, pecas: m.pecas }));
  let abertasNaCarteira = 0;
  let zumbis = 0;
  for (const o of linhas) {
    if (!ehData(o.inicio) || encerrada(o.estado)) continue;
    const inicio = o.inicio.slice(0, 10);
    const idade = diasEntre(inicio, regra.hoje);
    const chave = String(o.op ?? "").replace(/\D/g, "");
    const viva = regra.programadasHoje
      ? regra.programadasHoje.has(chave) || idade <= DIAS_DE_RECEM_LIBERADA
      : idade <= DIAS_DE_ABERTA_VIVA_SEM_PROGRAMACAO;
    if (!viva) {
      zumbis++;
      continue;
    }
    abertasNaCarteira++;
    intervalos.push({ op: o.op, de: inicio, ate: null, pecas: Number(o.qtdOrdem) || 0 });
  }
  return { intervalos, medidas, exclusoes, abertasNaCarteira, zumbis };
}

export function carteiraEm(dia: string, intervalos: readonly IntervaloNaCarteira[]): PontoCarteira {
  let ops = 0;
  let pecas = 0;
  for (const i of intervalos) {
    if (i.de <= dia && (i.ate === null || dia < i.ate)) {
      ops++;
      pecas += i.pecas;
    }
  }
  return { dia, ops, pecas };
}

export function serieDiaria(intervalos: readonly IntervaloNaCarteira[], de: string, ate: string): PontoCarteira[] {
  const saida: PontoCarteira[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) saida.push(carteiraEm(d, intervalos));
  return saida;
}

export interface FotoDaProgramacao {
  referencia: string;
  itens: readonly { op?: unknown; qtdPrev?: unknown; item?: unknown }[] | null;
}

export function carteiraDasFotos(fotos: readonly FotoDaProgramacao[]): PontoCarteira[] {
  const porDia = new Map<string, Map<string, number>>();
  for (const f of fotos) {
    if (!ehData(f.referencia)) continue;
    const dia = f.referencia.slice(0, 10);
    const m = porDia.get(dia) ?? new Map<string, number>();
    for (const it of f.itens ?? []) {

      if (basePintada(null, String(it.item ?? ""))) continue;
      const k = String(it.op ?? "").replace(/\D/g, "");
      if (!k) continue;
      const q = Number(it.qtdPrev) || 0;
      if (!m.has(k) || q > (m.get(k) ?? 0)) m.set(k, q);
    }
    porDia.set(dia, m);
  }
  return [...porDia.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([dia, m]) => ({ dia, ops: m.size, pecas: [...m.values()].reduce((a, b) => a + b, 0) }));
}

export function carteiraDaFotoEm(dia: string, fotos: readonly PontoCarteira[], folga = FOLGA_DA_FOTO_DIAS): PontoCarteira | null {
  let achada: PontoCarteira | null = null;
  for (const f of fotos) if (f.dia <= dia) achada = f;
  if (!achada || diasEntre(achada.dia, dia) > folga) return null;
  return achada;
}

function postos(v: readonly number[]): number[] {
  const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(v.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}

function pearson(x: readonly number[], y: readonly number[]): number | null {
  const n = x.length;
  if (n < 3 || y.length !== n) return null;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx === 0 || syy === 0 ? null : sxy / Math.sqrt(sxx * syy);
}

export function spearman(x: readonly number[], y: readonly number[]): number | null {
  if (x.length !== y.length) return null;
  return pearson(postos(x), postos(y));
}

export type ForcaDaCorrelacao = "fraca" | "moderada" | "forte";

export const AMOSTRA_MINIMA_DA_CORRELACAO = 30;

export function correlacaoEmPalavras(rho: number | null, n: number): { forca: ForcaDaCorrelacao | null; frase: string } {
  if (rho === null) return { forca: null, frase: "Sem pares suficientes para medir a relação." };
  const a = Math.abs(rho);
  const forca: ForcaDaCorrelacao = a < 0.3 ? "fraca" : a < 0.5 ? "moderada" : "forte";
  const valor = rho.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sentido =
    rho >= 0
      ? forca === "fraca"
        ? "carteira maior tende a vir com lead time um pouco maior, mas o tamanho da carteira explica pouco da variação entre as OPs"
        : forca === "moderada"
          ? "com carteira maior o lead time sobe de forma clara, embora outras coisas também pesem"
          : "o lead time acompanha o tamanho da carteira de perto"
      : "carteira maior veio com lead time MENOR, o contrário do esperado; vale olhar o mix do período";
  const ressalva = n < AMOSTRA_MINIMA_DA_CORRELACAO ? ` Amostra pequena (${n} OPs): leia com cuidado.` : "";
  return { forca, frase: `Relação ${forca} (Spearman ${valor}): ${sentido}.${ressalva}` };
}

export function mediaMovel(valores: readonly (number | null)[], janela = JANELA_MEDIA_MOVEL, minimo = MINIMO_DA_MEDIA_MOVEL): (number | null)[] {
  return valores.map((_, i) => {
    const xs = valores.slice(Math.max(0, i - janela + 1), i + 1).filter((v): v is number => v !== null && Number.isFinite(v));
    return xs.length >= minimo ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  });
}

export function limitesPorQuartil(valores: readonly number[]): number[] {
  if (valores.length < 4) return [];
  const qs = [25, 50, 75].map((p) => Math.round((percentil(valores, p) ?? 0) / 1000) * 1000);
  return [...new Set(qs)].filter((q) => q > 0).sort((a, b) => a - b);
}

export interface FaixaDeCarteira {

  de: number | null;

  ate: number | null;
  n: number;

  mediana: number | null;
  p90: number | null;
  media: number | null;

  medianaUteis: number | null;
  p90Uteis: number | null;
  mediaUteis: number | null;
}

const mediaDe = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function uteisDe(xs: readonly { diasUteis?: number | null }[]): number[] | null {
  const us: number[] = [];
  for (const x of xs) {
    if (typeof x.diasUteis !== "number" || !Number.isFinite(x.diasUteis)) return null;
    us.push(x.diasUteis);
  }
  return us;
}

export function faixasDeCarteira(
  pares: readonly { carteira: number; dias: number; diasUteis?: number | null }[],
  limites: readonly number[]
): FaixaDeCarteira[] {
  const bordas: (number | null)[] = [null, ...limites, null];
  const faixas: FaixaDeCarteira[] = [];
  for (let i = 0; i < bordas.length - 1; i++) {
    const de = bordas[i];
    const ate = bordas[i + 1];
    const dela = pares.filter((p) => (de === null || p.carteira >= de) && (ate === null || p.carteira < ate));
    const ys = dela.map((p) => p.dias);
    const us = uteisDe(dela);
    faixas.push({
      de,
      ate,
      n: ys.length,
      mediana: mediana(ys),
      p90: percentil(ys, 90),
      media: mediaDe(ys),
      medianaUteis: us ? mediana(us) : null,
      p90Uteis: us ? percentil(us, 90) : null,
      mediaUteis: us ? mediaDe(us) : null,
    });
  }
  return faixas;
}

export interface PontoSemana {

  semana: string;
  n: number;
  mediana: number | null;
  p90: number | null;

  mediaMovel: number | null;

  medianaUteis: number | null;
  p90Uteis: number | null;
  mediaMovelUteis: number | null;

  carteira: number | null;

  censurada: boolean;
}

export function carteiraSemanal(serie: readonly PontoCarteira[]): Map<string, number> {
  const soma = new Map<string, { s: number; n: number }>();
  for (const p of serie) {
    const k = semanaDe(p.dia);
    const a = soma.get(k) ?? { s: 0, n: 0 };
    a.s += p.pecas;
    a.n++;
    soma.set(k, a);
  }
  return new Map([...soma.entries()].map(([k, v]) => [k, v.s / v.n]));
}

export function porSemana(
  medidas: readonly LeadTimeDaOp[],
  por: "inicio" | "fim",
  carteiraPorSemana: ReadonlyMap<string, number>,
  hoje: string,
  corteDias = CORTE_CENSURA_DIAS
): PontoSemana[] {
  if (!medidas.length) return [];
  const grupos = new Map<string, LeadTimeDaOp[]>();
  for (const m of medidas) {
    const k = semanaDe(por === "inicio" ? m.inicio : m.fim);
    grupos.set(k, [...(grupos.get(k) ?? []), m]);
  }
  const chaves = [...grupos.keys()].sort();
  const corte = somarDias(hoje, -corteDias);
  const semanaDeHoje = semanaDe(hoje);
  const pontos: Omit<PontoSemana, "mediaMovel" | "mediaMovelUteis">[] = [];
  for (let s = chaves[0]; s <= chaves[chaves.length - 1]; s = somarDias(s, 7)) {
    const dela = grupos.get(s) ?? [];
    const ys = dela.map((m) => m.dias);
    const us = uteisDe(dela);
    const censurada = por === "inicio" ? somarDias(s, 6) > corte : s >= semanaDeHoje;
    pontos.push({
      semana: s,
      n: ys.length,
      mediana: mediana(ys),
      p90: percentil(ys, 90),
      medianaUteis: us ? mediana(us) : null,
      p90Uteis: us ? percentil(us, 90) : null,
      carteira: carteiraPorSemana.get(s) ?? null,
      censurada,
    });
  }
  const mm = mediaMovel(pontos.map((p) => (p.censurada ? null : p.mediana)));
  const mmU = mediaMovel(pontos.map((p) => (p.censurada ? null : p.medianaUteis)));
  return pontos.map((p, i) => ({ ...p, mediaMovel: p.censurada ? null : mm[i], mediaMovelUteis: p.censurada ? null : mmU[i] }));
}

export interface LeiDeLittle {

  carteiraMedia: number | null;

  vazaoPorDia: number | null;

  leadTimePrevisto: number | null;

  leadTimeMedido: number | null;

  vazaoPorDiaUtil: number | null;
  leadTimePrevistoUteis: number | null;
  leadTimeMedidoUteis: number | null;

  n: number;
}

export function leiDeLittle(
  finalizadas: readonly { fim: string; dias: number; diasUteis?: number | null; pecas: number }[],
  serie: readonly PontoCarteira[],
  de: string,
  ate: string
): LeiDeLittle {
  const dias = diasEntre(de, ate) + 1;

  const diasUteisDoPeriodo = diasUteisEntre(somarDias(de, -1), ate) ?? 0;
  const noPeriodo = finalizadas.filter((f) => f.fim >= de && f.fim <= ate);
  const carteiras = serie.filter((p) => p.dia >= de && p.dia <= ate).map((p) => p.pecas);
  const carteiraMedia = carteiras.length ? carteiras.reduce((a, b) => a + b, 0) / carteiras.length : null;
  const pecas = noPeriodo.reduce((a, f) => a + f.pecas, 0);
  const vazaoPorDia = dias > 0 && pecas > 0 ? pecas / dias : null;
  const vazaoPorDiaUtil = diasUteisDoPeriodo > 0 && pecas > 0 ? pecas / diasUteisDoPeriodo : null;
  const us = uteisDe(noPeriodo);
  return {
    carteiraMedia,
    vazaoPorDia,
    leadTimePrevisto: carteiraMedia !== null && vazaoPorDia ? carteiraMedia / vazaoPorDia : null,
    leadTimeMedido: noPeriodo.length ? noPeriodo.reduce((a, f) => a + f.dias, 0) / noPeriodo.length : null,
    vazaoPorDiaUtil,
    leadTimePrevistoUteis: carteiraMedia !== null && vazaoPorDiaUtil ? carteiraMedia / vazaoPorDiaUtil : null,
    leadTimeMedidoUteis: us ? mediaDe(us) : null,
    n: noPeriodo.length,
  };
}

export interface AnaliseLtCarteira {
  hoje: string;

  desde: string;

  corte: string;

  n: number;

  censuradas: number;

  semCarteira: number;
  geral: { mediana: number | null; p90: number | null; media: number | null };

  geralUteis: { mediana: number | null; p90: number | null; media: number | null };
  limites: number[];
  faixas: FaixaDeCarteira[];
  spearman: number | null;
  correlacao: { forca: ForcaDaCorrelacao | null; frase: string };
  porSemanaInicio: PontoSemana[];
  porSemanaFim: PontoSemana[];
  little: LeiDeLittle;
}

export function analisar(
  ops: readonly OpComCarteira[],
  serie: readonly PontoCarteira[],
  desde: string,
  hoje: string,
  corteDias = CORTE_CENSURA_DIAS
): AnaliseLtCarteira {
  const corte = somarDias(hoje, -corteDias);

  const censurada = (o: OpComCarteira) => somarDias(semanaDe(o.inicio), 6) > corte;
  const doPeriodo = ops.filter((o) => o.inicio >= desde && o.inicio <= hoje);
  const censuradas = doPeriodo.filter(censurada).length;
  const foraDaCensura = doPeriodo.filter((o) => !censurada(o));
  const semCarteira = foraDaCensura.filter((o) => o.carteira === null).length;
  const pares = foraDaCensura.filter((o): o is OpComCarteira & { carteira: number } => o.carteira !== null);
  const dias = pares.map((p) => p.dias);
  const uteis = uteisDe(pares);
  const limites = limitesPorQuartil(pares.map((p) => p.carteira));
  const rho = spearman(
    pares.map((p) => p.carteira),
    dias
  );
  const porSemanaCarteira = carteiraSemanal(serie);
  return {
    hoje,
    desde,
    corte,
    n: pares.length,
    censuradas,
    semCarteira,
    geral: { mediana: mediana(dias), p90: percentil(dias, 90), media: mediaDe(dias) },
    geralUteis: uteis
      ? { mediana: mediana(uteis), p90: percentil(uteis, 90), media: mediaDe(uteis) }
      : { mediana: null, p90: null, media: null },
    limites,
    faixas: faixasDeCarteira(pares, limites),
    spearman: rho,
    correlacao: correlacaoEmPalavras(rho, pares.length),
    porSemanaInicio: porSemana(doPeriodo, "inicio", porSemanaCarteira, hoje, corteDias),
    porSemanaFim: porSemana(
      ops.filter((o) => o.fim >= desde && o.fim <= hoje),
      "fim",
      porSemanaCarteira,
      hoje,
      corteDias
    ),
    little: leiDeLittle(ops, serie, desde, hoje),
  };
}

export function comCarteiraNoInicio(medidas: readonly LeadTimeDaOp[], carteiraDoDia: (dia: string) => PontoCarteira | null): OpComCarteira[] {
  return medidas.map((m) => {
    const c = carteiraDoDia(m.inicio);
    return { ...m, carteira: c ? c.pecas : null, opsNaCarteira: c ? c.ops : null };
  });
}

export interface ComparacaoComFotos {
  dias: { dia: string; reconstruida: number; foto: number; opsReconstruida: number; opsFoto: number; diferencaPct: number | null }[];

  medianaDiferencaPct: number | null;

  mediaAbsolutaPct: number | null;

  acompanha: number | null;
}

export function compararComFotos(reconstruida: readonly PontoCarteira[], fotos: readonly PontoCarteira[]): ComparacaoComFotos {
  const porDia = new Map(reconstruida.map((p) => [p.dia, p]));
  const dias = fotos
    .filter((f) => porDia.has(f.dia))
    .map((f) => {
      const r = porDia.get(f.dia) as PontoCarteira;
      return {
        dia: f.dia,
        reconstruida: r.pecas,
        foto: f.pecas,
        opsReconstruida: r.ops,
        opsFoto: f.ops,
        diferencaPct: f.pecas > 0 ? ((r.pecas - f.pecas) / f.pecas) * 100 : null,
      };
    });
  const pcts = dias.map((d) => d.diferencaPct).filter((v): v is number => v !== null);
  return {
    dias,
    medianaDiferencaPct: mediana(pcts),
    mediaAbsolutaPct: pcts.length ? pcts.reduce((a, b) => a + Math.abs(b), 0) / pcts.length : null,
    acompanha: spearman(
      dias.map((d) => d.reconstruida),
      dias.map((d) => d.foto)
    ),
  };
}

export interface AnaliseDoDw {
  analise: AnaliseLtCarteira;

  ops: OpComCarteira[];
  exclusoes: ExclusoesDaMedida;

  abertasNaCarteira: number;

  zumbis: number;

  regraDasAbertas: "programacao" | "idade";

  comparacaoComFotos: ComparacaoComFotos | null;
}

export function analisarDoDw(
  linhas: readonly OpDoDw[],
  hoje: string,
  programadasHoje: ReadonlySet<string> | null,
  fotos: readonly PontoCarteira[],
  janelaDias = JANELA_DIAS
): AnaliseDoDw {
  const desde = somarDias(hoje, -janelaDias);
  const r = intervalosNaCarteira(linhas, { hoje, programadasHoje });
  const serie = serieDiaria(r.intervalos, desde, hoje);
  const porDia = new Map(serie.map((p) => [p.dia, p]));
  const comCarteira = comCarteiraNoInicio(r.medidas, (dia) => porDia.get(dia) ?? null);
  return {
    analise: analisar(comCarteira, serie, desde, hoje),
    ops: comCarteira.filter((o) => o.inicio >= desde),
    exclusoes: r.exclusoes,
    abertasNaCarteira: r.abertasNaCarteira,
    zumbis: r.zumbis,
    regraDasAbertas: programadasHoje ? "programacao" : "idade",
    comparacaoComFotos: fotos.length ? compararComFotos(serie, fotos) : null,
  };
}

export interface AnaliseDasFotos {
  analise: AnaliseLtCarteira;
  ops: OpComCarteira[];
  fotos: { de: string; ate: string; dias: number };
}

export function analisarDasFotos(fotos: readonly PontoCarteira[], medidas: readonly LeadTimeDaOp[], hoje: string): AnaliseDasFotos | null {
  if (!fotos.length) return null;
  const de = fotos[0].dia;
  const comCarteira = comCarteiraNoInicio(medidas, (dia) => carteiraDaFotoEm(dia, fotos));
  return {
    analise: analisar(comCarteira, fotos, de, hoje),
    ops: comCarteira.filter((o) => o.inicio >= de),
    fotos: { de, ate: fotos[fotos.length - 1].dia, dias: fotos.length },
  };
}

export interface RespostaLtCarteira {
  ok: true;
  hoje: string;
  janelaDias: number;

  cache?: unknown;
  dw:
    | ({ ok: true; lidoEm: string; lidasDesde: string; lidas: number } & AnaliseDoDw)
    | { ok: false; mensagem: string; oQueFazer?: string };
  previa:
    | ({ ok: true; lidaEm: string; lista: { chave: string; gravadaEm: string } | null } & AnaliseDasFotos)
    | { ok: false; mensagem: string };
  historico:
    | { existe: true; dias: number; desde: string | null; ultimos: PontoCarteira[] }
    | { existe: false; motivo: string };
}

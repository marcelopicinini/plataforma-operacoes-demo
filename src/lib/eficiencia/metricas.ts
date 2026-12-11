import type { Apontamento, PerdaFamilia } from "./tipos";

export interface Agregado {

  volume: number;

  lotes: number;

  tempoProdMin: number;

  tempoTotalMin: number;

  velReal: number;

  velPadrao: number;

  ocupacao: number;

  paradoPorOp: number;

  loteMedio: number;

  horasPorMilPecas: number;

  aderencia: number | null;
}

const soma = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);

export const VAZIO: Agregado = {
  volume: 0, lotes: 0, tempoProdMin: 0, tempoTotalMin: 0, velReal: 0,
  velPadrao: 0, ocupacao: 0, paradoPorOp: 0, loteMedio: 0,
  horasPorMilPecas: 0, aderencia: null,
};

export function agregar(paraHoras: Apontamento[], paraVelocidade: Apontamento[]): Agregado {
  if (paraHoras.length === 0) return VAZIO;

  const volume = soma(paraHoras, (a) => a.quantidade);
  const tempoProdMin = soma(paraHoras, (a) => a.tempoProdMin);
  const tempoTotalMin = soma(paraHoras, (a) => a.tempoTotalMin);
  const lotes = new Set(paraHoras.map((a) => a.ordem)).size;

  const volVel = soma(paraVelocidade, (a) => a.quantidade);
  const prodVel = soma(paraVelocidade, (a) => a.tempoProdMin);
  const velReal = prodVel > 0 ? volVel / prodVel : 0;

  const comPadrao = paraVelocidade.filter((a) => a.velPadrao > 0);
  const volPadrao = soma(comPadrao, (a) => a.quantidade);
  const velPadrao = volPadrao > 0 ? soma(comPadrao, (a) => a.quantidade * a.velPadrao) / volPadrao : 0;

  return {
    volume,
    lotes,
    tempoProdMin,
    tempoTotalMin,
    velReal,
    velPadrao,
    ocupacao: tempoTotalMin > 0 ? tempoProdMin / tempoTotalMin : 0,
    paradoPorOp: lotes > 0 ? (tempoTotalMin - tempoProdMin) / lotes : 0,
    loteMedio: lotes > 0 ? volume / lotes : 0,
    horasPorMilPecas: volume > 0 ? tempoTotalMin / 60 / (volume / 1000) : 0,
    aderencia: velPadrao > 0 ? velReal / velPadrao : null,
  };
}

export interface Serie<T> {
  chave: string;
  itens: T[];
}

export function agruparPor<T>(itens: T[], chaveDe: (x: T) => string): Serie<T>[] {
  const mapa = new Map<string, T[]>();
  for (const x of itens) {
    const k = chaveDe(x);
    if (!mapa.has(k)) mapa.set(k, []);
    mapa.get(k)!.push(x);
  }
  return [...mapa.entries()].map(([chave, lista]) => ({ chave, itens: lista }));
}

export interface PontoSerie extends Agregado {

  chave: string;
}

export function serie(
  paraHoras: Apontamento[],
  paraVelocidade: Apontamento[],
  chaveDe: (a: Apontamento) => string
): PontoSerie[] {
  const porChaveVel = new Map<string, Apontamento[]>();
  for (const a of paraVelocidade) {
    const k = chaveDe(a);
    if (!porChaveVel.has(k)) porChaveVel.set(k, []);
    porChaveVel.get(k)!.push(a);
  }
  return agruparPor(paraHoras, chaveDe)
    .map(({ chave, itens }) => ({ chave, ...agregar(itens, porChaveVel.get(chave) ?? []) }))
    .sort((a, b) => a.chave.localeCompare(b.chave));
}

export type Direcao = "melhorou" | "piorou" | "estavel" | "sem_base";

export interface Tendencia {
  direcao: Direcao;

  variacao: number;

  variacaoRelativa: number | null;
  recente: number;
  base: number;
}

export function tendencia(
  valores: number[],
  { maiorEhMelhor = true, janela = 2, toleranciaRelativa = TOLERANCIA_NA_BASE } = {}
): Tendencia {
  const validos = valores.filter((v) => Number.isFinite(v) && v > 0);
  if (validos.length < janela * 2) {
    const ultimo = validos[validos.length - 1] ?? 0;
    return { direcao: "sem_base", variacao: 0, variacaoRelativa: null, recente: ultimo, base: ultimo };
  }

  const media = (l: number[]) => l.reduce((s, v) => s + v, 0) / l.length;
  const base = media(validos.slice(0, janela));
  const recente = media(validos.slice(-janela));
  const variacao = recente - base;
  const variacaoRelativa = base > 0 ? variacao / base : null;

  if (variacaoRelativa === null || Math.abs(variacaoRelativa) < toleranciaRelativa) {
    return { direcao: "estavel", variacao, variacaoRelativa, recente, base };
  }
  const subiu = variacao > 0;
  return {
    direcao: subiu === maiorEhMelhor ? "melhorou" : "piorou",
    variacao,
    variacaoRelativa,
    recente,
    base,
  };
}

export interface OpConsolidada {
  ordem: string;
  linha: string;
  competencia: string;
  pecas: number;
  prodMin: number;
  paradaMin: number;
}

export function consolidarPorOp(apontamentos: Apontamento[]): OpConsolidada[] {
  const mapa = new Map<string, OpConsolidada>();
  for (const a of apontamentos) {
    const atual = mapa.get(a.ordem) ?? {
      ordem: a.ordem, linha: a.linha, competencia: a.competencia,
      pecas: 0, prodMin: 0, paradaMin: 0,
    };
    atual.pecas += a.quantidade;
    atual.prodMin += a.tempoProdMin;
    atual.paradaMin += a.tempoTotalMin - a.tempoProdMin;

    if (a.competencia < atual.competencia) atual.competencia = a.competencia;
    mapa.set(a.ordem, atual);
  }
  return [...mapa.values()];
}

export interface OpProblematica extends OpConsolidada {

  fracaoParada: number;

  acimaDaFaixa: number;
  familia: string;
}

export function opsQueMaisPararam(
  apontamentos: Apontamento[],
  { limite = 25 } = {}
): OpProblematica[] {
  const ops = consolidarPorOp(apontamentos).filter((o) => o.prodMin > 0 && o.pecas > 0);
  if (ops.length === 0) return [];

  const familiaDaOrdem = new Map<string, string>();
  for (const a of apontamentos) if (!familiaDaOrdem.has(a.ordem)) familiaDaOrdem.set(a.ordem, a.familia);

  const faixaDe = (pecas: number) =>
    FAIXAS_DE_LOTE.find((f) => pecas > f.de && pecas <= f.ate)?.rotulo ?? "";

  const referenciaDaFaixa = new Map<string, number>();
  for (const f of FAIXAS_DE_LOTE) {
    const paradas = ops
      .filter((o) => o.pecas > f.de && o.pecas <= f.ate)
      .map((o) => o.paradaMin)
      .sort((a, b) => a - b);
    if (paradas.length > 0) {
      const meio = Math.floor(paradas.length / 2);
      referenciaDaFaixa.set(
        f.rotulo,
        paradas.length % 2 === 0 ? (paradas[meio - 1] + paradas[meio]) / 2 : paradas[meio]
      );
    }
  }

  return ops
    .map((o) => {
      const referencia = referenciaDaFaixa.get(faixaDe(o.pecas)) ?? 0;
      return {
        ...o,
        familia: familiaDaOrdem.get(o.ordem) ?? "",
        fracaoParada: o.paradaMin / (o.paradaMin + o.prodMin),
        acimaDaFaixa: o.paradaMin - referencia,
      };
    })
    .filter((o) => o.acimaDaFaixa > 0)
    .sort((a, b) => b.acimaDaFaixa - a.acimaDaFaixa)
    .slice(0, limite);
}

export interface FaixaDeLote {
  rotulo: string;
  de: number;
  ate: number;
  ops: number;
  pecas: number;

  paradaPorOp: number;

  prodPorOp: number;

  fracaoParada: number;
}

export const TOLERANCIA_NA_BASE = 0.015;

export const FAIXAS_DE_LOTE = [
  { rotulo: "até 100 pç", de: 0, ate: 100 },
  { rotulo: "100 a 200 pç", de: 100, ate: 200 },
  { rotulo: "200 a 400 pç", de: 200, ate: 400 },
  { rotulo: "400 a 700 pç", de: 400, ate: 700 },
  { rotulo: "acima de 700 pç", de: 700, ate: Infinity },
];

export function paradaPorFaixaDeLote(
  apontamentos: Apontamento[],
  { minimoOps = 15 } = {}
): FaixaDeLote[] {
  const ops = consolidarPorOp(apontamentos).filter((o) => o.prodMin > 0 && o.pecas > 0);

  return FAIXAS_DE_LOTE.map((f) => {
    const grupo = ops.filter((o) => o.pecas > f.de && o.pecas <= f.ate);
    const parada = grupo.reduce((s, o) => s + o.paradaMin, 0) / Math.max(1, grupo.length);
    const prod = grupo.reduce((s, o) => s + o.prodMin, 0) / Math.max(1, grupo.length);
    return {
      rotulo: f.rotulo,
      de: f.de,
      ate: f.ate,
      ops: grupo.length,
      pecas: grupo.reduce((s, o) => s + o.pecas, 0),
      paradaPorOp: parada,
      prodPorOp: prod,
      fracaoParada: parada + prod > 0 ? parada / (parada + prod) : 0,
    };
  }).filter((f) => f.ops >= minimoOps);
}

export interface PerdaPorFaixa {
  rotulo: string;
  familias: number;
  volume: number;

  percPerda: number;
}

export function perdaPorFaixaDeLote(perdas: PerdaFamilia[]): PerdaPorFaixa[] {
  return FAIXAS_DE_LOTE.map((f) => {
    const grupo = perdas.filter((p) => p.loteMedio > f.de && p.loteMedio <= f.ate);
    const perda = grupo.reduce((s, p) => s + p.perda, 0);
    const volume = grupo.reduce((s, p) => s + p.realGeral, 0);
    return {
      rotulo: f.rotulo,
      familias: grupo.length,
      volume,
      percPerda: volume > 0 ? perda / volume : 0,
    };
  }).filter((f) => f.familias > 0);
}

export interface CustoDaFragmentacao {

  opsPequenas: number;

  fracaoDasOps: number;

  fracaoDosPecas: number;

  horasParadas: number;

  fracaoDaParada: number;
}

export function custoDaFragmentacao(
  apontamentos: Apontamento[],
  { cortePecas = 200 } = {}
): CustoDaFragmentacao {
  const ops = consolidarPorOp(apontamentos).filter((o) => o.prodMin > 0 && o.pecas > 0);
  if (ops.length === 0) {
    return { opsPequenas: 0, fracaoDasOps: 0, fracaoDosPecas: 0, horasParadas: 0, fracaoDaParada: 0 };
  }
  const pequenas = ops.filter((o) => o.pecas <= cortePecas);
  const totalPecas = ops.reduce((s, o) => s + o.pecas, 0);
  const totalParada = ops.reduce((s, o) => s + o.paradaMin, 0);
  const paradaPequenas = pequenas.reduce((s, o) => s + o.paradaMin, 0);

  return {
    opsPequenas: pequenas.length,
    fracaoDasOps: pequenas.length / ops.length,
    fracaoDosPecas: totalPecas > 0 ? pequenas.reduce((s, o) => s + o.pecas, 0) / totalPecas : 0,
    horasParadas: paradaPequenas / 60,
    fracaoDaParada: totalParada > 0 ? paradaPequenas / totalParada : 0,
  };
}

export type IndicadorComparavel = "velReal" | "ocupacao" | "paradoPorOp" | "loteMedio" | "volume";

export interface MesComparado {

  mes: number;
  anterior: number | null;
  atual: number | null;

  variacao: number | null;
}

export interface Comparativo {

  anos: string[];
  meses: MesComparado[];

  totalAnterior: number;
  totalAtual: number;

  variacaoTotal: number | null;
}

export function compararAnos(
  paraHoras: Apontamento[],
  paraVelocidade: Apontamento[],
  indicador: IndicadorComparavel
): Comparativo {
  const pontos = serie(paraHoras, paraVelocidade, (a) => a.competencia);
  const presentes = [...new Set(pontos.map((p) => p.chave.slice(0, 4)))].sort();
  if (presentes.length < 2) {
    return { anos: [], meses: [], totalAnterior: 0, totalAtual: 0, variacaoTotal: null };
  }

  const anos = presentes.slice(-2);
  const [anterior, atual] = anos;

  const valorDoPonto = (p: PontoSerie) =>
    indicador === "ocupacao" ? p.ocupacao * 100 : p[indicador];

  const porChave = new Map(pontos.map((p) => [p.chave, valorDoPonto(p)]));

  const meses: MesComparado[] = [];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, "0");
    const a = porChave.get(`${anterior}-${mm}`) ?? null;
    const b = porChave.get(`${atual}-${mm}`) ?? null;
    if (a === null && b === null) continue;
    meses.push({
      mes: m,
      anterior: a,
      atual: b,
      variacao: a !== null && b !== null && a !== 0 ? (b - a) / a : null,
    });
  }

  const consolidar = (ano: string): number => {
    const ps = pontos.filter((p) => p.chave.startsWith(ano));
    if (ps.length === 0) return 0;
    const vol = ps.reduce((s, p) => s + p.volume, 0);
    const prod = ps.reduce((s, p) => s + p.tempoProdMin, 0);
    const total = ps.reduce((s, p) => s + p.tempoTotalMin, 0);
    const lotes = ps.reduce((s, p) => s + p.lotes, 0);
    if (indicador === "velReal") return prod > 0 ? vol / prod : 0;
    if (indicador === "ocupacao") return total > 0 ? (prod / total) * 100 : 0;
    if (indicador === "paradoPorOp") return lotes > 0 ? (total - prod) / lotes : 0;
    if (indicador === "loteMedio") return lotes > 0 ? vol / lotes : 0;
    return vol;
  };

  const totalAnterior = consolidar(anterior);
  const totalAtual = consolidar(atual);

  return {
    anos,
    meses,
    totalAnterior,
    totalAtual,
    variacaoTotal: totalAnterior > 0 ? (totalAtual - totalAnterior) / totalAnterior : null,
  };
}

export interface Consolidacao {

  alvoPecas: number;

  opsHoje: number;

  opsDepois: number;

  opsEvitadas: number;

  horasLiberadas: number;

  paradaPorOpMin: number;

  pecas: number;
}

export function simularConsolidacao(
  apontamentos: Apontamento[],
  { alvoPecas = 400 } = {}
): Consolidacao {
  const porOrdem = new Map<string, { familia: string; competencia: string; pecas: number; parada: number; prod: number }>();
  for (const a of apontamentos) {
    const at = porOrdem.get(a.ordem) ?? {
      familia: a.familia, competencia: a.competencia, pecas: 0, parada: 0, prod: 0,
    };
    at.pecas += a.quantidade;
    at.parada += a.tempoTotalMin - a.tempoProdMin;
    at.prod += a.tempoProdMin;
    porOrdem.set(a.ordem, at);
  }

  const pequenas = [...porOrdem.values()].filter(
    (o) => o.prod > 0 && o.pecas > 0 && o.pecas < alvoPecas
  );

  const pecas = pequenas.reduce((s, o) => s + o.pecas, 0);
  const paradaTotal = pequenas.reduce((s, o) => s + o.parada, 0);
  const paradaPorOpMin = pequenas.length > 0 ? paradaTotal / pequenas.length : 0;

  const grupos = new Map<string, number>();
  for (const o of pequenas) {
    const k = `${o.familia}|${o.competencia}`;
    grupos.set(k, (grupos.get(k) ?? 0) + o.pecas);
  }
  const opsDepois =
    alvoPecas > 0
      ? [...grupos.values()].reduce((s, m) => s + Math.max(1, Math.ceil(m / alvoPecas)), 0)
      : pequenas.length;

  const opsEvitadas = Math.max(0, pequenas.length - opsDepois);

  return {
    alvoPecas,
    opsHoje: pequenas.length,
    opsDepois,
    opsEvitadas,
    horasLiberadas: (opsEvitadas * paradaPorOpMin) / 60,
    paradaPorOpMin,
    pecas,
  };
}

export interface AlertaMaterial {
  familia: string;
  volume: number;
  lotes: number;
  velReal: number;
  velPadrao: number;

  perdaDeRitmo: number | null;

  horasPerdidas: number | null;
  tendencia: Tendencia;
  porMes: PontoSerie[];
}

export function materiaisLentos(
  paraHoras: Apontamento[],
  paraVelocidade: Apontamento[],
  { volumeMinimo = 1000 } = {}
): AlertaMaterial[] {
  const porFamilia = serie(paraHoras, paraVelocidade, (a) => a.familia);

  return porFamilia
    .filter((f) => f.volume >= volumeMinimo)
    .map((f) => {
      const daFamilia = paraHoras.filter((a) => a.familia === f.chave);
      const velDaFamilia = paraVelocidade.filter((a) => a.familia === f.chave);
      const porMes = serie(daFamilia, velDaFamilia, (a) => a.competencia);

      const temPadrao = f.velPadrao > 0 && f.velReal > 0;
      const perdaDeRitmo = temPadrao ? 1 - f.velReal / f.velPadrao : null;

      const horasPerdidas = temPadrao
        ? (f.volume / f.velReal - f.volume / f.velPadrao) / 60
        : null;

      return {
        familia: f.chave,
        volume: f.volume,
        lotes: f.lotes,
        velReal: f.velReal,
        velPadrao: f.velPadrao,
        perdaDeRitmo,
        horasPerdidas,
        tendencia: tendencia(porMes.map((p) => p.velReal), { maiorEhMelhor: true }),
        porMes,
      };
    })
    .sort((a, b) => {

      const ca = a.horasPerdidas ?? -1;
      const cb = b.horasPerdidas ?? -1;
      if (ca !== cb) return cb - ca;
      return b.volume - a.volume;
    });
}

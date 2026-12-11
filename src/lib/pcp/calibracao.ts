import { situacaoDoPrazo, type SituacaoPrazo } from "./prazo";
import { ehRevisaoFinal, fimComRevisaoDe, folgaEmDias, jornadaUtilMin, parseEntrega } from "./roteiro";
import { identidadeDaOp, identidadeDaSeq, identidadeDoCentro } from "./identidade";
import { planoDaFabrica, planoDaMaquina } from "./plano";
import { prazoPeloPlano } from "./prazoDoPlano";
import type { MaquinaProgramacao } from "./parse";
import type { ConfigMaquina } from "./useParametros";
import type { CorteDoDia } from "./estimativa";
import { configDasLinhas, cortesDasLinhas, extrasDasLinhas, paradasDasLinhas } from "./configDoBanco";
import { marcaValeNoDia } from "./marcaDoDia";
import { mediana, percentil } from "@/lib/estatistica";

const DIA_MS = 86_400_000;

export interface FotoDaFila {
  referencia: string;
  maquinas: MaquinaProgramacao[];
}

export type ConfigDe = (centro: string, descricao: string) => ConfigMaquina | null;

export function meiaNoite(referencia: string): Date {
  const [a, m, d] = referencia.split("-").map(Number);
  return new Date(a, m - 1, d);
}

export function diaIsoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const ehDiaUtil = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6;

export function saidaEstimada(referencia: string): Date {
  const d = meiaNoite(referencia);
  do d.setDate(d.getDate() + 1);
  while (!ehDiaUtil(d));
  d.setHours(12, 0, 0, 0);
  return d;
}

export function diasUteisEntre(de: string, ate: string): number {
  const d = meiaNoite(de);
  const fim = meiaNoite(ate).getTime();
  let n = 0;
  for (d.setDate(d.getDate() + 1); d.getTime() <= fim; d.setDate(d.getDate() + 1)) if (ehDiaUtil(d)) n++;
  return n;
}

const chaveDaEtapa = (centro: string, op: string, seq: string | number) =>
  `${identidadeDoCentro(centro)}|${identidadeDaOp(op)}|${identidadeDaSeq(seq)}`;

export interface SaidaDaEtapa {
  centro: string;
  op: string;
  seq: string;
  primeiraPresenca: string;
  ultimaPresenca: string;

  primeiraAusencia: string | null;

  saida: Date | null;
  pecas: number;
}

export function saidasDasFotos(fotos: readonly FotoDaFila[]): Map<string, SaidaDaEtapa> {
  const ordem = [...fotos].sort((a, b) => a.referencia.localeCompare(b.referencia));
  const fora = new Map<string, SaidaDaEtapa>();

  const fotosDoCentro = new Map<string, string[]>();
  for (const f of ordem) {
    for (const m of f.maquinas) {
      const c = identidadeDoCentro(m.centro);
      const l = fotosDoCentro.get(c) ?? [];
      l.push(f.referencia);
      fotosDoCentro.set(c, l);
      for (const it of m.itens) {
        const k = chaveDaEtapa(m.centro, it.op, it.seq);
        const s = fora.get(k);
        if (s) {
          s.ultimaPresenca = f.referencia;
          s.pecas = it.qtdPrev ?? s.pecas;
        } else {
          fora.set(k, {
            centro: c,
            op: identidadeDaOp(it.op),
            seq: identidadeDaSeq(it.seq),
            primeiraPresenca: f.referencia,
            ultimaPresenca: f.referencia,
            primeiraAusencia: null,
            saida: null,
            pecas: it.qtdPrev ?? 0,
          });
        }
      }
    }
  }
  for (const s of fora.values()) {
    const depois = (fotosDoCentro.get(s.centro) ?? []).find((r) => r > s.ultimaPresenca) ?? null;
    s.primeiraAusencia = depois;
    s.saida = depois ? saidaEstimada(s.ultimaPresenca) : null;
  }
  return fora;
}

export interface PrevisaoDaEtapa {
  centro: string;
  seq: string;

  posicao: number;

  fimNaFila: Date;

  fim: Date;

  esperaDias: number;
  pecas: number;
}

export interface PrevisaoDaOp {
  op: string;
  opTexto: string;
  dtTermino: string;
  pecas: number;
  fimProducao: Date | null;
  fimComRevisao: Date | null;
  folgaDias: number | null;
  situacao: SituacaoPrazo;
  etapas: PrevisaoDaEtapa[];
}

export function baseDaFoto(referencia: string): Date {
  const d = saidaEstimada(referencia);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function preverODia(
  foto: FotoDaFila,
  configDe: ConfigDe,
  cortes?: ReadonlyMap<string, ReadonlyMap<string, CorteDoDia>>,
  base: Date = baseDaFoto(foto.referencia)
): PrevisaoDaOp[] {
  const plano = planoDaFabrica(foto.maquinas, configDe, {
    base,
    ...(cortes && cortes.size ? { cortesPorCentro: cortes } : {}),
  });
  const vistas = new Set<string>();
  const fora: PrevisaoDaOp[] = [];
  for (const o of plano.operacoes) {
    if (ehRevisaoFinal(o.centro) || ehRevisaoFinal(o.maquina)) continue;
    const op = identidadeDaOp(o.op);
    if (vistas.has(op)) continue;
    vistas.add(op);
    const p = prazoPeloPlano(plano, o.op, configDe, base);
    if (!p) continue;
    const dtTermino = plano.roteiroDe(o.op)[0]?.dtTermino ?? o.dtTermino;
    fora.push({
      op,
      opTexto: o.op,
      dtTermino,
      pecas: Math.max(0, ...p.etapas.map((e) => e.qtd)),
      fimProducao: p.fimProducao,
      fimComRevisao: p.fimComRevisao,
      folgaDias: p.folgaDias,
      situacao: situacaoDoPrazo(p.folgaDias),
      etapas: p.etapas.map((e) => ({
        centro: identidadeDoCentro(e.centro),
        seq: identidadeDaSeq(e.seq),
        posicao: e.posicao,
        fimNaFila: e.naFila.fim,
        fim: e.fim,
        esperaDias: e.esperaDias,
        pecas: e.qtd,
      })),
    });
  }
  return fora;
}

export type SituacaoReal = SituacaoPrazo | "indefinido";

export interface ComparacaoDaOp {
  referencia: string;
  op: string;
  opTexto: string;
  dtTermino: string;

  jaVencida: boolean;
  previsto: SituacaoPrazo;
  previstoFolga: number | null;
  real: SituacaoReal;

  realFolga: number | null;
  previstoFim: Date | null;
  realFim: Date | null;
}

export interface ComparacaoDaEtapa {
  referencia: string;
  centro: string;
  op: string;
  seq: string;
  posicao: number;
  esperaDias: number;
  previsto: Date;
  real: Date;

  erroDias: number;

  erroNaFilaDias: number;
}

export function compararODia(
  referencia: string,
  previsoes: readonly PrevisaoDaOp[],
  saidas: ReadonlyMap<string, SaidaDaEtapa>,
  ultimaFoto: string,
  base: Date = baseDaFoto(referencia)
): { ops: ComparacaoDaOp[]; etapas: ComparacaoDaEtapa[] } {
  const ops: ComparacaoDaOp[] = [];
  const etapas: ComparacaoDaEtapa[] = [];
  for (const p of previsoes) {
    if (p.etapas.length === 0) continue;
    let fimReal: Date | null = null;
    let naFila = false;
    for (const e of p.etapas) {
      const s = saidas.get(`${e.centro}|${p.op}|${e.seq}`);
      if (!s) continue;
      if (!s.saida) {
        naFila = true;
        continue;
      }
      etapas.push({
        referencia,
        centro: e.centro,
        op: p.op,
        seq: e.seq,
        posicao: e.posicao,
        esperaDias: e.esperaDias,
        previsto: e.fim,
        real: s.saida,
        erroDias: (e.fim.getTime() - s.saida.getTime()) / DIA_MS,
        erroNaFilaDias: (e.fimNaFila.getTime() - s.saida.getTime()) / DIA_MS,
      });
      if (!fimReal || s.saida.getTime() > fimReal.getTime()) fimReal = s.saida;
    }
    const entrega = parseEntrega(p.dtTermino, base);
    let real: SituacaoReal = "indefinido";
    let realFolga: number | null = null;
    if (entrega) {
      if (!naFila && fimReal) {
        realFolga = folgaEmDias(entrega, fimComRevisaoDe(fimReal, p.pecas, base));
        real = situacaoDoPrazo(realFolga);
      } else if (naFila) {

        const maisCedo = saidaEstimada(ultimaFoto);
        const teto = folgaEmDias(entrega, fimComRevisaoDe(maisCedo, p.pecas, base));
        realFolga = teto;
        if (situacaoDoPrazo(teto) === "vai-atrasar") real = "vai-atrasar";
      }
    }
    ops.push({
      referencia,
      op: p.op,
      opTexto: p.opTexto,
      dtTermino: p.dtTermino,
      jaVencida: !!entrega && entrega.getTime() < base.getTime(),
      previsto: p.situacao,
      previstoFolga: p.folgaDias,
      real: entrega ? real : "sem-data",
      realFolga,
      previstoFim: p.fimComRevisao,
      realFim: naFila ? null : fimReal,
    });
  }
  return { ops, etapas };
}

export interface Placar {

  alarmes: number;

  confirmados: number;

  falsos: number;

  indefinidos: number;

  precisao: number | null;

  atrasosReais: number;

  avisados: number;

  cobertura: number | null;
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export function placar(ops: readonly ComparacaoDaOp[]): Placar {
  let alarmes = 0;
  let confirmados = 0;
  let falsos = 0;
  let indefinidos = 0;
  let atrasosReais = 0;
  let avisados = 0;
  for (const o of ops) {
    if (o.previsto === "sem-data" || o.real === "sem-data") continue;
    const alarme = o.previsto === "vai-atrasar";
    if (alarme) {
      alarmes++;
      if (o.real === "indefinido") indefinidos++;
      else if (o.real === "vai-atrasar") confirmados++;
      else falsos++;
    }
    if (o.real === "vai-atrasar") {
      atrasosReais++;
      if (alarme) avisados++;
    }
  }
  return {
    alarmes,
    confirmados,
    falsos,
    indefinidos,
    precisao: pct(confirmados, confirmados + falsos),
    atrasosReais,
    avisados,
    cobertura: pct(avisados, atrasosReais),
  };
}

export interface Distribuicao {
  n: number;
  mediana: number | null;
  q1: number | null;
  q3: number | null;
}

const umaCasa = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

export function distribuicao(valores: readonly number[]): Distribuicao {
  return {
    n: valores.length,
    mediana: umaCasa(mediana(valores)),
    q1: umaCasa(percentil(valores, 25)),
    q3: umaCasa(percentil(valores, 75)),
  };
}

export function viesPorMaquina(etapas: readonly ComparacaoDaEtapa[]): Map<string, Distribuicao> {
  const por = new Map<string, number[]>();
  for (const e of etapas) {
    const l = por.get(e.centro) ?? [];
    l.push(e.erroDias);
    por.set(e.centro, l);
  }
  return new Map([...por].map(([c, l]) => [c, distribuicao(l)]));
}

export interface OpcoesDoBacktest {
  configDe: ConfigDe;

  cortesEm?: (referencia: string) => ReadonlyMap<string, ReadonlyMap<string, CorteDoDia>> | undefined;

  filtrarFoto?: (foto: FotoDaFila) => FotoDaFila;

  dias?: readonly string[];

  baseDe?: (referencia: string) => Date;
}

export interface ResultadoDoBacktest {
  dias: string[];
  ops: ComparacaoDaOp[];
  etapas: ComparacaoDaEtapa[];

  geral: Placar;

  aFrente: Placar;

  vencidas: Placar;
  vies: Map<string, Distribuicao>;
}

export function backtest(fotos: readonly FotoDaFila[], opcoes: OpcoesDoBacktest): ResultadoDoBacktest {
  const ordem = [...fotos].sort((a, b) => a.referencia.localeCompare(b.referencia));
  const ultima = ordem[ordem.length - 1]?.referencia ?? "";
  const saidas = saidasDasFotos(ordem);
  const alvo = new Set(opcoes.dias ?? ordem.slice(0, -1).map((f) => f.referencia));
  const ops: ComparacaoDaOp[] = [];
  const etapas: ComparacaoDaEtapa[] = [];
  const dias: string[] = [];
  for (const f of ordem) {
    if (!alvo.has(f.referencia) || f.referencia === ultima) continue;
    dias.push(f.referencia);
    const foto = opcoes.filtrarFoto ? opcoes.filtrarFoto(f) : f;
    const base = opcoes.baseDe ? opcoes.baseDe(f.referencia) : baseDaFoto(f.referencia);
    const prev = preverODia(foto, opcoes.configDe, opcoes.cortesEm?.(f.referencia), base);
    const c = compararODia(f.referencia, prev, saidas, ultima, base);
    ops.push(...c.ops);
    etapas.push(...c.etapas);
  }
  return {
    dias,
    ops,
    etapas,
    geral: placar(ops),
    aFrente: placar(ops.filter((o) => !o.jaVencida)),
    vencidas: placar(ops.filter((o) => o.jaVencida)),
    vies: viesPorMaquina(etapas),
  };
}

export interface VazaoDaMaquina {
  centro: string;
  descricao: string;

  diasUteis: number;

  pecasQueSairam: number;
  realPorDia: number;

  planoPorDia: number | null;

  razao: number | null;

  etapasPorDiaReal: number;
  etapasPorDiaPlano: number | null;

  pecasPorLinha: number;
  ajustePorLinhaMin: number;

  pesoDoAjuste: number;

  esperandoOutraMaquina: number;

  saidasNaOrdem: number | null;
}

export function contarSaidasNaOrdem(
  anterior: ReadonlyMap<string, { pos: number }>,
  atual: ReadonlySet<string>
): { saidas: string[]; naOrdem: number } {
  const saidas = [...anterior].filter(([k]) => !atual.has(k));
  const naOrdem = saidas.filter(([, v]) => v.pos <= saidas.length + 2).length;
  return { saidas: saidas.map(([k]) => k), naOrdem };
}

export function vazaoDoPlano(
  maquina: MaquinaProgramacao,
  config: ConfigMaquina,
  base: Date
): { porDia: number; pecas: number; minutos: number; ajusteMin: number; linhas: number } | null {
  const ests = planoDaMaquina(maquina, config, { base });
  let pecas = 0;
  let minutos = 0;
  let ajusteMin = 0;
  let linhas = 0;
  maquina.itens.forEach((it, i) => {
    const e = ests[i];
    if (!e) return;
    pecas += it.qtdPrev ?? 0;
    minutos += e.duracaoMin;
    ajusteMin += e.ajusteMin;
    linhas++;
  });
  if (minutos <= 0 || pecas <= 0) return null;
  return { porDia: (pecas / minutos) * jornadaUtilMin(config), pecas, minutos, ajusteMin, linhas };
}

export function vazaoPorMaquina(fotos: readonly FotoDaFila[], configDe: ConfigDe): VazaoDaMaquina[] {
  const ordem = [...fotos].sort((a, b) => a.referencia.localeCompare(b.referencia));
  type Acc = {
    descricao: string;
    dias: number;
    pecas: number;
    etapas: number;
    planos: number[];
    linhasPlano: number[];
    pecasFila: number;
    ajusteFila: number;
    linhasFila: number;
    minutosFila: number;
    esperando: number[];
    naOrdem: number;
    saidasContadas: number;
    ultima: { ref: string; chaves: Map<string, { q: number; pos: number }> } | null;
  };
  const acc = new Map<string, Acc>();
  for (const f of ordem) {

    const seqsDaOp = new Map<string, number[]>();
    for (const m of f.maquinas) {
      if (ehRevisaoFinal(m.centro) || ehRevisaoFinal(m.descricao)) continue;
      for (const it of m.itens) {
        const k = identidadeDaOp(it.op);
        const l = seqsDaOp.get(k) ?? [];
        l.push(Number(identidadeDaSeq(it.seq)));
        seqsDaOp.set(k, l);
      }
    }
    for (const m of f.maquinas) {
      if (ehRevisaoFinal(m.centro) || ehRevisaoFinal(m.descricao)) continue;
      const c = identidadeDoCentro(m.centro);
      const a: Acc = acc.get(c) ?? {
        descricao: m.descricao, dias: 0, pecas: 0, etapas: 0, planos: [], linhasPlano: [],
        pecasFila: 0, ajusteFila: 0, linhasFila: 0, minutosFila: 0, esperando: [], naOrdem: 0, saidasContadas: 0, ultima: null,
      };
      const chaves = new Map(m.itens.map((it, i) => [chaveDaEtapa(m.centro, it.op, it.seq), { q: it.qtdPrev ?? 0, pos: i + 1 }]));
      if (a.ultima) {
        const dias = diasUteisEntre(a.ultima.ref, f.referencia);
        if (dias > 0) {
          a.dias += dias;
          const { saidas, naOrdem } = contarSaidasNaOrdem(a.ultima.chaves, new Set(chaves.keys()));
          for (const k of saidas) a.pecas += a.ultima.chaves.get(k)?.q ?? 0;
          a.etapas += saidas.length;
          a.naOrdem += naOrdem;
          a.saidasContadas += saidas.length;
        }
      }
      a.ultima = { ref: f.referencia, chaves };
      if (m.itens.length) {
        const esperam = m.itens.filter((it) => {
          const s = Number(identidadeDaSeq(it.seq));
          return (seqsDaOp.get(identidadeDaOp(it.op)) ?? []).some((x) => x < s);
        }).length;
        a.esperando.push(esperam / m.itens.length);
      }
      const cfg = configDe(m.centro, m.descricao);
      if (cfg) {
        const v = vazaoDoPlano(m, cfg, meiaNoite(f.referencia));
        if (v) {
          a.planos.push(v.porDia);
          a.linhasPlano.push((v.linhas / v.minutos) * jornadaUtilMin(cfg));
          a.pecasFila += v.pecas;
          a.ajusteFila += v.ajusteMin;
          a.linhasFila += v.linhas;
          a.minutosFila += v.minutos;
        }
      }
      acc.set(c, a);
    }
  }
  const media = (l: number[]) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
  return [...acc].map(([centro, a]) => {
    const realPorDia = a.dias > 0 ? a.pecas / a.dias : 0;
    const planoPorDia = media(a.planos);
    const linhasPlano = media(a.linhasPlano);
    return {
      centro,
      descricao: a.descricao,
      diasUteis: a.dias,
      pecasQueSairam: Math.round(a.pecas),
      realPorDia: Math.round(realPorDia),
      planoPorDia: planoPorDia === null ? null : Math.round(planoPorDia),
      razao: planoPorDia ? Math.round((realPorDia / planoPorDia) * 100) / 100 : null,
      etapasPorDiaReal: a.dias > 0 ? Math.round((a.etapas / a.dias) * 10) / 10 : 0,
      etapasPorDiaPlano: linhasPlano === null ? null : Math.round(linhasPlano * 10) / 10,
      pecasPorLinha: a.linhasFila ? a.pecasFila / a.linhasFila : 0,
      ajustePorLinhaMin: a.linhasFila ? a.ajusteFila / a.linhasFila : 0,
      pesoDoAjuste: a.minutosFila ? Math.round((a.ajusteFila / a.minutosFila) * 100) / 100 : 0,
      esperandoOutraMaquina: Math.round((media(a.esperando) ?? 0) * 100) / 100,
      saidasNaOrdem: a.saidasContadas ? Math.round((a.naOrdem / a.saidasContadas) * 100) / 100 : null,
    };
  });
}

export type MudancaDeParametro = Partial<Pick<ConfigMaquina, "vel" | "setupMin" | "paradaMin">>;

export interface Candidata {
  campo: "vel" | "fator-de-ajuste";
  mudanca: MudancaDeParametro;
  porque: string;
}

export interface Tentativa {
  centro: string;
  campo: Candidata["campo"];
  mudanca: MudancaDeParametro;
  viesDepois: number | null;
  precisaoDepois: number | null;
  coberturaDepois: number | null;

  recusada: string | null;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export function candidatasDaMaquina(v: VazaoDaMaquina, cfg: ConfigMaquina, vies: number): Candidata[] {
  const lento = vies > 0;
  const contexto =
    `saíram da fila ${v.etapasPorDiaReal.toLocaleString("pt-BR")} linhas por dia útil e o plano cabe ` +
    `${(v.etapasPorDiaPlano ?? 0).toLocaleString("pt-BR")}; ${Math.round(v.pesoDoAjuste * 100)}% do tempo do plano é setup e troca`;
  const fatoresVel = lento ? [1.15, 1.3, 1.5] : [0.85, 0.7, 0.5];
  const fatoresAjuste = lento ? [0.85, 0.7, 0.5] : [1.25, 1.5, 2, 3];
  const fora: Candidata[] = [];
  for (const f of fatoresVel) {
    fora.push({ campo: "vel", mudanca: { vel: r1(cfg.vel * f) }, porque: contexto });
  }
  if (cfg.setupMin > 0 || cfg.paradaMin > 0) {
    for (const f of fatoresAjuste) {
      fora.push({
        campo: "fator-de-ajuste",
        mudanca: { setupMin: r1(cfg.setupMin * f), paradaMin: r1(cfg.paradaMin * f) },
        porque: contexto,
      });
    }
  }
  return fora;
}

export function comMudancas(configDe: ConfigDe, mudancas: ReadonlyMap<string, MudancaDeParametro>): ConfigDe {
  if (mudancas.size === 0) return configDe;
  return (centro, descricao) => {
    const c = configDe(centro, descricao);
    if (!c) return c;
    const m = mudancas.get(identidadeDoCentro(centro));
    return m ? { ...c, ...m } : c;
  };
}

export function puxadasNaFila(fotos: readonly FotoDaFila[], fotosAFrente = 3): Set<string> {
  const ordem = [...fotos].sort((a, b) => a.referencia.localeCompare(b.referencia));

  const filas = new Map<string, { ref: string; chaves: string[] }[]>();
  for (const f of ordem) {
    for (const m of f.maquinas) {
      if (ehRevisaoFinal(m.centro) || ehRevisaoFinal(m.descricao)) continue;
      const c = identidadeDoCentro(m.centro);
      const l = filas.get(c) ?? [];
      l.push({ ref: f.referencia, chaves: m.itens.map((it) => `${identidadeDaOp(it.op)}|${identidadeDaSeq(it.seq)}`) });
      filas.set(c, l);
    }
  }
  const fora = new Set<string>();
  for (const l of filas.values()) {
    for (let i = 0; i < l.length; i++) {
      const hoje = l[i];
      for (let j = i + 1; j <= Math.min(l.length - 1, i + fotosAFrente); j++) {
        const depois = new Map(l[j].chaves.map((k, p) => [k, p]));
        let sairamAFrente = 0;
        hoje.chaves.forEach((k, p) => {
          if (!depois.has(k)) {
            sairamAFrente++;
            return;
          }
          const natural = p - sairamAFrente;
          if ((depois.get(k) as number) <= natural - 3) fora.add(`${hoje.ref}|${k.split("|")[0]}`);
        });
      }
    }
  }
  return fora;
}

export type LinhaDeMarca = Record<string, unknown> & { centro: unknown; criado_em?: unknown };

export interface EntradaDaCalibracao {
  fotos: FotoDaFila[];

  parametros: Record<string, unknown>[];

  paradas: Record<string, unknown>[];

  marcas: LinhaDeMarca[];

  produzidas?: Record<string, unknown>[];

  geradoEm?: ReadonlyMap<string, string>;

  semanas?: number;
}

export interface ResultadoDaMaquina {
  centro: string;
  descricao: string;

  vies: Distribuicao;

  viesComCorrecao: Distribuicao | null;

  viesAntes: Distribuicao;
  vazao: VazaoDaMaquina | null;
  parametros: { vel: number; setupMin: number; paradaMin: number; jornadaUtilMin: number } | null;
}

export interface Causa {
  id: "marcas" | "produzidas" | "parametros" | "fila-fora-de-ordem" | "espera-de-material";
  titulo: string;
  explicacao: string;

  falsosEvitados: number | null;

  avisosPerdidos: number | null;
  precisaoDepois: number | null;
  coberturaDepois: number | null;
}

export interface Correcao {
  centro: string;
  descricao: string;
  campo: "vel" | "fator-de-ajuste";

  mudanca: MudancaDeParametro;
  de: MudancaDeParametro;
  porque: string;
  viesAntes: number | null;
  viesDepois: number | null;
  precisaoAntes: number | null;
  precisaoDepois: number | null;
  coberturaAntes: number | null;
  coberturaDepois: number | null;
  falsosAntes: number;
  falsosDepois: number;
}

export interface Calibracao {
  periodo: { de: string; ate: string; dias: number };
  janela: { de: string; semanas: number };

  antes: Placar;

  agora: Placar;

  comCorrecoes: Placar;

  vencidas: number;

  porDia: { ops: number; alarmes: number; alarmesAntes: number; atrasosReais: number };

  erroDaFolga: Distribuicao;

  porTamanho: { faixa: string; alarmes: number; confirmados: number }[];
  maquinas: ResultadoDaMaquina[];
  causas: Causa[];
  correcoes: Correcao[];

  tentativas: Tentativa[];

  produzidasNaFila: number;

  puxadas: { falsos: number | null; confirmados: number | null; noPrazo: number | null };
  marcas: { total: number; deOutroDia: number; maisDe7Dias: number };
}

function naJanela(r: ResultadoDoBacktest, de: string): ComparacaoDaOp[] {
  return r.ops.filter((o) => o.referencia >= de);
}

const aFrenteDe = (ops: readonly ComparacaoDaOp[]) => placar(ops.filter((o) => !o.jaVencida));

function semanasAntes(ate: string, semanas: number): string {
  const d = meiaNoite(ate);
  d.setDate(d.getDate() - semanas * 7);
  return diaIsoLocal(d);
}

export function calibrar(entrada: EntradaDaCalibracao): Calibracao {
  const fotos = [...entrada.fotos].sort((a, b) => a.referencia.localeCompare(b.referencia));
  const ultima = fotos[fotos.length - 1]?.referencia ?? "";
  const semanas = entrada.semanas ?? 8;
  const de = semanasAntes(ultima, semanas);
  const configDe = configDasLinhas(entrada.parametros, extrasDasLinhas(entrada.parametros), paradasDasLinhas(entrada.paradas));

  const marcasAte = (comData: boolean) => (ref: string) => {
    const fim = baseDaFoto(ref).getTime() + DIA_MS;
    const linhas = entrada.marcas
      .filter((m) => {
        const t = Date.parse(String(m.criado_em ?? ""));
        return Number.isFinite(t) && t < fim;
      })
      .map((m) => ({ ...m, atualizado_em: null, criado_em: comData ? m.criado_em : null }));
    return cortesDasLinhas(linhas);
  };
  const cortesAntes = marcasAte(false);
  const cortesAgora = marcasAte(true);

  const antes = backtest(fotos, { configDe, cortesEm: cortesAntes });
  const agora = backtest(fotos, { configDe, cortesEm: cortesAgora });

  const produzidas = (entrada.produzidas ?? []).map((p) => ({
    k: chaveDaEtapa(String(p.centro), String(p.op), p.seq as string | number),
    em: Date.parse(String(p.marcado_em ?? "")),
  }));
  let produzidasNaFila = 0;
  const semProduzidas = (f: FotoDaFila): FotoDaFila => ({
    referencia: f.referencia,
    maquinas: f.maquinas.map((m) => {
      const g = Date.parse(entrada.geradoEm?.get(`${f.referencia}|${m.centro}`) ?? `${f.referencia}T19:00:00Z`);
      const itens = m.itens.filter((it) => {
        const k = chaveDaEtapa(m.centro, it.op, it.seq);
        const riscada = produzidas.some((p) => p.k === k && p.em < g);
        if (riscada && f.referencia >= de) produzidasNaFila++;
        return !riscada;
      });
      return { ...m, itens };
    }),
  });
  const semRiscadas = produzidas.length ? backtest(fotos, { configDe, cortesEm: cortesAgora, filtrarFoto: semProduzidas }) : agora;

  const fotosDaJanela = fotos.filter((f) => f.referencia >= de);
  const vazoes = vazaoPorMaquina(fotosDaJanela.length >= 2 ? fotosDaJanela : fotos, configDe);
  const placarDe = (r: ResultadoDoBacktest) => aFrenteDe(naJanela(r, de));
  const viesNaJanela = (r: ResultadoDoBacktest) => viesPorMaquina(r.etapas.filter((e) => e.referencia >= de));
  const pAgora = placarDe(agora);
  const vAgora = viesNaJanela(agora);

  const diasDaJanela = [...new Set(agora.etapas.filter((e) => e.referencia >= de).map((e) => e.referencia))].sort();
  const meio = diasDaJanela[Math.trunc(diasDaJanela.length * 0.5)] ?? de;
  const viesNaMetade = (r: ResultadoDoBacktest, centro: string, primeira: boolean) =>
    distribuicao(r.etapas.filter((e) => e.centro === centro && e.referencia >= de && (primeira ? e.referencia < meio : e.referencia >= meio)).map((e) => e.erroDias)).mediana;
  const correcoes: Correcao[] = [];
  const tentativas: Tentativa[] = [];
  const aceitas = new Map<string, MudancaDeParametro>();
  for (const v of vazoes) {
    const vies = vAgora.get(v.centro);
    const cfg = configDe(v.centro, v.descricao);
    if (!cfg || !vies || vies.n < 100 || vies.mediana === null || Math.abs(vies.mediana) < 0.5) continue;
    const candidatas = candidatasDaMaquina(v, cfg, vies.mediana);
    let melhor: (Correcao & { r: ResultadoDoBacktest }) | null = null;
    for (const c of candidatas) {
      const r = backtest(fotos, { configDe: comMudancas(configDe, new Map([[v.centro, c.mudanca]])), cortesEm: cortesAgora });
      const p = placarDe(r);
      const vd = viesNaJanela(r).get(v.centro)?.mediana ?? null;
      const piorouNumaMetade = [true, false].some((primeira) => {
        const a = viesNaMetade(agora, v.centro, primeira);
        const b = viesNaMetade(r, v.centro, primeira);
        return a !== null && b !== null && Math.abs(b) > Math.abs(a) + 0.1;
      });

      const motivo =
        vd === null || Math.abs(vies.mediana) - Math.abs(vd) < 0.3
          ? `o viés da máquina não melhorou 0,3 dia (${vies.mediana} para ${vd} d)`
          : piorouNumaMetade
            ? "melhora numa metade das semanas e piora na outra"
            : (p.precisao ?? 0) < (pAgora.precisao ?? 0) - 1
            ? `o alarme acertaria menos (${pAgora.precisao}% para ${p.precisao}%)`
            : (p.cobertura ?? 0) < (pAgora.cobertura ?? 0) - 2
              ? `avisaria menos atrasos (${pAgora.cobertura}% para ${p.cobertura}%)`
              : null;
      tentativas.push({ centro: v.centro, campo: c.campo, mudanca: c.mudanca, viesDepois: vd, precisaoDepois: p.precisao, coberturaDepois: p.cobertura, recusada: motivo });
      if (motivo || vd === null) continue;
      if (melhor && Math.abs(vd) >= Math.abs(melhor.viesDepois ?? Infinity)) continue;
      melhor = {
        centro: v.centro,
        descricao: v.descricao,
        campo: c.campo,
        mudanca: c.mudanca,
        de: { vel: cfg.vel, setupMin: cfg.setupMin, paradaMin: cfg.paradaMin },
        porque: c.porque,
        viesAntes: vies.mediana,
        viesDepois: vd,
        precisaoAntes: pAgora.precisao,
        precisaoDepois: p.precisao,
        coberturaAntes: pAgora.cobertura,
        coberturaDepois: p.cobertura,
        falsosAntes: pAgora.falsos,
        falsosDepois: p.falsos,
        r,
      };
    }
    if (melhor) {
      const { r: _r, ...sem } = melhor;
      void _r;
      correcoes.push(sem);
      aceitas.set(v.centro, melhor.mudanca);
    }
  }
  const tudo = aceitas.size ? backtest(fotos, { configDe: comMudancas(configDe, aceitas), cortesEm: cortesAgora }) : agora;

  const pAntes = placarDe(antes);
  const pTudo = placarDe(tudo);
  const pRiscadas = placarDe(semRiscadas);
  const jan = naJanela(agora, de);
  const diasNaJanela = new Set(jan.map((o) => o.referencia)).size || 1;
  const comData = jan.filter((o) => o.previsto !== "sem-data");

  const julgaveis = jan.filter((o) => !o.jaVencida && o.real !== "indefinido" && o.real !== "sem-data" && o.realFolga !== null && o.previstoFolga !== null);
  const puxadasSet = puxadasNaFila(fotos);
  const taxaPuxada = (l: ComparacaoDaOp[]) =>
    l.length ? Math.round((100 * l.filter((o) => puxadasSet.has(`${o.referencia}|${o.op}`)).length) / l.length) : null;
  const puxadas = {
    falsos: taxaPuxada(julgaveis.filter((o) => o.previsto === "vai-atrasar" && o.real !== "vai-atrasar")),
    confirmados: taxaPuxada(julgaveis.filter((o) => o.previsto === "vai-atrasar" && o.real === "vai-atrasar")),
    noPrazo: taxaPuxada(julgaveis.filter((o) => o.previsto === "no-prazo")),
  };
  const alarmesJulg = julgaveis.filter((o) => o.previsto === "vai-atrasar");
  const porTamanho = [
    { faixa: "1 a 2 dias", de: 1, ate: 2 },
    { faixa: "2 a 5 dias", de: 2, ate: 5 },
    { faixa: "mais de 5 dias", de: 5, ate: Infinity },
  ].map((f) => {
    const l = alarmesJulg.filter((o) => -(o.previstoFolga as number) > f.de && -(o.previstoFolga as number) <= f.ate);
    return { faixa: f.faixa, alarmes: l.length, confirmados: l.filter((o) => o.real === "vai-atrasar").length };
  });

  const vAntes = viesNaJanela(antes);
  const vTudo = viesNaJanela(tudo);
  const maquinas: ResultadoDaMaquina[] = vazoes
    .map((v) => {
      const cfg = configDe(v.centro, v.descricao);
      return {
        centro: v.centro,
        descricao: v.descricao,
        vies: vAgora.get(v.centro) ?? distribuicao([]),
        viesComCorrecao: aceitas.has(v.centro) ? (vTudo.get(v.centro) ?? null) : null,
        viesAntes: vAntes.get(v.centro) ?? distribuicao([]),
        vazao: v,
        parametros: cfg ? { vel: cfg.vel, setupMin: cfg.setupMin, paradaMin: cfg.paradaMin, jornadaUtilMin: jornadaUtilMin(cfg) } : null,
      };
    })
    .filter((m) => m.vies.n > 0 || m.viesAntes.n > 0)
    .sort((a, b) => Math.abs(b.viesAntes.mediana ?? 0) - Math.abs(a.viesAntes.mediana ?? 0));

  const hoje = diaIsoLocal(baseDaFoto(ultima));
  const idadeDias = (m: LinhaDeMarca) => (baseDaFoto(ultima).getTime() - Date.parse(String(m.atualizado_em ?? m.criado_em ?? ""))) / DIA_MS;
  const marcas = {
    total: entrada.marcas.length,
    deOutroDia: entrada.marcas.filter((m) => !marcaValeNoDia({ marcadoEm: String(m.atualizado_em ?? m.criado_em ?? ""), criadoEm: m.criado_em ? String(m.criado_em) : null, diaCalculado: (m as { dia_calculado?: number | null }).dia_calculado ?? null }, meiaNoite(hoje))).length,
    maisDe7Dias: entrada.marcas.filter((m) => idadeDias(m) > 7).length,
  };

  const causas: Causa[] = [
    {
      id: "marcas",
      titulo: "Marcas de \"fecha o dia\" de dias anteriores",
      explicacao:
        "A marca diz que o dia que está rolando termina naquela OP. Sem validade, a marca de ontem fechava o dia de hoje na OP que ainda não tinha saído da fila (a programação só é reimportada às 16 h), e cada marca empurrava a máquina um dia. Agora a marca vale até o dia que ela fecha (o dia em que foi feita mais os dias úteis até o dia em que o plano punha a OP); a marca para os dias à frente continua valendo.",
      falsosEvitados: pAntes.falsos - pAgora.falsos,
      avisosPerdidos: pAntes.avisados - pAgora.avisados,
      precisaoDepois: pAgora.precisao,
      coberturaDepois: pAgora.cobertura,
    },
    {
      id: "parametros",
      titulo: "Velocidade, setup e troca do cadastro",
      explicacao: aceitas.size
        ? `Nas máquinas em que o plano erra mais de meio dia, o backtest testou a velocidade (ou o setup e a troca) que faz o plano caber as linhas que de fato saíram da fila; ${aceitas.size} correção(ões) melhorou o viés sem piorar o alarme.`
        : "Depois da regra da marca, nenhuma máquina erra mais de meio dia de mediana em que uma mudança de velocidade, setup ou troca melhore o viés sem piorar o alarme. O cadastro de hoje está calibrado para o prazo.",
      falsosEvitados: aceitas.size ? pAgora.falsos - pTudo.falsos : 0,
      avisosPerdidos: aceitas.size ? pAgora.avisados - pTudo.avisados : 0,
      precisaoDepois: pTudo.precisao,
      coberturaDepois: pTudo.cobertura,
    },
    {
      id: "produzidas",
      titulo: "OP riscada como produzida que continua na fila",
      explicacao:
        "A fila do ERP só muda na importação; a linha que o operador já riscou como produzida continua no plano até lá. Tirá-las antes de calcular quase não muda o alarme: a fila é atualizada todo dia e o risco é pequeno.",
      falsosEvitados: pAgora.falsos - pRiscadas.falsos,
      avisosPerdidos: pAgora.avisados - pRiscadas.avisados,
      precisaoDepois: pRiscadas.precisao,
      coberturaDepois: pRiscadas.cobertura,
    },
    {
      id: "fila-fora-de-ordem",
      titulo: "A máquina não segue a ordem da fila",
      explicacao:
        "O plano supõe que cada máquina faz a fila na ordem. Quando uma OP é puxada à frente (porque o alarme apareceu, ou porque o material de outra não chegou), ela termina antes do previsto: muitos alarmes \"falsos\" são alarmes que funcionaram. A coluna \"saiu na ordem\" mostra, por máquina, quantas das linhas que saíram estavam entre as primeiras da fila.",
      falsosEvitados: null,
      avisosPerdidos: null,
      precisaoDepois: null,
      coberturaDepois: null,
    },
    {
      id: "espera-de-material",
      titulo: "Fila que espera a máquina anterior",
      explicacao:
        "Nas máquinas do fim do roteiro, a maior parte da fila é de OPs que ainda estão numa máquina anterior. O prazo já espera a etapa anterior, mas a posição na fila da máquina continua mostrando um horário que o material não deixa cumprir: por isso o fim \"na fila\" dessas máquinas é otimista e o prazo da OP não.",
      falsosEvitados: null,
      avisosPerdidos: null,
      precisaoDepois: null,
      coberturaDepois: null,
    },
  ];

  return {
    periodo: { de: fotos[0]?.referencia ?? "", ate: ultima, dias: agora.dias.length },
    janela: { de, semanas },
    antes: pAntes,
    agora: pAgora,
    comCorrecoes: pTudo,
    vencidas: placar(jan.filter((o) => o.jaVencida)).alarmes,
    porDia: {
      ops: Math.round(comData.length / diasNaJanela),
      alarmes: Math.round((comData.filter((o) => o.previsto === "vai-atrasar" && !o.jaVencida).length / diasNaJanela) * 10) / 10,
      alarmesAntes: Math.round((naJanela(antes, de).filter((o) => o.previsto === "vai-atrasar" && !o.jaVencida).length / diasNaJanela) * 10) / 10,
      atrasosReais: Math.round((comData.filter((o) => o.real === "vai-atrasar" && !o.jaVencida).length / diasNaJanela) * 10) / 10,
    },
    erroDaFolga: distribuicao(julgaveis.map((o) => (o.realFolga as number) - (o.previstoFolga as number))),
    porTamanho,
    maquinas,
    causas,
    correcoes,
    tentativas,
    produzidasNaFila,
    puxadas,
    marcas,
  };
}

export const _paraTeste = { chaveDaEtapa, DIA_MS };

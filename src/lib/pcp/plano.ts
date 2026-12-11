import { capacidadeDoDia, inicioDoDiaMin, SEM_FIM_DE_SEMANA } from "./calendario";
import {
  estimarProducao,
  paramsDaMaquina,
  type CorteDoDia,
  type ItemEstimado,
} from "./estimativa";
import {
  chaveDoCorte,
  corteDaLinha,
  identidadeDaOp,
  identidadeDaSeq,
  identidadeDoCentro,
  porCentro as valorPorCentro,
} from "./identidade";
import { DIA_PADRAO, JORNADA_PADRAO, horaParaMinutos } from "./jornada";
import { marcaValeNoDia } from "./marcaDoDia";
import type { ItemProgramacao, MaquinaProgramacao } from "./parse";
import { ehRevisaoFinal, jornadaUtilMin, type OperacaoRoteiro } from "./roteiro";
import type { ConfigMaquina } from "./useParametros";
import { vizinhasNoRoteiro, type Vizinhas } from "./vizinhas";
import { anteriorFeitaNa, type EtapaFeita } from "./etapaFeita";

export function configPadrao(descricao: string): ConfigMaquina {
  return { ...paramsDaMaquina(descricao), ...JORNADA_PADRAO, ...DIA_PADRAO };
}

export function opcoesDaEstimativa(config: ConfigMaquina, base: Date) {
  return {
    calendario: config.calendario ?? SEM_FIM_DE_SEMANA,
    horasPorDia: jornadaUtilMin(config) / 60,
    horaInicioMin: horaParaMinutos(config.horaInicio),
    base,
  };
}

const digitos = identidadeDaOp;

export function chaveDoPlano(centro: string, op: string, seq: string | number): string {
  return `${identidadeDoCentro(centro)}|${digitos(op)}|${identidadeDaSeq(seq)}`;
}

export function cortesParaOsItens(
  itens: ItemProgramacao[],
  cortes: ReadonlyMap<string, CorteDoDia> | undefined,
  base?: Date
): Map<string, CorteDoDia> | undefined {
  if (!cortes || cortes.size === 0) return undefined;

  const fora = new Map<string, CorteDoDia>();
  for (const it of itens) {
    const c = corteDaLinha(cortes, it.op, it.seq);
    if (c && (!base || marcaValeNoDia(c, base))) fora.set(chaveDoCorte(it.op, it.seq), c);
  }
  return fora;
}

export function baseDoPlano(agora: Date, importadoEmIso?: string | null): Date {
  const meiaNoite = new Date(agora);
  meiaNoite.setHours(0, 0, 0, 0);
  if (!importadoEmIso) return meiaNoite;
  const imp = new Date(importadoEmIso);
  if (!Number.isFinite(imp.getTime())) return meiaNoite;
  const diaDaImportacao = new Date(imp);
  diaDaImportacao.setHours(0, 0, 0, 0);
  if (diaDaImportacao.getTime() !== meiaNoite.getTime() || imp.getTime() > agora.getTime()) return meiaNoite;
  return imp;
}

export interface OpcoesDoPlano {
  base: Date;

  cortes?: ReadonlyMap<string, CorteDoDia>;

  velDoItem?: (item: string) => number | null;
}

export function planoDaMaquina(
  maquina: MaquinaProgramacao,
  config: ConfigMaquina | null,
  opcoes: OpcoesDoPlano
): ItemEstimado[] {
  if (config === null) return [];
  return estimarProducao(maquina.itens, config, {
    ...opcoesDaEstimativa(config, opcoes.base),
    cortes: cortesParaOsItens(maquina.itens, opcoes.cortes, opcoes.base),
    velDoItem: opcoes.velDoItem,
  });
}

export interface OperacaoDoPlano {
  op: string;
  seq: number;
  centro: string;
  maquina: string;
  item: string;
  ferramenta: string;
  qtd: number;
  dtTermino: string;

  posicao: number;
  est: ItemEstimado;
}

export interface PlanoDaFabrica {

  porCentro: Map<string, ItemEstimado[]>;
  operacoes: OperacaoDoPlano[];

  estimativaDe: (centro: string, op: string, seq: string | number) => ItemEstimado | undefined;

  roteiroDe: (op: string) => OperacaoRoteiro[];
  vizinhasDe: (op: string, seq: string | number) => Vizinhas;

  temFuro: (op: string) => boolean;

  furos: number;

  paradas: number;
  fimJanela: Date | null;

  semParametro: string[];
}

export function planoDaFabrica(
  maquinas: MaquinaProgramacao[],
  configDe: (centro: string, descricao: string) => ConfigMaquina | null,
  opcoes: {
    base: Date;
    cortesPorCentro?: ReadonlyMap<string, ReadonlyMap<string, CorteDoDia>>;

    etapasFeitas?: ReadonlyMap<string, readonly EtapaFeita[]>;
  }
): PlanoDaFabrica {
  const porCentro = new Map<string, ItemEstimado[]>();
  const semParametro: string[] = [];
  const operacoes: OperacaoDoPlano[] = [];
  const porChave = new Map<string, OperacaoDoPlano>();
  const porOp = new Map<string, OperacaoDoPlano[]>();
  let paradas = 0;
  let fimJanela: Date | null = null;

  for (const m of maquinas) {
    const cfg = configDe(m.centro, m.descricao);

    if (cfg === null) {
      semParametro.push(m.centro);
      continue;
    }
    const cortes = valorPorCentro(opcoes.cortesPorCentro, m.centro);
    const ests = planoDaMaquina(m, cfg, { base: opcoes.base, cortes });
    porCentro.set(m.centro, ests);

    const naFila = !(ehRevisaoFinal(m.centro) || ehRevisaoFinal(m.descricao));
    m.itens.forEach((it, i) => {
      const est = ests[i];
      const o: OperacaoDoPlano = {
        op: it.op,
        seq: Number(String(it.seq).replace(/\D/g, "")) || 0,
        centro: m.centro,
        maquina: m.descricao,
        item: it.item,
        ferramenta: it.ferramenta,
        qtd: it.qtdPrev ?? 0,
        dtTermino: it.dtTermino,
        posicao: i,
        est,
      };
      operacoes.push(o);
      porChave.set(chaveDoPlano(m.centro, it.op, it.seq), o);
      if (naFila) {
        const lista = porOp.get(digitos(it.op)) ?? [];
        lista.push(o);
        porOp.set(digitos(it.op), lista);
        if (est.trocouFerramenta) paradas++;
      }
      if (!fimJanela || est.fimEm.getTime() > fimJanela.getTime()) fimJanela = est.fimEm;
    });
  }

  const roteiroDe = (op: string): OperacaoRoteiro[] =>
    (porOp.get(digitos(op)) ?? [])
      .map((o) => ({
        op: o.op,
        seq: o.seq,
        centro: o.centro,
        maquina: o.maquina,
        item: o.item,
        cliente: "",
        ferramenta: o.ferramenta,
        qtd: o.qtd,
        dtTermino: o.dtTermino,
        posicao: o.posicao,
        duracaoMin: o.est.duracaoMin,
        ajusteMin: o.est.ajusteMin,
        trocouFerramenta: o.est.trocouFerramenta,
        erpInicio: "",
        erpFim: "",
        inicio: o.est.inicioEm,
        fim: o.est.fimEm,
        furouFila: false,
        fechaODia: o.est.cortadaManualmente,
      }))
      .sort((a, b) => a.seq - b.seq);

  const comFuro = new Set<string>();
  for (const [op, lista] of porOp) {
    const ord = [...lista].sort((a, b) => a.seq - b.seq);
    for (let k = 1; k < ord.length; k++) {
      if (
        ord[k].seq > ord[k - 1].seq &&
        ord[k - 1].est.fimEm.getTime() > ord[k].est.inicioEm.getTime()
      ) {
        comFuro.add(op);
        break;
      }
    }
  }

  return {
    porCentro,
    operacoes,
    estimativaDe: (centro, op, seq) => porChave.get(chaveDoPlano(centro, op, seq))?.est,
    roteiroDe,
    vizinhasDe: (op, seq) => {
      const s = Number(String(seq).replace(/\D/g, "")) || 0;
      const v = vizinhasNoRoteiro(roteiroDe(op), s);
      return v.anteriorFeita && opcoes.etapasFeitas ? { ...v, anteriorFeitaNa: anteriorFeitaNa(opcoes.etapasFeitas.get(digitos(op)), s) } : v;
    },
    temFuro: (op) => comFuro.has(digitos(op)),
    furos: comFuro.size,
    paradas,
    fimJanela,
    semParametro,
  };
}

export interface DiaDoPlano {

  dia: number;

  data: Date;

  comeca: Date;

  termina: Date;
  capacidadeMin: number;

  ocupadoMin: number;

  livreMin: number;

  indices: number[];

  fechadoPor: string | null;

  faltamMin: number;
}

export function diasDoPlano(
  itens: ItemProgramacao[],
  ests: ItemEstimado[],
  config: ConfigMaquina
): DiaDoPlano[] {
  const cal = config.calendario ?? SEM_FIM_DE_SEMANA;
  const util = jornadaUtilMin(config);
  const hIni = horaParaMinutos(config.horaInicio);
  const dias = new Map<number, DiaDoPlano>();

  ests.forEach((e, i) => {
    let d = dias.get(e.dia);
    if (!d) {
      const data = new Date(e.inicioEm);
      data.setHours(0, 0, 0, 0);
      let capacidadeMin = capacidadeDoDia(data, util, cal);
      const comeca = new Date(data);
      comeca.setMinutes(inicioDoDiaMin(data, hIni, cal));

      if (e.dia === 1 && e.inicioEm.getTime() > comeca.getTime()) {
        const passou = (e.inicioEm.getTime() - comeca.getTime()) / 60_000;
        capacidadeMin = Math.max(0, capacidadeMin - passou);
        comeca.setTime(e.inicioEm.getTime());
      }
      d = {
        dia: e.dia,
        data,
        comeca,
        termina: new Date(comeca.getTime() + capacidadeMin * 60_000),
        capacidadeMin,
        ocupadoMin: 0,
        livreMin: capacidadeMin,
        indices: [],
        fechadoPor: null,
        faltamMin: 0,
      };
      dias.set(e.dia, d);
    }
    d.indices.push(i);
    if (e.cortadaManualmente) {
      d.fechadoPor = itens[i]?.op ?? null;
      d.faltamMin = Math.max(d.faltamMin, e.faltamMin ?? 0);
    }
  });

  const ocupadoPorDia = new Map<number, number>();
  for (const d of dias.values()) {
    let ocupado = 0;
    for (const e of ests) {
      const ini = Math.max(e.inicioEm.getTime(), d.comeca.getTime());
      const fim = Math.min(e.fimEm.getTime(), d.termina.getTime());
      if (fim > ini) ocupado += (fim - ini) / 60_000;
    }
    ocupadoPorDia.set(d.dia, ocupado);
  }

  for (const e of ests) {
    if (!e.cortadaManualmente || !e.pecasParaAmanha || e.velUsada <= 0) continue;
    const amanhaMin = e.pecasParaAmanha / e.velUsada;
    ocupadoPorDia.set(e.dia, Math.max(0, (ocupadoPorDia.get(e.dia) ?? 0) - amanhaMin));
    if (dias.has(e.dia + 1)) {
      ocupadoPorDia.set(e.dia + 1, (ocupadoPorDia.get(e.dia + 1) ?? 0) + amanhaMin);
    }
  }
  for (const d of dias.values()) {
    const ocupado = ocupadoPorDia.get(d.dia) ?? 0;
    d.ocupadoMin = Math.round(ocupado);
    d.livreMin = Math.max(0, Math.round(d.capacidadeMin - ocupado));
  }

  return [...dias.values()].sort((a, b) => a.dia - b.dia);
}

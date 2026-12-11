import type { DiaMaquina, OpNoDia, OpDaMaquina, EventoCru } from "./eficiencia";
import { MINIMO_PADRAO_M_MIN, mediana, opMedeVelocidade } from "./eficiencia";

import { mesAnterior } from "./base";

export type IndicadorDoDia = {

  real: number | null;

  referencia: number | null;

  situacao: "melhor" | "no_ritmo" | "pior" | "sem_base";

  faixaNormal: { de: number; ate: number } | null;
};

export type DiaDaTv = {
  maquina: string;
  dia: string;

  velocidade: IndicadorDoDia;

  padraoDoMix: number | null;

  fatorDaLinha: number | null;

  setupPorOp: IndicadorDoDia;

  setupMinHoje: number;

  paradaTotalPorOp: IndicadorDoDia;
  paradaMinHoje: number;

  ocupacao: IndicadorDoDia;

  minutosProduzindoHoje: number;
  minutosLigadoHoje: number;

  pecas: number;

  pecasTipicoDoMes: number | null;
  ops: number;
  opsComMetro: number;

  agora: AgoraNaLinha | null;

  rotuloReferencia: string | null;

  diasNaReferencia: number;
};

export type AgoraNaLinha = {
  situacao: "produzindo" | "parada" | "outro";

  ordem: string | null;

  item: string | null;

  motivo: string | null;

  desde: string;

  padraoDoItem: number | null;
};

export const TOLERANCIA = 0.05;

export const MINIMO_DIAS_PARA_FAIXA = 10;

function percentil(ordenado: number[], p: number): number {
  const i = Math.ceil((p / 100) * ordenado.length) - 1;
  return ordenado[Math.min(ordenado.length - 1, Math.max(0, i))];
}

function faixaDoNormal(razoes: number[]): { baixo: number; alto: number } | null {
  if (razoes.length < MINIMO_DIAS_PARA_FAIXA) return null;
  const o = [...razoes].sort((a, b) => a - b);
  return {
    baixo: Math.min(1 - TOLERANCIA, percentil(o, 10)),
    alto: Math.max(1 + TOLERANCIA, percentil(o, 90)),
  };
}

function comparar(
  real: number | null,
  referencia: number | null,
  maiorEhMelhor: boolean,
  razoesDaBase: number[],

  casas: number
): IndicadorDoDia {
  if (real === null || referencia === null || referencia <= 0) {
    return { real, referencia, situacao: "sem_base", faixaNormal: null };
  }

  const medida = faixaDoNormal(razoesDaBase);
  const faixa = medida ?? { baixo: 1 - TOLERANCIA, alto: 1 + TOLERANCIA };
  const razao = real / referencia;
  const acima = razao > faixa.alto;
  const abaixo = razao < faixa.baixo;

  const situacao = acima
    ? maiorEhMelhor
      ? "melhor"
      : "pior"
    : abaixo
      ? maiorEhMelhor
        ? "pior"
        : "melhor"
      : "no_ritmo";

  return {
    real,
    referencia,
    situacao,

    faixaNormal:
      medida === null
        ? null
        : { de: arred(referencia * medida.baixo, casas), ate: arred(referencia * medida.alto, casas) },
  };
}

const arred = (n: number, casas = 1) => {
  const f = 10 ** casas;
  return Math.round(n * f) / f;
};

function setupDoDia(d: DiaMaquina): number {
  let min = 0;
  for (const p of d.paradas) {
    if (p.balde === "producao" && p.tipo.toUpperCase().includes("SETUP")) min += p.minutos;
  }
  return min;
}

function paradaDoDia(d: DiaMaquina): number {
  let min = 0;
  for (const p of d.paradas) if (p.balde === "producao") min += p.minutos;
  return min;
}

function opsQueMedemVelocidade(ops: OpNoDia[], maquina: string, dia: string): OpNoDia[] {
  return ops.filter(
    (o) =>
      o.maquina === maquina &&
      o.dia === dia &&

      opMedeVelocidade(o)
  );
}

function ritmoDoDia(
  ops: OpNoDia[],
  maquina: string,
  dia: string
): { velocidade: number | null; padrao: number | null } {
  const medidas = opsQueMedemVelocidade(ops, maquina, dia);
  const pecas = medidas.reduce((s, o) => s + o.pecas, 0);
  const minutos = medidas.reduce((s, o) => s + o.minutosProduzindo, 0);

  let peso = 0;
  let soma = 0;
  for (const o of medidas) {
    if (o.padrao < MINIMO_PADRAO_M_MIN) continue;
    soma += o.padrao * o.minutosProduzindo;
    peso += o.minutosProduzindo;
  }

  return {
    velocidade: minutos > 0 ? pecas / minutos : null,
    padrao: peso > 0 ? soma / peso : null,
  };
}

export const MINIMO_DIAS_PARA_FATOR = 5;

export function oQueRodaAgora(
  eventos: EventoCru[],
  maquina: string
): AgoraNaLinha | null {
  const daMaquina = eventos.filter((e) => (e.recurso ?? "").trim() === maquina);
  if (daMaquina.length === 0) return null;

  let atual = daMaquina[0];
  for (const e of daMaquina) {
    if (Date.parse(e.inicio) > Date.parse(atual.inicio)) atual = e;
  }

  const estado = (atual.estado ?? "").toUpperCase();

  let ordem = (atual.ordem ?? "").trim() || null;
  let item = (atual.item ?? "").trim() || null;
  let padrao: number | null = null;
  const ordenados = [...daMaquina].sort((a, b) => Date.parse(b.inicio) - Date.parse(a.inicio));
  for (const e of ordenados) {
    if ((e.estado ?? "").toUpperCase() !== "PRODUCAO") continue;
    if (!ordem) ordem = (e.ordem ?? "").trim() || null;
    if (!item) item = (e.item ?? "").trim() || null;
    const p = Number(e.performance_padrao ?? 0);
    if (padrao === null && Number.isFinite(p) && p >= MINIMO_PADRAO_M_MIN) padrao = p;
    if (ordem && item && padrao !== null) break;
  }

  return {
    situacao: estado === "PRODUCAO" ? "produzindo" : estado === "PARADA" ? "parada" : "outro",
    ordem,
    item,
    motivo: estado === "PARADA" ? (atual.parada_nome ?? "").trim() || null : null,
    desde: atual.inicio,
    padraoDoItem: padrao,
  };
}

export function diaDaTv(
  dias: DiaMaquina[],
  ops: OpNoDia[],
  maquina: string,
  hoje: string,

  eventos: EventoCru[] = []
): DiaDaTv {
  const daMaquina = dias.filter((d) => d.maquina === maquina);
  const oDia = daMaquina.find((d) => d.dia === hoje) ?? null;
  const { chave: mesBase, rotulo } = mesAnterior(hoje);
  const doMes = daMaquina.filter((d) => d.dia.slice(0, 7) === mesBase);

  const setupHoje = oDia ? setupDoDia(oDia) : 0;
  const ligadoHoje = oDia ? oDia.minutosProduzindo + paradaDoDia(oDia) : 0;

  const { velocidade: velHoje, padrao: padraoDoMix } = ritmoDoDia(ops, maquina, hoje);

  const razoes: number[] = [];
  for (const d of doMes) {
    const r = ritmoDoDia(ops, maquina, d.dia);
    if (r.velocidade !== null && r.padrao !== null && r.padrao > 0) {
      razoes.push(r.velocidade / r.padrao);
    }
  }
  const fatorDaLinha = razoes.length >= MINIMO_DIAS_PARA_FATOR ? mediana(razoes) : null;
  const reguaVelocidade =
    padraoDoMix !== null && fatorDaLinha !== null ? padraoDoMix * fatorDaLinha : null;

  const opsDoDia = oDia ? oDia.ops.length : 0;
  const setupPorOpHoje = opsDoDia > 0 ? setupHoje / opsDoDia : null;
  const paradaHoje = oDia ? paradaDoDia(oDia) : 0;
  const paradaPorOpHoje = opsDoDia > 0 ? paradaHoje / opsDoDia : null;
  const ocupacaoHoje = ligadoHoje > 0 ? (oDia?.minutosProduzindo ?? 0) / ligadoHoje : null;

  let setupMes = 0;
  let paradaMes = 0;
  let opsMes = 0;
  let prodMes = 0;
  let ligadoMes = 0;
  const pecasPorDia: number[] = [];
  for (const d of doMes) {
    setupMes += setupDoDia(d);
    paradaMes += paradaDoDia(d);
    opsMes += d.ops.length;
    prodMes += d.minutosProduzindo;
    ligadoMes += d.minutosProduzindo + paradaDoDia(d);
    if (d.pecas > 0) pecasPorDia.push(d.pecas);
  }

  const setupPorOpMes = opsMes > 0 ? setupMes / opsMes : null;
  const paradaPorOpMes = opsMes > 0 ? paradaMes / opsMes : null;
  const ocupacaoMes = ligadoMes > 0 ? prodMes / ligadoMes : null;

  const razoesSetup: number[] = [];
  const razoesParada: number[] = [];
  const razoesOcupacao: number[] = [];
  for (const d of doMes) {
    if (paradaPorOpMes && d.ops.length > 0) {
      razoesParada.push(paradaDoDia(d) / d.ops.length / paradaPorOpMes);
    }
    if (setupPorOpMes && d.ops.length > 0) {
      razoesSetup.push(setupDoDia(d) / d.ops.length / setupPorOpMes);
    }
    const ligado = d.minutosProduzindo + paradaDoDia(d);
    if (ocupacaoMes && ligado > 0) {
      razoesOcupacao.push(d.minutosProduzindo / ligado / ocupacaoMes);
    }
  }

  const razoesVelocidade =
    fatorDaLinha === null ? [] : razoes.map((r) => r / fatorDaLinha);

  return {
    maquina,
    dia: hoje,
    velocidade: comparar(
      velHoje === null ? null : arred(velHoje),
      reguaVelocidade === null ? null : arred(reguaVelocidade),
      true,
      razoesVelocidade,
      1
    ),
    padraoDoMix: padraoDoMix === null ? null : arred(padraoDoMix),
    fatorDaLinha: fatorDaLinha === null ? null : arred(fatorDaLinha, 2),
    setupPorOp: comparar(
      setupPorOpHoje === null ? null : arred(setupPorOpHoje, 0),
      setupPorOpMes === null ? null : arred(setupPorOpMes, 0),
      false,
      razoesSetup,
      0
    ),
    setupMinHoje: Math.round(setupHoje),
    paradaTotalPorOp: comparar(
      paradaPorOpHoje === null ? null : arred(paradaPorOpHoje, 0),
      paradaPorOpMes === null ? null : arred(paradaPorOpMes, 0),
      false,
      razoesParada,
      0
    ),
    paradaMinHoje: Math.round(paradaHoje),
    ocupacao: comparar(
      ocupacaoHoje === null ? null : arred(ocupacaoHoje, 2),
      ocupacaoMes === null ? null : arred(ocupacaoMes, 2),
      true,
      razoesOcupacao,
      2
    ),
    minutosProduzindoHoje: Math.round(oDia?.minutosProduzindo ?? 0),
    minutosLigadoHoje: Math.round(ligadoHoje),

    pecas: oDia?.pecas ?? 0,
    pecasTipicoDoMes: pecasPorDia.length > 0 ? Math.round(mediana(pecasPorDia)) : null,
    ops: opsDoDia,
    agora: oQueRodaAgora(eventos, maquina),
    opsComMetro: opsQueMedemVelocidade(ops, maquina, hoje).length,
    rotuloReferencia: doMes.length > 0 ? rotulo : null,
    diasNaReferencia: doMes.length,
  };
}

export type OpDoLog = {
  ordem: string;
  item: string;

  inicio: string;
  fim: string;
  minutosProduzindo: number;

  pecas: number;
  setupMin: number;
};

export type DiaDoLog = {

  dia: string;

  ops: OpDoLog[];

  paradas: { motivo: string; tipo: string; minutos: number; ocorrencias: number }[];

  minutosProduzindo: number;
  pecas: number;
};

export function logDeDoisDias(
  dias: DiaMaquina[],
  opsDetalhe: OpDaMaquina[],
  maquina: string,
  hoje: string
): DiaDoLog[] {
  const diasDaMaquina = dias.filter((d) => d.maquina === maquina);
  const opsDaMaquina = opsDetalhe.filter((o) => o.maquina === maquina);

  let anterior: string | null = null;
  for (const d of diasDaMaquina) {
    if (d.dia < hoje && (anterior === null || d.dia > anterior)) anterior = d.dia;
  }
  for (const o of opsDaMaquina) {
    if (o.dia < hoje && (anterior === null || o.dia > anterior)) anterior = o.dia;
  }

  const montar = (dia: string): DiaDoLog => {
    const resumo = diasDaMaquina.find((d) => d.dia === dia) ?? null;
    return {
      dia,
      ops: opsDaMaquina
        .filter((o) => o.dia === dia)
        .sort((a, b) => a.inicio.localeCompare(b.inicio))
        .map((o) => ({
          ordem: o.ordem,
          item: o.item,
          inicio: o.inicio,
          fim: o.fim,
          minutosProduzindo: Math.round(o.minutosProduzindo),
          pecas: Math.round(o.pecas),
          setupMin: Math.round(o.setupMin),
        })),

      paradas: (resumo?.paradas ?? [])
        .filter((p) => p.balde === "producao")
        .map((p) => ({
          motivo: p.motivo,
          tipo: p.tipo,
          minutos: Math.round(p.minutos),
          ocorrencias: p.ocorrencias,
        }))

        .filter((p) => p.minutos >= 1)
        .sort((a, b) => b.minutos - a.minutos),
      minutosProduzindo: Math.round(resumo?.minutosProduzindo ?? 0),
      pecas: Math.round(resumo?.pecas ?? 0),
    };
  };

  const resultado = [montar(hoje)];
  if (anterior !== null) resultado.push(montar(anterior));
  return resultado;
}


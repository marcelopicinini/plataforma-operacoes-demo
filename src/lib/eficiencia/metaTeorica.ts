import { estimarProducao, type ItemEstimado, type CorteDoDia } from "@/lib/pcp/estimativa";
import { cortesParaOsItens, opcoesDaEstimativa } from "@/lib/pcp/plano";
import { metaDaMaquina, pecasNaJanela, operacoesDoPlano } from "@/lib/pcp/metaDoDia";
import { horaParaMinutos } from "@/lib/pcp/useParametros";
import type { ConfigMaquina } from "@/lib/pcp/useParametros";
import type { ItemProgramacao } from "@/lib/pcp/parse";
import type { FamiliaMedida } from "@/lib/mes/velocidadeDaFamilia";
import { familiaDoItemProgramado } from "@/lib/mes/velocidadeDaFamilia";
import { MAXIMO_M_POR_MIN } from "@/lib/mes/paradas";
import { MINIMO_PADRAO_M_MIN } from "@/lib/mes/eficiencia";

export type ModoVelocidade = "maquina" | "real" | "padrao";

export const ROTULO_DO_MODO: Record<ModoVelocidade, string> = {
  maquina: "única da máquina",
  real: "real da família (MES)",
  padrao: "padrão do cadastro",
};

export interface PadraoDaFamilia {
  familia: string;

  padrao: number;
  ops: number;
}

export type OrigemDaVelocidade =
  | { tipo: "maquina"; porque: string }
  | { tipo: "real"; familia: string; ops: number }
  | { tipo: "padrao"; familia: string; ops: number };

export interface LinhaDaConferencia {
  posicao: number;
  op: string;
  seq: string;
  item: string;
  ferramenta: string;
  qtd: number;

  vel: number;
  origem: OrigemDaVelocidade;

  producaoMin: number;

  ajusteMin: number;
  trocouMatriz: boolean;
  inicio: Date;
  fim: Date;
  dia: number;

  pecasNoTurno: number;

  acumuladoDia1: number;
  cortadaManualmente: boolean;
}

export interface ConferenciaDaMaquina {
  maquina: string;
  centro: string;
  modo: ModoVelocidade;
  linhas: LinhaDaConferencia[];

  config: ConfigMaquina;

  dia1: {
    ops: number;
    pecas: number;
    producaoMin: number;
    setupsMin: number;
    trocasDeMatriz: number;
    trocasMin: number;

    jornadaUtilMin: number;
    ocupadoMin: number;
    livreMin: number;
  };

  quedas: { porque: string; linhas: number }[];
}

export function velocidadeDoItem(
  item: string,
  modo: ModoVelocidade,
  velUnica: number,
  reais: FamiliaMedida[],
  padroes: PadraoDaFamilia[]
): { vel: number; origem: OrigemDaVelocidade } {
  if (modo === "maquina") {
    return { vel: velUnica, origem: { tipo: "maquina", porque: "modo 'única da máquina'" } };
  }
  const fam = familiaDoItemProgramado(reais, item);
  if (modo === "real") {
    if (!fam) {
      return {
        vel: velUnica,
        origem: { tipo: "maquina", porque: "família sem base medida no MES" },
      };
    }
    if (fam.vel <= 0 || fam.vel > MAXIMO_M_POR_MIN) {
      return {
        vel: velUnica,
        origem: { tipo: "maquina", porque: `velocidade medida fora da faixa (${fam.vel} pç/min)` },
      };
    }
    return { vel: fam.vel, origem: { tipo: "real", familia: fam.familia, ops: fam.ops } };
  }

  const nomeFam = fam?.familia ?? null;
  const p = nomeFam ? padroes.find((x) => x.familia === nomeFam) : null;
  if (!p) {
    return {
      vel: velUnica,
      origem: { tipo: "maquina", porque: nomeFam ? "família sem padrão declarado" : "família sem base no MES" },
    };
  }
  if (p.padrao < MINIMO_PADRAO_M_MIN || p.padrao > MAXIMO_M_POR_MIN) {
    return {
      vel: velUnica,
      origem: { tipo: "maquina", porque: `padrão fora da faixa (${p.padrao} pç/min)` },
    };
  }
  return { vel: p.padrao, origem: { tipo: "padrao", familia: p.familia, ops: p.ops } };
}

export function conferirMaquina(
  maquina: { centro: string; descricao: string; itens: ItemProgramacao[] },
  configMeta: ConfigMaquina,
  opcoes: {
    base: Date;
    modo: ModoVelocidade;
    reais: FamiliaMedida[];
    padroes: PadraoDaFamilia[];
    cortes?: ReadonlyMap<string, CorteDoDia>;
  }
): ConferenciaDaMaquina {

  const origens = new Map<string, OrigemDaVelocidade>();
  const velDe = (item: string) =>
    velocidadeDoItem(item, opcoes.modo, configMeta.vel, opcoes.reais, opcoes.padroes);
  for (const it of maquina.itens) {
    const nome = it.item ?? "";
    if (!origens.has(nome)) origens.set(nome, velDe(nome).origem);
  }

  const estimativas: ItemEstimado[] = estimarProducao(maquina.itens, configMeta, {
    ...opcoesDaEstimativa(configMeta, opcoes.base),

    cortes: cortesParaOsItens(maquina.itens, opcoes.cortes, opcoes.base),

    velDoItem: opcoes.modo === "maquina" ? undefined : (item) => velDe(item).vel,
  });

  const inicioTurnoMin = horaParaMinutos(configMeta.horaInicio);
  const jornada = { inicioMin: inicioTurnoMin, duracaoMin: Math.round(configMeta.jornadaHoras * 60) };
  const inicioTurno = new Date(opcoes.base);
  inicioTurno.setHours(0, inicioTurnoMin, 0, 0);
  const fimTurno = new Date(opcoes.base);
  fimTurno.setHours(0, inicioTurnoMin + jornada.duracaoMin, 0, 0);
  const operacoes = operacoesDoPlano(
    { centro: maquina.centro, descricao: maquina.descricao, itens: maquina.itens },
    estimativas
  );

  let acumulado = 0;
  const linhas: LinhaDaConferencia[] = maquina.itens.map((it, i) => {
    const est = estimativas[i];
    const nome = it.item ?? "";
    const origem = origens.get(nome) ?? { tipo: "maquina" as const, porque: "sem item" };
    const vel = est.velUsada;
    const qtd = it.qtdPrev ?? 0;
    const pecasNoTurno = pecasNaJanela(operacoes[i], inicioTurno, fimTurno, jornada);
    acumulado += pecasNoTurno;
    return {
      posicao: i + 1,
      op: it.op,
      seq: String(it.seq),
      item: nome,
      ferramenta: it.ferramenta ?? "",
      qtd,
      vel,
      origem,
      producaoMin: vel > 0 ? qtd / vel : 0,
      ajusteMin: est.ajusteMin,
      trocouMatriz: est.trocouFerramenta,
      inicio: est.inicioEm,
      fim: est.fimEm,
      dia: est.dia,
      pecasNoTurno: Math.round(pecasNoTurno),
      acumuladoDia1: Math.round(acumulado),
      cortadaManualmente: Boolean(est.cortadaManualmente),
    };
  });

  const doDia1 = linhas.filter((l) => l.pecasNoTurno > 0);

  const metaDaTv = metaDaMaquina(operacoes, maquina.descricao, fimTurno, jornada);
  const trocas = doDia1.filter((l) => l.trocouMatriz);
  const producaoMin = doDia1.reduce((s, l) => s + l.producaoMin, 0);
  const setupsMin = doDia1.filter((l) => !l.trocouMatriz).reduce((s, l) => s + l.ajusteMin, 0);
  const trocasMin = trocas.reduce((s, l) => s + l.ajusteMin, 0);
  const jornadaUtilMin = opcoesDaEstimativa(configMeta, opcoes.base).horasPorDia * 60;
  const ocupado = producaoMin + setupsMin + trocasMin;

  const quedas = new Map<string, number>();
  for (const l of linhas) {
    if (l.origem.tipo === "maquina" && opcoes.modo !== "maquina") {
      quedas.set(l.origem.porque, (quedas.get(l.origem.porque) ?? 0) + 1);
    }
  }

  return {
    maquina: maquina.descricao,
    centro: maquina.centro,
    modo: opcoes.modo,
    linhas,
    config: configMeta,
    dia1: {
      ops: new Set(doDia1.map((l) => l.op)).size,

      pecas: metaDaTv.metaDoDia,
      producaoMin: Math.round(producaoMin),
      setupsMin: Math.round(setupsMin),
      trocasDeMatriz: trocas.length,
      trocasMin: Math.round(trocasMin),
      jornadaUtilMin: Math.round(jornadaUtilMin),
      ocupadoMin: Math.round(ocupado),
      livreMin: Math.round(Math.max(0, jornadaUtilMin - ocupado)),
    },
    quedas: [...quedas.entries()].map(([porque, n]) => ({ porque, linhas: n })),
  };
}

export function padroesDe(
  produtos: { item: string; ops: number; padrao: number }[]
): PadraoDaFamilia[] {
  return produtos
    .filter((p) => p.padrao > 0)
    .map((p) => ({ familia: p.item, padrao: p.padrao, ops: p.ops }));
}

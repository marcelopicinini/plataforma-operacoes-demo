import { janelaDaOpcao, type OpcaoBase } from "./base";
import type { DiaMaquina } from "./eficiencia";

export const JANELA_RECENTE_DIAS = 7;
export const PIORA_RELATIVA_MINIMA = 0.15;
export const PIORA_ABSOLUTA_MINIMA_MIN_OP = 2;
export const PIORA_ABSOLUTA_MINIMA_M_MIN = 0.5;
export const MINIMO_OPS_RECENTE = 8;
export const MINIMO_OPS_BASE = 20;

const MOTIVOS_NO_RADAR = 6;

export type Desvio = {

  metrica: string;
  rotulo: string;

  recente: number;
  base: number;

  piora: number;
  unidade: "min/OP" | "m/min" | "pç/min";

  rotuloRecente: string;
  rotuloBase: string;
  opsRecente: number;
  opsBase: number;
};

type Janela = {
  minutosPorMotivo: Map<string, number>;
  setupMin: number;
  paradaMin: number;
  produzindoMin: number;
  pecas: number;
  ops: Set<string>;
  dias: number;
};

function janelaVazia(): Janela {
  return {
    minutosPorMotivo: new Map(),
    setupMin: 0,
    paradaMin: 0,
    produzindoMin: 0,
    pecas: 0,
    ops: new Set(),
    dias: 0,
  };
}

function acumular(j: Janela, d: DiaMaquina) {
  j.dias += 1;
  j.produzindoMin += d.minutosProduzindo;
  j.pecas += d.pecas;
  for (const o of d.ops) j.ops.add(o);
  for (const p of d.paradas) {
    if (p.balde !== "producao") continue;
    j.paradaMin += p.minutos;
    j.minutosPorMotivo.set(p.motivo, (j.minutosPorMotivo.get(p.motivo) ?? 0) + p.minutos);
    if (p.tipo.toUpperCase().includes("SETUP")) j.setupMin += p.minutos;
  }
}

const arred = (n: number) => Math.round(n * 10) / 10;

export function desviosDaMaquina(
  dias: DiaMaquina[],
  hoje: string,
  opcaoDeBase: OpcaoBase = 1
): Desvio[] {
  if (dias.length === 0) return [];

  const janelaBase = janelaDaOpcao(hoje, opcaoDeBase);
  const corteRecente = new Date(`${hoje}T12:00:00Z`);
  corteRecente.setUTCDate(corteRecente.getUTCDate() - (JANELA_RECENTE_DIAS - 1));
  const inicioRecente = corteRecente.toISOString().slice(0, 10);

  const recente = janelaVazia();
  const base = janelaVazia();
  for (const d of dias) {

    if (d.dia >= inicioRecente && d.dia <= hoje) acumular(recente, d);
    else if (d.dia >= janelaBase.de && d.dia <= janelaBase.ate) acumular(base, d);
  }

  if (recente.ops.size < MINIMO_OPS_RECENTE || base.ops.size < MINIMO_OPS_BASE) return [];

  const rotuloBase = janelaBase.rotulo;
  const rotuloRecente = `últimos ${JANELA_RECENTE_DIAS} dias`;
  const comum = {
    rotuloRecente,
    rotuloBase,
    opsRecente: recente.ops.size,
    opsBase: base.ops.size,
  };

  const desvios: Desvio[] = [];

  const porOp = (j: Janela, min: number) => min / j.ops.size;

  const setupR = porOp(recente, recente.setupMin);
  const setupB = porOp(base, base.setupMin);
  if (
    setupB > 0 &&
    setupR - setupB >= PIORA_ABSOLUTA_MINIMA_MIN_OP &&
    (setupR - setupB) / setupB >= PIORA_RELATIVA_MINIMA
  ) {
    desvios.push({
      metrica: "setup",
      rotulo: "Setup por OP",
      recente: arred(setupR),
      base: arred(setupB),
      piora: (setupR - setupB) / setupB,
      unidade: "min/OP",
      ...comum,
    });
  }

  const paradaR = porOp(recente, recente.paradaMin);
  const paradaB = porOp(base, base.paradaMin);
  if (
    paradaB > 0 &&
    paradaR - paradaB >= PIORA_ABSOLUTA_MINIMA_MIN_OP &&
    (paradaR - paradaB) / paradaB >= PIORA_RELATIVA_MINIMA
  ) {
    desvios.push({
      metrica: "parada",
      rotulo: "Parada de produção por OP",
      recente: arred(paradaR),
      base: arred(paradaB),
      piora: (paradaR - paradaB) / paradaB,
      unidade: "min/OP",
      ...comum,
    });
  }

  const maiores = [...base.minutosPorMotivo.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MOTIVOS_NO_RADAR);
  for (const [motivo, minBase] of maiores) {
    const mB = minBase / base.ops.size;
    const mR = (recente.minutosPorMotivo.get(motivo) ?? 0) / recente.ops.size;
    if (mB > 0 && mR - mB >= PIORA_ABSOLUTA_MINIMA_MIN_OP && (mR - mB) / mB >= PIORA_RELATIVA_MINIMA) {

      if (motivo.toUpperCase().includes("SETUP")) continue;
      desvios.push({
        metrica: motivo,
        rotulo: motivo,
        recente: arred(mR),
        base: arred(mB),
        piora: (mR - mB) / mB,
        unidade: "min/OP",
        ...comum,
      });
    }
  }

  const velR = recente.produzindoMin > 0 ? recente.pecas / recente.produzindoMin : 0;
  const velB = base.produzindoMin > 0 ? base.pecas / base.produzindoMin : 0;
  if (
    velB > 0 &&
    velR > 0 &&
    velB - velR >= PIORA_ABSOLUTA_MINIMA_M_MIN &&
    (velB - velR) / velB >= PIORA_RELATIVA_MINIMA
  ) {
    desvios.push({
      metrica: "velocidade",
      rotulo: "Velocidade produzindo",
      recente: arred(velR),
      base: arred(velB),
      piora: (velB - velR) / velB,
      unidade: "pç/min",
      ...comum,
    });
  }

  return desvios.sort((a, b) => b.piora - a.piora);
}

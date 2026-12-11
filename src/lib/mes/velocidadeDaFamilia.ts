import type { OpDaMaquina } from "./eficiencia";
import { opMedeVelocidade } from "./eficiencia";

import { familiaDaOp, type MapaDeFamilias } from "./familiaDoDw";

export type FamiliaMedida = {
  familia: string;

  vel: number;
  ops: number;
  minutos: number;
};

export const MINIMO_OPS_FAMILIA = 3;
export const MINIMO_MIN_FAMILIA = 60;

export const MINIMO_PREFIXO = 4;

export const TAMANHO_DE_TRUNCAMENTO = 16;

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

export function familiasDaMaquina(
  ops: OpDaMaquina[],
  maquina: string,
  mapa?: MapaDeFamilias | null
): FamiliaMedida[] {
  const soma = new Map<string, { pecas: number; minutos: number; ops: number }>();
  for (const o of ops) {
    if (o.maquina !== maquina) continue;
    if (!opMedeVelocidade(o) || !o.item) continue;
    const fam = familiaDaOp(mapa, o.ordem, o.item).familia;
    if (!fam) continue;
    const f = soma.get(fam) ?? { pecas: 0, minutos: 0, ops: 0 };
    f.pecas += o.pecas;
    f.minutos += o.minutosProduzindo;
    f.ops += 1;
    soma.set(fam, f);
  }
  return [...soma.entries()]
    .map(([familia, f]) => ({
      familia,
      vel: Math.round((f.pecas / f.minutos) * 10) / 10,
      ops: f.ops,
      minutos: Math.round(f.minutos),
    }))
    .sort((a, b) => b.minutos - a.minutos);
}

export function velocidadeDaMaquina(
  ops: OpDaMaquina[],
  maquina: string
): { vel: number; ops: number; minutos: number; pecas: number } | null {
  let pecas = 0;
  let minutos = 0;
  let n = 0;
  for (const o of ops) {
    if (o.maquina !== maquina) continue;
    if (!opMedeVelocidade(o)) continue;
    pecas += o.pecas;
    minutos += o.minutosProduzindo;
    n += 1;
  }
  if (minutos <= 0) return null;
  return {
    vel: Math.round((pecas / minutos) * 10) / 10,
    ops: n,
    minutos: Math.round(minutos),
    pecas: Math.round(pecas),
  };
}

export type BaldeDeTempoFamilia = "semana" | "mes";

export type PontoDeVelocidade = {

  chave: string;
  rotulo: string;

  valores: Record<string, number>;

  ops: Record<string, number>;
};

function segundaDaSemana(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  const desloca = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - desloca);
  return d.toISOString().slice(0, 10);
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function rotuloDoBalde(chave: string, balde: BaldeDeTempoFamilia): string {
  if (balde === "mes") {
    const m = Number(chave.slice(5, 7)) - 1;
    return `${MESES_CURTOS[m] ?? chave}/${chave.slice(2, 4)}`;
  }
  return `${chave.slice(8, 10)}/${chave.slice(5, 7)}`;
}

export function tendenciaDeVelocidade(
  ops: OpDaMaquina[],
  maquina: string,
  familias: string[],
  balde: BaldeDeTempoFamilia,
  mapa?: MapaDeFamilias | null
): PontoDeVelocidade[] {
  const alvo = new Set(familias);
  type Acc = { pecas: number; minutos: number; ops: number };
  const porBalde = new Map<string, Map<string, Acc>>();

  for (const o of ops) {
    if (o.maquina !== maquina) continue;
    if (!opMedeVelocidade(o)) continue;
    const fam = familiaDaOp(mapa, o.ordem, o.item ?? "").familia;
    if (!fam || !alvo.has(fam)) continue;

    const chave = balde === "mes" ? o.dia.slice(0, 7) : segundaDaSemana(o.dia);
    let porFam = porBalde.get(chave);
    if (!porFam) {
      porFam = new Map();
      porBalde.set(chave, porFam);
    }
    const a = porFam.get(fam) ?? { pecas: 0, minutos: 0, ops: 0 };
    a.pecas += o.pecas;
    a.minutos += o.minutosProduzindo;
    a.ops += 1;
    porFam.set(fam, a);
  }

  return [...porBalde.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([chave, porFam]) => {
      const valores: Record<string, number> = {};
      const nOps: Record<string, number> = {};
      for (const [fam, a] of porFam) {
        valores[fam] = Math.round((a.pecas / a.minutos) * 10) / 10;
        nOps[fam] = a.ops;
      }
      return { chave, rotulo: rotuloDoBalde(chave, balde), valores, ops: nOps };
    });
}

export const MEDIA_DA_MAQUINA = "Média da máquina";

export function comMediaDaMaquina(
  pontos: PontoDeVelocidade[],
  ops: OpDaMaquina[],
  maquina: string,
  balde: BaldeDeTempoFamilia
): PontoDeVelocidade[] {
  type Acc = { pecas: number; minutos: number; ops: number };
  const porBalde = new Map<string, Acc>();
  for (const o of ops) {
    if (o.maquina !== maquina) continue;
    if (!opMedeVelocidade(o)) continue;
    const chave = balde === "mes" ? o.dia.slice(0, 7) : segundaDaSemana(o.dia);
    const a = porBalde.get(chave) ?? { pecas: 0, minutos: 0, ops: 0 };
    a.pecas += o.pecas;
    a.minutos += o.minutosProduzindo;
    a.ops += 1;
    porBalde.set(chave, a);
  }
  const porChave = new Map(pontos.map((p) => [p.chave, p]));
  for (const [chave, a] of porBalde) {
    const p = porChave.get(chave) ?? { chave, rotulo: rotuloDoBalde(chave, balde), valores: {}, ops: {} };
    p.valores = { ...p.valores, [MEDIA_DA_MAQUINA]: Math.round((a.pecas / a.minutos) * 10) / 10 };
    p.ops = { ...p.ops, [MEDIA_DA_MAQUINA]: a.ops };
    porChave.set(chave, p);
  }
  return [...porChave.values()].sort((a, b) => a.chave.localeCompare(b.chave));
}

export function familiaDoItemProgramado(
  familias: FamiliaMedida[],
  itemErp: string
): FamiliaMedida | null {
  const alvo = norm(itemErp);
  if (!alvo) return null;

  let melhor: FamiliaMedida | null = null;
  for (const f of familias) {
    const fam = norm(f.familia);
    if (fam.length < MINIMO_PREFIXO) continue;
    if (f.ops < MINIMO_OPS_FAMILIA || f.minutos < MINIMO_MIN_FAMILIA) continue;
    if (!alvo.startsWith(fam)) continue;

    const proximo = alvo.charAt(fam.length);
    const naFronteira = proximo === "" || proximo === " ";
    if (!naFronteira && fam.length < TAMANHO_DE_TRUNCAMENTO) continue;
    if (melhor === null || fam.length > norm(melhor.familia).length) melhor = f;
  }
  return melhor;
}

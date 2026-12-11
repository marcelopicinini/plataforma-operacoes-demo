import type { EventoCru } from "./eficiencia";

import { mediana } from "./eficiencia";
import { ehOrdemReal, MINIMO_PARA_CONTAR_MIN } from "./paradas";

export type ParametrosMedidos = {
  maquina: string;

  velocidade: number | null;

  paradaMioloPorOp: number | null;

  trocaDeMatrizMediana: number | null;
  trocasDeMatriz: number;

  sugestaoMesmaFerramenta: number | null;

  sugestaoTroca: number | null;

  ajusteAcabamentoPorOp: number | null;
  rompimentoPorOp: number | null;

  viradaMin: number | null;
  viradasMedidas: number;

  producaoComecaMin: number | null;

  producaoTerminaMin: number | null;

  diasMedidos: number;
  ops: number;
};

export type JornadaDaMaquina = { inicioMin: number; fimMin: number };

export const MINIMO_DIAS_PARA_MEDIR = 15;
export const MINIMO_VIRADAS_PARA_MEDIR = 5;
export const MINIMO_TROCAS_PARA_MEDIR = 5;

function relogio(iso: string): { dia: string; minuto: number } | null {
  const m = iso.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  return { dia: m[1], minuto: Number(m[2]) * 60 + Number(m[3]) };
}

function diaSeguinte(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const arred = (n: number, casas = 1) => {
  const f = 10 ** casas;
  return Math.round(n * f) / f;
};

function ehTrocaDeMatriz(e: EventoCru): boolean {
  return (e.parada_nome ?? "").toLowerCase().includes("troca de ferramenta");
}

export function medirParametros(
  eventos: EventoCru[],
  maquina: string,
  jornada: JornadaDaMaquina,
  pecasLimposPorOp: Map<string, { pecas: number; minutosProduzindo: number }>
): ParametrosMedidos {
  type Parada = {
    inicioMin: number;
    fimMin: number;
    troca: boolean;
    duracao: number;

    nome: string;
  };
  type Dia = {
    minProduzindo: number;
    primeiraProducao: number;
    fimUltimaProducao: number;
    ops: Set<string>;
    producoes: { inicioMin: number; fimMin: number; ordem: string }[];
    paradas: Parada[];
  };
  const dias = new Map<string, Dia>();

  for (const e of eventos) {
    if ((e.recurso ?? "").trim() !== maquina) continue;
    const ini = relogio(e.inicio);
    if (!ini) continue;
    const dur = Number(e.duracao_min ?? 0);
    const estado = (e.estado ?? "").toUpperCase();
    const ordem = String(e.ordem ?? "").trim();

    let d = dias.get(ini.dia);
    if (!d) {
      d = {
        minProduzindo: 0,
        primeiraProducao: 24 * 60,
        fimUltimaProducao: 0,
        ops: new Set(),
        producoes: [],
        paradas: [],
      };
      dias.set(ini.dia, d);
    }

    if (ehOrdemReal(ordem)) d.ops.add(ordem);

    if (dur <= 0) continue;

    if (estado === "PRODUCAO") {
      d.minProduzindo += dur;
      if (ini.minuto < d.primeiraProducao) d.primeiraProducao = ini.minuto;
      if (ini.minuto + dur > d.fimUltimaProducao) d.fimUltimaProducao = ini.minuto + dur;
      if (ehOrdemReal(ordem)) {
        d.producoes.push({ inicioMin: ini.minuto, fimMin: ini.minuto + dur, ordem });
      }
    } else if (estado === "PARADA") {
      const tipo = (e.parada_tipo ?? "").toLowerCase();
      const nome = (e.parada_nome ?? "").toLowerCase();

      if (nome.includes("desconex") || tipo.includes("desconex")) continue;
      if (nome.includes("desconsiderado") || tipo.includes("desconsiderado")) continue;
      d.paradas.push({
        inicioMin: ini.minuto,
        fimMin: ini.minuto + dur,
        troca: ehTrocaDeMatriz(e),
        duracao: dur,
        nome,
      });
    }
  }

  const uteis = [...dias.entries()].filter(([, d]) => d.minProduzindo > 30);

  let pecas = 0;
  let minutos = 0;
  for (const { pecas: m, minutosProduzindo: min } of pecasLimposPorOp.values()) {
    if (m > 0 && min > 0) {
      pecas += m;
      minutos += min;
    }
  }
  const velocidade = minutos > 0 ? pecas / minutos : null;

  let mioloTotal = 0;
  let mioloTroca = 0;
  let mioloAjusteAcabamento = 0;
  let mioloRompimento = 0;
  const trocas: number[] = [];
  const comecos: number[] = [];
  const fins: number[] = [];
  const opsDoPeriodo = new Set<string>();

  for (const [, d] of uteis) {
    comecos.push(d.primeiraProducao);
    fins.push(d.fimUltimaProducao);
    for (const o of d.ops) opsDoPeriodo.add(o);
    for (const p of d.paradas) {
      const dentro = Math.max(
        0,
        Math.min(p.fimMin, d.fimUltimaProducao) - Math.max(p.inicioMin, d.primeiraProducao)
      );
      if (dentro <= 0) continue;
      mioloTotal += dentro;
      if (p.nome.includes("ajuste de cor")) mioloAjusteAcabamento += dentro;
      if (p.nome.includes("rompimento")) mioloRompimento += dentro;
      if (p.troca) {
        mioloTroca += dentro;

        if (p.duracao >= MINIMO_PARA_CONTAR_MIN) trocas.push(p.duracao);
      }
    }
  }

  const nOps = opsDoPeriodo.size;

  const paradaMiolo = nOps > 0 ? mioloTotal / nOps : null;
  const base = nOps > 0 ? (mioloTotal - mioloTroca) / nOps : null;
  const trocaMediana = trocas.length >= MINIMO_TROCAS_PARA_MEDIR ? mediana(trocas) : null;

  const custos: number[] = [];
  const ordenados = uteis.sort((a, b) => a[0].localeCompare(b[0]));
  for (let i = 0; i + 1 < ordenados.length; i++) {
    const [diaA, dA] = ordenados[i];
    const [diaB, dB] = ordenados[i + 1];
    if (diaSeguinte(diaA) !== diaB) continue;

    const ultima = dA.producoes.reduce(
      (mx, p) => (mx === null || p.fimMin > mx.fimMin ? p : mx),
      null as Dia["producoes"][number] | null
    );
    const primeira = dB.producoes.reduce(
      (mn, p) => (mn === null || p.inicioMin < mn.inicioMin ? p : mn),
      null as Dia["producoes"][number] | null
    );
    if (!ultima || !primeira || ultima.ordem !== primeira.ordem) continue;

    custos.push(
      Math.max(0, jornada.fimMin - ultima.fimMin) +
        Math.max(0, primeira.inicioMin - jornada.inicioMin)
    );
  }

  const temBase = uteis.length >= MINIMO_DIAS_PARA_MEDIR;
  return {
    maquina,
    velocidade: temBase && velocidade !== null ? arred(velocidade) : null,
    paradaMioloPorOp: temBase && paradaMiolo !== null ? arred(paradaMiolo) : null,
    trocaDeMatrizMediana: temBase && trocaMediana !== null ? arred(trocaMediana) : null,
    trocasDeMatriz: trocas.length,
    sugestaoMesmaFerramenta: temBase && base !== null ? arred(base) : null,
    sugestaoTroca:
      temBase && base !== null && trocaMediana !== null ? arred(base + trocaMediana) : null,
    ajusteAcabamentoPorOp: temBase && nOps > 0 ? arred(mioloAjusteAcabamento / nOps) : null,
    rompimentoPorOp: temBase && nOps > 0 ? arred(mioloRompimento / nOps) : null,

    viradaMin: custos.length >= MINIMO_VIRADAS_PARA_MEDIR ? Math.round(mediana(custos)) : null,
    viradasMedidas: custos.length,
    producaoComecaMin: temBase && comecos.length > 0 ? Math.round(mediana(comecos)) : null,
    producaoTerminaMin: temBase && fins.length > 0 ? Math.round(mediana(fins)) : null,
    diasMedidos: uteis.length,
    ops: nOps,
  };
}

import { erpSql } from "@/lib/erp/simulado/sql";
import type { ProducaoOpDia } from "./producao";
import type { MotivoDeOp } from "./reuniao";
import { SomaDePerda, juntarTotais, totaisVazios, type TotaisDePerda } from "../producao/perda";
import { itemEhLoteParcial } from "../loteParcial";
import { SomaDeLote } from "../producao/loteMedio";

export function sqlOpsSemRoteiro(desdeISO: string): string {
  return erpSql("sqlOpsSemRoteiro", { desdeISO });
}

export function sqlOpsSemRoteiroLista(desdeISO: string): string {
  return erpSql("sqlOpsSemRoteiroLista", { desdeISO });
}

export interface OpsSemRoteiro {
  dia: string;
  ops: number;
  pecas: number;

  cq?: number;

  fora?: number;
}

export interface OpSemRoteiro {
  op: number;
  item: string;
  descr: string;
  familia: string;

  dia: string;
  dep: string;

  pecas: number;

  fora?: number;
  qtdOrdem: number | null;
  estado: string | null;
}

export interface OpAnalisada {
  op: number;
  descr: string;
  familia: string;

  realizado: number;

  refugo: number;

  fora: number;

  perda: number;

  geral: number;

  pct: number | null;
  pctRefugo: number | null;
  pctFora: number | null;
  qtdOrdem: number | null;

  lote: number | null;

  dias: number;
  cq: number;
  estorno: number;

  loteParcial: boolean;
}

export interface FamiliaAnalisada {
  familia: string;
  geral: number;
  realizado: number;
  refugo: number;
  fora: number;

  perda: number;
  pct: number | null;

  loteMedio: number | null;
  lotes: number;
}

export interface MotivoAnalisado {
  motivo: string;
  pecas: number;
  ops: number;

  fatia: number;
}

export interface FaixaDeLote {
  faixa: string;
  lotes: number;
  geral: number;

  perda: number;
  pct: number | null;
}

export interface DiaAnalisado {
  dia: string;

  realizado: number;

  perda: number;
  lotes: number;
}

export interface Totais {
  geral: number;

  realizado: number;
  refugo: number;
  fora: number;

  perda: number;

  pct: number | null;
  pctRefugo: number | null;
  pctFora: number | null;
  lotes: number;

  loteMedioBi: number | null;

  loteMedioSemLoteParcial: number | null;

  lotesDeLoteParcial: number;
  qtdOrdem: number;
  cq: number;
  estorno: number;
}

export interface Analise {
  de: string;
  ate: string;
  totais: Totais;
  familias: FamiliaAnalisada[];
  ops: OpAnalisada[];
  motivos: MotivoAnalisado[];
  faixas: FaixaDeLote[];
}

function camposDe(t: TotaisDePerda) {
  return {
    realizado: t.bom,
    refugo: t.refugo,
    fora: t.fora,
    perda: t.refugo + t.fora,
    geral: t.bom + t.refugo + t.fora,
    pct: t.perda,
    pctRefugo: t.perdaRefugo,
    pctFora: t.perdaFora,
  };
}

export const ehLoteParcial = itemEhLoteParcial;

export const FAIXAS_DE_LOTE = [
  "até 100 pç",
  "100 a 200 pç",
  "200 a 400 pç",
  "400 a 600 pç",
  "600 a 800 pç",
  "800 pç ou mais",
  "lote parcial",
  "sem lote no roteiro",
] as const;

export function faixaDoLote(lote: number | null, loteParcial: boolean): (typeof FAIXAS_DE_LOTE)[number] {
  if (loteParcial) return "lote parcial";
  if (lote === null || !(lote > 0)) return "sem lote no roteiro";
  if (lote < 100) return "até 100 pç";
  if (lote < 200) return "100 a 200 pç";
  if (lote < 400) return "200 a 400 pç";
  if (lote < 600) return "400 a 600 pç";
  if (lote < 800) return "600 a 800 pç";
  return "800 pç ou mais";
}

export function analisar(
  linhas: readonly ProducaoOpDia[],
  motivos: readonly MotivoDeOp[],
  de: string,
  ate: string
): Analise {

  const porOp = new Map<number, { soma: SomaDePerda; base: ProducaoOpDia; cq: number; estorno: number; dias: number }>();
  for (const l of linhas) {
    if (l.dia < de || l.dia > ate) continue;
    let o = porOp.get(l.op);
    if (!o) {
      o = { soma: new SomaDePerda(), base: l, cq: 0, estorno: 0, dias: 0 };
      porOp.set(l.op, o);
    }
    o.soma.somar(l);
    o.cq += l.cq || 0;
    o.estorno += l.estorno || 0;
    o.dias += 1;
  }
  const totaisDaOp = new Map<number, TotaisDePerda>();
  const ops: OpAnalisada[] = [...porOp.values()].map((o) => {
    const t = o.soma.totais;
    totaisDaOp.set(o.base.op, t);
    return {
      op: o.base.op,
      descr: o.base.descr,
      familia: (o.base.familia || "").trim() || "(sem família no cadastro)",
      ...camposDe(t),
      qtdOrdem: o.base.qtdOrdem ?? null,
      lote: o.base.lote ?? null,
      dias: o.dias,
      cq: o.cq,
      estorno: o.estorno,
      loteParcial: ehLoteParcial(o.base.descr),
    };
  });
  ops.sort((a, b) => b.geral - a.geral || a.op - b.op);

  const porFamilia = new Map<string, { t: TotaisDePerda; lotes: number; lote: SomaDeLote }>();
  const loteTotal = new SomaDeLote();
  for (const o of ops) {
    const f = porFamilia.get(o.familia) ?? { t: totaisVazios(), lotes: 0, lote: new SomaDeLote() };
    f.t = juntarTotais(f.t, totaisDaOp.get(o.op)!);
    f.lotes += 1;
    for (const l of [f.lote, loteTotal]) {
      l.contarOp(o.op, o.descr, o.qtdOrdem);
      l.somarGeral(o.descr, o.geral);
    }
    porFamilia.set(o.familia, f);
  }
  const familias: FamiliaAnalisada[] = [...porFamilia.entries()]
    .map(([familia, f]) => {
      const c = camposDe(f.t);
      return { familia, geral: c.geral, realizado: c.realizado, refugo: c.refugo, fora: c.fora, perda: c.perda, pct: c.pct, lotes: f.lotes, loteMedio: f.lote.loteMedioComoOBi };
    })
    .sort((a, b) => b.geral - a.geral || a.familia.localeCompare(b.familia));

  let todas = totaisVazios();
  for (const t of totaisDaOp.values()) todas = juntarTotais(todas, t);
  const c = camposDe(todas);
  const qtdOrdem = ops.reduce((s, o) => s + (o.qtdOrdem ?? 0), 0);
  const totais: Totais = {
    ...c,
    lotes: ops.length,
    loteMedioBi: loteTotal.loteMedioComoOBi,
    loteMedioSemLoteParcial: loteTotal.loteMedio,
    lotesDeLoteParcial: loteTotal.lotesDeLoteParcial,
    qtdOrdem,
    cq: ops.reduce((s, o) => s + o.cq, 0),
    estorno: ops.reduce((s, o) => s + o.estorno, 0),
  };
  const refugo = c.refugo;

  const porMotivo = new Map<string, { pecas: number; ops: Set<number> }>();
  for (const m of motivos) {
    if (!porOp.has(m.op)) continue;
    const atual = porMotivo.get(m.motivo) ?? { pecas: 0, ops: new Set<number>() };
    atual.pecas += m.pecas || 0;
    atual.ops.add(m.op);
    porMotivo.set(m.motivo, atual);
  }
  const motivosDaJanela: MotivoAnalisado[] = [...porMotivo.entries()]
    .map(([motivo, v]) => ({ motivo, pecas: v.pecas, ops: v.ops.size, fatia: refugo > 0 ? v.pecas / refugo : 0 }))
    .sort((a, b) => b.pecas - a.pecas || a.motivo.localeCompare(b.motivo));

  const porFaixa = new Map<string, { t: TotaisDePerda; lotes: number }>();
  for (const o of ops) {
    const nome = faixaDoLote(o.lote, o.loteParcial);
    const f = porFaixa.get(nome) ?? { t: totaisVazios(), lotes: 0 };
    f.t = juntarTotais(f.t, totaisDaOp.get(o.op)!);
    f.lotes += 1;
    porFaixa.set(nome, f);
  }
  const faixas: FaixaDeLote[] = FAIXAS_DE_LOTE.filter((f) => porFaixa.has(f)).map((faixa) => {
    const v = porFaixa.get(faixa)!;
    const cf = camposDe(v.t);
    return { faixa, lotes: v.lotes, geral: cf.geral, perda: cf.perda, pct: cf.pct };
  });

  return { de, ate, totais, familias, ops, motivos: motivosDaJanela, faixas };
}

export function serieDiaria(linhas: readonly ProducaoOpDia[], de: string, ate: string): DiaAnalisado[] {

  const porDia = new Map<string, SomaDePerda>();
  for (const l of linhas) {
    if (l.dia < de || l.dia > ate) continue;
    const s = porDia.get(l.dia) ?? new SomaDePerda();
    s.somar(l);
    porDia.set(l.dia, s);
  }
  return [...porDia.entries()]
    .map(([dia, s]) => {
      const t = s.totais;
      return { dia, realizado: t.bom, perda: t.refugo + t.fora, lotes: t.ops };
    })
    .sort((a, b) => a.dia.localeCompare(b.dia));
}

export function diasComProducao(linhas: readonly ProducaoOpDia[]): string[] {
  return [...new Set(linhas.map((l) => l.dia))].sort().reverse();
}

export function ultimoDiaAntesDe(linhas: readonly ProducaoOpDia[], hojeISO: string): string | null {
  return diasComProducao(linhas).find((d) => d < hojeISO) ?? null;
}

export function mesesComProducao(linhas: readonly ProducaoOpDia[]): string[] {
  return [...new Set(linhas.map((l) => l.dia.slice(0, 7)))].sort().reverse();
}

export function somarSemRoteiro(
  semRoteiro: readonly OpsSemRoteiro[],
  de: string,
  ate: string
): { ops: number; pecas: number; cq: number; fora: number } {
  let ops = 0;
  let pecas = 0;
  let cq = 0;
  let fora = 0;
  for (const s of semRoteiro) {
    if (s.dia < de || s.dia > ate) continue;
    ops += s.ops || 0;
    pecas += s.pecas || 0;
    cq += s.cq || 0;
    fora += s.fora || 0;
  }
  return { ops, pecas, cq, fora };
}

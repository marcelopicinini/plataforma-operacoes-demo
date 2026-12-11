import type { MotivoDeOp } from "./reuniao";
import { SomaDePerda, juntarTotais, totaisVazios, type PerdaAberta, type TotaisDePerda } from "../producao/perda";

export interface LinhaDaAbaPerdas {
  dia: string;
  op: number;
  descr: string;
  familia: string;

  aprov: number;

  refug: number;

  fora?: number;
}

export const SEM_MOTIVO = "(sem motivo apontado)";

export interface PerdaDaOp extends PerdaAberta {
  op: string;
  item: string;
  familia: string;

  refugo: number;

  fora: number;

  perdido: number;

  realizado: number;

  geral: number;

  motivos: { motivo: string; pecas: number }[];

  motivoPrincipal: string | null;
}

export interface ResumoDePerdas extends PerdaAberta {

  ops: PerdaDaOp[];

  bom: number;
  refugo: number;
  fora: number;

  opsQueProduziram: number;

  motivos: { motivo: string; pecas: number; ops: number; fatia: number }[];

  familias: ({ familia: string; refugo: number; fora: number; perdido: number; realizado: number; ops: number } & PerdaAberta)[];
}

const TOLERANCIA_DOS_MOTIVOS = 0.5;

export function resumirPerdas(
  linhas: readonly LinhaDaAbaPerdas[],
  motivos: readonly MotivoDeOp[],
  de: string,
  ate: string
): ResumoDePerdas {
  const porOp = new Map<number, { soma: SomaDePerda; base: LinhaDaAbaPerdas }>();
  const geral = new SomaDePerda();
  for (const l of linhas) {
    if (l.dia < de || l.dia > ate) continue;
    geral.somar(l);
    let o = porOp.get(l.op);
    if (!o) {
      o = { soma: new SomaDePerda(), base: l };
      porOp.set(l.op, o);
    }
    o.soma.somar(l);
  }

  const motivosDaOp = new Map<number, Map<string, number>>();
  for (const m of motivos) {
    if (!porOp.has(m.op)) continue;
    const mapa = motivosDaOp.get(m.op) ?? new Map<string, number>();
    const nome = String(m.motivo ?? "").trim() || SEM_MOTIVO;
    mapa.set(nome, (mapa.get(nome) ?? 0) + (Number(m.pecas) || 0));
    motivosDaOp.set(m.op, mapa);
  }

  const ops: PerdaDaOp[] = [];
  for (const [op, o] of porOp) {
    const t = o.soma.totais;
    if (!(t.refugo + t.fora > 0)) continue;
    const mapa = new Map(motivosDaOp.get(op) ?? []);

    const explicado = [...mapa.values()].reduce((s, x) => s + x, 0);
    if (t.refugo - explicado > TOLERANCIA_DOS_MOTIVOS) mapa.set(SEM_MOTIVO, (mapa.get(SEM_MOTIVO) ?? 0) + (t.refugo - explicado));
    const lista = [...mapa.entries()]
      .map(([motivo, pecas]) => ({ motivo, pecas }))
      .filter((m) => m.pecas > 0)
      .sort((a, b) => b.pecas - a.pecas);
    ops.push({
      op: String(op),
      item: o.base.descr || "(item não encontrado)",
      familia: (o.base.familia || "").trim() || "(sem família no cadastro)",
      refugo: t.refugo,
      fora: t.fora,
      perdido: t.refugo + t.fora,
      realizado: t.bom,
      geral: t.bom + t.refugo + t.fora,
      perda: t.perda,
      perdaRefugo: t.perdaRefugo,
      perdaFora: t.perdaFora,
      motivos: lista,
      motivoPrincipal: lista[0]?.motivo ?? null,
    });
  }
  ops.sort((a, b) => b.perdido - a.perdido);

  const t = geral.totais;
  const porMotivo = new Map<string, { pecas: number; ops: Set<string> }>();
  for (const o of ops) {
    for (const m of o.motivos) {
      const atual = porMotivo.get(m.motivo) ?? { pecas: 0, ops: new Set<string>() };
      atual.pecas += m.pecas;
      atual.ops.add(o.op);
      porMotivo.set(m.motivo, atual);
    }
  }
  const motivosDoPeriodo = [...porMotivo.entries()]
    .map(([motivo, v]) => ({ motivo, pecas: v.pecas, ops: v.ops.size, fatia: t.refugo > 0 ? v.pecas / t.refugo : 0 }))
    .sort((a, b) => b.pecas - a.pecas);

  const porFamilia = new Map<string, TotaisDePerda>();
  for (const [, o] of porOp) {
    const familia = (o.base.familia || "").trim() || "(sem família no cadastro)";
    porFamilia.set(familia, juntarTotais(porFamilia.get(familia) ?? totaisVazios(), o.soma.totais));
  }
  const familias = [...porFamilia.entries()]
    .filter(([, f]) => f.refugo + f.fora > 0)
    .map(([familia, f]) => ({
      familia,
      refugo: f.refugo,
      fora: f.fora,
      perdido: f.refugo + f.fora,
      realizado: f.bom,
      ops: f.ops,
      perda: f.perda,
      perdaRefugo: f.perdaRefugo,
      perdaFora: f.perdaFora,
    }))
    .sort((a, b) => b.perdido - a.perdido);

  return {
    ops,
    bom: t.bom,
    refugo: t.refugo,
    fora: t.fora,
    perda: t.perda,
    perdaRefugo: t.perdaRefugo,
    perdaFora: t.perdaFora,
    opsQueProduziram: t.ops,
    motivos: motivosDoPeriodo,
    familias,
  };
}

export const CORTE_DO_RELATORIO = 0.05;

export function acimaDoCorte(ops: PerdaDaOp[], corte = CORTE_DO_RELATORIO): PerdaDaOp[] {
  return ops.filter((o) => o.perda !== null && o.perda > corte);
}

export function ultimoDiaComProducao(linhas: readonly { dia: string }[], hojeISO: string): string | null {
  let melhor: string | null = null;
  for (const l of linhas) {
    if (l.dia >= hojeISO) continue;
    if (melhor === null || l.dia > melhor) melhor = l.dia;
  }
  return melhor;
}

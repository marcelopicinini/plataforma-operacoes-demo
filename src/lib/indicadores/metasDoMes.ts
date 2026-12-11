import { itemEhLoteParcial } from "@/lib/loteParcial";

export const META_RECLAMACOES = 0.0175;
export const META_PERDA = 0.045;

export const VELOCIDADE_PLENA = 16;

export function opsComAcabado(producao: readonly { dia: string; op: number; aprov: number }[], de: string, ate: string): number {
  const ops = new Set<number>();
  for (const p of producao) if (p.dia >= de && p.dia <= ate && p.aprov > 0) ops.add(p.op);
  return ops.size;
}

export function pecasBonsDeLoteCompleto(producao: readonly { dia: string; descr: string; aprov: number }[], de: string, ate: string): number {
  let t = 0;
  for (const p of producao) if (p.dia >= de && p.dia <= ate && !itemEhLoteParcial(p.descr)) t += p.aprov;
  return t;
}

export const UNIDADE_DA_META = "Venda Direta";
const ehDaMeta = (unidade: string | null | undefined) => (unidade ?? "").trim().toLowerCase() === UNIDADE_DA_META.toLowerCase();

export function procedentesNoPeriodo(
  reclamacoes: readonly { id?: string; ocorrencia: string | null; abertaEm: string | null; procede: string; unidade?: string | null }[],
  de: string,
  ate: string
): number {

  const vale = reclamacoes.filter((r) => {
    const dia = r.ocorrencia ?? r.abertaEm ?? "";
    return r.procede === "sim" && dia >= de && dia <= ate && (r.unidade === undefined || ehDaMeta(r.unidade));
  });
  return new Set(vale.map((r, i) => r.id ?? `#${i}`)).size;
}

export interface Meta {
  valor: number | null;
  meta: number;

  bateu: boolean | null;
}

const fracao = (a: number, b: number) => (b > 0 ? a / b : null);

export function metaDeReclamacoes(procedentes: number, ops: number): Meta {
  const valor = fracao(procedentes, ops);
  return { valor, meta: META_RECLAMACOES, bateu: valor === null ? null : valor <= META_RECLAMACOES };
}

export function metaDePerda(perda: number | null): Meta {
  return { valor: perda, meta: META_PERDA, bateu: perda === null ? null : perda < META_PERDA };
}

export function eficienciaPlena(pecasBons: number, minutosLigado: number): { valor: number | null; pecasPossiveis: number } {
  const pecasPossiveis = minutosLigado * VELOCIDADE_PLENA;
  return { valor: fracao(pecasBons, pecasPossiveis), pecasPossiveis };
}

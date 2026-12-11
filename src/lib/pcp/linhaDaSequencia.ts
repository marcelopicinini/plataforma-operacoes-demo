import type { OperacaoSequencia } from "./useSequencia";

export function paraOperacao(r: Record<string, unknown>): OperacaoSequencia {
  return {
    id: r.id as string,
    op: r.op as string,
    seq: Number(r.seq),
    centro: r.centro as string,
    descricao: r.descricao as string,
    item: (r.item as string | null) ?? "",
    cliente: (r.cliente as string | null) ?? "",
    ferramenta: (r.ferramenta as string | null) ?? "",
    qtd: Number(r.qtd ?? 0),
    dtTermino: (r.dt_termino as string | null) ?? "",
    posicao: Number(r.posicao),
    estado: (r.estado as OperacaoSequencia["estado"]) ?? "nova",
    fixada: !!r.fixada,
    origem: (r.origem as OperacaoSequencia["origem"]) ?? "erp",
    roteiroMudouEm: (r.roteiro_mudou_em as string | null | undefined) ?? null,
    criadoEm: (r.criado_em as string | null | undefined) ?? null,
  };
}

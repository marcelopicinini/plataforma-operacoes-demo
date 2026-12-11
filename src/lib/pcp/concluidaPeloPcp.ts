import type { MaquinaProgramacao } from "./parse";
import { chaveDaOperacao } from "./conciliar";

export interface ConcluidaPeloPcp {
  id: string;
  op: string;
  seq: string | number;
  centro: string;

  concluidaEm: string;
}

export function concluidasQueValem(lista: readonly ConcluidaPeloPcp[], importadoEmIso: string | null | undefined): Set<string> {
  const desde = importadoEmIso ? new Date(importadoEmIso).getTime() : null;
  const fora = new Set<string>();
  for (const c of lista) {
    const quando = new Date(c.concluidaEm).getTime();
    if (desde === null || !Number.isFinite(desde) || (Number.isFinite(quando) && quando >= desde)) fora.add(chaveDaOperacao(c.op, c.seq));
  }
  return fora;
}

export function semAsConcluidasPeloPcp(maquinas: MaquinaProgramacao[], chaves: ReadonlySet<string>): MaquinaProgramacao[] {
  if (chaves.size === 0) return maquinas;
  return maquinas.map((m) => {
    const itens = m.itens.filter((i) => !chaves.has(chaveDaOperacao(i.op, i.seq)));
    return itens.length === m.itens.length ? m : { ...m, itens };
  });
}

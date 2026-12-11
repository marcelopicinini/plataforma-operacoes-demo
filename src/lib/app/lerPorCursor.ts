export interface CursorDaSincronia {
  atualizadoEm: string | null;
  id: string;
}

type ErroDoBanco = { code?: string; message: string };
type Resposta = { data: unknown[] | null; error: ErroDoBanco | null };

export type LidoPorCursor<T> =
  | { ok: true; linhas: T[]; paginas: number }
  | { ok: false; erro: ErroDoBanco };

export const POR_PAGINA_DO_CURSOR = 1000;

export const MAXIMO_PAGINAS_DO_CURSOR = 200;

const aspas = (v: string) => `"${v.replace(/["\\]/g, "\\$&")}"`;

export function filtroDepoisDe(c: CursorDaSincronia): string {
  if (c.atualizadoEm === null) return `and(atualizado_em.is.null,id.gt.${aspas(c.id)})`;
  const a = aspas(c.atualizadoEm);
  return `atualizado_em.gt.${a},and(atualizado_em.eq.${a},id.gt.${aspas(c.id)}),atualizado_em.is.null`;
}

export async function lerPorCursor<T extends { id: string; atualizado_em?: string | null }>(
  pedir: (depoisDe: CursorDaSincronia | null, porPagina: number) => PromiseLike<Resposta>,
  opcoes: { porPagina?: number; maximoPaginas?: number } = {}
): Promise<LidoPorCursor<T>> {
  const porPagina = opcoes.porPagina ?? POR_PAGINA_DO_CURSOR;
  const maximo = opcoes.maximoPaginas ?? MAXIMO_PAGINAS_DO_CURSOR;
  const linhas: T[] = [];
  let cursor: CursorDaSincronia | null = null;
  for (let p = 0; p < maximo; p++) {
    const r = await pedir(cursor, porPagina);
    if (r.error) return { ok: false, erro: r.error };
    const lote = (r.data ?? []) as T[];
    linhas.push(...lote);
    if (lote.length < porPagina) return { ok: true, linhas, paginas: p + 1 };
    const ultima = lote[lote.length - 1];
    cursor = { atualizadoEm: ultima.atualizado_em ?? null, id: String(ultima.id) };
  }
  return {
    ok: false,
    erro: { message: `mais de ${maximo * porPagina} linhas mudaram desde a última sincronia (passou do teto de páginas)` },
  };
}

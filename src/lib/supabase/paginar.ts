type Resposta<T> = {
  data: T[] | null;
  count?: number | null;
  error: { code?: string; message: string } | null;
};

export type Paginado<T> =
  | { ok: true; linhas: T[]; paginas: number; truncou: false }
  | { ok: true; linhas: T[]; paginas: number; truncou: true }
  | { ok: false; erro: { code?: string; message: string } };

const POR_PAGINA = 1000;

const MAXIMO_PAGINAS = 60;

const PAGINAS_POR_LEVA = 4;

export async function lerPaginado<T>(
  consultar: (de: number, ate: number, comContagem: boolean) => PromiseLike<Resposta<T>>,
  opcoes: { porPagina?: number; maximoPaginas?: number } = {}
): Promise<Paginado<T>> {
  const porPagina = opcoes.porPagina ?? POR_PAGINA;
  const maximo = opcoes.maximoPaginas ?? MAXIMO_PAGINAS;

  const primeira = await consultar(0, porPagina - 1, true);
  if (primeira.error) return { ok: false, erro: primeira.error };

  const linhas = [...(primeira.data ?? [])];

  if (primeira.count == null) {
    if (linhas.length < porPagina) return { ok: true, linhas, paginas: 1, truncou: false };
    for (let p = 1; p < maximo; p++) {
      const r = await consultar(p * porPagina, (p + 1) * porPagina - 1, false);
      if (r.error) return { ok: false, erro: r.error };
      const lote = r.data ?? [];
      linhas.push(...lote);
      if (lote.length < porPagina) return { ok: true, linhas, paginas: p + 1, truncou: false };
    }
    return { ok: true, linhas, paginas: maximo, truncou: true };
  }

  const paginasNecessarias = Math.ceil(primeira.count / porPagina);
  const paginas = Math.min(paginasNecessarias, maximo);
  if (paginas <= 1) {
    return { ok: true, linhas, paginas: 1, truncou: paginasNecessarias > maximo };
  }

  for (let inicio = 1; inicio < paginas; inicio += PAGINAS_POR_LEVA) {
    const nesta = Math.min(PAGINAS_POR_LEVA, paginas - inicio);
    const leva = await Promise.all(
      Array.from({ length: nesta }, (_, i) =>
        consultar((inicio + i) * porPagina, (inicio + i + 1) * porPagina - 1, false)
      )
    );
    for (const r of leva) {
      if (r.error) return { ok: false, erro: r.error };
      linhas.push(...(r.data ?? []));
    }
  }

  return { ok: true, linhas, paginas, truncou: paginasNecessarias > maximo };
}

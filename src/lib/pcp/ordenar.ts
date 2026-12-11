export interface ItemOrdenavel {
  id: string;
  posicao: number;
}

export function posicoesAoSoltar(
  fila: ItemOrdenavel[],
  idsMover: Set<string>,
  indiceAlvo: number
): Map<string, number> {
  const mover = fila
    .filter((o) => idsMover.has(o.id))
    .sort((a, b) => a.posicao - b.posicao);
  const resultado = new Map<string, number>();
  if (mover.length === 0) return resultado;

  const restantes = fila.filter((o) => !idsMover.has(o.id));

  let indice = restantes.length;
  for (let i = indiceAlvo; i < fila.length; i++) {
    if (idsMover.has(fila[i].id)) continue;
    indice = restantes.findIndex((o) => o.id === fila[i].id);
    break;
  }

  const antes = restantes[indice - 1];
  const depois = restantes[indice];
  const k = mover.length;

  for (let i = 0; i < k; i++) {
    let pos: number;
    if (!antes && !depois) pos = i;
    else if (!antes) pos = depois.posicao - (k - i);
    else if (!depois) pos = antes.posicao + i + 1;
    else pos = antes.posicao + ((depois.posicao - antes.posicao) / (k + 1)) * (i + 1);
    resultado.set(mover[i].id, pos);
  }
  return resultado;
}

export function filaApos(
  fila: ItemOrdenavel[],
  novas: Map<string, number>
): string[] {
  return [...fila]
    .map((o) => ({ ...o, posicao: novas.get(o.id) ?? o.posicao }))
    .sort((a, b) => a.posicao - b.posicao)
    .map((o) => o.id);
}

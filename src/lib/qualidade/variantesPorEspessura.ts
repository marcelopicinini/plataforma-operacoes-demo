const numero = (t: string) => Number(t.replace(",", "."));

export function espessurasDoProduto(produto: string | null | undefined): number[] {
  const sem = String(produto ?? "").replace(/\(\s*qt[^)]*\)/gi, " ");
  return [...sem.matchAll(/(?<![\d.,])(\d[.,]\d{1,2})(?![\d.,])/g)].map((m) => numero(m[1]));
}

export function variantesDaEspecificacao(spec: string | null | undefined): { espessura: number; texto: string }[] | null {
  const s = String(spec ?? "").trim();
  const partes: { espessura: number; texto: string }[] = [];
  let resto = 0;
  for (const m of s.matchAll(/\(\s*(\d[.,]\d{1,2})\s*\)/g)) {
    const texto = s.slice(resto, m.index).trim().replace(/^[/;,]\s*/, "").replace(/\s*[/;,]$/, "").trim();
    if (!texto || !/\d/.test(texto)) return null;
    partes.push({ espessura: numero(m[1]), texto });
    resto = m.index! + m[0].length;
  }
  if (partes.length < 2 || s.slice(resto).replace(/[.\s]/g, "")) return null;
  return partes;
}

export function especificacaoDaEspessura(spec: string | null, produto: string | null | undefined): string | null {
  const variantes = variantesDaEspecificacao(spec);
  if (!variantes) return spec;
  const doProduto = espessurasDoProduto(produto);
  const casam = variantes.filter((v) => doProduto.some((e) => Math.abs(e - v.espessura) < 1e-9));
  return casam.length === 1 ? casam[0].texto : spec;
}

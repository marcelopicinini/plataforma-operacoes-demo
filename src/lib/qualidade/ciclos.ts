export function textoDeCiclos(n: number | null | undefined): string {
  return n === null || n === undefined ? "" : `${n.toLocaleString("pt-BR")} ciclos`;
}

export function comCiclos(
  resultado: string,
  ciclos: number | null | undefined
): string {
  const c = textoDeCiclos(ciclos);
  if (!c) return resultado;
  if (!resultado || resultado === "—") return c;
  return `${c} · ${resultado}`;
}

const CICLOS_NA_FRENTE =
  /^\s*\d[\d.]*(?:\s*\/\s*\d[\d.]*)*\s*(?:mil\s*)?(?:ciclos?\b\s*[-–:·,]?|-(?=\s*(?:m[íi]n|m[áa]x|g\s*\d|grau)))\s*/i;

export function specSemCiclos(spec: string): string {
  return spec.replace(CICLOS_NA_FRENTE, "").trim();
}

export function especificacaoComCiclos(
  especificacao: string | null | undefined,
  ciclosPrevistos: number | null | undefined
): string {
  const c = textoDeCiclos(ciclosPrevistos);
  const frase = c ? specSemCiclos(especificacao ?? "") : (especificacao ?? "").trim();
  return [c, frase].filter(Boolean).join(" · ");
}

const UM_NUMERO_DE_CICLOS = /^\s*(\d{1,3}(?:\.\d{3})+|\d+)\s*(mil\s*)?ciclos?\b/i;

export function ciclosDaSpec(spec: string | null | undefined): number | null {
  const m = UM_NUMERO_DE_CICLOS.exec(spec ?? "");
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, "")) * (m[2] ? 1000 : 1);
  return n > 0 ? n : null;
}

export function ciclosDoTeste(t: { ciclosPrevistos?: number | null; especificacao?: string | null }): {
  ciclosPrevistos: number | null;
  especificacao: string | null;
} {
  const previsto = t.ciclosPrevistos ?? ciclosDaSpec(t.especificacao);
  const frase = t.especificacao ?? null;
  return {
    ciclosPrevistos: previsto,
    especificacao: previsto != null && frase ? specSemCiclos(frase) || null : frase,
  };
}

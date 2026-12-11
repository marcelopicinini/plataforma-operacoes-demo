export interface NumeroLido {

  valor: number | null;

  ambiguo: boolean;

  comoMilhar: number | null;

  comoDecimal: number | null;
}

const NADA: NumeroLido = { valor: null, ambiguo: false, comoMilhar: null, comoDecimal: null };

export function lerNumero(texto: string | number | null | undefined, ambiguoVira: "milhar" | "decimal" = "milhar"): NumeroLido {
  if (typeof texto === "number") return Number.isFinite(texto) ? { ...NADA, valor: texto } : NADA;
  const t = String(texto ?? "")
    .replace(/R\$|%/gi, "")
    .replace(/[\s ]/g, "");
  if (!/\d/.test(t) || !/^-?[\d.,]+$/.test(t)) return NADA;
  const negativo = t.startsWith("-");
  const corpo = negativo ? t.slice(1) : t;
  const sinal = (n: number) => (negativo ? -n : n);

  if (corpo.includes(",")) {
    const partes = corpo.split(",");
    if (partes.length > 2) return NADA;
    const [inteira, decimais] = partes;
    if (decimais.includes(".")) return NADA;
    if (inteira.includes(".") && !/^\d{1,3}(\.\d{3})+$/.test(inteira)) return NADA;
    const n = Number(`${inteira.replace(/\./g, "") || "0"}.${decimais || "0"}`);
    return Number.isFinite(n) ? { ...NADA, valor: sinal(n) } : NADA;
  }

  const pontos = (corpo.match(/\./g) ?? []).length;
  if (pontos > 1) {
    if (!/^\d{1,3}(\.\d{3})+$/.test(corpo)) return NADA;
    return { ...NADA, valor: sinal(Number(corpo.replace(/\./g, ""))) };
  }
  if (pontos === 1 && /^[1-9]\d{0,2}\.\d{3}$/.test(corpo)) {
    const comoMilhar = sinal(Number(corpo.replace(".", "")));
    const comoDecimal = sinal(Number(corpo));
    return { valor: ambiguoVira === "milhar" ? comoMilhar : comoDecimal, ambiguo: true, comoMilhar, comoDecimal };
  }
  const n = Number(corpo);
  return Number.isFinite(n) ? { ...NADA, valor: sinal(n) } : NADA;
}

export function numeroSemMilhar(n: number): string {
  return n.toLocaleString("pt-BR", { useGrouping: false, maximumFractionDigits: 6 });
}

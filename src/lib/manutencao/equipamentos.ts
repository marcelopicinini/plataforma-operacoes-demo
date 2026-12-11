export const EQUIPAMENTO_OUTROS = "Outros";

export function chaveEquipamento(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function numeracao(chave: string): string {
  return (chave.match(/\d+/g) ?? []).join(".");
}

function distancia(a: string, b: string, teto: number): number {
  if (Math.abs(a.length - b.length) > teto) return teto + 1;
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    let menorNaLinha = i;
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(atual[j - 1] + 1, anterior[j] + 1, anterior[j - 1] + custo);
      atual.push(v);
      if (v < menorNaLinha) menorNaLinha = v;
    }

    if (menorNaLinha > teto) return teto + 1;
    anterior = atual;
  }
  return anterior[b.length];
}

export function equipamentoConhecido(
  texto: string,
  conhecidos: string[]
): string | null {
  const chave = chaveEquipamento(texto);
  if (!chave) return null;
  return conhecidos.find((c) => chaveEquipamento(c) === chave) ?? null;
}

export function parecidos(texto: string, conhecidos: string[], limite = 4): string[] {
  const chave = chaveEquipamento(texto);
  if (chave.length < 2) return [];

  const teto = chave.length <= 4 ? 0 : chave.length <= 8 ? 1 : 2;
  const numero = numeracao(chave);

  const pontuados = conhecidos
    .map((c) => {
      const k = chaveEquipamento(c);
      if (!k || k === chave) return null;

      const outro = numeracao(k);
      if (numero && outro && numero !== outro) return null;

      if (k.includes(chave) || chave.includes(k)) return { c, peso: 0 };
      if (teto === 0) return null;
      const d = distancia(chave, k, teto);
      return d <= teto ? { c, peso: d } : null;
    })
    .filter((x): x is { c: string; peso: number } => x !== null);

  return pontuados
    .sort((a, b) => a.peso - b.peso || a.c.localeCompare(b.c, "pt-BR"))
    .slice(0, limite)
    .map((x) => x.c);
}

export function filtrarEquipamentos(texto: string, conhecidos: string[]): string[] {
  const palavras = texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (palavras.length === 0) return conhecidos;

  return conhecidos.filter((c) => {
    const alvo = c
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
    return palavras.every((p) => alvo.includes(p));
  });
}

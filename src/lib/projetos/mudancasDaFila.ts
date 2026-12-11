export interface LinhaDaFila {
  id: string;

  posicao: number;
}

export interface Visita {

  em: string;

  posicoes: Record<string, number>;
}

export interface Mudancas {

  novas: Set<string>;

  sairam: number;

  mudaramDeLugar: Set<string>;

  ultimaVisita: string | null;

  primeiraVez: boolean;
}

export const SEM_MUDANCAS: Mudancas = {
  novas: new Set(),
  sairam: 0,
  mudaramDeLugar: new Set(),
  ultimaVisita: null,
  primeiraVez: true,
};

export function compararComVisita(
  fila: readonly LinhaDaFila[],
  anterior: Visita | null
): Mudancas {
  if (anterior === null) return { ...SEM_MUDANCAS, primeiraVez: true };

  const novas = new Set<string>();
  const agora = new Set(fila.map((l) => l.id));
  for (const l of fila) if (anterior.posicoes[l.id] === undefined) novas.add(l.id);
  const sairam = Object.keys(anterior.posicoes).filter((id) => !agora.has(id)).length;

  const ordemNova = [...fila]
    .sort((a, b) => a.posicao - b.posicao)
    .map((l) => l.id)
    .filter((id) => anterior.posicoes[id] !== undefined);
  const ordemAntiga = Object.entries(anterior.posicoes)
    .filter(([id]) => agora.has(id))
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => id);

  const paradas = maiorSubsequenciaComum(ordemAntiga, ordemNova);
  const mudaramDeLugar = new Set(ordemNova.filter((id) => !paradas.has(id)));

  return {
    novas,
    sairam,
    mudaramDeLugar,
    ultimaVisita: anterior.em,
    primeiraVez: false,
  };
}

export function maiorSubsequenciaComum(a: readonly string[], b: readonly string[]): Set<string> {
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0) return new Set();

  const tabela: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      tabela[i][j] = a[i] === b[j] ? tabela[i + 1][j + 1] + 1 : Math.max(tabela[i + 1][j], tabela[i][j + 1]);
    }
  }
  const comum = new Set<string>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      comum.add(a[i]);
      i++;
      j++;
    } else if (tabela[i + 1][j] >= tabela[i][j + 1]) i++;
    else j++;
  }
  return comum;
}

export function visitaDe(fila: readonly LinhaDaFila[], em = new Date().toISOString()): Visita {
  const posicoes: Record<string, number> = {};
  for (const l of fila) posicoes[l.id] = l.posicao;
  return { em, posicoes };
}

export function fraseDasMudancas(m: Mudancas, opcoes: { soNovas?: boolean; novasVersoes?: number } = {}): string | null {
  if (m.primeiraVez) {
    return "Primeira vez nesta tela neste navegador. A partir de agora eu marco o que mudar.";
  }
  const partes: string[] = [];
  if (m.novas.size > 0) {
    const versoes = opcoes.novasVersoes ?? 0;
    const detalhe = versoes > 0 ? ` (${versoes === m.novas.size ? (versoes === 1 ? "é" : "são") : `${versoes}`} nova${versoes === 1 ? "" : "s"} vers${versoes === 1 ? "ão" : "ões"} vinda${versoes === 1 ? "" : "s"} de reprovação)` : "";
    partes.push((m.novas.size === 1 ? "1 ficha nova" : `${m.novas.size} fichas novas`) + detalhe);
  }
  if (!opcoes.soNovas && m.mudaramDeLugar.size > 0) {
    partes.push(
      m.mudaramDeLugar.size === 1 ? "1 mudou de lugar" : `${m.mudaramDeLugar.size} mudaram de lugar`
    );
  }
  if (m.sairam > 0) {
    partes.push(m.sairam === 1 ? "1 saiu da fila" : `${m.sairam} saíram da fila`);
  }
  if (partes.length === 0) return null;
  return `Desde a sua última visita: ${partes.join(" · ")}.`;
}

export const CHAVE_PROGRAMACAO_ENG = "projetos:ultima-visita-da-fila";

export const CHAVE_PROGRAMACAO_COMERCIAL = "projetos:ultima-visita-programacao-comercial";

export function lerVisita(chave: string = CHAVE_PROGRAMACAO_ENG): Visita | null {
  try {
    const cru = window.localStorage.getItem(chave);
    if (!cru) return null;
    const v = JSON.parse(cru) as Visita;
    if (!v || typeof v.em !== "string" || typeof v.posicoes !== "object") return null;
    return v;
  } catch {
    return null;
  }
}

export function guardarVisita(v: Visita, chave: string = CHAVE_PROGRAMACAO_ENG): void {
  try {
    window.localStorage.setItem(chave, JSON.stringify(v));
  } catch {

  }
}

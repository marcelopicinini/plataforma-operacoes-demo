const COMBINANTES = /[̀-ͯ]/g;

const semAcento = (s: string) => s.toUpperCase().normalize("NFD").replace(COMBINANTES, "");

export function chaveForte(s: string): string {
  return semAcento(s).replace(/[^A-Z0-9]/g, "");
}

export function chaveFraca(s: string): string {
  return chaveForte(s).replace(/[OAS]$/, "");
}

export function contarAcentos(s: string): number {
  return (s.normalize("NFD").match(COMBINANTES) ?? []).length;
}

export function chaveDoTipo(tipo: string, nome: string): string {
  if (tipo === "base") return chaveForte(nome.replace(/^\s*BASE\s+/i, ""));
  return chaveForte(nome);
}

function distanciaAte(a: string, b: string, teto: number): number {
  if (Math.abs(a.length - b.length) > teto) return teto + 1;
  let anterior = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    let menor = i;
    for (let j = 1; j <= b.length; j++) {
      atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      menor = Math.min(menor, atual[j]);
    }
    if (menor > teto) return teto + 1;
    anterior = atual;
  }
  return anterior[b.length];
}

export interface ClienteConferido {

  exato: boolean;

  igual: string | null;

  parecidos: string[];
}

export function clienteConhecido(escrito: string, conhecidos: readonly string[]): ClienteConferido {
  const alvo = escrito.trim().toUpperCase();
  if (!alvo) return { exato: false, igual: null, parecidos: [] };
  if (conhecidos.some((n) => n.trim().toUpperCase() === alvo)) return { exato: true, igual: null, parecidos: [] };
  const kForte = chaveForte(escrito);
  const igual = conhecidos.find((n) => chaveForte(n) === kForte) ?? null;
  if (igual) return { exato: false, igual: igual.trim(), parecidos: [] };
  const kFraca = chaveFraca(escrito);
  const teto = kForte.length >= 8 ? 2 : kForte.length >= 5 ? 1 : 0;
  const parecidos: string[] = [];
  for (const n of conhecidos) {
    const k = chaveForte(n);
    if (!k) continue;
    const suspeito =
      chaveFraca(n) === kFraca ||
      (kForte.length >= 4 && k.includes(kForte)) ||
      (k.length >= 4 && kForte.includes(k)) ||
      (teto > 0 && distanciaAte(k, kForte, teto) <= teto);
    if (suspeito && !parecidos.includes(n.trim())) parecidos.push(n.trim());
    if (parecidos.length >= 3) break;
  }
  return { exato: false, igual: null, parecidos };
}

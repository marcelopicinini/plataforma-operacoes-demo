export interface LinhaDaCopia {
  id: string;
  atualizado_em?: string | null;
}

export interface FiltroDaCopia {
  coluna: string;
  valor: string | number | boolean;
}

export interface DefinicaoDaCopia {

  tabela: string;

  colunas: string;

  versao: string;

  prefixo: string;

  tela: string;

  filtro?: readonly FiltroDaCopia[];
}

export const MARGEM_DA_RETOMADA_MS = 5 * 60 * 1000;

export const CONFERIR_EXISTENTES_A_CADA_MS = 10 * 60 * 1000;

export interface CopiaGuardada<T> {
  versao: string;

  linhas: T[];

  ate: string | null;

  conferidaEm: string | null;

  baixadaEm: string;
}

export const versaoDaCopia = (numero: number, colunas: string) => `v${numero}|${colunas}`;

export const chaveDaCopia = (prefixo: string, usuarioId: string) => `${prefixo}|${usuarioId}`;

export function linhasDaGuardada<T>(guardada: unknown, versao: string): T[] | null {
  if (!guardada || typeof guardada !== "object") return null;
  const g = guardada as { versao?: unknown; linhas?: unknown; fichas?: unknown };
  if (g.versao !== versao) return null;
  const linhas = Array.isArray(g.linhas) ? g.linhas : Array.isArray(g.fichas) ? g.fichas : null;
  return (linhas as T[] | null) ?? null;
}

export function maisNovo(linhas: readonly Pick<LinhaDaCopia, "atualizado_em">[]): string | null {
  let m: string | null = null;
  for (const f of linhas) {
    const a = f.atualizado_em ?? null;
    if (a && (!m || a > m)) m = a;
  }
  return m;
}

export function desdeQuandoPedir(ate: string | null): string | null {
  if (!ate) return null;
  const t = Date.parse(ate);
  if (!Number.isFinite(t)) return null;
  return new Date(t - MARGEM_DA_RETOMADA_MS).toISOString();
}

export function mesclar<T extends LinhaDaCopia>(copia: readonly T[], chegaram: readonly T[]): { linhas: T[]; trocadas: number; novas: number } {
  if (chegaram.length === 0) return { linhas: [...copia], trocadas: 0, novas: 0 };
  const porId = new Map(chegaram.map((f) => [f.id, f]));
  let trocadas = 0;
  const linhas = copia.map((f) => {
    const nova = porId.get(f.id);
    if (!nova) return f;
    porId.delete(f.id);
    trocadas++;
    return nova;
  });
  const novas = [...porId.values()];
  return { linhas: [...linhas, ...novas], trocadas, novas: novas.length };
}

export function conferirExistentes<T extends LinhaDaCopia>(
  copia: readonly T[],
  existentes: ReadonlySet<string>
): { linhas: T[]; apagadas: number; faltando: string[] } {
  const locais = new Set<string>();
  const linhas = copia.filter((f) => {
    locais.add(f.id);
    return existentes.has(f.id);
  });
  const faltando = [...existentes].filter((id) => !locais.has(id));
  return { linhas, apagadas: copia.length - linhas.length, faltando };
}

export function precisaConferir(conferidaEm: string | null, agora: Date = new Date()): boolean {
  if (!conferidaEm) return true;
  const t = Date.parse(conferidaEm);
  return !Number.isFinite(t) || agora.getTime() - t >= CONFERIR_EXISTENTES_A_CADA_MS;
}

export function remendar<T extends LinhaDaCopia>(copia: readonly T[], id: string, campos: Partial<T>): T[] {
  return copia.map((f) => (f.id === id ? { ...f, ...campos, id: f.id, atualizado_em: f.atualizado_em } : f));
}

export function tirar<T extends LinhaDaCopia>(copia: readonly T[], id: string): T[] {
  return copia.filter((f) => f.id !== id);
}

export function faltaColuna(erro: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!erro) return false;
  return erro.code === "42703" || /column .* does not exist/i.test(erro.message ?? "");
}

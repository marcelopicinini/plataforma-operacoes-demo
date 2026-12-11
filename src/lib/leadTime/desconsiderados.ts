export const TABELA_DOS_DESCONSIDERADOS = "pcp_lead_time_cliente_fora";

export const MIGRACAO_DOS_DESCONSIDERADOS = "supabase/221-lead-time-cliente-fora.sql";

export interface ClienteDesconsiderado {
  id: string;

  cliente: string;
  motivo: string | null;
  criado_por: string | null;
  criado_em: string;
}

export const grafiaDoCliente = (nome: string | null | undefined) => String(nome ?? "").trim().toUpperCase();

export function tirarDesconsiderados<T extends { cliente: string; familia?: string }>(
  itens: readonly T[],
  nomes: Iterable<string>
): { ficam: readonly T[]; fora: number; foraPorFamilia: Record<string, number> } {
  const chaves = new Set([...nomes].map(grafiaDoCliente).filter(Boolean));
  if (!chaves.size) return { ficam: itens, fora: 0, foraPorFamilia: {} };
  const ficam: T[] = [];
  const foraPorFamilia: Record<string, number> = {};
  let fora = 0;
  for (const it of itens) {
    if (chaves.has(grafiaDoCliente(it.cliente))) {
      fora++;
      const f = it.familia ?? "";
      foraPorFamilia[f] = (foraPorFamilia[f] ?? 0) + 1;
    } else ficam.push(it);
  }
  return { ficam, fora, foraPorFamilia };
}

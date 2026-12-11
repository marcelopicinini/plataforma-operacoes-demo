import { familiaDoItemMes } from "./eficiencia";

export const chaveDaOp = (v: unknown): string => String(v ?? "").replace(/\D/g, "");

export type MapaDeFamilias = Record<string, string>;

export type OrigemDaFamilia = "cadastro" | "deduzida";

export interface FamiliaResolvida {
  familia: string;
  origem: OrigemDaFamilia;
}

export function familiaDaOp(
  mapa: MapaDeFamilias | null | undefined,
  ordem: unknown,
  itemDoMes: string
): FamiliaResolvida {
  const doCadastro = mapa?.[chaveDaOp(ordem)]?.trim();
  if (doCadastro) return { familia: doCadastro, origem: "cadastro" };
  return { familia: familiaDoItemMes(itemDoMes), origem: "deduzida" };
}

export function coberturaDoCadastro(
  mapa: MapaDeFamilias | null | undefined,
  ordens: readonly unknown[]
): { doCadastro: number; total: number; pct: number } {
  const unicas = [...new Set(ordens.map(chaveDaOp).filter(Boolean))];
  const doCadastro = unicas.filter((o) => (mapa?.[o] ?? "").trim()).length;
  return {
    doCadastro,
    total: unicas.length,

    pct: unicas.length === 0 ? 1 : doCadastro / unicas.length,
  };
}

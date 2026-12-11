export type CampoDoMaterial = "cliente" | "produto" | "geometria" | "familia_base" | "variante_comercial";

export const ORDEM_DO_MATERIAL: { campo: CampoDoMaterial; rotulo: string }[] = [
  { campo: "cliente", rotulo: "Cliente" },
  { campo: "produto", rotulo: "Família" },
  { campo: "geometria", rotulo: "Geometria" },
  { campo: "familia_base", rotulo: "Liga" },
  { campo: "variante_comercial", rotulo: "Variante" },
];

export const ROTULO_DO_MATERIAL: Record<CampoDoMaterial, string> = ORDEM_DO_MATERIAL.reduce(
  (m, c) => ({ ...m, [c.campo]: c.rotulo }),
  {} as Record<CampoDoMaterial, string>
);

export const ORDEM_SEM_CLIENTE = ORDEM_DO_MATERIAL.filter((c) => c.campo !== "cliente");

type Parcial = {
  cliente?: string | null;
  produto?: string | null;
  geometria?: string | null;
  familia_base?: string | null;

  base_tipo?: string | null;
  variante_base?: string | null;
  variante_comercial?: string | null;
};

const limpo = (v: string | null | undefined): string => String(v ?? "").trim();

export function baseDoMaterial(f: Parcial): string {
  const par = [limpo(f.base_tipo), limpo(f.variante_base)].filter((v) => v !== "").join(" · ");
  return par || limpo(f.familia_base);
}

export function valorDoMaterial(f: Parcial, campo: CampoDoMaterial): string {

  if (campo === "familia_base") return baseDoMaterial(f);
  return limpo(f[campo]);
}

export function textoDoMaterial(f: Parcial, opcoes: { comCliente?: boolean } = {}): string {
  const campos = opcoes.comCliente ? ORDEM_DO_MATERIAL : ORDEM_SEM_CLIENTE;
  return juntar(f, campos);
}

export function textoDoMaterialSemVariante(f: Parcial): string {
  return juntar(f, ORDEM_SEM_CLIENTE.filter((c) => c.campo !== "variante_comercial"));
}

const juntar = (f: Parcial, campos: { campo: CampoDoMaterial }[]): string =>
  campos
    .map((c) => valorDoMaterial(f, c.campo))
    .filter((v) => v !== "")
    .join(" · ");

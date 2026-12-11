import { chaveEquipamento, EQUIPAMENTO_OUTROS } from "./equipamentos";

const DE_PARA: { de: string[]; para: string; porque: string }[] = [
  { de: ["linha a", "linha 1", "LA01"], para: "Linha Alfa", porque: "grafias diferentes da mesma linha" },
  { de: ["linha b", "linha 2", "LB01"], para: "Linha Beta", porque: "grafias diferentes da mesma linha" },
  { de: ["Resistência da estufa da linha beta"], para: "Linha Beta", porque: "o local traz a máquina dentro da frase" },
  { de: ["prensa1", "Prensa 1"], para: "Prensa 01", porque: "grafias diferentes da mesma prensa" },
];

const DE_PARA_SEM_CADASTRO: { de: string[]; para: string; porque: string }[] = [
  {
    de: ["Esmeril", "esmerilhadeira", "esmeril bancada"],
    para: "Esmeril",
    porque: "3 grafias para o mesmo equipamento de bancada",
  },
];

export const VARIANTES: Record<string, string> = Object.fromEntries(
  [...DE_PARA, ...DE_PARA_SEM_CADASTRO].flatMap((v) =>
    v.de.map((texto) => [chaveEquipamento(texto), v.para] as const)
  )
);

export const DESTINOS_SEM_CADASTRO = DE_PARA_SEM_CADASTRO.map((v) => v.para);

export const PARA_OUTROS: string[] = [
  "Refeitório",
  "Banheiro masculino da produção",
  "Portão da expedição",
  "Iluminação de emergência",
  "Sala de reuniões",
  "Almoxarifado",
];

export const A_CADASTRAR: { texto: string; quantos: number; porque: string }[] = [
  { texto: "Esmeril", quantos: 3, porque: "3 grafias unificadas" },
  { texto: "Bomba de recirculação", quantos: 1, porque: "vazamento no selo" },
];

export const A_DECIDIR: { texto: string; quantos: number; duvida: string }[] = [
  { texto: "compressor", quantos: 1, duvida: "Compressor 01 ou Compressor 02?" },
  { texto: "torno", quantos: 1, duvida: "Inspeção 01 ou o torno convencional?" },
];

export function localOficial(bruto: string): string | null {
  const texto = String(bruto ?? "").trim();
  if (!texto) return null;

  const daVariante = VARIANTES[chaveEquipamento(texto)];
  if (daVariante) return daVariante;

  const chavesParaOutros = new Set(PARA_OUTROS.map(chaveEquipamento));
  if (chavesParaOutros.has(chaveEquipamento(texto))) return EQUIPAMENTO_OUTROS;

  return null;
}

export const TOTAL_MAPEADO = Object.keys(VARIANTES).length + PARA_OUTROS.length;

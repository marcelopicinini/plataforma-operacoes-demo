export interface TipoTestePadrao {
  nome: string;

  subMedidas: string[];

  exemploEspecificacao: string;
}

export const TIPOS_TESTE_PADRAO: TipoTestePadrao[] = [
  { nome: "Espessura (mm)", subMedidas: [], exemploEspecificacao: "1,00 ± 0,10 mm" },
  { nome: "Diâmetro externo (mm)", subMedidas: [], exemploEspecificacao: "25,00 ± 0,05 mm" },
  { nome: "Resistência à tração (N)", subMedidas: ["L", "T"], exemploEspecificacao: "Mín. 180 N" },
  { nome: "Alongamento (%)", subMedidas: ["L", "T"], exemploEspecificacao: "Mín. 150 %" },
  { nome: "Aderência (N/cm)", subMedidas: [], exemploEspecificacao: "Mín. 20 N/cm" },
  { nome: "Diferença de cor (ΔE)", subMedidas: [], exemploEspecificacao: "Máx. 1,0" },
  { nome: "Brilho (GU)", subMedidas: [], exemploEspecificacao: "8 ± 3 GU" },
  { nome: "Envelhecimento", subMedidas: [], exemploEspecificacao: "Sem alteração / Aprovado" },
];

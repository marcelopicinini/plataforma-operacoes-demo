export interface Apontamento {

  recurso: string;

  linha: string;

  ordem: string;

  item: string;

  familia: string;

  quantidade: number;

  unidade: string;

  tempoProdMin: number;

  tempoTotalMin: number;

  velReal: number;

  velPadrao: number;

  competencia: string;
}

export interface PerdaFamilia {
  familia: string;

  realGeral: number;
  realizado: number;
  perda: number;
  percPerda: number;
  loteMedio: number;
  refugo: number;
  lotes: number;
  periodo: string;
}

export interface PerdaMes {
  ano: string;

  competencia: string;
  segmento: string;
  percPerda: number;
  perda: number;
  realizadoGeral: number;
  realizadoBom: number;
}

export interface FotoImportada<T> {
  id: string;
  arquivo: string | null;
  tipo: "performance" | "perdas_familia" | "perdas_mes";
  chave: string;
  linha: string | null;
  periodo: string | null;
  importadoEm: string;
  total: number;
  descartados: number;
  dados: T[];
}

export const LINHA_DO_RECURSO: Record<string, string> = {
  "LA-01": "LINHA ALFA",
  "LB-01": "LINHA BETA",
};

export function linhaDoRecurso(recurso: string): string {
  return LINHA_DO_RECURSO[recurso.trim().toUpperCase()] ?? recurso.trim().toUpperCase();
}

export function recursoDaLinha(nome: string): string | null {
  const alvo = nome.trim().toUpperCase();
  for (const [recurso, linha] of Object.entries(LINHA_DO_RECURSO)) {
    if (recurso === alvo || linha === alvo) return recurso;
  }
  return null;
}

export function rotuloCompetencia(competencia: string): string {
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const [ano, mes] = competencia.split("-");
  const i = Number(mes) - 1;
  if (!MESES[i]) return competencia;
  return `${MESES[i]}/${ano.slice(2)}`;
}

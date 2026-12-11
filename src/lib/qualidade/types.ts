export interface TesteModelo {

  nome: string;

  especificacao: string;

  subMedidas: string[];

  especificacoesPorSlot?: Record<string, string>;

  unidade?: string;

  ciclosPrevistos?: number | null;
}

export interface ModeloEnsaio {

  id: string;

  familia: string;

  testes: TesteModelo[];

  origem: "excel" | "plataforma";
}

export interface ResultadoTeste {
  nome: string;
  especificacao: string | null;

  resultado?: string | number | null;

  subResultados?: Record<string, string | number | null>;

  especificacoesPorSlot?: Record<string, string>;

  ciclosPrevistos?: number | null;

  ciclosRealizados?: number | null;
}

export interface EnsaioRealizado {

  id?: string;

  numero: string;
  familia: string | null;
  produto: string | null;
  op: string | null;

  tipoMaterial?: string | null;

  fornecedor?: string | null;

  cliente?: string | null;

  outrasOps?: string[];
  data?: string | null;
  arquivo?: string;
  testes: ResultadoTeste[];

  observacoesQualidade?: string | null;

  caixa?: string | null;

  testado?: boolean;

  resultadoGeral?: string | null;

  atualizadoEm?: string | null;

  criadoEm?: string | null;
}

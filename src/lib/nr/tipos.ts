import type { EtapaDaPendencia } from "./etapas";

export type Categoria = "risco_maquina" | "documento_maquina" | "sistema_programa" | "trabalho_altura" | "equipamento_sem_orcamento" | "predio_verificacao" | "predio_investimento";
export type ClasseRisco = "alto" | "significativo" | "atencao" | "baixo";
export type Criticidade = "alto" | "significativo" | "atencao";
export type StatusPendencia = "pendente" | "orcado" | "aprovado" | "em_execucao" | "concluido" | "nao_aplica";
export type OrigemValor = "proposta_formal" | "estimativa_interna" | "sem_orcamento";
export type Decisao = "pendente" | "em_negociacao" | "aprovado" | "reprovado" | "substituido";
export type Etapa = "solicitado" | "analise_tecnica" | "aprovacao_gerencial" | "aprovacao_diretoria" | "ordem_compra" | "em_execucao" | "concluido" | "arquivado";
export type BlocoDaProposta = "maquinas_altura" | "predial";
export type GrupoDeEquipamento = "maquina_com_apr" | "grupo_sem_orcamento" | "utilidade" | "predial";
export type Serie = "cronograma_2023" | "estatistica_2026" | "lancamento";

export const CATEGORIAS: { id: Categoria; rotulo: string; curto: string; explica: string }[] = [
  { id: "risco_maquina", rotulo: "Risco de máquina", curto: "Máquina", explica: "Um cenário de risco de uma APR, com HRN. NR-12." },
  { id: "documento_maquina", rotulo: "Documento faltando", curto: "Documento", explica: "Documento que a APR pede e a máquina não tem (manual, diagrama, laudo)." },
  { id: "sistema_programa", rotulo: "Sistema / programa", curto: "Programa", explica: "Item de gestão da NR-12: inventário, capacitação, procedimentos." },
  { id: "trabalho_altura", rotulo: "Trabalho em altura", curto: "Altura", explica: "NR-35: linhas de vida, escadas, pontos de ancoragem." },
  { id: "equipamento_sem_orcamento", rotulo: "Equipamento sem orçamento", curto: "Sem orçamento", explica: "Grupo de máquinas que ainda não tem APR nem valor levantado." },
  { id: "predio_verificacao", rotulo: "Verificação predial", curto: "Verificação", explica: "Lista de conferência montada das normas, para o técnico confirmar ou descartar." },
  { id: "predio_investimento", rotulo: "Investimento predial", curto: "Prédio", explica: "Benfeitoria já levantada e orçada em nov/2023 para o orçamento de 2024." },
];

export const STATUS_PENDENCIA: { id: StatusPendencia; rotulo: string }[] = [
  { id: "pendente", rotulo: "pendente" },
  { id: "orcado", rotulo: "orçado" },
  { id: "aprovado", rotulo: "aprovado" },
  { id: "em_execucao", rotulo: "em execução" },
  { id: "concluido", rotulo: "concluído" },
  { id: "nao_aplica", rotulo: "não se aplica" },
];

export const ETAPAS: { id: Etapa; rotulo: string }[] = [
  { id: "solicitado", rotulo: "solicitado" },
  { id: "analise_tecnica", rotulo: "análise técnica" },
  { id: "aprovacao_gerencial", rotulo: "aprovação gerencial" },
  { id: "aprovacao_diretoria", rotulo: "aprovação da diretoria" },
  { id: "ordem_compra", rotulo: "ordem de compra" },
  { id: "em_execucao", rotulo: "em execução" },
  { id: "concluido", rotulo: "concluído" },
  { id: "arquivado", rotulo: "arquivado" },
];

export const HRN_ALTO = 112.5;
export const HRN_SIGNIFICATIVO = 80;
export const HRN_ATENCAO = 10;

import type { MaquinaDoCronograma } from "./cronograma";

export interface Local {
  id: string;
  codigo: string;
  nome: string;
  tipo: string | null;
  areaM2: number | null;
  dominio: "proprio" | "locado" | "terceiro" | null;
  observacao: string | null;
}

export interface Fornecedor {
  id: string;
  codigo: string;
  nome: string;
  responsavelTecnico: string | null;
  crea: string | null;
  formalidadeOk: boolean;
  observacao: string | null;
}

export interface Equipamento {
  id: string;
  chave: string;
  nome: string;

  tag: string | null;
  patrimonio: string | null;
  setor: string | null;
  localId: string | null;
  grupo: GrupoDeEquipamento;
  quantidade: number;

  aprEmitidaEm: string | null;
  secoesNr12NaoAtende: string[];
  secoesNr12Parciais: number | null;
  valorMaterial: number | null;
  valorMaoDeObra: number | null;
  valorTotal: number | null;
  categoriaSeguranca: string | null;
  performanceLevel: string | null;
  normaCategoria: string | null;
}

export interface Pendencia {
  id: string;
  codigo: string;
  categoria: Categoria;
  titulo: string;
  descricaoRisco: string | null;
  acaoProposta: string | null;
  equipamentoId: string | null;
  localId: string | null;
  cenario: string | null;
  normas: string[];
  hrn: number | null;

  classeRisco: ClasseRisco | null;
  criticidade: Criticidade | null;
  valorEstimado: number | null;
  origemValor: OrigemValor | null;
  competenciaValor: string | null;

  alternativaDe: string | null;
  status: StatusPendencia;
  responsavel: string | null;
  areaResponsavel: string | null;
  prazo: string | null;

  proximaEtapa: string | null;
  proximaEtapaEm: string | null;
  concluidaEm: string | null;
  evidenciaUrl: string | null;
  fonte: string;
  observacao: string | null;
  atualizadoEm: string | null;
}

export interface Proposta {
  id: string;
  codigo: string;
  titulo: string;
  fornecedorId: string | null;
  numero: string | null;
  emitidaEm: string | null;
  validadeDias: number | null;
  venceEm: string | null;
  referencia: string | null;
  escopoResumo: string | null;
  composicao: string | null;
  valorTotal: number;
  ressalva: string | null;
  equipamentoId: string | null;
  bloco: BlocoDaProposta;
  decisao: Decisao;
  decididoPor: string | null;
  decididoEm: string | null;
  motivoDecisao: string | null;
  ordemCompra: string | null;
  ordemCompraEm: string | null;
  ordemCompraValor: number | null;

  pendenciaIds: string[];
}

export interface EtapaDaProposta {
  id: string;
  propostaId: string;
  etapa: Etapa;
  ocorridaEm: string;
  responsavel: string;
  cargo: string | null;
  parecer: string | null;
}

export interface Investimento {
  id: string;
  serie: Serie;
  periodo: string;
  bloco: string;
  competencia: string | null;
  descricao: string;
  valor: number;
  fonte: string;
  conciliado: boolean;
  observacao: string | null;
}

export interface ObrigacaoLegal {
  id: string;
  codigo: string;
  norma: string;
  dispositivo: string;
  descricao: string;
  prazo: string | null;
  vigencia: string | null;
  aplicavel: boolean;
  status: "pendente" | "em_andamento" | "concluido" | "nao_aplica";
  observacao: string | null;
}

export interface Documento {
  id: string;
  documento: string;
  norma: string | null;
  status: "pendente" | "solicitado" | "recebido" | "nao_aplica";
  observacao: string | null;
}

export interface Historico {
  id: string;
  tabela: string;
  registroId: string;
  campo: string;
  de: string | null;
  para: string | null;
  quem: string | null;
  quando: string;
}

export interface BaseNr {

  cronograma: MaquinaDoCronograma[];

  cronogramaDisponivel: boolean;
  locais: Local[];
  fornecedores: Fornecedor[];
  equipamentos: Equipamento[];
  pendencias: Pendencia[];
  propostas: Proposta[];
  etapas: EtapaDaProposta[];
  investimentos: Investimento[];
  obrigacoes: ObrigacaoLegal[];
  documentos: Documento[];
  historico: Historico[];

  anexos?: AnexoNr[];

  anexosDisponivel?: boolean;

  empresaId?: string | null;

  etapasDasPendencias?: EtapaDaPendencia[];

  etapasDisponivel?: boolean;
}

export interface AnexoNr {
  id: string;
  tabela: "nr_pendencia" | "nr_proposta" | "nr_equipamento" | "nr_cronograma";
  registroId: string;
  nome: string;
  caminho: string;
  tipo: string | null;
  tamanho: number | null;
  enviadoEm: string;

  momento?: "antes" | "depois" | null;
}

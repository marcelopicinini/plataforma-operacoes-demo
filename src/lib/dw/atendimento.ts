import { erpSql } from "@/lib/erp/simulado/sql";

export const TOLERANCIA_QUANTIDADE = 0.01;

export const PISO_DA_QUANTIDADE = 1 - TOLERANCIA_QUANTIDADE;

export function diasAtrasISO(n: number, hoje = new Date()): string {
  const d = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate() - n));
  return d.toISOString().slice(0, 10);
}

export function sqlAtendimentoDoCliente(cliente: string, dias: number): string {
  return erpSql("sqlAtendimentoDoCliente", { cliente, dias });
}

export function sqlOpsDoElo(ops: readonly string[]): string {
  return erpSql("sqlOpsDoElo", { ops });
}

export function sqlPanoramaPorCliente(dias: number): string {
  return erpSql("sqlPanoramaPorCliente", { dias });
}

export interface LinhaAtendimento {
  cliente: string;
  pedido: string;
  sequencia: string;
  item: string;
  descricao: string;

  ordemCompra: string;
  usuario: string;

  entrada: string;

  solicitada: string | null;

  solicitadaPlanilha: string | null;

  liberadaEm: string | null;

  ltPlanilha: number | null;
  pedida: number;
  atendida: number;
  saldo: number;
  situacao: string;
  cancelada: string | null;

  nota: string | null;
  serie: string | null;
  primeiraNf: string | null;
  ultimaNf: string | null;
  notas: number;
  faturada: number | null;
  pesoKg: number | null;

  qtdOriginal?: number | null;

  fonteDoElo?: "pedido_op" | "expedicao" | "automatico" | null;

  ops: number;
  listaOps: string[];
  opInicio: string | null;
  opEstado: string | null;
  qtdOrdem: number | null;
  produzida: number | null;

  prontoEm: string | null;
  prontoAte: string | null;
  prontoPecas: number | null;

  prontoDoItem?: string | null;
}

export interface LinhaPanorama {
  cliente: string;

  mes: string;
  itens: number;
  pecasPedidos: number;
  faturados: number;

  comData: number;
  naData: number;

  comQtd: number;
  naQtd: number;
  somaDiasNf: number;
  comPronto: number;
  somaDiasPronto: number;
  comProntoENf: number;
  somaDiasEspera: number;

  somaUteisNf?: number;
  somaUteisPronto?: number;
  somaUteisEspera?: number;

  pedidaIgualAtendida?: number;
  abertos: number;
  abertosVencidos: number;
}

export interface MudancaDePromessa {
  de: string | null;
  para: string | null;

  em: string;
}

export interface PromessaVista {
  solicitada: string | null;
  mudancas: number;
  historico: MudancaDePromessa[];
  primeiraVistaEm: string;
}

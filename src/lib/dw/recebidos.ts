import { erpSql } from "@/lib/erp/simulado/sql";
export interface RecebidoDoErp {

  dia: string;

  nf: string;
  item: string;
  descr: string;
  un: string;
  grupo: string;
  fam: string;
  famDescr: string;
  dep: string;
  lotes: number;
  primeiroLote: string;
  ultimoLote: string;
  qtd: number;
}

export const DIAS_DOS_RECEBIDOS = 15;
export function sqlUltimaEntradaAntes(itens: readonly string[], antesDeISO: string, desdeISO: string): string {
  return erpSql("sqlUltimaEntradaAntes", { itens, antesDeISO, desdeISO });
}

export function sqlRecebidosParaOCq(desdeISO: string): string {
  return erpSql("sqlRecebidosParaOCq", { desdeISO });
}

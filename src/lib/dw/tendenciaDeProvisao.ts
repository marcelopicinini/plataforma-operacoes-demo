import { erpSql } from "@/lib/erp/simulado/sql";
import { DIAS_DE_PROVISAO, type ItemEstoque } from "./estoque";

export const HORIZONTES_DA_PROVISAO = [30, 60, 90, 120] as const;
export type HorizonteDaProvisao = (typeof HORIZONTES_DA_PROVISAO)[number];

export const DIAS_DA_SAIDA = 120;

const MAIOR = HORIZONTES_DA_PROVISAO[HORIZONTES_DA_PROVISAO.length - 1];

export function sqlLotesPertoDaProvisao(): string {
  return erpSql("sqlLotesPertoDaProvisao", {  });
}

export interface LoteParaProvisao {
  item: string;
  idade: number;
  qtd: number;
}

export interface TendenciaDoItem {
  item: string;
  descricao: string;
  unidade: string;
  saldo: number;
  jaEmProvisao: number;

  saidaPorDia: number;

  entra: Record<HorizonteDaProvisao, number>;

  primeiraEntradaEm: number | null;

  semSaida: boolean;

  saidaParaNaoProvisionar: number | null;
}

const arred = (n: number, c = 2) => Math.round(n * 10 ** c) / 10 ** c;

function entradas(lotes: readonly { idade: number; qtd: number }[], porDia: number) {
  const entra = Object.fromEntries(HORIZONTES_DA_PROVISAO.map((h) => [h, 0])) as Record<HorizonteDaProvisao, number>;
  let primeira: number | null = null;
  let antes = 0;
  for (const l of [...lotes].sort((a, b) => b.idade - a.idade)) {
    if (l.idade > DIAS_DE_PROVISAO) {
      antes += l.qtd;
      continue;
    }
    const dia = DIAS_DE_PROVISAO + 1 - l.idade;
    const sobra = Math.min(l.qtd, Math.max(0, antes + l.qtd - porDia * dia));
    antes += l.qtd;
    if (sobra <= 1e-9 || dia > MAIOR) continue;
    if (primeira === null || dia < primeira) primeira = dia;
    for (const h of HORIZONTES_DA_PROVISAO) if (dia <= h) entra[h] += sobra;
  }
  return { entra, primeira };
}

function saidaNecessaria(lotes: readonly { idade: number; qtd: number }[]): number {
  let antes = 0;
  let maior = 0;
  for (const l of [...lotes].sort((a, b) => b.idade - a.idade)) {
    antes += l.qtd;
    if (l.idade > DIAS_DE_PROVISAO) continue;
    const dia = DIAS_DE_PROVISAO + 1 - l.idade;
    if (dia > MAIOR) continue;
    maior = Math.max(maior, antes / dia);
  }
  return maior;
}

export function tendenciaDeProvisao(lotes: readonly LoteParaProvisao[], itens: readonly ItemEstoque[]): TendenciaDoItem[] {
  const porItem = new Map<string, { idade: number; qtd: number }[]>();
  for (const l of lotes) {
    const item = String(l.item ?? "").trim();
    const qtd = Number(l.qtd) || 0;
    if (!item || qtd <= 0) continue;
    porItem.set(item, [...(porItem.get(item) ?? []), { idade: Number(l.idade) || 0, qtd }]);
  }
  const cadastro = new Map(itens.map((i) => [i.item, i]));
  const saida: TendenciaDoItem[] = [];
  for (const [item, dele] of porItem) {
    const cad = cadastro.get(item);
    if (!cad) continue;
    const porDia = (cad.saidaRecente + cad.saidaAnterior) / DIAS_DA_SAIDA;
    const { entra, primeira } = entradas(dele, porDia);
    if (entra[MAIOR] <= 1e-9) continue;
    const precisa = saidaNecessaria(dele);
    saida.push({
      item,
      descricao: cad.descricao,
      unidade: cad.unidade,
      saldo: arred(cad.saldo),
      jaEmProvisao: arred(cad.jaEmProvisao),
      saidaPorDia: arred(porDia, 3),
      entra: Object.fromEntries(HORIZONTES_DA_PROVISAO.map((h) => [h, arred(entra[h])])) as Record<HorizonteDaProvisao, number>,
      primeiraEntradaEm: primeira,
      semSaida: porDia <= 0,
      saidaParaNaoProvisionar: precisa > porDia ? arred(precisa, 3) : null,
    });
  }
  return saida.sort((a, b) => b.entra[MAIOR] - a.entra[MAIOR] || a.descricao.localeCompare(b.descricao));
}

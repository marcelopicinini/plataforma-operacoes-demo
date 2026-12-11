import { erpSql } from "@/lib/erp/simulado/sql";
import { ehNotaDeVenda } from "./notaDeVenda";

export const MESES_DO_CLIENTE = 12;

export const MESES_DE_NOTA_ANTES = 6;

export const DIAS_DA_PRODUCAO = 400;

export type FamiliaDoCliente = "700" | "711";
export const FAMILIAS_DO_CLIENTE: readonly FamiliaDoCliente[] = ["700", "711"];
export const familiaValida = (v: unknown): FamiliaDoCliente | null => (v === "700" || v === "711" ? v : null);

export type Valor = string | number | null;

export function paraColunas<T extends Record<string, unknown>>(objetos: readonly T[], colunas: readonly (keyof T & string)[]): Valor[][] {
  return objetos.map((o) => colunas.map((c) => {
    const v = o[c];
    return v === undefined || v === null ? null : typeof v === "number" ? (Number.isFinite(v) ? v : null) : String(v);
  }));
}

export function deColunas(colunas: readonly string[], linhas: readonly (readonly Valor[])[]): Record<string, Valor>[] {
  return linhas.map((l) => {
    const o: Record<string, Valor> = {};
    colunas.forEach((c, j) => {
      o[c] = l[j] === undefined ? null : l[j];
    });
    return o;
  });
}

export const texto = (v: unknown): string => String(v ?? "").trim();
export const textoOuNulo = (v: unknown): string | null => (texto(v) === "" ? null : texto(v));
export const numeroOuNulo = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const dataOuNulo = (v: unknown): string | null => {
  const t = texto(v).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  const ano = Number(t.slice(0, 4));
  return ano >= 1990 && ano <= 2100 ? t : null;
};

export const dataImpossivel = (v: unknown): boolean => {
  const t = texto(v).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const ano = Number(t.slice(0, 4));
  return ano < 1990 || ano > 2100;
};

export function sqlItensDoCliente(familia: FamiliaDoCliente, mesesJanela = MESES_DO_CLIENTE): string {
  return erpSql("sqlItensDoCliente", { familia, mesesJanela });
}

export function sqlExtrasDosItens(familia: FamiliaDoCliente, mesesJanela = MESES_DO_CLIENTE): string {
  return erpSql("sqlExtrasDosItens", { familia, mesesJanela });
}

export function sqlPedidosDoCliente(familia: FamiliaDoCliente, mesesJanela = MESES_DO_CLIENTE): string {
  return erpSql("sqlPedidosDoCliente", { familia, mesesJanela });
}

export function sqlNotasDosItens(familia: FamiliaDoCliente, mesesJanela = MESES_DO_CLIENTE): string {
  return erpSql("sqlNotasDosItens", { familia, mesesJanela });
}

export interface NotaDoItem {
  nota: string;
  serie: string;

  emissao: string;

  qtd: number | null;

  natureza?: string | null;
  embarque?: string | null;
}

export interface ItemDoPedido {
  cliente: string;
  pedido: string;
  sequencia: string;
  item: string;
  familia: FamiliaDoCliente;
  descricao?: string | null;
  usuario: string;
  ordemCompra: string;
  implantacao: string | null;

  entrega: string | null;

  entradaOrigem: string | null;
  cancelada: string | null;
  situacao: string;
  pedida: number;
  atendida: number;
  saldo: number;
  pendente?: number | null;
  devolvida?: number | null;
  alocada?: number | null;
  valorTotal?: number | null;
  precoUnitario?: number | null;
  alteracaoSituacao?: string | null;
  canalErp?: string | null;
  tipoPedido?: string | null;
  naturezaPedido?: string | null;
  grupoErp?: string | null;
  notas: NotaDoItem[];
}

export const COLUNAS_DO_ITEM = [
  "cliente", "pedido", "sequencia", "item", "usuario", "ordemCompra", "implantacao", "entrega", "entradaOrigem",
  "cancelada", "situacao", "pedida", "atendida", "saldo", "pendente", "devolvida", "alocada", "valorTotal",
  "precoUnitario", "alteracaoSituacao", "canalErp", "tipoPedido", "naturezaPedido", "grupoErp",
] as const;

export const COLUNAS_DA_NOTA = ["i", "nota", "serie", "emissao", "qtd", "natureza", "embarque"] as const;

export const chaveDoItem = (cliente: string, pedido: string, sequencia: string, item: string) => `${cliente}|${pedido}|${sequencia}|${item}`;

export function itemDaLinha(l: Record<string, unknown>, familia: FamiliaDoCliente): ItemDoPedido {
  return {
    cliente: texto(l.cliente), pedido: texto(l.pedido), sequencia: texto(l.sequencia), item: texto(l.item), familia,
    descricao: textoOuNulo(l.descricao), usuario: texto(l.usuario), ordemCompra: texto(l.ordemCompra),
    implantacao: dataOuNulo(l.implantacao), entrega: dataOuNulo(l.entrega), entradaOrigem: dataOuNulo(l.entradaOrigem),
    cancelada: dataOuNulo(l.cancelada), situacao: texto(l.situacao),
    pedida: numeroOuNulo(l.pedida) ?? 0, atendida: numeroOuNulo(l.atendida) ?? 0, saldo: numeroOuNulo(l.saldo) ?? 0,
    notas: [],
  };
}

export function notaDaLinha(l: Record<string, unknown>): NotaDoItem | null {
  const emissao = dataOuNulo(l.emissao);
  if (!emissao) return null;
  return { nota: texto(l.nota), serie: texto(l.serie), emissao, qtd: numeroOuNulo(l.qtd), natureza: textoOuNulo(l.natureza), embarque: textoOuNulo(l.embarque) };
}

export interface SondaDoCliente {
  itensFaturados: number;
  origem: {
    nula: number;
    igualEntrega: number;
    antesDaEntrega: number;
    depoisDaEntrega: number;
    igualImplantacao: number;
    antesDaImplantacao: number;

    diferencas: [number, number][];

    comAsDuas: number;
    noPrazoPelaEntrega: number;
    noPrazoPelaOrigem: number;
    notaNoDiaDaEntrega: number;
    notaNoDiaDaOrigem: number;
  };
  quantidade: {
    totais: number;
    pedidaIgualAtendida: number;
    atendidaAcimaDaPedida: number;
    atendidaNegativa: number;

    comValor: number;
    valorBateComPedida: number;
    valorDifereDaPedida: number;

    faturadoIgualAtendida: number;
  };
}

export function sondarItens(itens: readonly ItemDoPedido[], hojeISO: string): SondaDoCliente {
  const s: SondaDoCliente = {
    itensFaturados: 0,
    origem: { nula: 0, igualEntrega: 0, antesDaEntrega: 0, depoisDaEntrega: 0, igualImplantacao: 0, antesDaImplantacao: 0, diferencas: [], comAsDuas: 0, noPrazoPelaEntrega: 0, noPrazoPelaOrigem: 0, notaNoDiaDaEntrega: 0, notaNoDiaDaOrigem: 0 },
    quantidade: { totais: 0, pedidaIgualAtendida: 0, atendidaAcimaDaPedida: 0, atendidaNegativa: 0, comValor: 0, valorBateComPedida: 0, valorDifereDaPedida: 0, faturadoIgualAtendida: 0 },
  };
  const dif = new Map<number, number>();
  const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
  for (const it of itens) {
    if (it.cancelada) continue;

    const notas = it.notas.filter((n) => ehNotaDeVenda(n.natureza)).sort((a, b) => a.emissao.localeCompare(b.emissao));
    const primeira = notas[0]?.emissao ?? null;
    if (primeira && it.entrega && it.entrega < hojeISO) {
      s.itensFaturados++;
      const o = it.entradaOrigem;
      if (!o) s.origem.nula++;
      else {
        if (o === it.entrega) s.origem.igualEntrega++;
        else if (o < it.entrega) s.origem.antesDaEntrega++;
        else s.origem.depoisDaEntrega++;
        if (it.implantacao && o === it.implantacao) s.origem.igualImplantacao++;
        if (it.implantacao && o < it.implantacao) s.origem.antesDaImplantacao++;
        const d = diasEntre(o, it.entrega);
        dif.set(d, (dif.get(d) ?? 0) + 1);
        s.origem.comAsDuas++;
        if (primeira <= it.entrega) s.origem.noPrazoPelaEntrega++;
        if (primeira <= o) s.origem.noPrazoPelaOrigem++;
        if (primeira === it.entrega) s.origem.notaNoDiaDaEntrega++;
        if (primeira === o) s.origem.notaNoDiaDaOrigem++;
      }
    }
    if (it.situacao === "TOTAL") {
      s.quantidade.totais++;
      if (it.pedida > 0 && Math.abs(it.pedida - it.atendida) < 0.005) s.quantidade.pedidaIgualAtendida++;
      if (it.atendida > it.pedida + 0.005) s.quantidade.atendidaAcimaDaPedida++;
      const faturado = notas.reduce((a, n) => a + (n.qtd ?? 0), 0);
      if (notas.length && Math.abs(faturado - it.atendida) <= 0.5) s.quantidade.faturadoIgualAtendida++;
    }
    if (it.atendida < 0) s.quantidade.atendidaNegativa++;
    if (typeof it.valorTotal === "number" && typeof it.precoUnitario === "number" && it.precoUnitario > 0 && it.pedida > 0) {
      s.quantidade.comValor++;
      const doValor = it.valorTotal / it.precoUnitario;
      if (Math.abs(doValor - it.pedida) <= it.pedida * 0.005) s.quantidade.valorBateComPedida++;
      else s.quantidade.valorDifereDaPedida++;
    }
  }
  s.origem.diferencas = [...dif.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
  return s;
}

export function sqlOpsDaProducao(dias = DIAS_DA_PRODUCAO): string {
  return erpSql("sqlOpsDaProducao", { dias });
}

export function sqlTiDasOps(dias = DIAS_DA_PRODUCAO): string {
  return erpSql("sqlTiDasOps", { dias });
}

export function sqlRenegociacoesDasOps(dias = DIAS_DA_PRODUCAO): string {
  return erpSql("sqlRenegociacoesDasOps", { dias });
}

export function sqlLotesParaSonda(): string {
  return erpSql("sqlLotesParaSonda", {  });
}

export function sqlSaidasDosLotes(lotes: readonly string[]): string {
  return erpSql("sqlSaidasDosLotes", { lotes });
}

export function sqlNotasExistem(doctos: readonly string[]): string {
  return erpSql("sqlNotasExistem", { doctos });
}

export interface Renegociacao {
  seq: number | null;
  antiga: string | null;
  nova: string | null;
  calculo: string | null;
}

export interface OpDoErp {
  op: string;
  item: string;
  descricao: string;
  estado: string;
  inicio: string | null;

  termino: string | null;
  qtdOrdem: number;
  produzida: number;
  primeiraEntrada: string | null;

  ultimaEntrada: string | null;
  ultimaEntradaAprovada: string | null;

  primeiraEntradaAprovada?: string | null;
  aprovadaEstoque: number | null;
  cqEstoque: number | null;
  estornoEstoque: number | null;
  fimOperacao: string | null;
  fimRevisao: string | null;
  refugoOperacao: number | null;
  emissao?: string | null;

  prazo?: string | null;
  prazoOrigem?: string | null;
  inicioTi?: string | null;
  qtdOrdemTi?: number | null;
  produzidaTi?: number | null;
  refugadaTi?: number | null;
  perdaTi?: number | null;
  planejador?: string | null;
  ultimoMovimento?: string | null;
  alteradaEm?: string | null;

  renegociacoes?: Renegociacao[] | null;
}

export const COLUNAS_DA_OP = [
  "op", "item", "descricao", "estado", "inicio", "termino", "qtdOrdem", "produzida", "primeiraEntrada", "ultimaEntrada",
  "ultimaEntradaAprovada", "aprovadaEstoque", "cqEstoque", "estornoEstoque", "fimOperacao", "fimRevisao", "refugoOperacao",
  "emissao", "prazo", "prazoOrigem", "inicioTi", "qtdOrdemTi", "produzidaTi", "refugadaTi", "perdaTi", "planejador",
  "ultimoMovimento", "alteradaEm", "primeiraEntradaAprovada",
] as const;

export const COLUNAS_DA_RENEGOCIACAO = ["op", "seq", "antiga", "nova", "calculo"] as const;

export function opDaLinha(l: Record<string, unknown>): OpDoErp {
  return {
    op: texto(l.op).replace(/\D/g, ""), item: texto(l.item), descricao: texto(l.descricao), estado: texto(l.estado),
    inicio: dataOuNulo(l.inicio), termino: dataOuNulo(l.termino),
    qtdOrdem: numeroOuNulo(l.qtdOrdem) ?? 0, produzida: numeroOuNulo(l.produzida) ?? 0,
    primeiraEntrada: dataOuNulo(l.primeiraEntrada), ultimaEntrada: dataOuNulo(l.ultimaEntrada), ultimaEntradaAprovada: dataOuNulo(l.ultimaEntradaAprovada),
    primeiraEntradaAprovada: dataOuNulo(l.primeiraEntradaAprovada),
    aprovadaEstoque: numeroOuNulo(l.aprovadaEstoque), cqEstoque: numeroOuNulo(l.cqEstoque), estornoEstoque: numeroOuNulo(l.estornoEstoque),
    fimOperacao: dataOuNulo(l.fimOperacao), fimRevisao: dataOuNulo(l.fimRevisao), refugoOperacao: numeroOuNulo(l.refugoOperacao),
  };
}

export function tiDaLinha(l: Record<string, unknown>): Partial<OpDoErp> {
  return {
    emissao: dataOuNulo(l.emissao), prazo: dataOuNulo(l.prazo), prazoOrigem: dataOuNulo(l.prazoOrigem), inicioTi: dataOuNulo(l.inicioTi),
    qtdOrdemTi: numeroOuNulo(l.qtdOrdemTi), produzidaTi: numeroOuNulo(l.produzidaTi), refugadaTi: numeroOuNulo(l.refugadaTi),
    perdaTi: numeroOuNulo(l.perdaTi), planejador: textoOuNulo(l.planejador), ultimoMovimento: dataOuNulo(l.ultimoMovimento),
    alteradaEm: dataOuNulo(l.alteradaEm),
  };
}

export interface SondaDaProducao {
  ops: number;
  terminadas: number;

  aprovada: {
    comTi: number;
    produzidaTiIgualOrdProd: number;
    refugadaTiIgualRefugoOperacao: number;

    tiMenosRefugadaIgualEstoque: number;

    ordProdMenosRefugoIgualEstoque: number;
  };

  emissaoMenosInicio: [number, number][];

  fim: {
    comUltimaEntrada: number;
    igualTerminoOrdProd: number;
    igualUltimoMovimentoTi: number;
    igualAlteradaEmTi: number;
    igualFimOperacao: number;
  };

  renegociacao: {
    lida: boolean;
    linhas: number;
    opsComRenegociacao: number;
    distribuicao: [number, number][];
    ultimaNovaIgualPrazo: number;
    comPrazoEComRenegociacao: number;
  };

  lote: {
    lotes: number;
    lotesComSaida: number;
    documentos: number;
    documentosQueSaoNota: number;
    ms: number[];
    erro: string | null;
  } | null;
}

export function sondarOps(ops: readonly OpDoErp[]): Omit<SondaDaProducao, "lote"> {
  const perto = (a: number | null | undefined, b: number | null | undefined, folga = 0.5) =>
    typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= folga;
  const s: Omit<SondaDaProducao, "lote"> = {
    ops: ops.length,
    terminadas: 0,
    aprovada: { comTi: 0, produzidaTiIgualOrdProd: 0, refugadaTiIgualRefugoOperacao: 0, tiMenosRefugadaIgualEstoque: 0, ordProdMenosRefugoIgualEstoque: 0 },
    emissaoMenosInicio: [],
    fim: { comUltimaEntrada: 0, igualTerminoOrdProd: 0, igualUltimoMovimentoTi: 0, igualAlteradaEmTi: 0, igualFimOperacao: 0 },
    renegociacao: { lida: false, linhas: 0, opsComRenegociacao: 0, distribuicao: [], ultimaNovaIgualPrazo: 0, comPrazoEComRenegociacao: 0 },
  };
  const emissao = new Map<number, number>();
  const reneg = new Map<number, number>();
  for (const o of ops) {
    if (/^(terminada|finalizada)$/i.test(o.estado)) s.terminadas++;
    if (typeof o.produzidaTi === "number") {
      s.aprovada.comTi++;
      if (perto(o.produzidaTi, o.produzida)) s.aprovada.produzidaTiIgualOrdProd++;
      if (perto(o.refugadaTi, o.refugoOperacao ?? 0)) s.aprovada.refugadaTiIgualRefugoOperacao++;
      if (typeof o.refugadaTi === "number" && perto(o.produzidaTi - o.refugadaTi, o.aprovadaEstoque)) s.aprovada.tiMenosRefugadaIgualEstoque++;
    }
    if (perto(o.produzida - (o.refugoOperacao ?? 0), o.aprovadaEstoque)) s.aprovada.ordProdMenosRefugoIgualEstoque++;
    if (o.emissao && o.inicio) {
      const d = Math.round((Date.parse(`${o.inicio}T00:00:00Z`) - Date.parse(`${o.emissao}T00:00:00Z`)) / 86_400_000);
      emissao.set(d, (emissao.get(d) ?? 0) + 1);
    }
    if (o.ultimaEntrada) {
      s.fim.comUltimaEntrada++;
      if (o.termino === o.ultimaEntrada) s.fim.igualTerminoOrdProd++;
      if (o.ultimoMovimento === o.ultimaEntrada) s.fim.igualUltimoMovimentoTi++;
      if (o.alteradaEm === o.ultimaEntrada) s.fim.igualAlteradaEmTi++;
      if (o.fimOperacao === o.ultimaEntrada) s.fim.igualFimOperacao++;
    }
    if (Array.isArray(o.renegociacoes)) {
      s.renegociacao.lida = true;
      const n = o.renegociacoes.length;
      s.renegociacao.linhas += n;
      reneg.set(n, (reneg.get(n) ?? 0) + 1);
      if (n > 0) {
        s.renegociacao.opsComRenegociacao++;
        if (o.prazo) {
          s.renegociacao.comPrazoEComRenegociacao++;
          if (o.renegociacoes[n - 1].nova === o.prazo) s.renegociacao.ultimaNovaIgualPrazo++;
        }
      }
    }
  }
  s.emissaoMenosInicio = [...emissao.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  s.renegociacao.distribuicao = [...reneg.entries()].sort((a, b) => a[0] - b[0]);
  return s;
}

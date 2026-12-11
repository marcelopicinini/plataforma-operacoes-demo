import { erpSql } from "@/lib/erp/simulado/sql";
import { ehCodigoForaDaCarteira } from "../pcp/basePintada";

export const GRUPO_PRODUTO_PRODUZIDO = 70;

export const ANALISTAS_DE_VENDA_DIRETA = ["analista.a", "analista.b", "analista.c", "analista.d"] as const;

export const ITEM_QUE_VIRA_OP = "700";

export const ITEM_PRONTO_DE_ESTOQUE = "711";

export const PREFIXOS_DE_CARTEIRA = [ITEM_QUE_VIRA_OP, ITEM_PRONTO_DE_ESTOQUE] as const;

export const PREFIXOS_QUE_VIRAM_OP = [ITEM_QUE_VIRA_OP] as const;

export const CHAVE_DO_RETRATO_DE_PRODUCAO = "dw.producao.v5";

export function cteProducaoNoEstoque(desdeISO?: string): string {
  return erpSql("cteProducaoNoEstoque", { desdeISO });
}

export function sqlSaiuPorDia(desdeISO: string): string {
  return erpSql("sqlSaiuPorDia", { desdeISO });
}

export interface ProducaoOpDia {

  dia: string;
  op: number;
  descr: string;

  familia: string;

  aprov: number;

  refug: number;

  qtdOrdem: number | null;

  lote: number | null;

  cq: number;

  estorno: number;

  fora?: number;
}

export function sqlProducaoPorOpDia(desdeISO: string, ateExclusivoISO?: string): string {
  return erpSql("sqlProducaoPorOpDia", { desdeISO, ateExclusivoISO });
}

export interface ProduzidoPorOp {
  op: number;

  descr: string;

  familia: string;

  aprov: number;

  primeiroDia: string;
  ultimoDia: string;

  dias: number;

  qtdOrdem?: number | null;
}

export function sqlProduzidosPorOp(desdeISO: string): string {
  return erpSql("sqlProduzidosPorOp", { desdeISO });
}

export function sqlEntrouPorDia(desdeISO: string): string {
  return erpSql("sqlEntrouPorDia", { desdeISO });
}

export function sqlEntrouDetalhe(desdeISO: string): string {
  return erpSql("sqlEntrouDetalhe", { desdeISO });
}

export const DIAS_DE_OP_VIVA = 180;

export function sqlOpsAbertas(): string {
  return erpSql("sqlOpsAbertas", {  });
}

export const TETO_DE_OPS_POR_SALDO = 1500;

export function sqlSaldoDasOps(ops: readonly string[]): string | null {
  return erpSql("sqlSaldoDasOps", { ops });
}

export type SaldoDaOp = {
  op: string;

  estado: string;

  qtdOrdem: number;

  produzida: number;

  saldo: number;

  ultimaOp: number | null;

  descricao: string;

  item?: string | null;

  revisado: number | null;

  faltaRevisar: number | null;
};

export const MINIMO_M_LARGURA_CHEIA = 20;

export function sqlEntregasProximas(diasAdiante: number): string {
  return erpSql("sqlEntregasProximas", { diasAdiante });
}

export const SITUACOES_QUE_EMBARCAM = ["1", "2"] as const;

export function sqlOpsNovas(dias: number): string {
  return erpSql("sqlOpsNovas", { dias });
}

export const FOLGA_DA_OP = { minimo: 0.95, maximo: 1.4 } as const;

export type EntregaProxima = {
  entrega: string;
  cliente: string;
  item: string;
  descricao: string;

  qtde: number;

  pedida: number;
  atendida: number;
  parcelas: number;

  pedido: string;

  pedidos: number;
};

export type OpCandidata = { op: string; qtdOrdem: number; produzida: number };

export type EntregaCasada = EntregaProxima & {

  vinculo: "confirmada" | "automatica" | "alta" | "ambigua" | "fraca" | "nenhuma" | "estoque";
  candidatas: OpCandidata[];

  pronta: boolean;

  estoquePro: number | null;

  estoquePorDeposito: SaldoDisponivel | null;

  opConfirmada?: string;

  confirmadaPor?: "expedicao" | "carteira";
};

export function casarEntregasComOps(
  entregas: EntregaProxima[],
  abertas: { op: string; item: string; qtdOrdem: number; produzida: number }[],
  saldoPro?: Map<string, SaldoDisponivel>
): EntregaCasada[] {
  const porItem = new Map<string, OpCandidata[]>();
  for (const o of abertas) {
    const lista = porItem.get(o.item) ?? [];
    lista.push({ op: chaveOp(o.op), qtdOrdem: o.qtdOrdem, produzida: o.produzida });
    porItem.set(o.item, lista);
  }

  return entregas.map((e) => {
    const doItem = porItem.get(e.item) ?? [];
    const noTamanho = doItem.filter(
      (o) => o.qtdOrdem >= FOLGA_DA_OP.minimo * e.qtde && o.qtdOrdem <= FOLGA_DA_OP.maximo * e.qtde
    );

    const deEstoque = e.item.startsWith("711");
    const vinculo = deEstoque
      ? ("estoque" as const)
      : noTamanho.length === 1
        ? ("alta" as const)
        : noTamanho.length > 1
          ? ("ambigua" as const)
          : doItem.length > 0
            ? ("fraca" as const)
            : ("nenhuma" as const);
    const candidatas = (noTamanho.length > 0 ? noTamanho : doItem).slice(0, 4);
    const noEstoque = saldoPro?.get(e.item) ?? null;

    const disponivel = disponivelParaOItem(e.item, noEstoque);

    const pronta = deEstoque
      ? disponivel !== null && disponivel >= e.qtde
      : vinculo === "alta" && candidatas[0].produzida >= e.qtde;
    return {
      ...e,
      vinculo,
      candidatas,
      pronta,
      estoquePro: disponivel,
      estoquePorDeposito: noEstoque,
    };
  });
}

export const chaveOp = (v: unknown) => String(v ?? "").replace(/\D/g, "");

export const DIAS_DE_RECEM_LIBERADA = 7;

export const ehItemDeBase = (item: unknown) => ehCodigoForaDaCarteira(item);

export type OpAberta = {
  op: string;
  item: string;
  inicio: string;
  saldo: number;

  descricao?: string;
};

export type CarteiraClassificada = {

  programada: { ops: number; saldo: number };

  aSequenciar: { ops: number; saldo: number };

  bases: { ops: number; saldo: number };

  zumbis: { ops: number; saldo: number };

  zumbisLista: { op: string; descricao: string; inicio: string; saldo: number }[];
};

export type OpForaDaProgramacao = {
  op: string;
  item: string;
  descricao: string;
  cliente: string;
  qtdOrdem: number;
  saldo: number;

  prazo: string;

  base?: string;
};

export function sqlComponentesDasOps(ops: readonly string[]): string | null {
  return erpSql("sqlComponentesDasOps", { ops });
}

export type ComponenteReservado = { op: string; descr: string; q: number; categoria: string };

export function baseDasOps(componentes: readonly ComponenteReservado[]): Map<string, string> {
  const melhor = new Map<string, { nota: number; q: number; descr: string }>();
  for (const c of componentes) {
    const descr = c.descr.trim();
    const nota = c.categoria === "base" ? 2 : /^BASE\s+PINTADA/i.test(descr) ? 1 : 0;
    if (!nota || !descr) continue;
    const op = c.op.replace(/\D/g, "");
    const a = melhor.get(op);
    if (!a || nota > a.nota || (nota === a.nota && c.q > a.q)) melhor.set(op, { nota, q: c.q, descr });
  }
  return new Map([...melhor].map(([op, v]) => [op, v.descr.replace(/^BASE\s+(?!PINTADA)/i, "")]));
}

export const DIAS_DE_PRAZO_VENCIDO_FORA_DA_FILA = 7;

export function opsForaDaProgramacao(
  abertas: readonly { op: unknown; item: unknown; descricao?: unknown; cliente?: unknown; qtdOrdem: unknown; produzida: unknown; saldo: unknown; prazo?: unknown }[],
  opsProgramadas: ReadonlySet<string>,
  hojeISO: string
): OpForaDaProgramacao[] {
  const limite = new Date(`${hojeISO.slice(0, 10)}T12:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() - DIAS_DE_PRAZO_VENCIDO_FORA_DA_FILA);
  const desde = limite.toISOString().slice(0, 10);
  const fora: OpForaDaProgramacao[] = [];
  for (const o of abertas) {
    const op = chaveOp(o.op);
    const item = String(o.item ?? "").trim();
    const prazo = String(o.prazo ?? "").slice(0, 10);
    const qtdOrdem = Number(o.qtdOrdem) || 0;
    if (!op || opsProgramadas.has(op)) continue;
    if (!item.startsWith("7")) continue;
    if ((Number(o.produzida) || 0) > 0) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(prazo) || prazo.startsWith("9999") || prazo < desde) continue;
    if (qtdOrdem <= 0) continue;
    fora.push({
      op,
      item,
      descricao: String(o.descricao ?? "").trim(),
      cliente: String(o.cliente ?? "").trim(),
      qtdOrdem,
      saldo: Number(o.saldo) || 0,
      prazo,
    });
  }
  return fora.sort((a, b) => a.prazo.localeCompare(b.prazo) || b.qtdOrdem - a.qtdOrdem);
}

export function classificarCarteira(
  abertas: OpAberta[],
  opsProgramadas: Set<string>,
  hojeISO: string
): CarteiraClassificada {
  const limite = new Date(`${hojeISO.slice(0, 10)}T00:00:00Z`).getTime();
  const vazio = () => ({ ops: 0, saldo: 0 });
  const r: CarteiraClassificada = {
    programada: vazio(),
    aSequenciar: vazio(),
    bases: vazio(),
    zumbis: vazio(),
    zumbisLista: [],
  };
  for (const o of abertas) {
    const dias = (limite - new Date(o.inicio).getTime()) / 86_400_000;
    const balde = ehItemDeBase(o.item)
      ? r.bases
      : opsProgramadas.has(chaveOp(o.op))
        ? r.programada
        : dias <= DIAS_DE_RECEM_LIBERADA
          ? r.aSequenciar
          : r.zumbis;
    balde.ops++;
    balde.saldo += Number(o.saldo) || 0;
    if (balde === r.zumbis) {
      r.zumbisLista.push({
        op: o.op,
        descricao: o.descricao ?? o.item,
        inicio: o.inicio,
        saldo: Number(o.saldo) || 0,
      });
    }
  }
  r.zumbisLista.sort((a, b) => b.saldo - a.saldo);
  return r;
}

export function sqlLiberacoes(desdeISO: string): string {
  return erpSql("sqlLiberacoes", { desdeISO });
}

export function sqlCentrosPorDia(desdeISO: string): string {
  return erpSql("sqlCentrosPorDia", { desdeISO });
}

export function sqlMotivosDeRefugo(desdeISO: string): string {
  return erpSql("sqlMotivosDeRefugo", { desdeISO });
}

export type DiaES = { dia: string; entrou: number; saiu: number };

export function juntarSeries(
  entrou: Map<string, number>,
  saiu: Map<string, number>
): DiaES[] {
  const dias = [...new Set([...entrou.keys(), ...saiu.keys()])].sort();
  return dias.map((dia) => ({
    dia,
    entrou: entrou.get(dia) ?? 0,
    saiu: saiu.get(dia) ?? 0,
  }));
}

export function mediaMovel(serie: DiaES[], campo: "entrou" | "saiu", janela: number): number {
  const uteis = serie.filter((d) => d.entrou > 0 || d.saiu > 0).slice(-janela);
  if (!uteis.length) return 0;
  return uteis.reduce((s, d) => s + d[campo], 0) / uteis.length;
}

export function tendencia(serie: DiaES[], janela: number): number {
  return mediaMovel(serie, "entrou", janela) - mediaMovel(serie, "saiu", janela);
}

export function diasParaZerar(carteira: number, tend: number): number | null {
  if (tend >= 0 || carteira <= 0) return null;
  return Math.ceil(carteira / -tend);
}

export function canceladaDeFato(o: {
  estado: string;
  produzida: number | string | null;
  refugada?: number | string | null;
}): boolean {
  const terminou = o.estado === "Terminada" || o.estado === "Finalizada";
  const boa = Number(o.produzida ?? 0) || 0;
  const ruim = Number(o.refugada ?? 0) || 0;
  return terminou && boa === 0 && ruim === 0;
}

export const DEPOSITOS_DISPONIVEIS = ["PRO", "FAB", "DST", "DOC", "EXP"] as const;

export function sqlSaldoPro(): string {
  return erpSql("sqlSaldoPro", {  });
}

export type SaldoDisponivel = Record<string, number>;

export const totalDisponivel = (s: SaldoDisponivel | null | undefined): number | null =>
  s ? Object.values(s).reduce((t, v) => t + (Number(v) || 0), 0) : null;

export const FAMILIA_DA_DISTRIBUIDORA = "711";

export function itemUsaDistribuidora(item: string | null | undefined): boolean {
  return String(item ?? "").trim().startsWith(FAMILIA_DA_DISTRIBUIDORA);
}

export function disponivelParaOItem(
  item: string | null | undefined,
  saldo: SaldoDisponivel | null | undefined
): number | null {
  if (!saldo) return null;
  const usaDis = itemUsaDistribuidora(item);
  return Object.entries(saldo).reduce((t, [dep, v]) => {
    if (dep.toUpperCase() === "DST" && !usaDis) return t;
    return t + (Number(v) || 0);
  }, 0);
}

export function agruparSaldoPorDeposito(
  linhas: { item: unknown; deposito: unknown; saldo: unknown }[]
): Map<string, SaldoDisponivel> {
  const permitidos = new Set<string>(DEPOSITOS_DISPONIVEIS);
  const mapa = new Map<string, SaldoDisponivel>();
  for (const x of linhas) {
    const dep = String(x.deposito ?? "").trim().toUpperCase();
    if (!permitidos.has(dep)) continue;
    const item = String(x.item ?? "").trim();
    if (!item) continue;
    const atual = mapa.get(item) ?? {};
    atual[dep] = (atual[dep] ?? 0) + (Number(x.saldo) || 0);
    mapa.set(item, atual);
  }
  return mapa;
}

export function saldoPorDepositoEmTexto(
  s: SaldoDisponivel | null | undefined,
  formatar: (n: number) => string = (n) => String(Math.round(n))
): string {
  if (!s) return "";
  return Object.entries(s)
    .filter(([, v]) => (Number(v) || 0) > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([d, v]) => `${d} ${formatar(v)}`)
    .join(" · ");
}

export function chaveEntrega(e: { entrega: string; cliente: string; item: string }): string {
  return `${e.entrega}|${e.cliente}|${e.item}`;
}

export function aplicarVinculos(
  casadas: EntregaCasada[],
  confirmadas: Map<string, string>
): EntregaCasada[] {
  return casadas.map((c) => {
    const op = confirmadas.get(chaveEntrega(c));
    if (!op) return c;
    const daOp = c.candidatas.find((x) => x.op === op);
    const candidatas = daOp ? [daOp, ...c.candidatas.filter((x) => x.op !== op)] : c.candidatas;
    return {
      ...c,
      vinculo: "confirmada" as const,
      opConfirmada: op,
      candidatas,
      pronta: daOp ? daOp.produzida >= c.qtde : false,
    };
  });
}

export function aplicarAutomaticos(
  casadas: EntregaCasada[],
  automaticas: ReadonlyMap<string, string>
): EntregaCasada[] {
  return casadas.map((c) => {
    if (c.vinculo === "confirmada") return c;
    const op = automaticas.get(chaveEntrega(c));
    if (!op) return c;
    const daOp = c.candidatas.find((x) => x.op === op);
    const candidatas = daOp ? [daOp, ...c.candidatas.filter((x) => x.op !== op)] : c.candidatas;
    return {
      ...c,
      vinculo: "automatica" as const,
      opConfirmada: op,
      candidatas,
      pronta: daOp ? daOp.produzida >= c.qtde : false,
    };
  });
}

export function sqlFerramentas(desdeISO: string): string {
  return erpSql("sqlFerramentas", { desdeISO });
}

export function sqlFamiliasDoErp(): string {
  return erpSql("sqlFamiliasDoErp", {  });
}

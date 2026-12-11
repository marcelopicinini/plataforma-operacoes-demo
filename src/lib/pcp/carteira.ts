import { basePintada, separarBasePintada } from "./basePintada";
import type { ItemProgramacao, MaquinaProgramacao } from "./parse";
import { familiaDaReuniao, ROTULO_FAMILIA, type CarteiraDaProgramacao, type FamiliaReuniao } from "../dw/reuniao";
import { itemEhLoteParcial, linhaDaProgramacaoEhLoteParcial } from "../loteParcial";

export interface FatiaCarteira {
  rotulo: string;
  pecas: number;
  ops: number;
}

export interface Carteira {

  pecas: number;

  saldo: number;
  ops: number;
  mediaPorOp: number;

  comSemData: { pecas: number; ops: number };

  basePintadaFora: { pecas: number; ops: number };

  porFamilia: Record<FamiliaReuniao | "geral", { m: number; ops: number }>;

  segmentos: SegmentoDaCarteira[];

  porMes: FatiaCarteira[];

  porCliente: FatiaCarteira[];

  semDataValida: FatiaCarteira;

  opsSemData: OpSemData[];
}

export interface SegmentoDaCarteira {
  id: "seriados" | "tecnico";
  rotulo: string;
  ops: number;
  pecas: number;

  loteMedio: number | null;

  lotesDeLoteParcial: number;

  chapa?: { ops: number; pecas: number; loteMedio: number | null };
}

export interface OpSemData {
  op: string;
  cliente: string;

  produto: string;
  item: string;
  pecas: number;

  dataNoErp: string;
}

const MESES = [
  "jan", "fev", "mar", "abr", "mai", "jun",
  "jul", "ago", "set", "out", "nov", "dez",
];

export function opsDeLoteParcialDaProgramacao(maquinas: MaquinaProgramacao[]): Set<string> {
  const meias = new Set<string>();
  for (const m of maquinas)
    for (const it of m.itens)
      if (linhaDaProgramacaoEhLoteParcial(m.descricao, it.item, it.referencia)) meias.add(it.op.replace(/\D/g, "") || it.op);
  return meias;
}

export function calcularCarteira(
  maquinas: MaquinaProgramacao[],

  codigoDaOp: (op: string) => string | null = () => null,

  saldos: readonly SaldoDaOpNaCarteira[] = []
): Carteira {
  const ordemDaOp = new Map<string, number>();
  for (const x of saldos) {
    const k = String(x.op ?? "").replace(/\D/g, "");
    if (k && (x.qtdOrdem ?? 0) > 0) ordemDaOp.set(k, x.qtdOrdem as number);
  }
  const itemDoSaldo = itensDosSaldos(saldos);
  const saldoDe = new Map<string, SaldoDaOpNaCarteira>();
  for (const x of saldos) {
    const k = String(x.op ?? "").replace(/\D/g, "");
    if (k) saldoDe.set(k, x);
  }

  const porOp = new Map<
    string,
    { op: string; qtd: number; cliente: string; entrega: string; produto: string; item: string }
  >();
  for (const m of maquinas) {
    for (const it of m.itens) {
      const qtdDoTxt = it.qtdPrev ?? 0;

      const chave = it.op.replace(/\D/g, "") || it.op;
      const qtd = ordemDaOp.get(chave) ?? qtdDoTxt;
      const atual = porOp.get(chave);
      if (!atual || qtd > atual.qtd)
        porOp.set(chave, {
          op: it.op,
          qtd,
          cliente: it.cliente.trim(),
          entrega: it.dtTermino.trim(),
          produto: (it.referencia ?? "").trim(),
          item: (it.item ?? "").trim(),
        });
    }
  }

  const todasComBase = [...porOp.values()];
  const ehBase = (o: (typeof todasComBase)[number]) =>
    basePintada(codigoDaOp(o.op) ?? itemDoSaldo.get(o.op.replace(/\D/g, "")) ?? null, o.item) !== null;
  const todas = todasComBase.filter((o) => !ehBase(o));
  const fora = todasComBase.filter(ehBase);

  const agrupar = (de: typeof todas, chave: (o: (typeof todas)[number]) => string) => {
    const mapa = new Map<string, { pecas: number; ops: number }>();
    for (const o of de) {
      const k = chave(o);
      const a = mapa.get(k) ?? { pecas: 0, ops: 0 };
      a.pecas += o.qtd;
      a.ops++;
      mapa.set(k, a);
    }
    return [...mapa.entries()].map(([rotulo, v]) => ({ rotulo, ...v }));
  };

  const mesDe = (entrega: string) => {
    const m = entrega.match(/^(\d{2})\/(\d{2})/);
    if (!m) return "sem data";
    const mes = parseInt(m[2], 10);
    if (!(mes >= 1 && mes <= 12)) return "sem data";
    return MESES[mes - 1];
  };

  const lista = todas;
  const pecas = lista.reduce((s, o) => s + o.qtd, 0);
  const ops = lista.length;
  const pecasComSemData = todas.reduce((s, o) => s + o.qtd, 0);

  const porMes = agrupar(todas, (o) => mesDe(o.entrega)).sort((a, b) => {
    if (a.rotulo === "sem data") return 1;
    if (b.rotulo === "sem data") return -1;
    return MESES.indexOf(a.rotulo) - MESES.indexOf(b.rotulo);
  });

  const porCliente = agrupar(lista, (o) => o.cliente.toUpperCase() || "não informado")
    .sort((a, b) => b.pecas - a.pecas)
    .slice(0, 6);

  const meias = opsDeLoteParcialDaProgramacao(maquinas);
  type Soma = { ops: number; pecas: number; cheiasOps: number; cheiasPecas: number };
  const zero = (): Soma => ({ ops: 0, pecas: 0, cheiasOps: 0, cheiasPecas: 0 });
  const fam = new Map<FamiliaReuniao, Soma>();
  for (const o of lista) {
    const f = familiaDaReuniao(`${o.item} ${o.produto}`);
    const a = fam.get(f) ?? zero();
    a.ops++;
    a.pecas += o.qtd;

    if (!meias.has(o.op.replace(/\D/g, "") || o.op)) {
      a.cheiasOps++;
      a.cheiasPecas += o.qtd;
    }
    fam.set(f, a);
  }
  const fem = fam.get("seriados") ?? zero();
  const esp = fam.get("tecnico") ?? zero();
  const chapa = fam.get("chapa") ?? zero();
  const lote = (x: Soma) => (x.cheiasOps ? Math.round(x.cheiasPecas / x.cheiasOps) : null);
  const tecnico: Soma = {
    ops: esp.ops + chapa.ops,
    pecas: esp.pecas + chapa.pecas,
    cheiasOps: esp.cheiasOps + chapa.cheiasOps,
    cheiasPecas: esp.cheiasPecas + chapa.cheiasPecas,
  };
  const emM = (x: { ops: number; pecas: number }) => ({ m: Math.round(x.pecas), ops: x.ops });
  const porFamilia: Carteira["porFamilia"] = {
    geral: { m: Math.round(pecas), ops },
    seriados: emM(fem),
    tecnico: emM(esp),
    chapa: emM(chapa),
  };
  const segmentos: SegmentoDaCarteira[] = [
    {
      id: "seriados",
      rotulo: ROTULO_FAMILIA.seriados,
      ops: fem.ops,
      pecas: Math.round(fem.pecas),
      loteMedio: lote(fem),
      lotesDeLoteParcial: fem.ops - fem.cheiasOps,
    },
    {
      id: "tecnico",
      rotulo: "Componentes técnicos",
      ops: tecnico.ops,
      pecas: Math.round(tecnico.pecas),
      loteMedio: lote(tecnico),
      lotesDeLoteParcial: tecnico.ops - tecnico.cheiasOps,
      chapa: { ops: chapa.ops, pecas: Math.round(chapa.pecas), loteMedio: lote(chapa) },
    },
  ];

  const semData = porMes.find((f) => f.rotulo === "sem data");

  const opsSemData: OpSemData[] = todas
    .filter((o) => mesDe(o.entrega) === "sem data")
    .map((o) => ({ op: o.op, cliente: o.cliente, produto: o.produto, item: o.item, pecas: Math.round(o.qtd), dataNoErp: o.entrega }))
    .sort((a, c) => c.pecas - a.pecas);

  return {
    pecas: Math.round(pecas),
    saldo: Math.round(lista.reduce((s, o) => s + saldoDaOpNaCarteira(o.qtd, saldoDe.get(o.op.replace(/\D/g, ""))), 0)),
    ops,
    mediaPorOp: ops ? Math.round(pecas / ops) : 0,
    comSemData: { pecas: Math.round(pecasComSemData), ops: todas.length },
    basePintadaFora: { pecas: Math.round(fora.reduce((a, o) => a + o.qtd, 0)), ops: fora.length },
    porFamilia,
    segmentos,
    porMes: porMes.map((f) => ({ ...f, pecas: Math.round(f.pecas) })),
    porCliente: porCliente.map((f) => ({ ...f, pecas: Math.round(f.pecas) })),
    semDataValida: semData
      ? { ...semData, pecas: Math.round(semData.pecas) }
      : { rotulo: "sem data", pecas: 0, ops: 0 },
    opsSemData,
  };
}

export function carteiraDaProgramacao(
  maquinas: MaquinaProgramacao[],
  importadoEm: string | null = null,
  codigoDaOp: (op: string) => string | null = () => null,

  saldos: readonly SaldoDaOpNaCarteira[] = []
): CarteiraDaProgramacao {
  const c = calcularCarteira(maquinas, codigoDaOp, saldos);
  return {
    porFamilia: c.porFamilia,
    importadoEm,
    semData: { m: c.semDataValida.pecas, ops: c.semDataValida.ops },
    basePintadaFora: { m: c.basePintadaFora.pecas, ops: c.basePintadaFora.ops },
  };
}

export function programadoDasLinhas(
  maquinas: MaquinaProgramacao[],
  rotulos: readonly string[] = ["Linha Alfa", "Linha Beta"]
): { rotulo: string; m: number; ops: number; loteMedio: number | null; lotesDeLoteParcial: number }[] {
  return rotulos.map((rotulo) => {
    const alvo = rotulo.trim().toUpperCase();
    const doCentro = maquinas.filter((m) => m.descricao.trim().toUpperCase() === alvo);
    const itens = doCentro.flatMap((m) => m.itens);
    const m = itens.reduce((s, it) => s + (it.qtdPrev ?? 0), 0);
    const porOp = new Map<string, { qtd: number; meia: boolean }>();
    for (const it of itens) {
      const a = porOp.get(it.op);
      const qtd = it.qtdPrev ?? 0;
      if (!a || qtd > a.qtd) porOp.set(it.op, { qtd, meia: itemEhLoteParcial(it.item) });
    }
    const cheias = [...porOp.values()].filter((o) => !o.meia);
    return {
      rotulo,
      m: Math.round(m),
      ops: porOp.size,
      loteMedio: cheias.length ? Math.round(cheias.reduce((s, o) => s + o.qtd, 0) / cheias.length) : null,
      lotesDeLoteParcial: porOp.size - cheias.length,
    };
  });
}

import { ehRevisaoFinal, jornadaUtilMin } from "./roteiro";
import type { ConfigMaquina } from "./useParametros";

export interface LinhaCarteira {
  op: string;
  cliente: string;

  clienteDoPedido?: boolean;
  item: string;
  base: string;

  qtd: number;

  qtdOrigem: "ordem" | "txt";

  saldo: number | null;

  saldoRegua: "revisar" | "estoque" | null;

  entrouNoEstoque: number | null;

  estadoErp: string | null;

  entrega: string;

  maquinas: { centro: string; desc: string }[];

  soRevisao: boolean;

  atencao: boolean;

  foraDaProgramacao?: boolean;
}

export interface CarteiraDetalhada {
  linhas: LinhaCarteira[];

  total: FatiaCarteira;

  saldoTotal: number;

  soRevisao: FatiaCarteira;
  emProducao: FatiaCarteira;

  foraDaProgramacao: FatiaCarteira;

  atencao: FatiaCarteira;
  porMes: FatiaCarteira[];
  porCliente: FatiaCarteira[];

  revisoras: FatiaCarteira[];

  basePintadaFora: FatiaCarteira;
}

function precisaDeAtencao(entrega: string, hojeDia: number, hojeMes: number): boolean {
  const m = /^(\d{2})\/(\d{2})/.exec(entrega.trim());
  if (!m) return true;
  const dia = parseInt(m[1], 10);
  const mes = parseInt(m[2], 10);
  if (!(mes >= 1 && mes <= 12) || !(dia >= 1 && dia <= 31)) return true;

  if (mes < hojeMes) return true;
  return mes === hojeMes && dia < hojeDia;
}

export interface SaldoDaOpNaCarteira {
  op: string;

  saldo: number;
  estado: string;

  qtdOrdem?: number | null;

  faltaRevisar?: number | null;

  produzida?: number | null;

  descricao?: string | null;

  item?: string | null;
}

export const CENTRO_FORA_DA_PROGRAMACAO = "FORA-DA-PROGRAMACAO";
export const DESCRICAO_FORA_DA_PROGRAMACAO = "fora da programação";

export function saldoDaOpNaCarteira(qtd: number, doErp: SaldoDaOpNaCarteira | null | undefined): number {
  if (!doErp) return Math.max(0, qtd);
  const v = doErp.faltaRevisar !== null && doErp.faltaRevisar !== undefined ? doErp.faltaRevisar : doErp.saldo;
  return Math.max(0, Number(v) || 0);
}

export interface OpForaDaProgramacaoNaCarteira {
  op: string;
  descricao: string;
  cliente: string;
  qtdOrdem: number;

  prazo: string;

  base?: string;
}

export function comForaDaProgramacao(
  maquinas: MaquinaProgramacao[],
  fora: readonly OpForaDaProgramacaoNaCarteira[] | null | undefined
): MaquinaProgramacao[] {
  if (!fora?.length || !maquinas.length) return maquinas;
  const naProgramacao = new Set(maquinas.flatMap((m) => m.itens.map((i) => i.op.replace(/\D/g, ""))));
  const itens: ItemProgramacao[] = fora
    .filter((f) => !naProgramacao.has(f.op.replace(/\D/g, "")))
    .map((f) => ({
      cliente: f.cliente,
      op: f.op,
      seq: "",
      dtTermino: `${f.prazo.slice(8, 10)}/${f.prazo.slice(5, 7)}`,
      item: f.descricao,
      ferramenta: "",
      referencia: f.base ?? "",
      qtdPrev: f.qtdOrdem,
      erpInicio: "",
      erpFim: "",
    }));
  if (!itens.length) return maquinas;
  return [...maquinas, { centro: CENTRO_FORA_DA_PROGRAMACAO, descricao: DESCRICAO_FORA_DA_PROGRAMACAO, itens }];
}

function itensDosSaldos(saldos: readonly SaldoDaOpNaCarteira[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const x of saldos) {
    const k = String(x.op ?? "").replace(/\D/g, "");
    if (k && x.item) m.set(k, x.item);
  }
  return m;
}

export function calcularCarteiraDetalhada(
  maquinas: MaquinaProgramacao[],
  hoje = new Date(),
  saldos: readonly SaldoDaOpNaCarteira[] = [],

  codigoDaOp: (op: string) => string | null = () => null,

  clienteDoPedido: (op: string) => string | null = () => null
): CarteiraDetalhada {

  const porOpSaldo = new Map<string, SaldoDaOpNaCarteira>();
  for (const x of saldos) {
    const k = String(x.op ?? "").replace(/\D/g, "");
    if (k) porOpSaldo.set(k, x);
  }
  const hojeDia = hoje.getDate();
  const hojeMes = hoje.getMonth() + 1;

  const porOp = new Map<
    string,
    { qtd: number; cliente: string; item: string; base: string; entrega: string;
      maquinas: { centro: string; desc: string; seq: number }[] }
  >();

  for (const m of maquinas) {
    for (const it of m.itens) {
      const qtd = it.qtdPrev ?? 0;
      const seq = parseInt(it.seq, 10);
      const a = porOp.get(it.op);
      if (!a) {
        porOp.set(it.op, {
          qtd,
          cliente: it.cliente.trim(),
          item: (it.item ?? "").trim(),
          base: (it.referencia ?? "").trim(),
          entrega: (it.dtTermino ?? "").trim(),
          maquinas: [{ centro: m.centro, desc: m.descricao, seq: Number.isFinite(seq) ? seq : 999 }],
        });
      } else {
        if (qtd > a.qtd) a.qtd = qtd;
        if (!a.cliente) a.cliente = it.cliente.trim();
        if (!a.item) a.item = (it.item ?? "").trim();
        if (!a.base) a.base = (it.referencia ?? "").trim();
        if (!a.entrega) a.entrega = (it.dtTermino ?? "").trim();
        a.maquinas.push({ centro: m.centro, desc: m.descricao, seq: Number.isFinite(seq) ? seq : 999 });
      }
    }
  }

  const todasAsLinhas: LinhaCarteira[] = [...porOp.entries()].map(([op, v]) => {
    const maqs = [...v.maquinas]
      .sort((a, b) => a.seq - b.seq)
      .map((x) => ({ centro: x.centro, desc: x.desc }));
    const doErp = porOpSaldo.get(op.replace(/\D/g, "")) ?? null;

    const qtdOrdem = doErp && (doErp.qtdOrdem ?? 0) > 0 ? (doErp.qtdOrdem as number) : null;
    const temRevisar = doErp !== null && doErp.faltaRevisar !== null && doErp.faltaRevisar !== undefined;
    return {
      op,
      cliente: clienteDoPedido(op) || v.cliente,
      clienteDoPedido: Boolean(clienteDoPedido(op)),

      item: doErp?.descricao?.trim() || v.item,
      base: v.base,
      qtd: qtdOrdem ?? v.qtd,
      qtdOrigem: qtdOrdem !== null ? "ordem" : "txt",
      saldo: doErp ? (temRevisar ? (doErp.faltaRevisar as number) : doErp.saldo) : null,
      saldoRegua: doErp ? (temRevisar ? "revisar" : "estoque") : null,
      entrouNoEstoque: doErp ? (doErp.produzida ?? null) : null,
      estadoErp: doErp ? doErp.estado : null,
      entrega: v.entrega,
      maquinas: maqs,

      soRevisao:
        maqs.length > 0 && maqs.every((m) => ehRevisaoFinal(m.centro) || ehRevisaoFinal(m.desc)),
      atencao: precisaDeAtencao(v.entrega, hojeDia, hojeMes),
      foraDaProgramacao: maqs.length > 0 && maqs.every((m) => m.centro === CENTRO_FORA_DA_PROGRAMACAO),
    };
  });

  const { ficam: linhas, saem } = separarBasePintada(
    todasAsLinhas,
    (op) => codigoDaOp(op) ?? porOpSaldo.get(op.replace(/\D/g, ""))?.item ?? null
  );

  const fatia = (rotulo: string, l: LinhaCarteira[]): FatiaCarteira => ({
    rotulo,
    pecas: Math.round(l.reduce((s, x) => s + x.qtd, 0)),
    ops: l.length,
  });

  const agrupar = (chave: (l: LinhaCarteira) => string): FatiaCarteira[] => {
    const mapa = new Map<string, LinhaCarteira[]>();
    for (const l of linhas) {
      const k = chave(l);
      mapa.set(k, [...(mapa.get(k) ?? []), l]);
    }
    return [...mapa.entries()].map(([k, l]) => fatia(k, l));
  };

  const mesDe = (entrega: string) => {
    const m = /^(\d{2})\/(\d{2})/.exec(entrega);
    if (!m) return "sem data";
    const mes = parseInt(m[2], 10);
    return mes >= 1 && mes <= 12 ? MESES[mes - 1] : "sem data";
  };

  const revisoras = new Map<string, { desc: string; linhas: LinhaCarteira[] }>();
  for (const l of linhas) {

    const centrosDela = new Set(
      l.maquinas.filter((m) => ehRevisaoFinal(m.centro) || ehRevisaoFinal(m.desc)).map((m) => m.centro)
    );
    for (const centro of centrosDela) {
      const desc = l.maquinas.find((m) => m.centro === centro)?.desc ?? centro;
      const a = revisoras.get(centro) ?? { desc, linhas: [] };
      a.linhas.push(l);
      revisoras.set(centro, a);
    }
  }

  return {
    linhas,
    total: fatia("carteira", linhas),
    saldoTotal: Math.round(linhas.reduce((s, l) => s + Math.max(0, l.saldo ?? l.qtd), 0)),
    soRevisao: fatia("só falta revisar", linhas.filter((l) => l.soRevisao)),
    emProducao: fatia("em produção", linhas.filter((l) => !l.soRevisao && !l.foraDaProgramacao)),
    foraDaProgramacao: fatia("fora da programação", linhas.filter((l) => l.foraDaProgramacao)),
    atencao: fatia("vencida ou sem data", linhas.filter((l) => l.atencao)),
    porMes: agrupar((l) => mesDe(l.entrega)).sort((a, b) => {
      if (a.rotulo === "sem data") return 1;
      if (b.rotulo === "sem data") return -1;
      return MESES.indexOf(a.rotulo) - MESES.indexOf(b.rotulo);
    }),
    porCliente: agrupar((l) => l.cliente.toUpperCase() || "não informado")
      .sort((a, b) => b.pecas - a.pecas)
      .slice(0, 8),
    revisoras: [...revisoras.entries()]
      .map(([centro, v]) => fatia(`${v.desc} (${centro})`, v.linhas))
      .sort((a, b) => b.pecas - a.pecas),
    basePintadaFora: fatia("base pintada, fora da carteira", saem.map((x) => x.linha)),
  };
}

export function diasAteEntrega(entrega: string, hojeISO: string): number | null {
  const m = /^(\d{2})\/(\d{2})/.exec(entrega.trim());
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return null;
  const anoHoje = Number(hojeISO.slice(0, 4));
  const hoje = new Date(`${hojeISO.slice(0, 10)}T00:00:00Z`).getTime();
  let melhor: number | null = null;
  for (const ano of [anoHoje - 1, anoHoje, anoHoje + 1]) {
    const t = Date.UTC(ano, mes - 1, dia);
    if (isNaN(t)) continue;
    const dias = Math.round((t - hoje) / 86_400_000);
    if (melhor === null || Math.abs(dias) < Math.abs(melhor)) melhor = dias;
  }
  return melhor;
}

export type ReguaDaFila = "vence-antes" | "recente-primeiro";

export interface LinhaOrdenavel {
  op: string;

  dias: number | null;

  tamanho: number;
}

export function ordenarPorRegua<T extends LinhaOrdenavel>(
  linhas: T[],
  posicaoDe: ReadonlyMap<string, number>,
  regua: ReguaDaFila = "vence-antes"
): T[] {
  const soDigitos = (op: string) => op.replace(/\D/g, "");
  return [...linhas].sort((a, b) => {
    const pa = posicaoDe.get(soDigitos(a.op));
    const pb = posicaoDe.get(soDigitos(b.op));
    if (pa !== undefined && pb !== undefined) return pa - pb;
    if (pa !== undefined) return -1;
    if (pb !== undefined) return 1;

    if (a.dias === null && b.dias === null) return b.tamanho - a.tamanho;
    if (a.dias === null) return 1;
    if (b.dias === null) return -1;
    if (a.dias !== b.dias) {
      return regua === "vence-antes" ? a.dias - b.dias : b.dias - a.dias;
    }
    return b.tamanho - a.tamanho;
  });
}

export function ordenarFilaDaRevisao(
  linhas: LinhaCarteira[],
  posicaoDe: ReadonlyMap<string, number>,
  hojeISO: string,
  regua: ReguaDaFila = "recente-primeiro"
): LinhaCarteira[] {
  const comDias = linhas.map((l) => ({
    l,
    op: l.op,
    dias: diasAteEntrega(l.entrega, hojeISO),
    tamanho: l.qtd,
  }));
  return ordenarPorRegua(comDias, posicaoDe, regua).map((x) => x.l);
}

export type ColunaCarteira = "entrega" | "op" | "qtd" | "saldo" | "cliente" | "item" | "base";
export type DirecaoOrdem = "asc" | "desc";

export interface LinhaDaTabela {
  op: string;
  cliente: string;
  item: string;
  qtd: number;

  saldo?: number | null;
  entrega: string;

  base?: string;
}

export function ordenarCarteira<T extends LinhaDaTabela>(
  linhas: T[],
  coluna: ColunaCarteira,
  direcao: DirecaoOrdem,
  hojeISO: string
): T[] {
  const sinal = direcao === "asc" ? 1 : -1;
  const soDigitos = (s: string) => Number(String(s).replace(/\D/g, "")) || 0;
  const texto = (a: string, b: string) =>
    a.localeCompare(b, "pt-BR", { sensitivity: "base", numeric: true });

  return [...linhas].sort((a, b) => {
    if (coluna === "entrega") {
      const da = diasAteEntrega(a.entrega, hojeISO);
      const db = diasAteEntrega(b.entrega, hojeISO);
      if (da === null && db === null) return b.qtd - a.qtd;
      if (da === null) return 1;
      if (db === null) return -1;
      if (da !== db) return sinal * (da - db);
      return b.qtd - a.qtd;
    }
    if (coluna === "qtd") {
      if (a.qtd !== b.qtd) return sinal * (a.qtd - b.qtd);
      return soDigitos(a.op) - soDigitos(b.op);
    }
    if (coluna === "saldo") {

      const sa = a.saldo ?? null;
      const sb = b.saldo ?? null;
      if (sa === null && sb === null) return b.qtd - a.qtd;
      if (sa === null) return 1;
      if (sb === null) return -1;
      if (sa !== sb) return sinal * (sa - sb);
      return soDigitos(a.op) - soDigitos(b.op);
    }
    if (coluna === "op") {
      const d = soDigitos(a.op) - soDigitos(b.op);
      if (d !== 0) return sinal * d;
      return b.qtd - a.qtd;
    }

    const va = coluna === "cliente" ? a.cliente : coluna === "base" ? a.base ?? "" : a.item;
    const vb = coluna === "cliente" ? b.cliente : coluna === "base" ? b.base ?? "" : b.item;
    if (!va && !vb) return b.qtd - a.qtd;
    if (!va) return 1;
    if (!vb) return -1;
    const d = texto(va, vb);
    if (d !== 0) return sinal * d;
    return b.qtd - a.qtd;
  });
}

export function trocarNaFila<T extends { op: string }>(
  todas: readonly T[],
  visiveis: readonly T[],
  op: string,
  direcao: -1 | 1
): T[] | null {
  const atual = visiveis.findIndex((l) => l.op === op);
  const destino = atual + direcao;
  if (atual < 0 || destino < 0 || destino >= visiveis.length) return null;

  const opA = visiveis[atual].op;
  const opB = visiveis[destino].op;

  const nova = [...todas];
  const iA = nova.findIndex((l) => l.op === opA);
  const iB = nova.findIndex((l) => l.op === opB);

  if (iA < 0 || iB < 0) return null;

  [nova[iA], nova[iB]] = [nova[iB], nova[iA]];
  return nova;
}

export interface CargaDaMaquina {
  centro: string;
  descricao: string;
  ops: number;
  pecas: number;

  loteMedio: number | null;

  dias: number | null;

  fim: Date | null;
}

export function cargaDasMaquinas(
  maquinas: MaquinaProgramacao[],
  plano: { porCentro: ReadonlyMap<string, readonly { duracaoMin: number; fimEm: Date }[]> } | null,
  configDe: (centro: string, descricao: string) => ConfigMaquina | null
): { maquinas: CargaDaMaquina[]; revisao: { ops: number; pecas: number; revisoras: number } } {
  const lista: CargaDaMaquina[] = [];
  const meias = opsDeLoteParcialDaProgramacao(maquinas);
  const opsDaRevisao = new Set<string>();
  let pecasDaRevisao = 0;
  let revisoras = 0;
  for (const m of maquinas) {
    const pecas = m.itens.reduce((s, it) => s + (it.qtdPrev ?? 0), 0);
    if (ehRevisaoFinal(m.centro) || ehRevisaoFinal(m.descricao)) {
      revisoras++;
      pecasDaRevisao += pecas;
      for (const it of m.itens) opsDaRevisao.add(it.op);
      continue;
    }
    const ests = plano?.porCentro.get(m.centro) ?? [];
    const cfg = configDe(m.centro, m.descricao);
    const fim = ests.reduce<Date | null>((u, e) => (!u || e.fimEm.getTime() > u.getTime() ? e.fimEm : u), null);
    const minutos = ests.reduce((s, e) => s + e.duracaoMin, 0);
    const maiorPorOp = new Map<string, { qtd: number; meia: boolean }>();
    for (const it of m.itens) {
      const qtd = it.qtdPrev ?? 0;
      const a = maiorPorOp.get(it.op);
      if (!a || qtd > a.qtd) maiorPorOp.set(it.op, { qtd, meia: meias.has(it.op.replace(/\D/g, "") || it.op) });
    }
    const cheias = [...maiorPorOp.values()].filter((o) => !o.meia);
    lista.push({
      centro: m.centro,
      descricao: m.descricao,
      ops: new Set(m.itens.map((it) => it.op)).size,
      pecas: Math.round(pecas),
      loteMedio: cheias.length ? Math.round(cheias.reduce((a, o) => a + o.qtd, 0) / cheias.length) : null,
      dias: cfg && ests.length ? Math.round((minutos / jornadaUtilMin(cfg)) * 10) / 10 : null,
      fim,
    });
  }

  lista.sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1) || b.pecas - a.pecas);
  return {
    maquinas: lista.filter((m) => m.ops > 0),
    revisao: { ops: opsDaRevisao.size, pecas: Math.round(pecasDaRevisao), revisoras },
  };
}

import { erpSql } from "@/lib/erp/simulado/sql";
import type { OperacaoRoteiro, RoteiroOp } from "./roteiro";
import type { EntregaProxima, EntregaCasada, OpCandidata } from "@/lib/dw/producao";
import { aplicarAutomaticos, aplicarVinculos, chaveEntrega, chaveOp } from "@/lib/dw/producao";
import type { LinhaCarteira } from "./carteira";

export type EtapaGargalo = {
  seq: number;
  centro: string;
  maquina: string;

  qtd: number;

  inicio: string | null;
  fim: string | null;

  esperaMin: number | null;

  processoMin: number | null;

  consumoMin: number | null;

  fatia: number | null;

  motivo: "fila" | "processo" | null;

  sobreposta: boolean;
};

export type AnaliseGargalo = {

  etapas: EtapaGargalo[];

  gargalo: EtapaGargalo | null;

  empatadas: EtapaGargalo[];

  totalMin: number | null;

  semData: number;
};

const MIN = 60_000;
const iso = (d: Date | null | undefined): string | null =>
  d instanceof Date && Number.isFinite(d.getTime()) ? d.toISOString() : null;

export function calcularGargalo(
  operacoes: OperacaoRoteiro[],
  referencia: Date
): AnaliseGargalo {
  const ordenado = [...operacoes].sort((a, b) => a.seq - b.seq);

  const etapas: EtapaGargalo[] = [];
  let disponivelEm: Date | null = referencia;
  let semData = 0;

  for (const o of ordenado) {
    const temData = Boolean(o.inicio && o.fim);
    if (!temData) semData++;

    const esperaMin =
      disponivelEm && o.inicio
        ? (o.inicio.getTime() - disponivelEm.getTime()) / MIN
        : null;
    const processoMin =
      o.inicio && o.fim ? (o.fim.getTime() - o.inicio.getTime()) / MIN : null;
    const consumoMin =
      esperaMin !== null && processoMin !== null ? esperaMin + processoMin : null;

    etapas.push({
      seq: o.seq,
      centro: o.centro,
      maquina: o.maquina,
      qtd: o.qtd,
      inicio: iso(o.inicio),
      fim: iso(o.fim),
      esperaMin,
      processoMin,
      consumoMin,
      fatia: null,
      motivo:
        esperaMin === null || processoMin === null
          ? null
          : esperaMin > processoMin
            ? "fila"
            : "processo",
      sobreposta: esperaMin !== null && esperaMin < 0,
    });

    disponivelEm = o.fim ?? null;
  }

  const ultimaComFim = [...ordenado].reverse().find((o) => o.fim);
  const totalMin = ultimaComFim?.fim
    ? (ultimaComFim.fim.getTime() - referencia.getTime()) / MIN
    : null;

  if (totalMin !== null && totalMin > 0) {
    for (const e of etapas) {
      e.fatia = e.consumoMin === null ? null : e.consumoMin / totalMin;
    }
  }

  const medidas = etapas.filter((e) => e.consumoMin !== null);
  const arredondado = (e: EtapaGargalo) => Math.round(e.consumoMin as number);
  const topo = medidas.length ? Math.max(...medidas.map(arredondado)) : null;
  const empatadas =
    topo === null ? [] : medidas.filter((e) => arredondado(e) === topo);

  const gargalo = empatadas.length
    ? [...empatadas].sort((a, b) => a.seq - b.seq)[0]
    : null;

  return { etapas, gargalo, empatadas, totalMin, semData };
}

export function duracaoEmTexto(min: number | null): string {
  if (min === null || !Number.isFinite(min)) return "—";
  const sinal = min < 0 ? "−" : "";
  const abs = Math.abs(min);
  if (abs < 60) return `${sinal}${Math.round(abs)} min`;
  if (abs < 24 * 60) {
    const h = Math.floor(abs / 60);
    const m = Math.round(abs - h * 60);
    return m ? `${sinal}${h} h ${m} min` : `${sinal}${h} h`;
  }
  const d = Math.floor(abs / (24 * 60));
  const h = Math.round((abs - d * 24 * 60) / 60);
  return h ? `${sinal}${d} d ${h} h` : `${sinal}${d} d`;
}

const COMBINANTES = /[̀-ͯ]/g;

export const chaveDeBusca = (s: unknown): string =>
  String(s ?? "").toLowerCase().normalize("NFD").replace(COMBINANTES, "");

export function combina(campos: unknown[], busca: string): boolean {
  const q = chaveDeBusca(busca).trim();
  if (!q) return true;
  return chaveDeBusca(campos.filter(Boolean).join(" ")).includes(q);
}

export function sqlPedidosNaJanela(diasAtras: number, diasAdiante: number): string {
  return erpSql("sqlPedidosNaJanela", { diasAtras, diasAdiante });
}

export type LinhaPedido = {
  entrega: string;
  cliente: string;
  item: string;
  pedido: string;
  descricao: string;
  qtde: number;
  pedida: number;
  atendida: number;
  parcelas: number;
};

export function automaticasPorGrupo(
  porPedido: readonly PedidoDoGrupo[],
  entregas: readonly EntregaParaVincular[]
): Map<string, string> {
  const SEM_DATA = "9999-99-99";
  const fechaDe = (ops: readonly { op: string; fim: string | null }[]) =>
    ops.reduce<{ op: string; fim: string } | null>((u, o) => {
      const fim = o.fim ?? SEM_DATA;
      return !u || fim >= u.fim ? { op: o.op, fim } : u;
    }, null);

  const porPedidoItem = new Map<string, { entrega: string | null; op: string; fim: string }[]>();
  for (const e of entregas) {
    const f = fechaDe(e.ops);
    if (!f) continue;
    const k = `${e.pedido.trim()}|${e.item.trim()}`;
    porPedidoItem.set(k, [...(porPedidoItem.get(k) ?? []), { entrega: e.entrega, ...f }]);
  }

  const porGrupo = new Map<string, { op: string; fim: string }>();
  for (const l of porPedido) {
    const achados = porPedidoItem.get(`${l.pedido.trim()}|${l.item.trim()}`) ?? [];
    if (!achados.length) continue;
    const mesmaEntrega = achados.filter((a) => a.entrega === l.entrega);
    const f = fechaDe(mesmaEntrega.length ? mesmaEntrega : achados);
    if (!f) continue;
    const g = chaveEntrega({ entrega: l.entrega, cliente: l.cliente, item: l.item });
    const atual = porGrupo.get(g);
    if (!atual || f.fim >= atual.fim) porGrupo.set(g, f);
  }
  return new Map([...porGrupo].map(([g, f]) => [g, chaveOp(f.op)]));
}

export type PedidoDoGrupo = Pick<LinhaPedido, "entrega" | "cliente" | "item" | "pedido">;

export type EntregaParaVincular = {
  pedido: string;
  item: string;
  cliente: string;
  entrega: string | null;
  ops: readonly { op: string; fim: string | null }[];
};

export function pedidosDasEntregas(
  linhas: readonly Pick<EntregaProxima, "entrega" | "cliente" | "item" | "pedido">[],
  pendentes: readonly Pick<EntregaParaVincular, "pedido" | "item" | "cliente" | "entrega">[] | null
): PedidoDoGrupo[] {
  const k = (entrega: string | null, cliente: string, item: string) =>
    `${(entrega ?? "").trim()}|${cliente.trim()}|${item.trim()}`;
  const pedidosPorGrupo = new Map<string, Set<string>>();
  for (const p of pendentes ?? []) {
    const g = k(p.entrega, p.cliente, p.item);
    const pedido = p.pedido.trim();
    if (!pedido) continue;
    pedidosPorGrupo.set(g, (pedidosPorGrupo.get(g) ?? new Set()).add(pedido));
  }
  const saida: PedidoDoGrupo[] = [];
  for (const l of linhas) {
    const doRetrato = pedidosPorGrupo.get(k(l.entrega, l.cliente, l.item));
    const pedidos = doRetrato?.size ? [...doRetrato] : l.pedido.trim() ? [l.pedido.trim()] : [];
    for (const pedido of pedidos) saida.push({ entrega: l.entrega, cliente: l.cliente, item: l.item, pedido });
  }
  return saida;
}

export function vincularNaOrdem(
  casadas: EntregaCasada[],
  porPedido: readonly PedidoDoGrupo[],
  fontes: {
    pendentes: readonly EntregaParaVincular[] | null;
    daExpedicao: ReadonlyMap<string, string>;
    pedidoOp: ReadonlyMap<string, string>;
  }
): EntregaCasada[] {
  let saida = fontes.pendentes ? aplicarAutomaticos(casadas, automaticasPorGrupo(porPedido, fontes.pendentes)) : casadas;

  const confirmadas = new Map(fontes.daExpedicao);
  const daCarteira = new Set<string>();
  for (const l of porPedido) {
    const op = fontes.pedidoOp.get(`${l.pedido.trim()}|${l.item.trim()}`);
    if (!op) continue;
    const g = chaveEntrega(l);
    confirmadas.set(g, op);
    daCarteira.add(g);
  }
  if (!confirmadas.size) return saida;
  saida = aplicarVinculos(saida, confirmadas);
  return saida.map((c) => {
    if (c.vinculo !== "confirmada") return c;
    const g = chaveEntrega(c);
    if (!confirmadas.has(g)) return c;
    return { ...c, confirmadaPor: daCarteira.has(g) ? ("carteira" as const) : ("expedicao" as const) };
  });
}

export function agruparParaCasamento(linhas: LinhaPedido[]): EntregaProxima[] {
  const mapa = new Map<string, EntregaProxima & { _pedidos: Set<string> }>();
  for (const l of linhas) {
    const chave = `${l.entrega}|${l.cliente}|${l.item}`;
    const a = mapa.get(chave);
    if (!a) {
      mapa.set(chave, {
        entrega: l.entrega,
        cliente: l.cliente,
        item: l.item,
        descricao: l.descricao,
        qtde: l.qtde,
        pedida: l.pedida,
        atendida: l.atendida,
        parcelas: l.parcelas,
        pedido: l.pedido,
        pedidos: 0,
        _pedidos: new Set(l.pedido ? [l.pedido] : []),
      });
    } else {
      a.qtde += l.qtde;
      a.pedida += l.pedida;
      a.atendida += l.atendida;
      a.parcelas += l.parcelas;
      if (!a.descricao) a.descricao = l.descricao;
      if (l.pedido) a._pedidos.add(l.pedido);
    }
  }
  return [...mapa.values()].map(({ _pedidos, ...e }) => ({
    ...e,
    pedidos: _pedidos.size,
  }));
}

export type PistaDoPedido = {
  cliente: string;

  pedidos: string[];

  entrega: string;
  vinculo: EntregaCasada["vinculo"];

  ambigua: boolean;
};

const FORCA: Record<string, number> = { confirmada: 5, automatica: 4, alta: 3, ambigua: 2, fraca: 1 };

export function pistasPorOp(casadas: EntregaCasada[]): Map<string, PistaDoPedido> {

  const bruto = new Map<
    string,
    { forca: number; cliente: string; pedido: string; entrega: string }[]
  >();
  for (const e of casadas) {
    const forca = FORCA[e.vinculo] ?? 0;
    if (!forca) continue;
    const alvos = e.opConfirmada ? [e.opConfirmada] : e.candidatas.map((c) => c.op);
    for (const op of alvos) {
      if (!op) continue;
      const lista = bruto.get(op) ?? [];
      lista.push({ forca, cliente: e.cliente, pedido: e.pedido, entrega: e.entrega });
      bruto.set(op, lista);
    }
  }

  const pistas = new Map<string, PistaDoPedido>();
  for (const [op, lista] of bruto) {
    const melhor = Math.max(...lista.map((x) => x.forca));
    const nomelhor = lista.filter((x) => x.forca === melhor);
    const clientes = new Set(nomelhor.map((x) => x.cliente).filter(Boolean));
    const entregas = nomelhor.map((x) => x.entrega).filter(Boolean).sort();
    pistas.set(op, {
      cliente: [...clientes][0] ?? "",
      pedidos: [...new Set(nomelhor.map((x) => x.pedido).filter(Boolean))].sort(),
      entrega: entregas[0] ?? "",
      vinculo: (Object.keys(FORCA).find((k) => FORCA[k] === melhor) ??
        "fraca") as EntregaCasada["vinculo"],
      ambigua: clientes.size > 1,
    });
  }
  return pistas;
}

export type EstadoNaFabrica =

  | "produzindo"

  | "so-revisao"

  | "fora-da-programacao"

  | "sem-op";

export type LinhaRastreada = {

  pedido: string;
  cliente: string;
  item: string;
  descricao: string;

  entrega: string;

  qtde: number;
  pedida: number;
  atendida: number;
  parcelas: number;

  vencida: boolean;

  vinculo: EntregaCasada["vinculo"];
  candidatas: OpCandidata[];

  op: string | null;

  produzida: number | null;
  qtdOrdem: number | null;

  estoquePro: number | null;

  estoquePorDeposito: Record<string, number> | null;

  pronta: boolean;

  estado: EstadoNaFabrica;

  etapas: EtapaGargalo[];

  gargalo: EtapaGargalo | null;

  empate: boolean;

  fimProducao: string | null;

  fimComRevisao: string | null;

  revisoras: string[];

  entregaDaOp: string;

  temSobreposicao: boolean;

  previsaoDasCandidatas: {
    op: string;

    fim: string | null;

    soRevisao: boolean;
  }[];

  convergem: boolean;

  janelaPrevista: { de: string; ate: string } | null;
};

export const opRastreavel = (e: EntregaCasada): string | null =>
  e.opConfirmada ?? (e.vinculo === "alta" ? (e.candidatas[0]?.op ?? null) : null);

export type PrevisaoDaLinha = { tipo: "data" | "pronto" | "janela" | "sem"; iso: string | null };

export function previsaoDaLinha(l: LinhaRastreada): PrevisaoDaLinha {
  if (l.estado === "produzindo" && l.fimComRevisao) return { tipo: "data", iso: l.fimComRevisao };
  if (l.estado === "so-revisao") return { tipo: "pronto", iso: null };
  if (l.vinculo === "estoque") return l.pronta ? { tipo: "pronto", iso: null } : { tipo: "sem", iso: null };
  if (l.convergem) {
    const p = l.previsaoDasCandidatas[0];
    return p?.fim ? { tipo: "data", iso: p.fim } : { tipo: "pronto", iso: null };
  }
  if (l.janelaPrevista) return { tipo: "janela", iso: l.janelaPrevista.ate };
  return { tipo: "sem", iso: null };
}

export type FontesDaFabrica = {

  roteiroPorOp: Map<string, RoteiroOp>;

  carteiraPorOp: Map<string, LinhaCarteira>;

  opsDoDw: Map<string, { qtdOrdem: number; produzida: number }>;

  base: Date;

  agora: Date;
};

const soDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");

export function montarRastreio(
  porPedido: LinhaPedido[],
  casadas: EntregaCasada[],
  f: FontesDaFabrica
): LinhaRastreada[] {
  const porGrupo = new Map<string, EntregaCasada>();
  for (const c of casadas) porGrupo.set(`${c.entrega}|${c.cliente}|${c.item}`, c);

  const hoje = new Date(f.agora);
  hoje.setHours(0, 0, 0, 0);

  return porPedido.map((l) => {
    const casada = porGrupo.get(`${l.entrega}|${l.cliente}|${l.item}`);
    const vinculo = casada?.vinculo ?? "nenhuma";
    const op = casada ? opRastreavel(casada) : null;
    const chave = op ? soDigitos(op) : "";

    const rot = chave ? (f.roteiroPorOp.get(chave) ?? null) : null;
    const naCarteira = chave ? (f.carteiraPorOp.get(chave) ?? null) : null;
    const doDw = chave ? (f.opsDoDw.get(chave) ?? null) : null;

    const analise = rot ? calcularGargalo(rot.operacoes, f.base) : null;

    const estado: EstadoNaFabrica = !op
      ? "sem-op"
      : rot
        ? "produzindo"
        : naCarteira?.soRevisao
          ? "so-revisao"
          : "fora-da-programacao";

    const revisoras = naCarteira
      ? [...new Set(naCarteira.maquinas.filter((m) => /REVIS/i.test(m.centro) || /REVIS/i.test(m.desc)).map((m) => m.centro))]
      : [];

    const previsaoDasCandidatas = op
      ? []
      : (casada?.candidatas ?? []).map((c) => {
          const k = soDigitos(c.op);
          const rota = f.roteiroPorOp.get(k);
          return {
            op: c.op,
            fim: iso(rota?.fimComRevisao ?? null),
            soRevisao: !rota && Boolean(f.carteiraPorOp.get(k)?.soRevisao),
          };
        });

    const desfechos = previsaoDasCandidatas.map((c) =>
      c.fim ? c.fim.slice(0, 10) : c.soRevisao ? "revisao" : null
    );
    const convergem =
      desfechos.length > 0 &&
      desfechos.every((d) => d !== null) &&
      new Set(desfechos).size === 1;
    const datas = previsaoDasCandidatas
      .map((c) => c.fim?.slice(0, 10))
      .filter((d): d is string => Boolean(d))
      .sort();
    const janelaPrevista =
      new Set(datas).size > 1 ? { de: datas[0], ate: datas[datas.length - 1] } : null;

    return {
      pedido: l.pedido,
      cliente: l.cliente,
      item: l.item,
      descricao: l.descricao,
      entrega: l.entrega,
      qtde: l.qtde,
      pedida: l.pedida,
      atendida: l.atendida,
      parcelas: l.parcelas,
      vencida: l.entrega ? new Date(`${l.entrega}T00:00:00`) < hoje : false,

      vinculo,
      candidatas: casada?.candidatas ?? [],
      op,
      produzida: doDw?.produzida ?? null,
      qtdOrdem: doDw?.qtdOrdem ?? null,
      estoquePro: casada?.estoquePro ?? null,
      estoquePorDeposito: casada?.estoquePorDeposito ?? null,
      pronta: casada?.pronta ?? false,

      estado,
      etapas: analise?.etapas ?? [],
      gargalo: analise?.gargalo ?? null,
      empate: (analise?.empatadas.length ?? 0) > 1,
      fimProducao: iso(rot?.fimRoteiro ?? null),
      fimComRevisao: iso(rot?.fimComRevisao ?? null),
      revisoras,
      entregaDaOp: rot?.dtTermino ?? naCarteira?.entrega ?? "",
      temSobreposicao: (analise?.etapas ?? []).some((e) => e.sobreposta),
      previsaoDasCandidatas,
      convergem,
      janelaPrevista,
    };
  });
}

export function etapaDeAgora(
  etapas: EtapaGargalo[],
  agora: Date
): { etapa: EtapaGargalo; jaComecou: boolean } | null {
  const t = agora.getTime();
  for (const e of etapas) {
    if (!e.fim) continue;
    if (new Date(e.fim).getTime() > t) {
      return { etapa: e, jaComecou: Boolean(e.inicio && new Date(e.inicio).getTime() <= t) };
    }
  }
  return null;
}

export type LinhaRevisao = {
  op: string;

  centro: string;
  revisora: string;
  pecas: number;
  item: string;
  base: string;

  cliente: string;

  clienteDe: "programacao" | "inferido" | "nao-informado";

  vinculo: EntregaCasada["vinculo"] | null;

  clienteAmbiguo: boolean;

  pedidos: string[];

  entrega: string;

  entregaIso: string | null;

  entregaDoPedido: string | null;

  atencao: boolean;
};

export type FilaDaRevisao = {
  linhas: LinhaRevisao[];

  porRevisora: { centro: string; revisora: string; ops: number; pecas: number }[];
  totalOps: number;
  totalPecas: number;

  comCliente: number;
};

function entregaParaIso(dd: string, referencia: Date): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})$/.exec((dd ?? "").trim());
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return null;

  let ano = referencia.getFullYear();
  let d = new Date(ano, mes - 1, dia);
  if (d.getTime() < referencia.getTime() - 120 * 86400000) {
    ano += 1;
    d = new Date(ano, mes - 1, dia);
  }
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const ehRevisora = (centro: string, desc: string) =>
  /REVIS/i.test(centro) || /REVIS/i.test(desc);

export function montarFilaDaRevisao(
  linhas: LinhaCarteira[],
  pistas: Map<string, PistaDoPedido>,
  referencia: Date
): FilaDaRevisao {
  const fila: LinhaRevisao[] = [];

  for (const l of linhas) {
    if (!l.soRevisao) continue;

    const centros = [
      ...new Set(l.maquinas.filter((m) => ehRevisora(m.centro, m.desc)).map((m) => m.centro)),
    ];
    const pista = pistas.get(soDigitos(l.op)) ?? null;
    const daProgramacao = l.cliente.trim();

    for (const centro of centros) {
      const desc = l.maquinas.find((m) => m.centro === centro)?.desc ?? centro;
      fila.push({
        op: l.op,
        centro,
        revisora: desc,
        pecas: l.qtd,
        item: l.item,
        base: l.base,

        cliente: daProgramacao || pista?.cliente || "",
        clienteDe: daProgramacao
          ? "programacao"
          : pista?.cliente
            ? "inferido"
            : "nao-informado",
        vinculo: daProgramacao ? null : (pista?.vinculo ?? null),
        clienteAmbiguo: !daProgramacao && Boolean(pista?.ambigua),
        pedidos: pista?.pedidos ?? [],
        entrega: l.entrega,
        entregaIso: entregaParaIso(l.entrega, referencia),
        entregaDoPedido: pista?.entrega || null,
        atencao: l.atencao,
      });
    }
  }

  fila.sort((a, b) => {
    if (a.entregaIso && b.entregaIso) {
      if (a.entregaIso !== b.entregaIso) return a.entregaIso < b.entregaIso ? -1 : 1;
      return b.pecas - a.pecas;
    }
    if (a.entregaIso) return -1;
    if (b.entregaIso) return 1;
    return b.pecas - a.pecas;
  });

  const porCentro = new Map<string, { revisora: string; ops: number; pecas: number }>();
  for (const l of fila) {
    const a = porCentro.get(l.centro) ?? { revisora: l.revisora, ops: 0, pecas: 0 };
    a.ops++;
    a.pecas += l.pecas;
    porCentro.set(l.centro, a);
  }

  return {
    linhas: fila,
    porRevisora: [...porCentro.entries()]
      .map(([centro, v]) => ({ centro, revisora: v.revisora, ops: v.ops, pecas: Math.round(v.pecas) }))
      .sort((a, b) => b.pecas - a.pecas),

    totalOps: new Set(fila.map((l) => l.op)).size,
    totalPecas: Math.round(
      [...new Map(fila.map((l) => [l.op, l.pecas])).values()].reduce((s, m) => s + m, 0)
    ),
    comCliente: fila.filter((l) => l.clienteDe !== "nao-informado").length,
  };
}

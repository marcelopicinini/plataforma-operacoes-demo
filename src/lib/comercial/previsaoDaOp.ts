import type { RoteiroOp } from "@/lib/pcp/roteiro";
import type { OpAbertaDoItem } from "@/lib/dw/comercial";
import { previsaoDaOp, type EntregaPendente, type FonteDaPrevisao } from "./entregasPendentes";

const soDigitos = (s: string) => String(s ?? "").replace(/\D/g, "");

export interface EtapaDaPrevisao {
  seq: number;
  centro: string;
  maquina: string;
  qtd: number;

  inicio: string | null;
  fim: string | null;

  furouFila: boolean;
}

export interface OpNoRetrato {
  item: string;
  descricao: string;
  estado: string;
  qtde: number;
  saldo: number;
  prazo: string | null;
  cliente: string;
  rodandoEm: string | null;
}

export interface PrevisaoDaOp {
  op: string;

  previsao: { data: string | null; fonte: FonteDaPrevisao | null };
  plano: {
    etapas: EtapaDaPrevisao[];

    semParametro: string[];

    fimDasMaquinas: string | null;

    revisaoFinalMin: number;

    terminaEm: string | null;

    promessa: string;
    folgaDias: number | null;
  } | null;

  erp: {
    item: string;
    descricao: string;
    estado: string;
    cliente: string;
    qtdOrdem: number | null;
    saldo: number | null;
    produzida: number | null;

    termino: string | null;
    rodandoEm: string | null;
  } | null;

  pedidos: { cliente: string; pedido: string; sequencia: number; item: string; entrega: string | null; pecas: number; origem: "vinculo" | "estimativa" }[];

  confirmadaNaExpedicao: { entrega: string; cliente: string; item: string }[];
}

const isoOuNulo = (d: Date | null | undefined) => (d && !isNaN(+d) ? d.toISOString() : null);

export function montarPrevisaoDaOp(entrada: {
  op: string;
  roteiro: RoteiroOp | null;

  previsaoDoPlano: string | null;

  naProgramacao: { centro: string; descricao: string }[];

  doItem: OpAbertaDoItem | null;
  noRetrato: OpNoRetrato | null;
  pendentes: readonly EntregaPendente[] | null;
  confirmacoes: readonly { entrega: string; cliente: string; item: string; op: string }[];
}): PrevisaoDaOp {
  const alvo = soDigitos(entrada.op);
  const rot = entrada.roteiro;

  const etapas: EtapaDaPrevisao[] = (rot?.operacoes ?? []).map((o) => ({
    seq: o.seq,
    centro: o.centro,
    maquina: o.maquina,
    qtd: o.qtd,
    inicio: isoOuNulo(o.inicio),
    fim: isoOuNulo(o.fim),
    furouFila: o.furouFila,
  }));
  const noPlano = new Set(etapas.map((e) => e.centro));
  const semParametro = rot
    ? [...new Set(entrada.naProgramacao.filter((m) => !noPlano.has(m.centro)).map((m) => m.descricao || m.centro))]
    : [];

  const termino = entrada.doItem?.termino ?? entrada.noRetrato?.prazo ?? null;
  const previsao = previsaoDaOp(
    { item: entrada.doItem?.item ?? entrada.noRetrato?.item ?? "", op: entrada.op, saldo: entrada.doItem?.saldo ?? 0, termino },
    () => entrada.previsaoDoPlano
  );

  const r = entrada.noRetrato;
  const erp =
    r || entrada.doItem
      ? {
          item: r?.item ?? entrada.doItem?.item ?? "",
          descricao: r?.descricao ?? "",
          estado: r?.estado ?? "",
          cliente: r?.cliente ?? "",
          qtdOrdem: r ? r.qtde : null,
          saldo: r ? r.saldo : (entrada.doItem?.saldo ?? null),

          produzida: r ? Math.max(0, r.qtde - r.saldo) : null,
          termino,
          rodandoEm: r?.rodandoEm ?? null,
        }
      : null;

  const pedidos: PrevisaoDaOp["pedidos"] = [];
  for (const e of entrada.pendentes ?? []) {
    for (const o of e.ops) {
      if (soDigitos(o.op) !== alvo || o.pecas <= 0) continue;
      pedidos.push({ cliente: e.cliente, pedido: e.pedido, sequencia: e.sequencia, item: e.item, entrega: e.entrega, pecas: o.pecas, origem: o.origem });
    }
  }
  pedidos.sort((a, b) => (a.entrega ?? "9999").localeCompare(b.entrega ?? "9999") || a.pedido.localeCompare(b.pedido));

  return {
    op: alvo,
    previsao: { data: previsao.fim, fonte: previsao.fonte },
    plano: rot
      ? {
          etapas,
          semParametro,
          fimDasMaquinas: isoOuNulo(rot.fimRoteiro),
          revisaoFinalMin: rot.revisaoFinalMin,
          terminaEm: isoOuNulo(rot.fimComRevisao),
          promessa: rot.dtTermino,
          folgaDias: rot.folgaDias,
        }
      : null,
    erp,
    pedidos,
    confirmadaNaExpedicao: entrada.confirmacoes
      .filter((c) => soDigitos(c.op) === alvo)
      .map((c) => ({ entrega: String(c.entrega).slice(0, 10), cliente: c.cliente, item: c.item }))
      .sort((a, b) => a.entrega.localeCompare(b.entrega)),
  };
}

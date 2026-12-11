import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { comCache } from "@/lib/cache/compartilhado";
import { comSentinela } from "@/lib/dw/sentinela";
import { estadoDoCache, SERVIR_VENCIDO } from "@/lib/cache/erp";
import { consultar } from "@/lib/dw/cliente";
import {
  sqlOpsAbertas,
  sqlSaldoPro,
  agruparSaldoPorDeposito,
  casarEntregasComOps,
  chaveEntrega,
  chaveOp,
} from "@/lib/dw/producao";
import {
  sqlPedidosNaJanela,
  agruparParaCasamento,
  vincularNaOrdem,
  montarRastreio,
  combina,
  type LinhaPedido,
  type LinhaRastreada,
} from "@/lib/pcp/rastrear";
import { calcularCarteiraDetalhada, type LinhaCarteira } from "@/lib/pcp/carteira";

import type { SupabaseClient } from "@supabase/supabase-js";
import { montarCenarioNoServidor, previsoesDoCenario } from "@/lib/pcp/cenarioNoServidor";
import { entregasPendentesNoServidor } from "@/lib/comercial/entregasPendentesNoServidor";

const DIAS_ATRAS = 30;
const DIAS_ADIANTE = 90;

const VALIDADE_MS = 20 * 60 * 1000;

const TETO_DE_LINHAS = 400;

type Cliente = { cliente: string; pedidos: number; linhas: number; pecas: number; vencidas: number };

type Montado = {
  ok: boolean;
  mensagem?: string;
  oQueFazer?: string;
  linhas: LinhaRastreada[];
  clientes: Cliente[];

  importadoEm: string | null;
  resumo: {
    pedidos: number;
    itens: number;
    pecas: number;
    vencidas: number;
    rastreaveis: number;
    semProgramacao: boolean;

    comSaldo: boolean;

    semParametro: string[];
  };
};

export async function GET(req: Request) {
  try {
    return await responder(req);
  } catch (e) {
    return NextResponse.json({ ok: false, mensagem: `Falha ao montar o rastreio: ${e instanceof Error ? e.message : String(e)}` }, { status: 200, headers: SEM_CACHE });
  }
}

async function responder(req: Request) {
  const a = await acessoPapeis(["admin"], "pcp.rastrear");
  if (!a.ok) return a.resposta;

  const url = new URL(req.url);
  const busca = (url.searchParams.get("busca") ?? "").trim();
  const recalcular = url.searchParams.get("recalcular") === "1";

  const doCache = await comCache<Montado>(
    a.servico,
    {
      empresaId: a.empresaId,

      chave: "pcp.rastrear.v7",
      familiaDaChave: "pcp.rastrear.",
      validadeMs: VALIDADE_MS,
      recalcular,

      guardarSe: (d) => d.ok === true,

      anteriorSoSentinela: true,

      ...SERVIR_VENCIDO,
    },
    (anterior) => comSentinela(["saldo"], anterior, () => montar(a.servico, a.empresaId).catch((e: unknown): Montado => ({ ok: false, mensagem: `Falha ao montar o rastreio: ${e instanceof Error ? e.message : String(e)}`, oQueFazer: "", linhas: [], clientes: [], importadoEm: null, resumo: { pedidos: 0, itens: 0, pecas: 0, vencidas: 0, rastreaveis: 0, semProgramacao: true, comSaldo: false, semParametro: [] } } as unknown as Montado)))
  );
  const { dado, gravadoEm } = doCache;

  const cache = estadoDoCache(doCache, (f) => (f.ok ? undefined : f.mensagem));

  if (!dado.ok) {
    return NextResponse.json(
      { ok: false, mensagem: dado.mensagem, oQueFazer: dado.oQueFazer, lidoEm: gravadoEm, cache },
      { status: 200, headers: SEM_CACHE }
    );
  }

  const achadas = busca
    ? dado.linhas.filter((l) =>
        combina([l.cliente, l.pedido, l.item, l.descricao, l.op, l.entregaDaOp], busca)
      )
    : [];

  return NextResponse.json(
    {
      ok: true,
      busca,
      linhas: achadas.slice(0, TETO_DE_LINHAS),
      truncado: achadas.length > TETO_DE_LINHAS,
      achadas: achadas.length,
      clientes: dado.clientes,
      resumo: dado.resumo,
      janela: { diasAtras: DIAS_ATRAS, diasAdiante: DIAS_ADIANTE },
      importadoEm: dado.importadoEm,

      lidoEm: gravadoEm,
      cache,
      validadeMin: VALIDADE_MS / 60000,
    },
    { status: 200, headers: SEM_CACHE }
  );
}

const dia = (v: unknown): string => {
  if (v instanceof Date && Number.isFinite(v.getTime())) return v.toISOString().slice(0, 10);
  const t = String(v ?? "");
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : t;
};

async function montar(servico: SupabaseClient, empresaId: string): Promise<Montado> {
  const vazio = {
    linhas: [],
    clientes: [],
    importadoEm: null,
    resumo: {
      pedidos: 0, itens: 0, pecas: 0, vencidas: 0, rastreaveis: 0,
      semProgramacao: true, comSaldo: false, semParametro: [],
    },
  };

  const pedidos = await consultar<{
    entrega: unknown; cliente: string; item: string; pedido: string;
    descricao: string; qtde: number; pedida: number; atendida: number; parcelas: number;
  }>(sqlPedidosNaJanela(DIAS_ATRAS, DIAS_ADIANTE), process.env);
  if (!pedidos.ok) {
    return {
      ok: false,
      mensagem: `Não consegui ler os pedidos no ERP: ${pedidos.diagnostico}`,
      oQueFazer: pedidos.oQueFazer,
      ...vazio,
    };
  }

  const abertas = await consultar<{
    op: unknown; item: string; qtdOrdem: number; produzida: number;
  }>(sqlOpsAbertas(), process.env);
  if (!abertas.ok) {
    return {
      ok: false,
      mensagem: `Não consegui ler as OPs abertas no ERP: ${abertas.diagnostico}`,
      oQueFazer: abertas.oQueFazer,
      ...vazio,
    };
  }

  const saldo = await consultar<{ item: string; deposito: string; saldo: number }>(
    sqlSaldoPro(),
    process.env
  );
  const saldoPorItem = saldo.ok ? agruparSaldoPorDeposito(saldo.linhas) : undefined;

  const porPedido: LinhaPedido[] = pedidos.linhas.map((x) => ({
    entrega: dia(x.entrega),
    cliente: String(x.cliente ?? "").trim(),
    item: String(x.item ?? "").trim(),
    pedido: String(x.pedido ?? "").trim(),
    descricao: String(x.descricao ?? "").trim(),
    qtde: Number(x.qtde) || 0,
    pedida: Number(x.pedida) || 0,
    atendida: Number(x.atendida) || 0,
    parcelas: Number(x.parcelas) || 0,
  }));

  const opsDoDw = new Map<string, { qtdOrdem: number; produzida: number }>();
  for (const o of abertas.linhas) {
    opsDoDw.set(chaveOp(o.op), {
      qtdOrdem: Number(o.qtdOrdem) || 0,
      produzida: Number(o.produzida) || 0,
    });
  }

  const cenario = await montarCenarioNoServidor(servico, empresaId);
  if (!cenario.ok) {
    return { ok: false, mensagem: cenario.mensagem, oQueFazer: cenario.oQueFazer, ...vazio };
  }
  const { maquinas, importadoEm, roteiroPorOp, semParametro, base, agora } = cenario;

  const carteiraPorOp = new Map<string, LinhaCarteira>();
  if (maquinas.length > 0) {
    for (const l of calcularCarteiraDetalhada(maquinas, agora).linhas) {
      carteiraPorOp.set(chaveOp(l.op), l);
    }
  }

  let casadas = casarEntregasComOps(
    agruparParaCasamento(porPedido),
    abertas.linhas.map((o) => ({
      op: chaveOp(o.op),
      item: String(o.item ?? ""),
      qtdOrdem: Number(o.qtdOrdem) || 0,
      produzida: Number(o.produzida) || 0,
    })),
    saldoPorItem
  );

  const pendentes = await entregasPendentesNoServidor(servico, empresaId, previsoesDoCenario(roteiroPorOp), agora);

  const conf = await servico
    .from("expedicao_vinculo")
    .select("entrega, cliente, item, op")
    .eq("empresa_id", empresaId);
  const daExpedicao = new Map<string, string>();
  for (const v of conf.error ? [] : (conf.data ?? [])) {
    daExpedicao.set(
      chaveEntrega({ entrega: dia(v.entrega), cliente: String(v.cliente), item: String(v.item) }),
      String(v.op)
    );
  }

  const vinc = await servico.from("pedido_op").select("pedido, item, op").eq("empresa_id", empresaId);
  const pedidoOp = new Map<string, string>();
  for (const v of vinc.error ? [] : (vinc.data ?? [])) {
    pedidoOp.set(`${String(v.pedido).trim()}|${String(v.item).trim()}`, chaveOp(v.op));
  }

  casadas = vincularNaOrdem(casadas, porPedido, { pendentes, daExpedicao, pedidoOp });

  const linhas = montarRastreio(porPedido, casadas, {
    roteiroPorOp,
    carteiraPorOp,
    opsDoDw,
    base,
    agora,
  });

  const porCliente = new Map<string, Cliente & { _pedidos: Set<string> }>();
  for (const l of linhas) {
    const nome = l.cliente || "(sem cliente)";
    const a =
      porCliente.get(nome) ??
      { cliente: nome, pedidos: 0, linhas: 0, pecas: 0, vencidas: 0, _pedidos: new Set<string>() };
    a.linhas++;
    a.pecas += l.qtde;
    if (l.vencida) a.vencidas++;
    if (l.pedido) a._pedidos.add(l.pedido);
    porCliente.set(nome, a);
  }
  const clientes: Cliente[] = [...porCliente.values()]
    .map(({ _pedidos, ...c }) => ({ ...c, pedidos: _pedidos.size, pecas: Math.round(c.pecas) }))
    .sort((x, y) => y.pecas - x.pecas);

  return {
    ok: true,
    linhas,
    clientes,
    importadoEm,
    resumo: {
      pedidos: new Set(linhas.map((l) => l.pedido).filter(Boolean)).size,
      itens: linhas.length,
      pecas: Math.round(linhas.reduce((s, l) => s + l.qtde, 0)),
      vencidas: linhas.filter((l) => l.vencida).length,
      rastreaveis: linhas.filter((l) => l.op).length,

      semProgramacao: maquinas.length === 0,

      comSaldo: saldo.ok,
      semParametro,
    },
  };
}

import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { montarCenarioNoServidor, previsoesComHoraDoCenario, previsoesDoCenario, type CenarioNoServidor } from "@/lib/pcp/cenarioNoServidor";
import { chaveOp } from "@/lib/dw/producao";
import { numeroDaOp } from "@/lib/dw/opNoErp";
import type { OpAbertaDoItem } from "@/lib/dw/comercial";
import type { OrdemAberta } from "@/lib/dw/ordensAbertas";
import { lerEntregasDoErp } from "@/lib/comercial/entregasDoErp";
import { lerVinculos } from "@/lib/comercial/vinculos";
import { montarEntregasPendentes } from "@/lib/comercial/entregasPendentes";
import { montarPrevisaoDaOp } from "@/lib/comercial/previsaoDaOp";
import { lerRetrato, CHAVE_DO_RETRATO_DAS_ABERTAS } from "@/lib/cache/retrato";
import { hojeNaFabricaISO } from "@/lib/dw/hoje";

export async function GET(req: Request) {

  const a = await acessoPapeis(
    ["admin", "gestor", "pcp"],
    [
      "comercial.expedicao",
      "comercial.entregas",
      "comercial.consulta",
      "pcp.visualizar",
      "pcp.carteira",
      "pcp.sequenciar",
      "pcp.revisaoFinal",
      "pcp.liberacoes",
      "pcp.diagnostico",
      "pcp.materiais",
      "pcp.leadTime",
      "producao.programacao",
    ]
  );
  if (!a.ok) return a.resposta;

  const cenario = await montarCenarioNoServidor(a.servico, a.empresaId);

  const pedida = new URL(req.url).searchParams.get("op");
  if (pedida !== null) return umaOp(a.servico, a.empresaId, pedida, cenario);

  if (!cenario.ok) {
    return NextResponse.json(
      { ok: false, mensagem: cenario.mensagem, oQueFazer: cenario.oQueFazer },
      { status: 200, headers: SEM_CACHE }
    );
  }

  const previsoes = previsoesDoCenario(cenario.roteiroPorOp);

  return NextResponse.json(
    {
      ok: true,
      previsoes,

      previsoesComHora: previsoesComHoraDoCenario(cenario.roteiroPorOp),
      ops: Object.keys(previsoes).length,
      importadoEm: cenario.importadoEm,
      semProgramacao: cenario.maquinas.length === 0,
      semParametro: cenario.semParametro,
      calculadoEm: cenario.agora.toISOString(),
    },
    { status: 200, headers: SEM_CACHE }
  );
}

async function umaOp(servico: SupabaseClient, empresaId: string, pedida: string, cenario: CenarioNoServidor) {
  const op = numeroDaOp(pedida);
  if (!op) {
    return NextResponse.json({ ok: false, mensagem: "Número de OP inválido: mande o número inteiro." }, { status: 400, headers: SEM_CACHE });
  }
  const k = chaveOp(op);

  const previsoes = cenario.ok ? previsoesDoCenario(cenario.roteiroPorOp) : {};
  const [entregas, abertas, vinculos, confirmacoes] = await Promise.all([
    lerEntregasDoErp(servico, empresaId),
    lerRetrato(servico, empresaId, CHAVE_DO_RETRATO_DAS_ABERTAS),
    lerVinculos(servico, empresaId),
    servico.from("expedicao_vinculo").select("entrega, cliente, item, op").eq("empresa_id", empresaId),
  ]);

  const agora = cenario.ok ? cenario.agora : new Date();

  const hoje = hojeNaFabricaISO(agora);
  const pendentes = entregas.dado.ok
    ? montarEntregasPendentes(entregas.dado.itens, (o) => previsoes[chaveOp(o)] ?? null, hoje, vinculos.porPedido)
    : null;

  let doItem: OpAbertaDoItem | null = null;
  if (entregas.dado.ok) {
    for (const it of entregas.dado.itens) {
      doItem = it.ops.find((o) => chaveOp(o.op) === k) ?? null;
      if (doItem) break;
    }
  }
  const ordem = ((abertas?.dado.ordens as OrdemAberta[] | undefined) ?? []).find((o) => chaveOp(o.op) === k) ?? null;

  const resultado = montarPrevisaoDaOp({
    op,
    roteiro: cenario.ok ? (cenario.roteiroPorOp.get(k) ?? null) : null,
    previsaoDoPlano: previsoes[k] ?? null,
    naProgramacao: cenario.ok
      ? cenario.maquinas.filter((m) => m.itens.some((it) => chaveOp(it.op) === k)).map((m) => ({ centro: m.centro, descricao: m.descricao }))
      : [],
    doItem,
    noRetrato: ordem
      ? { item: ordem.item, descricao: ordem.descricao, estado: ordem.estado, qtde: ordem.qtde, saldo: ordem.saldo, prazo: ordem.prazo, cliente: ordem.cliente, rodandoEm: ordem.rodandoEm }
      : null,
    pendentes,
    confirmacoes: confirmacoes.error ? [] : (confirmacoes.data ?? []).map((c) => ({ entrega: String(c.entrega), cliente: String(c.cliente), item: String(c.item), op: String(c.op) })),
  });

  return NextResponse.json(
    {
      ok: true,
      ...resultado,

      importadoEm: cenario.ok ? cenario.importadoEm : null,
      planoLido: cenario.ok,
      motivoSemPlano: cenario.ok ? null : cenario.mensagem,
      calculadoEm: agora.toISOString(),
      erpLidoEm: abertas?.gravadoEm ?? (entregas.dado.ok ? entregas.gravadoEm : null),
    },
    { status: 200, headers: SEM_CACHE }
  );
}

import { NextResponse, after } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { gravarCarteiraDoDia } from "@/lib/pcp/carteiraDiaria";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache, irmaComListas, familiaDaVersao } from "@/lib/cache/compartilhado";
import { comSentinela } from "@/lib/dw/sentinela";
import { estadoDoCache, leituraDireta, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import type { EstadoDoCache } from "@/lib/cache/estado";
import { consultar } from "@/lib/dw/cliente";
import { categoriaDoItem } from "@/lib/materiais/regua";
import {
  CHAVE_DO_RETRATO_DE_PRODUCAO,
  sqlSaiuPorDia,
  sqlEntrouPorDia,
  sqlOpsAbertas,
  sqlLiberacoes,
  sqlCentrosPorDia,
  sqlMotivosDeRefugo,
  sqlEntregasProximas,
  sqlOpsNovas,
  classificarCarteira,
  sqlSaldoDasOps,
  type SaldoDaOp,
  casarEntregasComOps,
  chaveEntrega,
  sqlSaldoPro,
  agruparSaldoPorDeposito,
  chaveOp,
  type OpAberta,
  opsForaDaProgramacao,
  sqlComponentesDasOps,
  baseDasOps,
  type EntregaProxima,
  type EntregaCasada,
} from "@/lib/dw/producao";
import { pedidosDasEntregas, vincularNaOrdem } from "@/lib/pcp/rastrear";
import { semConfirmacaoDe } from "@/lib/comercial/vinculoDaExpedicao";
import { montarCenarioNoServidor, previsoesDoCenario } from "@/lib/pcp/cenarioNoServidor";
import { entregasPendentesNoServidor } from "@/lib/comercial/entregasPendentesNoServidor";
import type { SupabaseClient } from "@supabase/supabase-js";

export const maxDuration = 60;

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

const VALIDADE_MS = 20 * 60 * 1000;
let guardado: { quando: number; corpo: unknown; cache: EstadoDoCache } | null = null;

const iso = (v: unknown): string => {
  const d = v instanceof Date ? v : new Date(String(v));
  return isNaN(+d) ? String(v ?? "") : d.toISOString().slice(0, 10);
};

function diasAtras(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

export async function GET(req: Request) {
  const recalcular = recalcularPedido(req);

  const acesso = await acessoPapeis(
    ["admin", "gestor", "pcp"],

    ["comercial.expedicao", "pcp.carteira", "pcp.liberacoes", "pcp.tv"]
  );
  if (!acesso.ok) return acesso.resposta;
  const sb = acesso.usuario;

  const automatico =
    new URL(req.url).searchParams.get("vinculo") === "automatico" && acesso.servico && acesso.empresaId
      ? { servico: acesso.servico, empresaId: acesso.empresaId }
      : null;

  if (!recalcular && guardado && Date.now() - guardado.quando < VALIDADE_MS) {
    return NextResponse.json({ ...((await comVinculos(sb, guardado.corpo, automatico)) as object), cache: guardado.cache }, {
      status: 200,
      headers: semCache,
    });
  }

  const servico = acesso.servico;
  const empresaId = acesso.empresaId;

  const r =
    servico && empresaId
      ? await comCache<Corpo>(
          servico,
          {
            empresaId,

             chave: CHAVE_DO_RETRATO_DE_PRODUCAO,

            familiaDaChave: familiaDaVersao(CHAVE_DO_RETRATO_DE_PRODUCAO),
            aceitarIrma: irmaComListas("saiu", "opsNovas", "expedicao"),
            validadeMs: VALIDADE_MS,
            recalcular,

            guardarSe: (c: Corpo) => c.ok === true,

            anteriorSoSentinela: true,
            ...SERVIR_VENCIDO,
          },
          (anterior) => comSentinela(["movto", "saldo"], anterior, () => lerDoDw(sb))
        )
      : leituraDireta(await lerDoDw(sb));
  const corpo = r.dado;

  if (servico && empresaId && !r.daTabela) after(() => gravarCarteiraDoDia(servico, empresaId, corpo));

  const cache = estadoDoCache(r, (f) => ((f as { ok?: boolean }).ok === false ? (f as { mensagem?: string }).mensagem : undefined));

  if ((corpo as { ok?: boolean }).ok !== false && !r.vencido) guardado = { quando: Date.now(), corpo, cache };
  return NextResponse.json({ ...((await comVinculos(sb, corpo, automatico)) as object), cache }, { status: 200, headers: semCache });
}

type Corpo = Awaited<ReturnType<typeof lerDoDw>>;

async function lerDoDw(sb: Awaited<ReturnType<typeof criarClienteServidor>>) {

  const desde120 = diasAtras(120);
  const desde7 = diasAtras(7);

  const saiu = await consultar<{ dia: unknown; pecas: number }>(sqlSaiuPorDia(desde120), process.env);
  if (!saiu.ok) {

    return { ok: false as const, mensagem: saiu.diagnostico, oQueFazer: saiu.oQueFazer };
  }
  const entrou = await consultar<{ dia: unknown; pecas: number; itens: number }>(
    sqlEntrouPorDia(desde120),
    process.env
  );
  const abertas = await consultar<{
    op: unknown; item: string; inicio: unknown; saldo: number;
    qtdOrdem: number; produzida: number; cliente: unknown; prazo: unknown; descricao?: unknown;
  }>(sqlOpsAbertas(), process.env);
  const entregas = await consultar<{
    entrega: unknown; cliente: string; item: string; descricao: string;
    qtde: number; pedida: number; atendida: number; parcelas: number;
    pedido: string; pedidos: number;
  }>(sqlEntregasProximas(14), process.env);
  const saldoPro = await consultar<{ item: string; deposito: string; saldo: number }>(
    sqlSaldoPro(),
    process.env
  );
  const opsNovas = await consultar<{
    op: unknown; inicio: unknown; item: string; descricao: string; qtd: number; estado: string;
  }>(sqlOpsNovas(7), process.env);

  const prog = await sb.from("programacao_pcp").select("itens");
  if (prog.error) {
    return {
      ok: false as const,
      mensagem: `não consegui ler a programação importada: ${prog.error.message}`,
      oQueFazer:
        "🔴 NÃO REIMPORTE O TXT antes de resolver isto: a importação APAGA a " +
        "programação atual antes de gravar, e levaria junto a sequência publicada. " +
        "A programação não foi perdida, foi a leitura dela que falhou. Recarregue; " +
        "se persistir, é a leitura de `programacao_pcp` no Supabase.",
    };
  }
  const opsProgramadas = new Set<string>();
  for (const r of prog.data ?? []) {
    for (const it of (r.itens as { op?: unknown }[]) ?? []) {
      const op = chaveOp(it.op);
      if (op) opsProgramadas.add(op);
    }
  }

  const carteira =
    abertas.ok && opsProgramadas.size > 0
      ? classificarCarteira(
          abertas.linhas.map(
            (x): OpAberta => ({
              op: String(x.op),
              item: String(x.item ?? ""),
              descricao: String((x as { descricao?: unknown }).descricao ?? ""),
              inicio: iso(x.inicio),
              saldo: Number(x.saldo) || 0,
            })
          ),
          opsProgramadas,
          new Date().toISOString()
        )
      : null;

  const foraSemBase =
    abertas.ok && opsProgramadas.size > 0
      ? opsForaDaProgramacao(abertas.linhas, opsProgramadas, new Date().toISOString())
      : [];

  const sqlComps = sqlComponentesDasOps(foraSemBase.map((f) => f.op));
  const comps = sqlComps ? await consultar<Record<string, unknown>>(sqlComps, process.env) : null;
  const basePorOp =
    comps && comps.ok
      ? baseDasOps(
          comps.linhas.map((x) => ({
            op: String(x.op ?? ""),
            descr: String(x.descr ?? ""),
            q: Number(x.q) || 0,
            categoria: categoriaDoItem({
              item: String(x.comp ?? ""),
              descr: String(x.descr ?? ""),
              un: String(x.un ?? ""),
              grupo: String(x.grupo ?? ""),
              fabricado: String(x.cf ?? "") === "2",
              familia: String(x.fam ?? ""),
              familiaDescr: String(x.famDescr ?? ""),
              obsoleto: null,
            }),
          }))
        )
      : new Map<string, string>();
  const foraDaProgramacao = foraSemBase.map((f) => {
    const base = basePorOp.get(f.op.replace(/\D/g, ""));
    return base ? { ...f, base } : f;
  });

  const itemDaOp = new Map<string, string>();
  if (abertas.ok) for (const x of abertas.linhas) itemDaOp.set(chaveOp(x.op), String(x.item ?? "").trim());
  const sqlSaldos = sqlSaldoDasOps([...opsProgramadas, ...foraDaProgramacao.map((f) => f.op)]);
  const saldosLidos = sqlSaldos
    ? await consultar<{
        op: unknown; estado: unknown; qtdOrdem: unknown; produzida: unknown; saldo: unknown;
        ultimaOp: unknown; revisado: unknown; descricao: unknown;
      }>(
        sqlSaldos,
        process.env
      )
    : null;
  const saldos: SaldoDaOp[] =
    saldosLidos && saldosLidos.ok
      ? saldosLidos.linhas.map((x) => ({
          op: chaveOp(x.op),
          estado: String(x.estado ?? ""),
          qtdOrdem: Number(x.qtdOrdem) || 0,
          produzida: Number(x.produzida) || 0,
          saldo: Number(x.saldo) || 0,
          ultimaOp: x.ultimaOp === null || x.ultimaOp === undefined ? null : Number(x.ultimaOp),
          descricao: String(x.descricao ?? "").trim(),
          item: itemDaOp.get(chaveOp(x.op)) ?? null,

          revisado: x.ultimaOp === null || x.ultimaOp === undefined ? null : Number(x.revisado) || 0,
          faltaRevisar:
            x.ultimaOp === null || x.ultimaOp === undefined
              ? null
              : (Number(x.qtdOrdem) || 0) - (Number(x.revisado) || 0),
        }))
      : [];

  const liberacoes = await consultar<{
    dia: unknown; usuario: string; cliente: string; item: string;
    descricao: string; qtde: number; entrega: unknown;
  }>(sqlLiberacoes(desde7), process.env);
  const centros = await consultar<{
    dia: unknown; centro: string; aprovado: number; refugado: number; ops: number;
  }>(sqlCentrosPorDia(desde7), process.env);

  const motivos = await consultar<{
    motivo: string | null; refugado: number; retrabalho: number;
    apontamentos: number; sem_anotacao: number;
  }>(sqlMotivosDeRefugo(desde7), process.env);

  const saiuPorDia = new Map<string, number>();
  for (const x of saiu.linhas) {
    const d = iso(x.dia);
    saiuPorDia.set(d, (saiuPorDia.get(d) ?? 0) + (Number(x.pecas) || 0));
  }

  const corpo = {
    ok: true,
    geradoEm: new Date().toISOString(),
    saiu: [...saiuPorDia.entries()].map(([dia, pecas]) => ({ dia, pecas })),
    entrou: entrou.ok
      ? entrou.linhas.map((x) => ({ dia: iso(x.dia), pecas: Number(x.pecas) || 0, itens: x.itens }))
      : [],

    carteira,

    saldos,
    foraDaProgramacao,
    semProgramacao: opsProgramadas.size === 0,
    liberacoes: liberacoes.ok
      ? liberacoes.linhas.map((x) => ({
          dia: iso(x.dia), usuario: x.usuario ?? "", cliente: x.cliente ?? "",
          item: x.item, descricao: x.descricao ?? "", qtde: Number(x.qtde) || 0,
          entrega: iso(x.entrega),
        }))
      : [],
    centros: centros.ok
      ? centros.linhas.map((x) => ({
          dia: iso(x.dia), centro: x.centro, aprovado: Number(x.aprovado) || 0,
          refugado: Number(x.refugado) || 0, ops: x.ops,
        }))
      : [],

    motivosDeRefugo: motivos.ok
      ? motivos.linhas.map((x) => ({
          motivo: String(x.motivo ?? "(sem motivo)"),
          refugado: Number(x.refugado) || 0,
          retrabalho: Number(x.retrabalho) || 0,
          apontamentos: Number(x.apontamentos) || 0,
          semAnotacao: Number(x.sem_anotacao) || 0,
        }))
      : [],
    opsNovas: opsNovas.ok
      ? opsNovas.linhas.map((x) => ({
          op: chaveOp(x.op), inicio: iso(x.inicio), item: String(x.item ?? ""),
          descricao: x.descricao ?? "", qtd: Number(x.qtd) || 0,
          estado: String(x.estado ?? "").trim(),
        }))
      : [],
    expedicao:
      entregas.ok && abertas.ok
        ? casarEntregasComOps(
            entregas.linhas.map(
              (x): EntregaProxima => ({
                entrega: iso(x.entrega),
                cliente: x.cliente ?? "",
                item: String(x.item),
                descricao: x.descricao ?? "",
                qtde: Number(x.qtde) || 0,
                pedida: Number(x.pedida) || 0,
                atendida: Number(x.atendida) || 0,
                parcelas: Number(x.parcelas) || 0,
                pedido: String(x.pedido ?? "").trim(),
                pedidos: Number(x.pedidos) || 0,
              })
            ),
            abertas.linhas.map((x) => ({
              op: String(x.op),
              item: String(x.item ?? ""),
              qtdOrdem: Number(x.qtdOrdem) || 0,
              produzida: Number(x.produzida) || 0,
            })),

            saldoPro.ok ? agruparSaldoPorDeposito(saldoPro.linhas) : undefined
          )
        : [],
    ms: {
      saiu: saiu.ms,
      entrou: entrou.ok ? entrou.ms : null,
      carteira: abertas.ok ? abertas.ms : null,
      liberacoes: liberacoes.ok ? liberacoes.ms : null,
      centros: centros.ok ? centros.ms : null,
    },
  };

  return corpo;
}

async function comVinculos(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>,
  corpo: unknown,
  automatico: { servico: SupabaseClient; empresaId: string } | null
): Promise<unknown> {
  const c = corpo as { expedicao?: EntregaCasada[] };
  if (!c?.expedicao?.length) return corpo;
  const { data, error } = await sb.from("expedicao_vinculo").select("entrega, cliente, item, op");
  const daExpedicao = new Map(
    (error ? [] : (data ?? [])).map((v) => [
      chaveEntrega({ entrega: String(v.entrega), cliente: String(v.cliente), item: String(v.item) }),
      String(v.op),
    ])
  );
  const vinculosProntos = !error || error.code !== "42P01";

  const auto = automatico ? await fontesDoAutomatico(automatico.servico, automatico.empresaId) : null;
  const porPedido = pedidosDasEntregas(c.expedicao, auto?.pendentes ?? null);
  const fontes = { pendentes: auto?.pendentes ?? null, daExpedicao, pedidoOp: auto?.pedidoOp ?? new Map<string, string>() };
  const finais = vincularNaOrdem(c.expedicao, porPedido, fontes);

  const semExpedicao = daExpedicao.size ? vincularNaOrdem(c.expedicao, porPedido, { ...fontes, daExpedicao: new Map() }) : finais;
  const expedicao = finais.map((l, i) =>
    l.vinculo === "confirmada" && l.confirmadaPor === "expedicao" && semExpedicao[i]
      ? { ...l, semConfirmacao: semConfirmacaoDe(semExpedicao[i]) }
      : l
  );
  return {
    ...c,
    expedicao,
    vinculosProntos,

    ...(auto ? { vinculoAutomatico: auto.estado } : {}),
  };
}

async function fontesDoAutomatico(servico: SupabaseClient, empresaId: string) {
  const cenario = await montarCenarioNoServidor(servico, empresaId);
  const pendentes = cenario.ok
    ? await entregasPendentesNoServidor(servico, empresaId, previsoesDoCenario(cenario.roteiroPorOp), cenario.agora)
    : null;
  const vinc = await servico.from("pedido_op").select("pedido, item, op").eq("empresa_id", empresaId);
  const pedidoOp = new Map<string, string>();
  for (const v of vinc.error ? [] : (vinc.data ?? [])) {
    pedidoOp.set(`${String(v.pedido).trim()}|${String(v.item).trim()}`, chaveOp(v.op));
  }
  const estado: { ok: boolean; motivo?: string } = !cenario.ok
    ? { ok: false, motivo: cenario.mensagem }
    : !pendentes
      ? { ok: false, motivo: "O retrato das entregas pendentes do ERP ainda não foi lido." }
      : { ok: true };
  return { pendentes, pedidoOp, estado };
}

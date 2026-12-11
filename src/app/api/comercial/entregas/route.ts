import { criarClienteServidor } from "@/lib/supabase/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { estadoDoCache, recalcularPedido, jsonMedido } from "@/lib/cache/erp";
import { lerEntregasDoErp } from "@/lib/comercial/entregasDoErp";

export const maxDuration = 60;

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

export async function GET(req: Request) {
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], ["comercial.entregas", "comercial.expedicao", "pcp.pedidosComercial"]);
  if (!acesso.ok) return acesso.resposta;

  const doCache = await lerEntregasDoErp(acesso.servico, acesso.empresaId, recalcularPedido(req));

  if (!doCache.dado.ok) {

    return jsonMedido("/api/comercial/entregas",
      { ok: false, erro: doCache.dado.mensagem, mensagem: doCache.dado.mensagem, cache: estadoDoCache(doCache) },
      { status: 200, headers: semCache }
    );
  }

  const sb = await criarClienteServidor();

  const { data: liberacoes, error: erroLib } = await sb.from("comercial_liberacao").select("*").neq("estado", "desfeita");

  const { data: clientes, error: erroCli } = await sb.from("comercial_cliente").select("*").order("cliente");

  const { error: erroDestino } = await sb.from("comercial_liberacao").select("destino").limit(1);
  const fluxoDisponivel = !erroLib && !erroDestino;

  return jsonMedido("/api/comercial/entregas",
    {
      ok: true,
      itens: doCache.dado.itens,
      residuos: doCache.dado.residuos ?? [],
      lotes: doCache.dado.lotes,
      nomes: doCache.dado.nomes ?? {},

      lidoEm: doCache.gravadoEm,

      cache: estadoDoCache(doCache, (f) => (f.ok ? undefined : f.mensagem)),
      daTabela: doCache.daTabela,
      ms: doCache.dado.ms,
      liberacoes: erroLib ? [] : (liberacoes ?? []),
      liberacoesDisponiveis: !erroLib,
      clientes: erroCli ? [] : (clientes ?? []),
      clientesDisponiveis: !erroCli,
      fluxoDisponivel,
    },
    { status: 200, headers: semCache }
  );
}

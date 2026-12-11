import { NextResponse } from "next/server";
import { simulacaoAtual } from "@/lib/fabrica/servidor";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { consultar } from "@/lib/dw/cliente";
import { comCache } from "@/lib/cache/compartilhado";
import { estadoDoCache, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import { chaveDaOp, type MapaDeFamilias } from "@/lib/mes/familiaDoDw";
import { planejarLeitura, sqlFamiliasDasOps } from "@/lib/mes/familiasIncrementais";

export const maxDuration = 60;

const POR_LOTE = 500;

const VALIDADE_MS = 12 * 60 * 60 * 1000;

type Corpo =
  | {
      ok: true;
      familias: MapaDeFamilias;
      ops: number;
      geradoEm: string;

      completoEm?: string;

      perguntadas?: number;
    }
  | { ok: false; mensagem: string; oQueFazer?: string };

export async function GET(req: Request) {
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], "eficiencia.velocidades");
  if (!acesso.ok) return acesso.resposta;

  const doCache = await comCache<Corpo>(
    acesso.servico,
    {
      empresaId: acesso.empresaId,
      chave: "mes.familias.v1",

      familiaDaChave: "mes.familias.",
      validadeMs: VALIDADE_MS,

      recalcular: recalcularPedido(req),

      guardarSe: (c) => c.ok === true,

      ...SERVIR_VENCIDO,
    },
    (anterior) => montar(acesso.servico, acesso.empresaId, anterior)
  );

  return NextResponse.json(
    {
      ...doCache.dado,

      cache: estadoDoCache(doCache, (f) => (f.ok ? undefined : f.mensagem)),
    },
    { status: 200, headers: SEM_CACHE }
  );
}

async function montar(
  servico: Parameters<typeof comCache>[0],
  empresaId: string,
  anterior: Corpo | null
): Promise<Corpo> {

  const sim = await simulacaoAtual();
  const r = { ok: true as const, truncou: false, paginas: 1, linhas: sim.eventos.filter((e) => e.ordem).map((e) => ({ ordem: e.ordem })), erro: { message: "" } };
  if (!r.ok) {
    return { ok: false, mensagem: `Não consegui ler as OPs do MES: ${r.erro.message}` };
  }
  if (r.truncou) {
    return {
      ok: false,
      mensagem:
        `A leitura do MES foi truncada em ${r.paginas} páginas: as OPs mais ` +
        `novas ficaram de fora, e é justamente nelas que a família importa.`,
      oQueFazer:
        "Subir `maximoPaginas` nesta rota. A tabela cresce, e o teto tem de " +
        "acompanhar em vez de a lista acabar sem avisar.",
    };
  }

  const ops = [...new Set(r.linhas.map((l) => chaveDaOp(l.ordem)).filter(Boolean))];
  if (ops.length === 0) {
    return { ok: true, familias: {}, ops: 0, geradoEm: new Date().toISOString() };
  }

  const plano = planejarLeitura(ops, anterior && anterior.ok ? anterior : null);
  const familias: MapaDeFamilias = plano.base;
  for (let i = 0; i < plano.perguntar.length; i += POR_LOTE) {
    const lote = plano.perguntar.slice(i, i + POR_LOTE);

    const sql = sqlFamiliasDasOps(lote);
    if (!sql) continue;
    const q = await consultar<{ op: string; familia: string }>(sql, process.env);

    if (!q.ok) {
      return { ok: false, mensagem: q.diagnostico, oQueFazer: q.oQueFazer };
    }
    for (const l of q.linhas) {
      const nome = String(l.familia ?? "").trim();
      if (nome) familias[chaveDaOp(l.op)] = nome;
    }
  }

  return {
    ok: true,
    familias,
    ops: ops.length,
    geradoEm: new Date().toISOString(),
    completoEm: plano.completoEm,
    perguntadas: plano.perguntar.length,
  };
}

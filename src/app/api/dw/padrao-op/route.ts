import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { consultar } from "@/lib/dw/cliente";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comPrazo } from "@/lib/mes/passo";
import { comCache } from "@/lib/cache/compartilhado";
import { estadoDoCache, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import { lerEventos } from "@/lib/mes/ler";
import { recursoDaLinha } from "@/lib/eficiencia/tipos";
import { padraoPorOp, sqlPadraoDasOps, type LinhaPadrao, type PadraoDaOp } from "@/lib/dw/padraoDaOp";

export const maxDuration = 120;

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

const VALIDADE_MS = 20 * 60 * 1000;

const PISO_SERVIR_VENCIDO_MS = 24 * 60 * 60 * 1000;

const DIAS = 21;

const OPS_POR_LOTE = 400;

type Retrato =
  | { ok: true; padroes: Record<string, PadraoDaOp>; ops: number; desde: string; ms: number }
  | { ok: false; mensagem: string; oQueFazer?: string };

function hojeLocal(): string {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
}

function diasAntes(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

async function lerPadrao(
  servico: SupabaseClient,
  empresaId: string,
  recurso: string,
  desde: string,
  hoje: string
): Promise<Retrato> {
  const t = Date.now();
  const leitura = await comPrazo(
    "dw/padrao-op",
    "ler as OPs apontadas (MES, Supabase)",
    lerEventos(servico, empresaId, {
      inicio: `${desde}T00:00:00-03:00`,
      fim: `${hoje}T23:59:59-03:00`,
    })
  );
  if (!leitura.ok) {
    return {
      ok: false,
      mensagem: leitura.faltaTabela
        ? "a tabela de eventos do MES ainda não existe"
        : `não consegui ler as OPs apontadas: ${leitura.erro}`,
    };
  }

  if (leitura.truncado) {
    return {
      ok: false,
      mensagem: "a leitura dos apontamentos do MES veio truncada, e as OPs de hoje seriam as primeiras a faltar",
      oQueFazer: "Reduzir a janela desta rota, ou rever o orçamento de páginas de `lib/mes/ler.ts`.",
    };
  }

  const ops = [
    ...new Set(
      leitura.eventos
        .filter((e) => (e.recurso ?? "").trim() === recurso)

        .map((e) => String(e.ordem ?? "").replace(/\D/g, ""))
        .filter((o) => o !== "" && Number(o) > 0)
    ),
  ];
  if (ops.length === 0) {
    return { ok: true, padroes: {}, ops: 0, desde, ms: Date.now() - t };
  }

  const padroes: Record<string, PadraoDaOp> = {};
  for (let i = 0; i < ops.length; i += OPS_POR_LOTE) {
    const lote = ops.slice(i, i + OPS_POR_LOTE);
    const r = await comPrazo(
      "dw/padrao-op",
      `ler o padrão de ${lote.length} OPs (ERP)`,
      consultar<LinhaPadrao>(sqlPadraoDasOps(lote, recurso), process.env)
    );

    if (!r.ok) return { ok: false, mensagem: r.diagnostico, oQueFazer: r.oQueFazer };
    for (const [op, p] of padraoPorOp(r.linhas)) padroes[op] = p;
  }
  return { ok: true, padroes, ops: ops.length, desde, ms: Date.now() - t };
}

export async function GET(req: Request) {

  try {
    return await responder(req);
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : String(e);
    console.error(`dw/padrao-op: ${mensagem}`);
    return NextResponse.json({ ok: false, mensagem, padroes: {} }, { headers: semCache });
  }
}

async function responder(req: Request) {
  const acesso = await comPrazo(
    "dw/padrao-op",
    "conferir o acesso (Supabase Auth + perfis)",
    acessoPapeis(["admin", "gestor", "pcp"], "eficiencia.gestao")
  );
  if (!acesso.ok) return acesso.resposta;

  const maquina = new URL(req.url).searchParams.get("maquina")?.trim() ?? "";
  const recurso = recursoDaLinha(maquina);
  if (recurso === null) {

    return NextResponse.json({ ok: true, semMes: true, padroes: {} }, { headers: semCache });
  }

  const hoje = hojeLocal();
  const desde = diasAntes(hoje, DIAS);

  const doCache = await comCache<Retrato>(
    acesso.servico,
    {
      empresaId: acesso.empresaId,

      chave: `dw.padraoOp.${recurso}.v1`,

      familiaDaChave: `dw.padraoOp.${recurso}.`,
      validadeMs: VALIDADE_MS,
      recalcular: recalcularPedido(req),

      guardarSe: (d) => d.ok,
      minimoServirVencidoMs: PISO_SERVIR_VENCIDO_MS,
      ...SERVIR_VENCIDO,
    },
    () => lerPadrao(acesso.servico, acesso.empresaId, recurso, desde, hoje)
  );

  if (!doCache.dado.ok) {
    return NextResponse.json(
      { ...doCache.dado, padroes: {}, cache: estadoDoCache(doCache) },
      { headers: semCache }
    );
  }
  return NextResponse.json(
    {
      ...doCache.dado,

      lidoEm: doCache.gravadoEm,
      cache: estadoDoCache(doCache, (f) => (f.ok ? undefined : f.mensagem)),
      daTabela: doCache.daTabela,
    },
    { headers: semCache }
  );
}

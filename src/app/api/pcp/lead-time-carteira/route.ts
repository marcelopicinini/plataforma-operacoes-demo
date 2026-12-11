import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache } from "@/lib/cache/compartilhado";
import { lerRetratoDaTabela } from "@/lib/cache/memoriaDeRetratos";
import { comSentinela } from "@/lib/dw/sentinela";
import { estadoDoCache, leituraDireta, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import { consultar } from "@/lib/dw/cliente";
import { opDaLinha, sqlLeadTimeCarteira } from "@/lib/dw/leadTimeCarteira";
import { diasUteisEntre } from "@/lib/datas/diasUteis";
import { corteDasFotos } from "@/lib/leadTime/servidor";
import {
  JANELA_DIAS,
  MARGEM_DIAS,
  analisarDasFotos,
  analisarDoDw,
  carteiraDasFotos,
  somarDias,
  type FotoDaProgramacao,
  type LeadTimeDaOp,
  type OpDoDw,
  type PontoCarteira,
  type RespostaLtCarteira,
} from "@/lib/pcp/leadTimeCarteira";

export const maxDuration = 120;

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

const VALIDADE_MS = 20 * 60 * 1000;

const CHAVE_DO_RETRATO = `dw.leadTimeCarteira.${JANELA_DIAS}d.v2`;

const CHAVES_DA_LISTA = [365, 180, 90].flatMap((d) => [
  `dw.leadTime.lista.${d}d.todos.700.v4`,
  `dw.leadTime.lista.${d}d.todos.700.v3`,
  `dw.leadTime.lista.${d}d.todos.700.v2`,
  `dw.leadTime.lista.${d}d.todos.700.v1`,
]);

function hojeBr(): string {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
}

type CorpoDw =
  | { ok: true; geradoEm: string; lidasDesde: string; ops: OpDoDw[]; ms: number }
  | { ok: false; mensagem: string; oQueFazer?: string };

async function lerDoDw(): Promise<CorpoDw> {
  const hoje = hojeBr();
  const r = await consultar<Record<string, unknown>>(sqlLeadTimeCarteira(JANELA_DIAS + MARGEM_DIAS), process.env);
  if (!r.ok) return { ok: false, mensagem: r.diagnostico, oQueFazer: r.oQueFazer };
  return {
    ok: true,
    geradoEm: new Date().toISOString(),
    lidasDesde: somarDias(hoje, -(JANELA_DIAS + MARGEM_DIAS)),
    ops: r.linhas.map(opDaLinha).filter((o) => o.op && o.inicio),
    ms: r.ms,
  };
}

type Previa =
  | {
      ok: true;
      lidaEm: string;
      fotos: PontoCarteira[];

      lista: { chave: string; gravadaEm: string } | null;
      medidas: LeadTimeDaOp[];
    }
  | { ok: false; mensagem: string };

const VALIDADE_DA_PREVIA_MS = 15 * 60 * 1000;
let previaGuardada: { quando: number; empresaId: string; previa: Previa } | null = null;

async function lerFotos(servico: SupabaseClient, empresaId: string): Promise<FotoDaProgramacao[] | string> {

  const saida: FotoDaProgramacao[] = [];
  const desde = corteDasFotos();
  for (let de = 0; de < 20_000; de += 200) {
    const r = await servico
      .from("programacao_snapshot")
      .select("id, referencia, itens")
      .eq("empresa_id", empresaId)
      .gte("referencia", desde)
      .order("referencia", { ascending: false })
      .order("id", { ascending: false })
      .range(de, de + 199);
    if (r.error) return r.error.message;
    const d = (r.data ?? []) as FotoDaProgramacao[];
    saida.push(...d);
    if (d.length < 200) break;
  }
  return saida.reverse();
}

async function lerLista(servico: SupabaseClient, empresaId: string): Promise<{ chave: string; gravadaEm: string; medidas: LeadTimeDaOp[] } | null> {
  for (const chave of CHAVES_DA_LISTA) {

    const linha = await lerRetratoDaTabela(servico, empresaId, chave);
    if (!linha || linha.texto === null) continue;
    try {
      const dado = JSON.parse(linha.texto) as {
        ok?: boolean;
        ops?: { op: string; inicio: string; fim: string | null; dias: number | null; qtdOrdem: number }[];
      };
      if (!dado?.ok || !Array.isArray(dado.ops)) continue;
      const medidas: LeadTimeDaOp[] = dado.ops
        .filter((o) => o.fim && o.inicio && o.dias !== null && Number.isFinite(Number(o.dias)) && Number(o.dias) >= 0)
        .flatMap((o): LeadTimeDaOp[] => {
          const inicio = String(o.inicio).slice(0, 10);
          const fim = String(o.fim).slice(0, 10);

          const diasUteis = diasUteisEntre(inicio, fim);
          if (diasUteis === null) return [];
          return [{ op: String(o.op), inicio, fim, dias: Number(o.dias), diasUteis, pecas: Number(o.qtdOrdem) || 0, fonteDoFim: "revisao" }];
        });
      return { chave, gravadaEm: linha.gravadoEm, medidas };
    } catch {
      continue;
    }
  }
  return null;
}

async function lerPrevia(servico: SupabaseClient, empresaId: string): Promise<Previa> {
  if (previaGuardada && previaGuardada.empresaId === empresaId && Date.now() - previaGuardada.quando < VALIDADE_DA_PREVIA_MS) {
    return previaGuardada.previa;
  }
  const fotosLidas = await lerFotos(servico, empresaId);
  if (typeof fotosLidas === "string") return { ok: false, mensagem: `não consegui ler as fotos da programação: ${fotosLidas}` };
  const lista = await lerLista(servico, empresaId);
  const previa: Previa = {
    ok: true,
    lidaEm: new Date().toISOString(),
    fotos: carteiraDasFotos(fotosLidas),
    lista: lista ? { chave: lista.chave, gravadaEm: lista.gravadaEm } : null,
    medidas: lista?.medidas ?? [],
  };
  previaGuardada = { quando: Date.now(), empresaId, previa };
  return previa;
}

async function programadasHoje(servico: SupabaseClient, empresaId: string): Promise<Set<string> | null> {
  const r = await servico.from("programacao_pcp").select("itens").eq("empresa_id", empresaId);
  if (r.error) return null;
  const s = new Set<string>();
  for (const l of r.data ?? []) {
    for (const it of ((l as { itens?: { op?: unknown }[] }).itens ?? [])) {
      const k = String(it.op ?? "").replace(/\D/g, "");
      if (k) s.add(k);
    }
  }
  return s.size ? s : null;
}

async function lerHistorico(servico: SupabaseClient, empresaId: string) {
  const r = await servico
    .from("carteira_diaria")
    .select("dia, ops, pecas, programada_pecas, a_sequenciar_pecas")
    .eq("empresa_id", empresaId)
    .order("dia", { ascending: true })
    .limit(1000);

  if (r.error || !r.data) return { existe: false as const, motivo: r.error?.message ?? "a tabela carteira_diaria não respondeu" };
  const dias = (r.data ?? []).map((l) => ({
    dia: String(l.dia).slice(0, 10),
    ops: Number(l.ops) || 0,
    pecas: Number(l.pecas) || 0,
  }));
  return { existe: true as const, dias };
}

export async function GET(req: Request) {
  const recalcular = recalcularPedido(req);
  const acesso = await acessoPapeis(["admin"], ["pcp.leadTime", "comercial.leadTime"]);
  if (!acesso.ok) return acesso.resposta;
  const { servico, empresaId } = acesso;
  const hoje = hojeBr();

  const r =
    servico && empresaId
      ? await comCache<CorpoDw>(
          servico,
          {
            empresaId,
            chave: CHAVE_DO_RETRATO,

            familiaDaChave: "dw.leadTimeCarteira.",
            validadeMs: VALIDADE_MS,
            recalcular,
            guardarSe: (c) => c.ok === true,

            anteriorSoSentinela: true,
            ...SERVIR_VENCIDO,
          },

          (anterior) => comSentinela(["movto"], anterior, lerDoDw)
        )
      : leituraDireta(await lerDoDw());
  const cache = estadoDoCache(r, (f) => (f.ok ? undefined : f.mensagem));

  if (recalcular) {
    return NextResponse.json(
      { ok: r.dado.ok, cache, lidas: r.dado.ok ? r.dado.ops.length : 0, ...(r.dado.ok ? {} : { mensagem: r.dado.mensagem }) },
      { status: 200, headers: semCache }
    );
  }

  const [previa, programadas, historico] = await Promise.all([
    lerPrevia(servico, empresaId),
    programadasHoje(servico, empresaId),
    lerHistorico(servico, empresaId),
  ]);
  const fotos = previa.ok ? previa.fotos : [];

  const dw: RespostaLtCarteira["dw"] = r.dado.ok
    ? { ok: true, lidoEm: r.gravadoEm, lidasDesde: r.dado.lidasDesde, lidas: r.dado.ops.length, ...analisarDoDw(r.dado.ops, hoje, programadas, fotos) }
    : { ok: false, mensagem: r.dado.mensagem, oQueFazer: r.dado.oQueFazer };

  const dasFotos = previa.ok ? analisarDasFotos(previa.fotos, previa.medidas, hoje) : null;
  const corpo: RespostaLtCarteira = {
    ok: true,
    hoje,
    janelaDias: JANELA_DIAS,
    cache,
    dw,
    previa: !previa.ok
      ? previa
      : dasFotos
        ? { ok: true, lidaEm: previa.lidaEm, lista: previa.lista, ...dasFotos }
        : { ok: false, mensagem: "Ainda não há foto da programação importada." },
    historico: historico.existe
      ? { existe: true, dias: historico.dias.length, desde: historico.dias[0]?.dia ?? null, ultimos: historico.dias.slice(-60) }
      : { existe: false, motivo: historico.motivo },
  };
  return NextResponse.json(corpo, { status: 200, headers: semCache });
}

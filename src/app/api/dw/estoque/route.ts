import { NextResponse } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { clienteDeServico } from "@/lib/supabase/admin";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache, irmaComListas, familiaDaVersao } from "@/lib/cache/compartilhado";
import { comSentinela } from "@/lib/dw/sentinela";
import { estadoDoCache, leituraDireta, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import type { EstadoDoCache } from "@/lib/cache/estado";
import { consultar } from "@/lib/dw/cliente";
import {
  sqlItens,
  sqlDepositosEspeciais,
  sqlPorDeposito,
  normalizar,
  normalizarDepositos,
  avaliar,
  cemiterio,
  filaDeDecisao,
  concentracao,
  naturezaDe,
  type LinhaCrua,
  type LinhaDeposito,
} from "@/lib/dw/estoque";
import { calcularDelta, type Retrato } from "@/lib/dw/aviso";
import { sqlLotesPertoDaProvisao, tendenciaDeProvisao, type LoteParaProvisao } from "@/lib/dw/tendenciaDeProvisao";

import { faltaTabela as tabelaAusente } from "@/lib/supabase/erros";

export const maxDuration = 60;

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;
const VALIDADE_MS = 10 * 60 * 1000;
let guardado: { quando: number; corpo: Record<string, unknown>; cache: EstadoDoCache } | null = null;

type Nota = { item: string; sinal: string; nota: string; decisao: string | null; criado_em: string };

async function lerUltimoFechamento(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>
): Promise<{ retrato: Retrato | null; faltaTabela: boolean }> {
  const { data, error } = await sb
    .from("estoque_aviso")
    .select("enviado_em, itens")
    .eq("ok", true)
    .order("enviado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return { retrato: null, faltaTabela: tabelaAusente(error.code) };
  if (!data) return { retrato: null, faltaTabela: false };
  return {
    retrato: {
      enviadoEm: data.enviado_em as string,
      itens: (data.itens as Retrato["itens"]) ?? [],
    },
    faltaTabela: false,
  };
}

async function placarDaSemana(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>,
  itens: ReturnType<typeof normalizar>
) {
  const { retrato, faltaTabela } = await lerUltimoFechamento(sb);
  if (faltaTabela) return { placar: null, faltaMigracao52: true };
  return { placar: calcularDelta(itens, retrato), faltaMigracao52: false };
}

async function lerNotas(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>
): Promise<{ notas: Nota[]; prontas: boolean }> {
  const { data, error } = await sb
    .from("estoque_nota")
    .select("item, sinal, nota, decisao, criado_em")
    .order("criado_em", { ascending: false });
  if (error) return { notas: [], prontas: !tabelaAusente(error.code) };
  return {
    notas: (data ?? []).map((n) => ({
      item: String(n.item),
      sinal: String(n.sinal ?? ""),
      nota: String(n.nota ?? ""),
      decisao: n.decisao === null || n.decisao === undefined ? null : String(n.decisao),
      criado_em: String(n.criado_em),
    })),
    prontas: true,
  };
}

export async function GET(req: Request) {
  const recalcular = recalcularPedido(req);

  const acesso = await acessoPapeis(["admin"]);
  if (!acesso.ok) return acesso.resposta;
  const sb = acesso.usuario;
  const empresaId: string | null = acesso.empresaId;

  if (!recalcular && guardado && Date.now() - guardado.quando < VALIDADE_MS) {
    return NextResponse.json({ ...guardado.corpo, ...(await lerNotas(sb)), cache: guardado.cache }, {
      status: 200,
      headers: semCache,
    });
  }

  const lerDoErp = async (): Promise<Record<string, unknown>> => {

    const itens = await consultar<LinhaCrua>(sqlItens(), process.env);
    if (!itens.ok) {
      return { ok: false, mensagem: itens.diagnostico, oQueFazer: itens.oQueFazer };
    }
    const especiais = await consultar<LinhaDeposito>(sqlDepositosEspeciais(), process.env);
    const depositos = await consultar<{
      deposito: string;
      saldo: number;
      lotes: number;
      jaEmProvisao: number;
    }>(sqlPorDeposito(), process.env);

    const normalizados = normalizar(itens.linhas);
    const achados = avaliar(normalizados);

    const tendenciaDeProvisaoLida = await (async () => {
      const lotes = await consultar<LoteParaProvisao>(sqlLotesPertoDaProvisao(), process.env);
      if (!lotes.ok) return { ok: false as const, mensagem: lotes.diagnostico };
      const lista = tendenciaDeProvisao(lotes.linhas, normalizados);
      const custos = new Map<string, number>();
      const sv = empresaId ? clienteDeServico() : null;
      if (sv && empresaId) {
        const codigos = lista.map((t) => t.item);
        for (let i = 0; i < codigos.length; i += 200) {
          const c = await sv.from("erp_item_custo").select("item, custo_medio").eq("empresa_id", empresaId).in("item", codigos.slice(i, i + 200));
          for (const x of c.data ?? []) if (Number(x.custo_medio) > 0) custos.set(String(x.item), Number(x.custo_medio));
        }
      }
      return { ok: true as const, itens: lista.map((t) => ({ ...t, custo: custos.get(t.item) ?? null })), ms: lotes.ms };
    })();
    const especiaisNorm = especiais.ok ? normalizarDepositos(especiais.linhas) : [];

    const corpo = {
      ok: true as const,
      geradoEm: new Date().toISOString(),

      porNatureza: depositos.ok
        ? Object.entries(
            depositos.linhas.reduce<Record<string, { saldo: number; lotes: number; provisao: number }>>(
              (acc, d) => {
                const chave = naturezaDe(String(d.deposito));
                const a = acc[chave] ?? { saldo: 0, lotes: 0, provisao: 0 };
                a.saldo += Number(d.saldo) || 0;
                a.lotes += Number(d.lotes) || 0;
                a.provisao += Number(d.jaEmProvisao) || 0;
                acc[chave] = a;
                return acc;
              },
              {}
            )
          ).map(([natureza, v]) => ({ natureza, ...v }))
        : [],
      depositos: depositos.ok
        ? depositos.linhas
            .map((d) => ({
              deposito: String(d.deposito),
              natureza: naturezaDe(String(d.deposito)),
              saldo: Number(d.saldo) || 0,
              lotes: Number(d.lotes) || 0,
              provisao: Number(d.jaEmProvisao) || 0,
            }))
            .sort((a, b) => b.saldo - a.saldo)
        : [],
      itensComSaldo: normalizados.length,
      achados: achados.map((a) => ({
        id: a.sinal.id,
        titulo: a.sinal.titulo,
        porque: a.sinal.porque,
        acao: a.sinal.acao,
        urgencia: a.sinal.urgencia,
        totalItens: a.totalItens,
        totalSaldo: a.totalSaldo,

        totalPeso: a.totalPeso,
        rotuloDoPeso: a.sinal.rotuloDoPeso,

        metadeEm: concentracao(a.itens),
        itens: a.itens,
      })),
      cemiterio: cemiterio(especiaisNorm),
      filaDeDecisao: filaDeDecisao(especiaisNorm),
      tendenciaDeProvisao: tendenciaDeProvisaoLida,
      ms: {
        itens: itens.ms,
        especiais: especiais.ok ? especiais.ms : null,
        depositos: depositos.ok ? depositos.ms : null,
      },
    };

    return { ...corpo, ...(await placarDaSemana(sb, normalizados)) };
  };

  const servico = empresaId ? clienteDeServico() : null;

  const r =
    servico && empresaId
      ? await comCache<Record<string, unknown>>(
          servico,
          {
            empresaId,
            chave: "dw.estoque.v1",

            familiaDaChave: familiaDaVersao("dw.estoque.v1"),
            aceitarIrma: irmaComListas("achados"),
            validadeMs: VALIDADE_MS,
            recalcular,

            guardarSe: (c) => (c as { ok?: boolean }).ok !== false,

            anteriorSoSentinela: true,
            ...SERVIR_VENCIDO,
          },
          (anterior) => comSentinela(["saldo", "consumo"], anterior, lerDoErp)
        )
      : leituraDireta(await lerDoErp());
  const corpo = r.dado;
  const cache = estadoDoCache(r, (f) => ((f as { ok?: boolean }).ok === false ? String((f as { mensagem?: unknown }).mensagem ?? "") : undefined));

  if ((corpo as { ok?: boolean }).ok !== false && !r.vencido) guardado = { quando: Date.now(), corpo, cache };

  return NextResponse.json({ ...corpo, ...(await lerNotas(sb)), cache }, { status: 200, headers: semCache });
}

export async function POST(req: Request) {

  const acesso = await acessoPapeis(["admin"], undefined, "editar");
  if (!acesso.ok) return acesso.resposta;
  const sb = acesso.usuario;

  let corpo: { item?: unknown; sinal?: unknown; nota?: unknown; decisao?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ erro: "corpo inválido" }, { status: 400, headers: semCache });
  }
  const item = String(corpo.item ?? "").trim();
  const sinal = String(corpo.sinal ?? "").trim();
  const nota = String(corpo.nota ?? "").trim();
  const decisao = corpo.decisao === null || corpo.decisao === undefined ? null : String(corpo.decisao).trim();
  if (!item || !sinal || (!nota && !decisao)) {
    return NextResponse.json(
      { erro: "preciso do item, do sinal e de um comentário ou decisão" },
      { status: 400, headers: semCache }
    );
  }

  const { error } = await sb.from("estoque_nota").insert({ item, sinal, nota, decisao });
  if (error) {

    const falta = tabelaAusente(error.code);
    return NextResponse.json(
      {
        ok: false,
        erro: falta
          ? "a tabela de comentários ainda não existe: rodar supabase/51-estoque-nota.sql"
          : error.message,
      },
      { status: 200, headers: semCache }
    );
  }
  return NextResponse.json({ ok: true }, { status: 200, headers: semCache });
}

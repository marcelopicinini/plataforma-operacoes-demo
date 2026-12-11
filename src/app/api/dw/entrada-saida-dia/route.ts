export const maxDuration = 60;

import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache, irmaComListas } from "@/lib/cache/compartilhado";
import { comSentinela } from "@/lib/dw/sentinela";
import { estadoDoCache, leituraDireta, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import { consultar } from "@/lib/dw/cliente";
import { sqlEntrouDetalhe, sqlProducaoPorOpDia } from "@/lib/dw/producao";
import { bomDaLinha } from "@/lib/producao/perda";

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;
const VALIDADE_MS = 20 * 60 * 1000;

const DIAS = 120;

function diasAtras(n: number): string {
  const d = new Date(Date.now() - 3 * 3_600_000);
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

export interface EntrouNoDia {
  dia: string;
  pedido: string;
  cliente: string;
  item: string;
  descricao: string;
  pecas: number;
}
export interface SaiuNoDia {
  dia: string;
  op: number;
  descricao: string;
  familia: string;
  pecas: number;
}

export type CorpoEntradaSaidaDia =
  | { ok: false; mensagem: string; oQueFazer?: string }
  | { ok: true; geradoEm: string; desde: string; entrou: EntrouNoDia[]; saiu: SaiuNoDia[] };

export async function GET(req: Request) {
  const recalcular = recalcularPedido(req);
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], ["comercial.expedicao", "pcp.carteira", "pcp.liberacoes"]);
  if (!acesso.ok) return acesso.resposta;

  const servico = acesso.servico;
  const empresaId = acesso.empresaId;
  const r =
    servico && empresaId
      ? await comCache<CorpoEntradaSaidaDia>(
          servico,
          {
            empresaId,

            chave: `dw.entradaSaidaDia.${DIAS}d.v2`,
            familiaDaChave: "dw.entradaSaidaDia.",
            aceitarIrma: irmaComListas("entrou", "saiu"),
            validadeMs: VALIDADE_MS,
            recalcular,
            guardarSe: (c) => c.ok === true,

            anteriorSoSentinela: true,
            ...SERVIR_VENCIDO,
          },
          (anterior) => comSentinela(["movto"], anterior, lerDoDw)
        )
      : leituraDireta(await lerDoDw());
  const corpo = r.dado;
  const cache = estadoDoCache(r, (f) => (f.ok ? undefined : f.mensagem));
  return NextResponse.json({ ...corpo, cache }, { status: 200, headers: semCache });
}

const t = (v: unknown) => String(v ?? "").trim();

async function lerDoDw(): Promise<CorpoEntradaSaidaDia> {
  const desde = diasAtras(DIAS);
  const e = await consultar<Record<string, unknown>>(sqlEntrouDetalhe(desde), process.env);
  if (!e.ok) return { ok: false, mensagem: e.diagnostico, oQueFazer: e.oQueFazer };
  const s = await consultar<Record<string, unknown>>(sqlProducaoPorOpDia(desde), process.env);
  if (!s.ok) return { ok: false, mensagem: s.diagnostico, oQueFazer: s.oQueFazer };
  return {
    ok: true,
    geradoEm: new Date().toISOString(),
    desde,
    entrou: e.linhas.map((l) => ({
      dia: t(l.dia).slice(0, 10),
      pedido: t(l.pedido),
      cliente: t(l.cliente),
      item: t(l.item),
      descricao: t(l.descricao),
      pecas: Number(l.pecas) || 0,
    })),

    saiu: s.linhas.map((l) => ({
      dia: t(l.dia).slice(0, 10),
      op: Number(l.op) || 0,
      descricao: t(l.descr),
      familia: t(l.familia),
      pecas: bomDaLinha({ aprov: Number(l.aprov) || 0, fora: Number(l.fora) || 0 }),
    })),
  };
}

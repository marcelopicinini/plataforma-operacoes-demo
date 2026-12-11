export const maxDuration = 60;

import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache } from "@/lib/cache/compartilhado";
import { comSentinela } from "@/lib/dw/sentinela";
import { estadoDoCache, leituraDireta, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import { consultar } from "@/lib/dw/cliente";
import { resumirJanela, sqlOpsDoPeriodo, type OpDoPeriodo, type ResumoPorFamilia } from "@/lib/dw/reuniao";

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

const VALIDADE_MS = 20 * 60 * 1000;

function hojeBr(): string {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
}

export type CorpoProduzidoDoMes =
  | { ok: false; mensagem: string; oQueFazer?: string }
  | {
      ok: true;
      geradoEm: string;

      de: string;
      ate: string;

      resumo: ResumoPorFamilia;

      hoje?: ResumoPorFamilia;
    };

export async function GET(req: Request) {
  const recalcular = recalcularPedido(req);
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], ["pcp.visualizar", "pcp.carteira"]);
  if (!acesso.ok) return acesso.resposta;

  const servico = acesso.servico;
  const empresaId = acesso.empresaId;
  const de = `${hojeBr().slice(0, 7)}-01`;

  const r =
    servico && empresaId
      ? await comCache<CorpoProduzidoDoMes>(
          servico,
          {
            empresaId,

            chave: `dw.produzidoDoMes.${de}.v2`,

            familiaDaChave: "dw.produzidoDoMes.",

            aceitarIrma: (d) => {
              const c = d as { ok?: boolean; resumo?: { geral?: unknown } } | null;
              return Boolean(c && c.ok !== false && c.resumo && typeof c.resumo.geral === "object");
            },

            apagarIrmasAoGravar: true,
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

async function lerDoDw(): Promise<CorpoProduzidoDoMes> {
  const ate = hojeBr();
  const de = `${ate.slice(0, 7)}-01`;
  const r = await consultar<OpDoPeriodo>(sqlOpsDoPeriodo(de), process.env);
  if (!r.ok) return { ok: false, mensagem: r.diagnostico, oQueFazer: r.oQueFazer };

  const producao = r.linhas.map((o) => ({ dia: o.dia, op: o.op, descr: o.descr, aprov: o.aprov, refug: o.refug, fora: o.fora ?? 0 }));
  const ops = r.linhas.map((o) => ({ dia: o.dia, op: o.op, descr: o.descr, qtdOrdem: o.qtdOrdem }));
  return { ok: true, geradoEm: new Date().toISOString(), de, ate, resumo: resumirJanela(producao, ops, de, ate), hoje: resumirJanela(producao, ops, ate, ate) };
}

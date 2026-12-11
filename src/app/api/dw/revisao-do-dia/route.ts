export const maxDuration = 60;

import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache, irmaComListas, familiaDaVersao } from "@/lib/cache/compartilhado";
import { estadoDoCache, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import { consultar } from "@/lib/dw/cliente";
import {
  resumirRevisaoDoDia,
  sqlMotivosDaRevisaoNoDia,
  sqlRevisadasNoDia,
  type ResumoDaRevisaoDoDia,
} from "@/lib/dw/revisaoDoDia";
import { sqlProducaoPorOpDia, type ProducaoOpDia } from "@/lib/dw/producao";
import { somarPerda, type TotaisDePerda } from "@/lib/producao/perda";

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

const VALIDADE_MS = 10 * 60 * 1000;

function hojeBr(): string {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
}

export type CorpoRevisaoDoDia =
  | { ok: false; mensagem: string; oQueFazer?: string }
  | ({
      ok: true;
      dia: string;
      ms: number;

      perdaDoDia?: TotaisDePerda;
    } & ResumoDaRevisaoDoDia);

export async function GET(req: Request) {
  const recalcular = recalcularPedido(req);

  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], ["producao.programacao", "pcp.tv"]);
  if (!acesso.ok) return acesso.resposta;

  const doCache = await comCache<CorpoRevisaoDoDia>(
    acesso.servico,
    {
      empresaId: acesso.empresaId,

      chave: "dw.revisaoDoDia.v2",

      familiaDaChave: familiaDaVersao("dw.revisaoDoDia.v2"),
      aceitarIrma: irmaComListas("motivos"),
      validadeMs: VALIDADE_MS,
      recalcular,

      guardarSe: (c) => c.ok === true,

      ...SERVIR_VENCIDO,
    },
    lerDoDw
  );

  const cache = estadoDoCache(doCache, (f) => (f.ok ? undefined : f.mensagem));

  return NextResponse.json({ ...doCache.dado, lidoEm: doCache.gravadoEm, cache }, { status: 200, headers: semCache });
}

async function lerDoDw(): Promise<CorpoRevisaoDoDia> {
  const dia = hojeBr();
  const a = await consultar<{ op: unknown; descr: unknown; aprov: unknown; refug: unknown }>(sqlRevisadasNoDia(dia), process.env);
  if (!a.ok) return { ok: false, mensagem: a.diagnostico, oQueFazer: a.oQueFazer };
  const b = await consultar<{ op: unknown; motivo: unknown; perda: unknown }>(sqlMotivosDaRevisaoNoDia(dia), process.env);
  if (!b.ok) return { ok: false, mensagem: b.diagnostico, oQueFazer: b.oQueFazer };
  const resumo = resumirRevisaoDoDia(
    a.linhas.map((l) => ({ op: String(l.op ?? ""), descr: String(l.descr ?? ""), aprov: Number(l.aprov) || 0, refug: Number(l.refug) || 0 })),
    b.linhas.map((l) => ({ op: String(l.op ?? ""), motivo: String(l.motivo ?? ""), perda: Number(l.perda) || 0 }))
  );

  const p = await consultar<ProducaoOpDia>(sqlProducaoPorOpDia(dia), process.env);
  if (!p.ok) return { ok: false, mensagem: p.diagnostico, oQueFazer: p.oQueFazer };
  return { ok: true, dia, ms: a.ms + b.ms + p.ms, ...resumo, perdaDoDia: somarPerda(p.linhas, dia, dia) };
}

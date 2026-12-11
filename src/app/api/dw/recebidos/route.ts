export const maxDuration = 60;

import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache, irmaComListas, familiaDaVersao } from "@/lib/cache/compartilhado";
import { comSentinela } from "@/lib/dw/sentinela";
import { estadoDoCache, leituraDireta, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import { consultar } from "@/lib/dw/cliente";
import { DIAS_DOS_RECEBIDOS, sqlRecebidosParaOCq, sqlUltimaEntradaAntes, type RecebidoDoErp } from "@/lib/dw/recebidos";
import { classeDoRecebido } from "@/lib/qualidade/recebidos";

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;
const VALIDADE_MS = 20 * 60 * 1000;

const ANOS_DA_COMPRA_ANTERIOR = 2;

function diasAtras(n: number): string {

  const d = new Date(Date.now() - 3 * 3_600_000);
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

export type CorpoDosRecebidos =
  | { ok: false; mensagem: string; oQueFazer?: string }
  | {
      ok: true;
      geradoEm: string;
      desde: string;
      linhas: RecebidoDoErp[];

      antes: Record<string, string>;
    };

export async function GET(req: Request) {
  const recalcular = recalcularPedido(req);
  const acesso = await acessoPapeis(["admin", "gestor", "engenharia", "pcp"], "qualidade.entregas");
  if (!acesso.ok) return acesso.resposta;
  const { servico, empresaId } = acesso;

  const r =
    servico && empresaId
      ? await comCache<CorpoDosRecebidos>(
          servico,
          {
            empresaId,
            chave: "dw.recebidos-cq.v1",
            familiaDaChave: familiaDaVersao("dw.recebidos-cq.v1"),
            aceitarIrma: irmaComListas("linhas"),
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
  return NextResponse.json({ ...r.dado, cache }, { status: 200, headers: semCache });
}

async function lerDoDw(): Promise<CorpoDosRecebidos> {
  const desde = diasAtras(DIAS_DOS_RECEBIDOS);
  const r = await consultar<RecebidoDoErp>(sqlRecebidosParaOCq(desde), process.env);
  if (!r.ok) return { ok: false, mensagem: r.diagnostico, oQueFazer: r.oQueFazer };
  const linhas = r.linhas.map((l) => ({
    dia: String(l.dia ?? "").slice(0, 10),
    nf: String(l.nf ?? "").trim(),
    item: String(l.item ?? "").trim(),
    descr: String(l.descr ?? "").trim(),
    un: String(l.un ?? "").trim(),
    grupo: String(l.grupo ?? "").trim(),
    fam: String(l.fam ?? "").trim(),
    famDescr: String(l.famDescr ?? "").trim(),
    dep: String(l.dep ?? "").trim(),
    lotes: Number(l.lotes ?? 0),
    primeiroLote: String(l.primeiroLote ?? "").trim(),
    ultimoLote: String(l.ultimoLote ?? "").trim(),
    qtd: Number(l.qtd ?? 0),
  }));

  const papeis = [...new Set(linhas.filter((l) => classeDoRecebido(l)?.papel).map((l) => l.item))];
  const antes: Record<string, string> = {};
  if (papeis.length) {
    const a = await consultar<{ item: string; antes: string }>(sqlUltimaEntradaAntes(papeis, desde, diasAtras(365 * ANOS_DA_COMPRA_ANTERIOR)), process.env);
    if (!a.ok) return { ok: false, mensagem: a.diagnostico, oQueFazer: a.oQueFazer };
    for (const x of a.linhas) antes[String(x.item).trim()] = String(x.antes).slice(0, 10);
  }
  return { ok: true, geradoEm: new Date().toISOString(), desde, linhas, antes };
}

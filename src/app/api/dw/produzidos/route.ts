export const maxDuration = 60;

import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache, irmaComListas, familiaDaVersao } from "@/lib/cache/compartilhado";
import { comSentinela } from "@/lib/dw/sentinela";
import { estadoDoCache, leituraDireta, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import { consultar } from "@/lib/dw/cliente";
import { sqlProduzidosPorOp, type ProduzidoPorOp } from "@/lib/dw/producao";

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

const VALIDADE_MS = 20 * 60 * 1000;

const DIAS_DE_JANELA = 45;

function diasAtras(n: number): string {

  const d = new Date(Date.now() - 3 * 3_600_000);
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

type Corpo =
  | { ok: false; mensagem: string; oQueFazer?: string }
  | {
      ok: true;
      geradoEm: string;

      desde: string;

      linhas: ProduzidoPorOp[];
    };

export async function GET(req: Request) {
  const recalcular = recalcularPedido(req);
  const acesso = await acessoPapeis(
    ["admin", "gestor", "engenharia", "pcp"],
    "qualidade.entregas"
  );
  if (!acesso.ok) return acesso.resposta;

  const servico = acesso.servico;
  const empresaId = acesso.empresaId;

  const r =
    servico && empresaId
      ? await comCache<Corpo>(
          servico,
          {
            empresaId,

            chave: "dw.produzidos.v2",

            familiaDaChave: familiaDaVersao("dw.produzidos.v2"),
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

  const corpo: Corpo = r.dado;
  const cache = estadoDoCache(r, (f) => (f.ok ? undefined : f.mensagem));
  return NextResponse.json({ ...corpo, cache }, { status: 200, headers: semCache });
}

async function lerDoDw(): Promise<Corpo> {
  const desde = diasAtras(DIAS_DE_JANELA);
  const linhas = await consultar<ProduzidoPorOp>(sqlProduzidosPorOp(desde), process.env);
  if (!linhas.ok) return { ok: false, mensagem: linhas.diagnostico, oQueFazer: linhas.oQueFazer };
  return { ok: true, geradoEm: new Date().toISOString(), desde, linhas: linhas.linhas };
}

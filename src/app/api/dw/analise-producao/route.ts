export const maxDuration = 60;

import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache, irmaComListas, familiaDaVersao } from "@/lib/cache/compartilhado";
import { comSentinela } from "@/lib/dw/sentinela";
import { estadoDoCache, leituraDireta, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import type { EstadoDoCache } from "@/lib/cache/estado";
import { consultar } from "@/lib/dw/cliente";
import { sqlProducaoPorOpDia, type ProducaoOpDia } from "@/lib/dw/producao";
import { sqlMotivosPorOp, type MotivoDeOp } from "@/lib/dw/reuniao";
import { sqlOpsSemRoteiro, sqlOpsSemRoteiroLista, type OpsSemRoteiro, type OpSemRoteiro } from "@/lib/dw/analiseProducao";

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

const VALIDADE_MS = 20 * 60 * 1000;
let guardado: { quando: number; corpo: unknown; cache: EstadoDoCache } | null = null;

const DIAS_DE_JANELA = 120;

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

      linhas: ProducaoOpDia[];

      motivos: MotivoDeOp[];

      semRoteiro: OpsSemRoteiro[];

      semRoteiroLista: OpSemRoteiro[];
    };

export async function GET(req: Request) {
  const recalcular = recalcularPedido(req);
  const acesso = await acessoPapeis([], "eficiencia.analise");
  if (!acesso.ok) return acesso.resposta;

  if (!recalcular && guardado && Date.now() - guardado.quando < VALIDADE_MS) {
    return NextResponse.json({ ...(guardado.corpo as object), cache: guardado.cache }, { status: 200, headers: semCache });
  }

  const servico = acesso.servico;
  const empresaId = acesso.empresaId;

  const r =
    servico && empresaId
      ? await comCache<Corpo>(
          servico,
          {
            empresaId,

            chave: "dw.analise.v4",

            familiaDaChave: familiaDaVersao("dw.analise.v4"),
            aceitarIrma: irmaComListas("linhas", "motivos", "semRoteiro", "semRoteiroLista"),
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

  if ((corpo as { ok?: boolean }).ok !== false && !r.vencido) guardado = { quando: Date.now(), corpo, cache };
  return NextResponse.json({ ...corpo, cache }, { status: 200, headers: semCache });
}

async function lerDoDw(): Promise<Corpo> {
  const desde = diasAtras(DIAS_DE_JANELA);

  const linhas = await consultar<ProducaoOpDia>(sqlProducaoPorOpDia(desde), process.env);
  if (!linhas.ok) return { ok: false, mensagem: linhas.diagnostico, oQueFazer: linhas.oQueFazer };

  const motivos = await consultar<MotivoDeOp>(sqlMotivosPorOp(desde), process.env);
  if (!motivos.ok) return { ok: false, mensagem: motivos.diagnostico, oQueFazer: motivos.oQueFazer };

  const semRoteiro = await consultar<OpsSemRoteiro>(sqlOpsSemRoteiro(desde), process.env);
  if (!semRoteiro.ok)
    return { ok: false, mensagem: semRoteiro.diagnostico, oQueFazer: semRoteiro.oQueFazer };
  const semRoteiroLista = await consultar<OpSemRoteiro>(sqlOpsSemRoteiroLista(desde), process.env);
  if (!semRoteiroLista.ok)
    return { ok: false, mensagem: semRoteiroLista.diagnostico, oQueFazer: semRoteiroLista.oQueFazer };

  return {
    ok: true,
    geradoEm: new Date().toISOString(),
    linhas: linhas.linhas,
    motivos: motivos.linhas,
    semRoteiro: semRoteiro.linhas,
    semRoteiroLista: semRoteiroLista.linhas,
  };
}

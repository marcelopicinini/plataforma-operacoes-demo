import { NextResponse } from "next/server";
import { consultar } from "@/lib/dw/cliente";
import { sqlCentrosPorDia } from "@/lib/dw/producao";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache, irmaComListas, familiaDaVersao } from "@/lib/cache/compartilhado";
import { estadoDoCache, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";

export const maxDuration = 60;

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

const VALIDADE_MS = 10 * 60 * 1000;

const DIAS = 30;

let guardado: { quando: number; corpo: unknown } | null = null;

type Linha = { dia: string; centro: string; aprovado: number; refugado: number; ops: number };

function diasAtras(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

const iso = (v: unknown): string => {
  const d = v instanceof Date ? v : new Date(String(v));
  return isNaN(+d) ? String(v ?? "") : d.toISOString();
};

export async function GET(req: Request) {
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], "eficiencia.geral");
  if (!acesso.ok) return acesso.resposta;

  const recarregar = recalcularPedido(req);
  if (!recarregar && guardado && Date.now() - guardado.quando < VALIDADE_MS) {
    return NextResponse.json(guardado.corpo, { status: 200, headers: semCache });
  }

  type Resultado =
    | { ok: true; linhas: Linha[]; ms: number }
    | { ok: false; mensagem: string; oQueFazer?: string };

  const doCache = await comCache<Resultado>(
    acesso.servico,
    {
      empresaId: acesso.empresaId,
      chave: `dw.centros.${DIAS}d.v1`,

      familiaDaChave: familiaDaVersao(`dw.centros.${DIAS}d.v1`),
      aceitarIrma: irmaComListas("linhas"),
      validadeMs: VALIDADE_MS,
      recalcular: recarregar,

      guardarSe: (d) => d.ok,

      ...SERVIR_VENCIDO,
    },
    async () => {
      const r = await consultar<{
        dia: unknown;
        centro: string;
        aprovado: number;
        refugado: number;
        ops: number;
      }>(sqlCentrosPorDia(diasAtras(DIAS)), process.env);

      if (!r.ok) return { ok: false, mensagem: r.diagnostico, oQueFazer: r.oQueFazer };

      return {
        ok: true,
        ms: r.ms,
        linhas: r.linhas.map((l) => ({
          dia: iso(l.dia).slice(0, 10),
          centro: String(l.centro ?? "").trim(),
          aprovado: Number(l.aprovado ?? 0),
          refugado: Number(l.refugado ?? 0),
          ops: Number(l.ops ?? 0),
        })),
      };
    }
  );

  if (!doCache.dado.ok) {
    return NextResponse.json({ ...doCache.dado, cache: estadoDoCache(doCache) }, { status: 200, headers: semCache });
  }

  const corpo = {
    ok: true,
    lidoEm: doCache.gravadoEm,

    cache: estadoDoCache(doCache, (f) => (f.ok ? undefined : f.mensagem)),
    dias: DIAS,
    linhas: doCache.dado.linhas,
    ms: doCache.dado.ms,
    daTabela: doCache.daTabela,
  };

  if ((corpo as { ok?: boolean }).ok !== false && !doCache.vencido) guardado = { quando: Date.now(), corpo };
  return NextResponse.json(corpo, { status: 200, headers: semCache });
}

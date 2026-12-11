import { erpSql } from "@/lib/erp/simulado/sql";
if (typeof window !== "undefined") {
  throw new Error("lib/pcp/estadoDasOps.ts é de servidor: lê o ERP e o cache pela chave de serviço.");
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { consultar } from "@/lib/dw/cliente";
import { ESTABELECIMENTO, ESTADOS_ENCERRADOS } from "@/lib/dw/ordensAbertas";
import { CHAVE_DA_PRODUCAO } from "@/lib/leadTime/retratos";
import { estadosDoRetrato, retratoServe, HORAS_DE_VALIDADE_DO_RETRATO } from "./limparOrfas";
import { lerRetratoDaTabela } from "@/lib/cache/memoriaDeRetratos";

const LOTE_SQL = 500;
const digitos = /^\d{1,12}$/;

export type EstadoDasOps =
  | { fonte: "erp"; mapa: Map<string, string>; lidoEm: string }
  | { fonte: "retrato"; mapa: Map<string, string>; lidoEm: string; semErp: string }
  | { fonte: null; motivo: string };

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

async function aoVivo(ops: string[]): Promise<{ ok: true; mapa: Map<string, string> } | { ok: false; diagnostico: string }> {
  const r = await consultar<{ op: unknown; estado: unknown }>(erpSql("sqlSaldoDasOps", { ops }), process.env);
  if (!r.ok) return { ok: false, diagnostico: r.diagnostico };
  const abertas = new Set(r.linhas.map((l) => String(l.op ?? "").replace(/\D/g, "")));
  const mapa = new Map<string, string>();
  for (const op of ops) mapa.set(op, abertas.has(op) ? "aberta" : "Terminada");
  return { ok: true, mapa };
}

export async function estadoDasOps(
  servico: SupabaseClient,
  empresaId: string,
  opsBrutas: string[],
  agora = Date.now()
): Promise<EstadoDasOps> {
  const ops = [...new Set(opsBrutas.map((o) => String(o).replace(/\D/g, "")).filter((o) => digitos.test(o)))];
  const vivo = await aoVivo(ops);
  if (vivo.ok) return { fonte: "erp", mapa: vivo.mapa, lidoEm: new Date(agora).toISOString() };

  const linha = await lerRetratoDaTabela(servico, empresaId, CHAVE_DA_PRODUCAO);
  let retrato: ReturnType<typeof estadosDoRetrato> = null;
  if (linha?.texto) {
    try {
      retrato = estadosDoRetrato(JSON.parse(linha.texto));
    } catch {
      retrato = null;
    }
  }
  if (!retrato) {
    return { fonte: null, motivo: `o ERP não respondeu (${vivo.diagnostico}) e não há retrato do ERP guardado` };
  }
  if (!retratoServe(retrato.geradoEm, agora)) {
    return {
      fonte: null,
      motivo:
        `o ERP não respondeu (${vivo.diagnostico}) e o retrato guardado é de ${quando(retrato.geradoEm)}, ` +
        `mais velho que ${HORAS_DE_VALIDADE_DO_RETRATO} horas`,
    };
  }
  return { fonte: "retrato", mapa: retrato.mapa, lidoEm: retrato.geradoEm, semErp: vivo.diagnostico };
}

import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { CHAVE_DA_ULTIMA_LIMPEZA, type UltimaLimpeza } from "@/lib/pcp/limparOrfas";
import { lerDadoGuardado } from "@/lib/cache/compressao";

export async function GET() {
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], "pcp.sequenciar");
  if (!acesso.ok) return acesso.resposta;
  const r = await acesso.servico
    .from("cache_consulta")
    .select("dado")
    .eq("empresa_id", acesso.empresaId)
    .eq("chave", CHAVE_DA_ULTIMA_LIMPEZA)
    .maybeSingle();
  if (r.error) return NextResponse.json({ ok: false, mensagem: r.error.message }, { status: 200, headers: SEM_CACHE });
  let limpeza: UltimaLimpeza | null = null;
  try {
    limpeza = r.data ? lerDadoGuardado<UltimaLimpeza>(r.data.dado) : null;
  } catch {
    limpeza = null;
  }
  return NextResponse.json({ ok: true, limpeza }, { headers: SEM_CACHE });
}

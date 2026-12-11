import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { baselineDoPrometido, type BaseDoPrometido, type FotoDaProgramacao } from "@/lib/producao/prometidoDoDia";

function hojeBr(): string {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
}

const JANELA_DIAS = 14;

export type CorpoPrometidoDoDia = { ok: false; mensagem: string } | ({ ok: true } & BaseDoPrometido);

export async function GET() {
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], ["producao.programacao", "pcp.tv"]);
  if (!acesso.ok) return acesso.resposta;

  const hoje = hojeBr();
  const desde = new Date(`${hoje}T12:00:00Z`);
  desde.setUTCDate(desde.getUTCDate() - JANELA_DIAS);

  const ultimaAntes = await acesso.servico
    .from("programacao_snapshot")
    .select("referencia")
    .eq("empresa_id", acesso.empresaId)
    .gte("referencia", desde.toISOString().slice(0, 10))
    .lt("referencia", hoje)
    .order("referencia", { ascending: false })
    .limit(1);
  const anterior = ultimaAntes.data?.[0]?.referencia ? String(ultimaAntes.data[0].referencia) : null;
  const r = ultimaAntes.error
    ? ultimaAntes
    : await acesso.servico
        .from("programacao_snapshot")
        .select("referencia, centro, descricao, itens, importado_em")
        .eq("empresa_id", acesso.empresaId)
        .in("referencia", anterior ? [anterior, hoje] : [hoje]);
  if (r.error) {
    return NextResponse.json(
      { ok: false, mensagem: "A programação importada não pôde ser lida agora." } satisfies CorpoPrometidoDoDia,
      { status: 200, headers: SEM_CACHE }
    );
  }
  const base = baselineDoPrometido((r.data ?? []) as FotoDaProgramacao[], hoje);
  return NextResponse.json({ ok: true, ...base } satisfies CorpoPrometidoDoDia, { status: 200, headers: SEM_CACHE });
}

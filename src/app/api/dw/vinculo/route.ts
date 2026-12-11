import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { conferirEscrita } from "@/lib/supabase/erros";

const semCache = { "Cache-Control": "no-store" } as const;

async function porteiro() {

  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], "comercial.expedicao", "editar");
  if (!acesso.ok) return { resposta: acesso.resposta };
  const { data: sessao } = await acesso.usuario.auth.getUser();
  return { sb: acesso.usuario, email: sessao?.user?.email ?? "" };
}

type Corpo = { entrega?: string; cliente?: string; item?: string; op?: string };

function validar(c: Corpo, comOp: boolean): string | null {
  if (!c.entrega || !/^\d{4}-\d{2}-\d{2}$/.test(c.entrega)) return "informe a entrega (AAAA-MM-DD)";
  if (!c.cliente?.trim()) return "informe o cliente";
  if (!c.item?.trim()) return "informe o item";
  if (comOp && !c.op?.trim()) return "informe a OP";
  return null;
}

function faltaMigracao(codigo: string | undefined) {
  return codigo === "42P01"
    ? NextResponse.json(
        { erro: "Rode supabase/49-vinculo-expedicao.sql no SQL Editor antes de confirmar vínculos." },
        { status: 200, headers: semCache }
      )
    : null;
}

export async function POST(req: Request) {
  const a = await porteiro();
  if ("resposta" in a) return a.resposta;

  let corpo: Corpo;
  try { corpo = await req.json(); } catch { return NextResponse.json({ erro: "corpo inválido" }, { status: 400, headers: semCache }); }
  const problema = validar(corpo, true);
  if (problema) return NextResponse.json({ erro: problema }, { status: 400, headers: semCache });

  const r = await a.sb.from("expedicao_vinculo").upsert(
    {
      entrega: corpo.entrega, cliente: corpo.cliente!.trim(),
      item: corpo.item!.trim(), op: corpo.op!.trim(), criado_por: a.email,
    },
    { onConflict: "empresa_id,entrega,cliente,item" }
  ).select("id");
  if (r.error) {
    const f = faltaMigracao(r.error.code);
    if (f) return f;
  }

  const naoGravou = conferirEscrita(r, "confirmar o vínculo");
  if (naoGravou) return NextResponse.json({ erro: naoGravou }, { status: 500, headers: semCache });
  return NextResponse.json({ ok: true }, { status: 200, headers: semCache });
}

export async function GET() {
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], "comercial.expedicao");
  if (!acesso.ok) return acesso.resposta;
  const { data, error } = await acesso.usuario.from("expedicao_vinculo").select("entrega, cliente, item, op");
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return NextResponse.json({ ok: true, vinculos: [] }, { headers: semCache });
    return NextResponse.json({ ok: false, erro: error.message }, { status: 500, headers: semCache });
  }
  return NextResponse.json(
    {
      ok: true,
      vinculos: (data ?? []).map((v) => ({ entrega: String(v.entrega), cliente: String(v.cliente), item: String(v.item), op: String(v.op) })),
    },
    { headers: semCache }
  );
}

export async function DELETE(req: Request) {
  const a = await porteiro();
  if ("resposta" in a) return a.resposta;

  let corpo: Corpo;
  try { corpo = await req.json(); } catch { return NextResponse.json({ erro: "corpo inválido" }, { status: 400, headers: semCache }); }
  const problema = validar(corpo, false);
  if (problema) return NextResponse.json({ erro: problema }, { status: 400, headers: semCache });

  const r = await a.sb.from("expedicao_vinculo").delete()
    .eq("entrega", corpo.entrega).eq("cliente", corpo.cliente!.trim()).eq("item", corpo.item!.trim())
    .select("id");
  if (r.error) {
    const f = faltaMigracao(r.error.code);
    if (f) return f;
  }

  const naoGravou = conferirEscrita(r, "desfazer o vínculo");
  if (naoGravou) return NextResponse.json({ erro: naoGravou }, { status: 500, headers: semCache });
  return NextResponse.json({ ok: true }, { status: 200, headers: semCache });
}

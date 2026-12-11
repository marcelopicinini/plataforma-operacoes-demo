import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { criarClienteServidor } from "@/lib/supabase/server";
import { endpointDePushPermitido } from "@/lib/notificacoes/endpoint";

const RECURSO_DO_TEMA: Record<string, string> = { "manutencao.chamado_novo": "manutencao.tecnico" };

type Corpo = { tema?: string; inscricao?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }; aparelho?: string };

async function quem(): Promise<string | null> {
  const { data } = await (await criarClienteServidor()).auth.getUser();
  return data?.user?.id ?? null;
}

export async function POST(req: Request) {
  let corpo: Corpo;
  try {
    corpo = (await req.json()) as Corpo;
  } catch {
    return NextResponse.json({ erro: "envio inválido" }, { status: 400 });
  }
  const tema = String(corpo.tema ?? "");
  const recurso = RECURSO_DO_TEMA[tema];
  if (!recurso) return NextResponse.json({ erro: "tema desconhecido" }, { status: 400 });
  const a = await acessoPapeis(["admin"], recurso);
  if (!a.ok) return a.resposta;
  const usuario = await quem();
  const i = corpo.inscricao;
  if (!usuario || !i?.endpoint || !i.keys?.p256dh || !i.keys?.auth) {
    return NextResponse.json({ erro: "inscrição incompleta" }, { status: 400 });
  }

  if (!endpointDePushPermitido(i.endpoint)) {
    return NextResponse.json({ erro: "este navegador usa um serviço de avisos que a plataforma não conhece" }, { status: 400 });
  }
  const r = await a.servico
    .from("push_inscricao")
    .upsert(
      {
        empresa_id: a.empresaId,
        usuario_id: usuario,
        tema,
        endpoint: i.endpoint,
        p256dh: i.keys.p256dh,
        auth: i.keys.auth,
        aparelho: String(corpo.aparelho ?? "").slice(0, 120) || null,
        falhas: 0,
      },
      { onConflict: "endpoint,tema" }
    )
    .select("id");
  if (r.error) {
    const semTabela = r.error.code === "42P01" || r.error.code === "PGRST205";
    return NextResponse.json({ erro: semTabela ? "os avisos no celular ainda não estão ligados (migração 193)" : r.error.message }, { status: semTabela ? 503 : 500 });
  }
  return NextResponse.json({ ok: true }, { headers: SEM_CACHE });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const endpoint = url.searchParams.get("endpoint") ?? "";
  const tema = url.searchParams.get("tema") ?? "";
  const usuario = await quem();
  if (!usuario || !endpoint || !tema) return NextResponse.json({ erro: "faltou o aparelho" }, { status: 400 });

  const sb = await criarClienteServidor();
  const r = await sb
    .from("push_inscricao")
    .delete()
    .eq("endpoint", endpoint)
    .eq("usuario_id", usuario)
    .eq("tema", tema)
    .select("id");
  if (r.error) return NextResponse.json({ erro: r.error.message }, { status: 500 });
  return NextResponse.json({ ok: true, removidas: r.data?.length ?? 0 }, { headers: SEM_CACHE });
}

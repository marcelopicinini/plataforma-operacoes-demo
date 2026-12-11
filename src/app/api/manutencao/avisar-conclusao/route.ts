import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import {
  caixaDaManutencao,
  emailConfigurado,
  enviarEmail,
  textoDeConclusao,
} from "@/lib/manutencao/email";

export async function POST(req: Request) {

  const acesso = await acessoPapeis(["admin", "gestor", "manutencao"], "manutencao.tecnico", "editar");
  if (!acesso.ok) return acesso.resposta;

  if (!emailConfigurado()) {
    return NextResponse.json(
      { ok: false, mensagem: "envio de e-mail não configurado" },
      { status: 200, headers: SEM_CACHE }
    );
  }

  let id: string;
  try {
    const corpo = await req.json();
    id = String(corpo.id ?? "");
  } catch {
    return NextResponse.json({ ok: false, mensagem: "envio inválido" }, { status: 400 });
  }
  if (!id) {
    return NextResponse.json({ ok: false, mensagem: "sem id" }, { status: 400 });
  }

  const { data: c, error } = await acesso.servico
    .from("manutencao_chamados")
    .select(
      "id, estado, solicitante, solicitante_email, local, descricao, servico_realizado, tecnico, aviso_conclusao_em"
    )
    .eq("empresa_id", acesso.empresaId)
    .eq("id", id)
    .maybeSingle();

  if (error?.code === "42703") {
    return NextResponse.json(
      { ok: false, mensagem: "rode supabase/45-aviso-de-conclusao.sql para ativar os avisos" },
      { status: 200, headers: SEM_CACHE }
    );
  }
  if (error || !c) {
    return NextResponse.json(
      { ok: false, mensagem: error?.message ?? "chamado não encontrado" },
      { status: 200, headers: SEM_CACHE }
    );
  }

  const email = String(c.solicitante_email ?? "").trim();
  if (c.estado !== "concluido" || !email || c.aviso_conclusao_em) {

    return NextResponse.json({ ok: true, enviado: false }, { status: 200, headers: SEM_CACHE });
  }

  const { assunto, corpo } = textoDeConclusao({
    solicitante: String(c.solicitante ?? ""),
    solicitanteEmail: email,
    local: String(c.local ?? ""),
    descricao: String(c.descricao ?? ""),
    servicoRealizado: String(c.servico_realizado ?? ""),
    tecnico: (c.tecnico as string | null) ?? null,
  });

  const copia = caixaDaManutencao();
  const falha = await enviarEmail(copia ? `${email}, ${copia}` : email, assunto, corpo);
  if (falha) {
    console.error("aviso de conclusão:", falha);
    return NextResponse.json({ ok: false, mensagem: falha }, { status: 200, headers: SEM_CACHE });
  }

  await acesso.servico
    .from("manutencao_chamados")
    .update({ aviso_conclusao_em: new Date().toISOString() })
    .eq("empresa_id", acesso.empresaId)
    .eq("id", id);

  return NextResponse.json({ ok: true, enviado: true }, { status: 200, headers: SEM_CACHE });
}

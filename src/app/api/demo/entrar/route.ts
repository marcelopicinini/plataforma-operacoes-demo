import { NextResponse } from "next/server";
import { clienteDeServico } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";
import { sincronizarProgramacao } from "@/lib/fabrica/programacao";
import { sincronizarQualidade } from "@/lib/fabrica/qualidade";
import { sincronizarEngenharia } from "@/lib/fabrica/engenharia";

const EMAIL_DO_VISITANTE = "visitante@demo.local";
const EMPRESA_DEMO = "00000000-0000-4000-8000-000000000001";

export async function POST() {
  const sb = clienteDeServico();
  if (!sb) return NextResponse.json({ erro: "Demonstração não configurada." }, { status: 503 });

  const { data: perfil } = await sb.from("perfis").select("id, papel, liberado").eq("email", EMAIL_DO_VISITANTE).maybeSingle();
  let id = perfil?.id as string | undefined;
  if (!id) {
    const criado = await sb.auth.admin.createUser({ email: EMAIL_DO_VISITANTE, email_confirm: true });
    if (criado.data.user) {
      id = criado.data.user.id;
    } else {
      // A conta já existe (o banco da demo foi recriado e perdeu o perfil): reaproveita.
      const lista = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
      id = lista.data?.users.find((u) => u.email === EMAIL_DO_VISITANTE)?.id;
      if (!id) return NextResponse.json({ erro: "Não foi possível preparar o acesso de visitante." }, { status: 500 });
    }
  }
  if (!perfil || perfil.papel !== "admin" || !perfil.liberado) {
    await sb.from("perfis").upsert({
      id,
      email: EMAIL_DO_VISITANTE,
      empresa_id: EMPRESA_DEMO,
      papel: "admin",
      liberado: true,
      liberado_em: new Date().toISOString(),
      nome: "Visitante da demonstração",
      setor: "Manutenção",
    });
  }

  // Se algum visitante apagou boa parte dos chamados, a demonstração volta ao estado original
  // na hora, em vez de esperar o reset diário.
  const { count } = await sb.from("manutencao_chamados").select("id", { count: "exact", head: true }).eq("empresa_id", EMPRESA_DEMO);
  if ((count ?? 0) < 150) await sb.rpc("demo_popular");

  // o visitante usa a conta da técnica fictícia Helena Castro, para "Minhas pendências" ter conteúdo
  await sb.from("manutencao_tecnico").update({ usuario_id: id }).eq("empresa_id", EMPRESA_DEMO).eq("nome", "Helena Castro");

  const fatores = await sb.auth.admin.mfa.listFactors({ userId: id });
  for (const f of fatores.data?.factors ?? []) {
    await sb.auth.admin.mfa.deleteFactor({ id: f.id, userId: id });
  }

  const link = await sb.auth.admin.generateLink({ type: "magiclink", email: EMAIL_DO_VISITANTE });
  const token = link.data?.properties?.hashed_token;
  if (link.error || !token) {
    return NextResponse.json({ erro: "Não foi possível abrir a sessão de visitante." }, { status: 500 });
  }
  const sessao = await criarClienteServidor();
  const { error } = await sessao.auth.verifyOtp({ type: "magiclink", token_hash: token });
  if (error) return NextResponse.json({ erro: "Não foi possível abrir a sessão de visitante." }, { status: 500 });
  try {
    await sincronizarProgramacao(sb);
    await sincronizarQualidade(sb);
    await sincronizarEngenharia(sb);
  } catch {}
  return NextResponse.json({ ok: true });
}

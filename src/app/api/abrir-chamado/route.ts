import { NextResponse } from "next/server";
import { clienteDeServico, empresaUnica } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";
import { validarAbertura, type PedidoDeAbertura } from "@/lib/manutencao/abertura";
import { chaveEquipamento, EQUIPAMENTO_OUTROS } from "@/lib/manutencao/equipamentos";
import { createHash } from "node:crypto";

function hashDaOrigem(req: Request): string | null {
  const bruto = req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip") ?? "";
  const primeiro = bruto.split(",")[0]?.trim() ?? "";
  if (!primeiro) return null;
  return createHash("sha256").update("chamado:" + primeiro).digest("hex").slice(0, 32);
}

const JANELA_MINUTOS = 10;

const MAXIMO_NA_JANELA = 30;

const MAXIMO_POR_ORIGEM = 5;

const JANELA_EQUIPAMENTO_MINUTOS = 60;
const MAXIMO_POR_EQUIPAMENTO = 2;

export async function POST(req: Request) {
  const sb = clienteDeServico();
  if (!sb) {
    return NextResponse.json({ erro: "servidor não configurado" }, { status: 503 });
  }

  let corpo: PedidoDeAbertura & { chave?: string };
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ erro: "envio inválido" }, { status: 400 });
  }

  const v = validarAbertura(corpo);

  if (v.ehRobo) return NextResponse.json({ ok: true });

  if (v.problemas.length > 0 || !v.limpo) {
    return NextResponse.json({ erro: v.problemas.join(" ") }, { status: 400 });
  }

  const desde = new Date(Date.now() - JANELA_MINUTOS * 60_000).toISOString();
  const { count } = await sb
    .from("manutencao_chamados")
    .select("id", { count: "exact", head: true })
    .eq("origem", "plataforma")
    .gte("criado_em", desde);

  const origemHash = hashDaOrigem(req);
  let daMesmaOrigem = 0;
  if (origemHash) {
    const { count: c, error: erroOrigem } = await sb
      .from("manutencao_chamados")
      .select("id", { count: "exact", head: true })
      .eq("origem", "plataforma")
      .eq("origem_hash", origemHash)
      .gte("criado_em", desde);

    if (!erroOrigem) daMesmaOrigem = c ?? 0;
  }

  if ((count ?? 0) >= MAXIMO_NA_JANELA || daMesmaOrigem >= MAXIMO_POR_ORIGEM) {
    return NextResponse.json(
      {
        erro:
          "Muitos chamados abertos em poucos minutos. Espere um pouco e tente de novo. " +
          "Se for urgente, procure a manutenção direto.",
      },
      { status: 429 }
    );
  }

  const { id: empresaId, erro: erroEmpresa } = await empresaUnica(sb);
  if (!empresaId) {
    console.error("abrir chamado:", erroEmpresa);
    return NextResponse.json({ erro: "não consegui registrar agora" }, { status: 500 });
  }
  const desdeEquipamento = new Date(
    Date.now() - JANELA_EQUIPAMENTO_MINUTOS * 60_000
  ).toISOString();

  const { data: recentes } = await sb
    .from("manutencao_chamados")
    .select("local")
    .eq("empresa_id", empresaId ?? "")
    .gte("criado_em", desdeEquipamento);

  const chaveNova = chaveEquipamento(v.limpo.local);
  const doMesmo = (recentes ?? []).filter(
    (r) => chaveEquipamento(String(r.local ?? "")) === chaveNova
  ).length;

  const ehBaldeDeOutros = chaveNova === chaveEquipamento(EQUIPAMENTO_OUTROS);

  if (chaveNova && !ehBaldeDeOutros && doMesmo >= MAXIMO_POR_EQUIPAMENTO) {
    return NextResponse.json(
      {
        erro:
          `Já existem ${doMesmo} chamados abertos para "${v.limpo.local}" na última hora. ` +
          "A manutenção já foi avisada. Se for um problema diferente, espere um pouco " +
          "ou procure a equipe direto.",
      },
      { status: 429 }
    );
  }

  let solicitanteUsuario: string | null = null;
  try {
    const sessao = await criarClienteServidor();
    const { data } = await sessao.auth.getUser();
    solicitanteUsuario = data?.user?.id ?? null;
  } catch {

  }

  const chamado = {
    empresa_id: empresaId,
    origem: "plataforma",

    origem_id: typeof corpo.chave === "string" ? corpo.chave.slice(0, 120) : null,
    aberto_em: new Date().toISOString(),
    solicitante: v.limpo.solicitante,
    setor: v.limpo.setor || null,
    local: v.limpo.local,
    descricao: v.limpo.descricao,
    urgencia: v.limpo.urgencia,
    tipo: v.limpo.tipo,
    estado: "aberto",
  };

  let { error } = await sb
    .from("manutencao_chamados")
    .insert({ ...chamado, origem_hash: origemHash, solicitante_email: v.limpo.solicitanteEmail || null, solicitante_usuario: solicitanteUsuario });

  if (error && /origem_hash/.test(error.message)) {
    console.warn("abrir chamado: coluna origem_hash ausente. Rodar supabase/123-chamado-origem-do-pedido.sql.");
    ({ error } = await sb
      .from("manutencao_chamados")
      .insert({ ...chamado, solicitante_email: v.limpo.solicitanteEmail || null, solicitante_usuario: solicitanteUsuario }));
  }

  if (error && /solicitante_usuario/.test(error.message)) {
    console.warn("abrir chamado: coluna solicitante_usuario ausente. Rodar supabase/58-minhas-solicitacoes.sql.");
    ({ error } = await sb
      .from("manutencao_chamados")
      .insert({ ...chamado, solicitante_email: v.limpo.solicitanteEmail || null }));
  }

  if (error && /solicitante_email/.test(error.message)) {
    console.warn(
      "abrir chamado: coluna solicitante_email ausente, gravando sem o e-mail.",
      "Rodar supabase/28-solicitante-email.sql para passar a guardá-lo."
    );
    ({ error } = await sb.from("manutencao_chamados").insert(chamado));
  }

  if (error) {

    if (error.code === "23505") return NextResponse.json({ ok: true });
    console.error("abrir chamado:", error.message);
    return NextResponse.json({ erro: "não consegui registrar agora" }, { status: 500 });
  }

  try {
    const { avisarNoCelular, avisoDeChamadoNovo } = await import("@/lib/notificacoes/enviarPush");
    const r = await avisarNoCelular(sb, empresaId, "manutencao.chamado_novo", avisoDeChamadoNovo(chamado));
    if (r.erro && !/sem chaves/.test(r.erro)) console.error("aviso no celular:", r.erro);
  } catch (e) {
    console.error("aviso no celular:", (e as Error).message);
  }

  const { emailConfigurado, caixaDaManutencao, enviarEmail, textoDeAbertura } =
    await import("@/lib/manutencao/email");
  const caixa = caixaDaManutencao();
  if (emailConfigurado() && caixa) {
    const { assunto, corpo } = textoDeAbertura({
      solicitante: v.limpo.solicitante,
      setor: v.limpo.setor || null,
      local: v.limpo.local,
      descricao: v.limpo.descricao,
      urgencia: v.limpo.urgencia,
      tipo: v.limpo.tipo,
    });
    const falha = await enviarEmail(caixa, assunto, corpo);
    if (falha) console.error("aviso de abertura:", falha);
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function GET() {
  const sb = clienteDeServico();
  const { SETORES } = await import("@/lib/manutencao/abertura");

  const empresa = sb ? await empresaUnica(sb) : { id: null, erro: "sem chave de serviço" };
  const empresaId = empresa.id;

  const doCadastro =
    sb && empresaId
      ? await sb
          .from("setor")
          .select("nome")
          .eq("empresa_id", empresaId)
          .eq("ativo", true)
          .order("nome")
      : { data: null, error: null };
  const setoresAtivos =
    doCadastro.data && doCadastro.data.length > 0
      ? doCadastro.data.map((r) => String(r.nome))
      : [...SETORES];
  const { emailConfigurado } = await import("@/lib/manutencao/email");
  const emailAtivo = emailConfigurado();
  if (!sb) return NextResponse.json({ locais: [], setores: setoresAtivos, emailAtivo });

  const { data: cadastro, error } = await sb
    .from("manutencao_equipamento")
    .select("nome")
    .eq("empresa_id", empresaId ?? "")
    .eq("ativo", true)
    .order("nome", { ascending: true });

  if (!error && cadastro && cadastro.length > 0) {
    return NextResponse.json({

      locais: [...cadastro.map((r) => String(r.nome)), EQUIPAMENTO_OUTROS],
      setores: setoresAtivos,
      emailAtivo,
    });
  }

  return NextResponse.json({ locais: [EQUIPAMENTO_OUTROS], setores: setoresAtivos, emailAtivo });
}

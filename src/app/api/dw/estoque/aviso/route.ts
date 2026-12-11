import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { acessoPapeis } from "@/lib/mes/acesso";
import { empresaUnica } from "@/lib/supabase/admin";
import { consultar } from "@/lib/dw/cliente";
import { enviarEmail, emailConfigurado } from "@/lib/manutencao/email";
import { sqlItens, normalizar, avaliar, type LinhaCrua } from "@/lib/dw/estoque";
import {
  assuntoDoAviso,
  corpoDoAviso,
  calcularDelta,
  retratoDe,
  type Retrato,
  type ItemNoRetrato,
} from "@/lib/dw/aviso";

import { faltaTabela } from "@/lib/supabase/erros";

export const maxDuration = 60;

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

const URL_DA_PLATAFORMA =
  process.env.URL_DA_PLATAFORMA ?? "https://operacoes-industriais.vercel.app";

function hojeBrasilia(): string {
  return new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function enviarAviso(admin: SupabaseClient) {

  const destino = process.env.EMAIL_ESTOQUE?.trim() ?? "";
  const vaiMandarEmail = destino !== "" && emailConfigurado();

  const hoje = hojeBrasilia();
  const { data: deHoje, error: erroHoje } = await admin
    .from("estoque_aviso")
    .select("id, enviado_em, ok")
    .eq("dia", hoje)
    .maybeSingle();
  if (erroHoje && faltaTabela(erroHoje.code)) {
    return NextResponse.json(
      {
        ok: false,
        erro: "a tabela do aviso ainda não existe",
        oQueFazer: "Rodar supabase/52-estoque-aviso.sql no SQL Editor do Supabase.",
      },
      { status: 503, headers: semCache }
    );
  }
  if (deHoje?.ok) {
    return NextResponse.json(
      { ok: true, enviados: 0, mensagem: "já existe aviso de hoje, nada a fazer" },
      { status: 200, headers: semCache }
    );
  }

  const linhas = await consultar<LinhaCrua>(sqlItens(), process.env);
  if (!linhas.ok) {

    return NextResponse.json(
      { ok: false, erro: linhas.diagnostico, oQueFazer: linhas.oQueFazer },
      { status: 503, headers: semCache }
    );
  }
  const itens = normalizar(linhas.linhas);
  const achados = avaliar(itens);
  const fifo = achados.find((a) => a.sinal.id === "fifo_furado");
  const provisao = achados.find((a) => a.sinal.id === "vai_virar_provisao");

  const { data: anterior } = await admin
    .from("estoque_aviso")
    .select("enviado_em, itens")
    .eq("ok", true)
    .order("enviado_em", { ascending: false })
    .limit(1)
    .maybeSingle();

  const retratoAnterior: Retrato | null = anterior
    ? {
        enviadoEm: String(anterior.enviado_em),
        itens: (anterior.itens as ItemNoRetrato[]) ?? [],
      }
    : null;

  const delta = calcularDelta(itens, retratoAnterior);
  const dados = {
    fifoFurado: {
      totalItens: fifo?.totalItens ?? 0,
      totalPeso: fifo?.totalPeso ?? 0,
      itens: fifo?.itens ?? [],
    },
    vaiVirarProvisao: {
      totalItens: provisao?.totalItens ?? 0,
      totalPeso: provisao?.totalPeso ?? 0,
      itens: provisao?.itens ?? [],
    },
    delta,
    url: URL_DA_PLATAFORMA,
  };

  const falha = vaiMandarEmail
    ? await enviarEmail(destino, assuntoDoAviso(dados), corpoDoAviso(dados))
    : null;

  const agora = new Date().toISOString();
  const retrato = retratoDe(itens, agora);

  const empresa = await empresaUnica(admin);
  if (empresa.id === null) {
    console.error(`aviso de estoque: nao resolvi a empresa. ${empresa.erro}`);
    return NextResponse.json(
      {
        ok: false,
        erro: `não resolvi qual é a empresa para gravar o retrato: ${empresa.erro}`,
        oQueFazer: "A rota roda sem sessão, então a empresa vem da tabela `empresas`.",
      },
      { status: 500, headers: semCache }
    );
  }

  const { error: erroGravar } = await admin.from("estoque_aviso").insert({
    empresa_id: empresa.id,
    enviado_em: agora,

    destino,

    itens: falha ? [] : retrato.itens,
    pecas_a_vencer: dados.vaiVirarProvisao.totalPeso,
    itens_a_vencer: dados.vaiVirarProvisao.totalItens,
    pecas_salvos: delta.pecasSalvos,
    pecas_perdidos: delta.pecasPerdidos,
    ok: !falha,
    erro: falha,
  });

  if (falha) {
    console.error(`aviso de estoque: e-mail recusado. ${falha}`);
    return NextResponse.json(
      { ok: false, erro: `o e-mail não saiu: ${falha}` },
      { status: 200, headers: semCache }
    );
  }
  if (erroGravar) {

    console.error(`fechamento de estoque: não gravei o retrato. ${erroGravar.message}`);
    return NextResponse.json(
      {
        ok: false,
        erro: `não gravei o retrato da semana: ${erroGravar.message}`,
        oQueFazer:
          "O placar da tela vai comparar contra o fechamento anterior até isto ser resolvido.",
      },
      { status: 500, headers: semCache }
    );
  }

  console.log(
    `semana de estoque fechada (${vaiMandarEmail ? "com e-mail" : "só na tela"}): ` +
      `${dados.vaiVirarProvisao.totalItens} itens a vencer, ` +
      `${Math.round(delta.pecasSalvos)} pç salvos, ${Math.round(delta.pecasPerdidos)} pç perdidos.`
  );
  return NextResponse.json(
    {
      ok: true,

      canal: vaiMandarEmail ? "e-mail" : "tela",
      enviados: vaiMandarEmail ? 1 : 0,
      aVencer: dados.vaiVirarProvisao.totalPeso,
      salvos: delta.pecasSalvos,
      perdidos: delta.pecasPerdidos,
      primeiroAviso: delta.desde === null,
    },
    { status: 200, headers: semCache }
  );
}

function clienteDeServico() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const servico = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !servico) return null;
  return createClient(url, servico, { auth: { persistSession: false } });
}

export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const chave = process.env.CHAVE_INTEGRACAO;
  if (!cronSecret && !chave) {
    return NextResponse.json({ erro: "não configurado" }, { status: 503, headers: semCache });
  }
  const autorizacao = req.headers.get("authorization") ?? "";
  const cabecalho = req.headers.get("x-chave-integracao") ?? "";
  const ok =
    (cronSecret && iguais(autorizacao, `Bearer ${cronSecret}`)) ||
    (chave && iguais(cabecalho, chave));
  if (!ok) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401, headers: semCache });
  }

  const admin = clienteDeServico();
  if (!admin) {
    return NextResponse.json({ erro: "não configurado" }, { status: 503, headers: semCache });
  }
  return enviarAviso(admin);
}

export async function POST(req: Request) {

  const acesso = await acessoPapeis(["admin"], undefined, "editar");
  if (!acesso.ok) return acesso.resposta;

  let corpo: { forcar?: unknown } = {};
  try {
    corpo = await req.json();
  } catch {

  }

  const admin = clienteDeServico();
  if (!admin) {
    return NextResponse.json({ erro: "não configurado" }, { status: 503, headers: semCache });
  }

  if (corpo.forcar === true) {

    return previa(admin);
  }
  return enviarAviso(admin);
}

async function previa(admin: SupabaseClient) {
  const destino = process.env.EMAIL_ESTOQUE?.trim();
  if (!destino || !emailConfigurado()) {
    return NextResponse.json(
      { ok: false, erro: "falta EMAIL_ESTOQUE ou a configuração de SMTP" },
      { status: 503, headers: semCache }
    );
  }
  const linhas = await consultar<LinhaCrua>(sqlItens(), process.env);
  if (!linhas.ok) {

    return NextResponse.json(
      { ok: false, erro: linhas.diagnostico, oQueFazer: linhas.oQueFazer },
      { status: 503, headers: semCache }
    );
  }
  const itens = normalizar(linhas.linhas);
  const achados = avaliar(itens);
  const fifo = achados.find((a) => a.sinal.id === "fifo_furado");
  const provisao = achados.find((a) => a.sinal.id === "vai_virar_provisao");
  const { data: anterior } = await admin
    .from("estoque_aviso")
    .select("enviado_em, itens")
    .eq("ok", true)
    .order("enviado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  const dados = {
    fifoFurado: {
      totalItens: fifo?.totalItens ?? 0,
      totalPeso: fifo?.totalPeso ?? 0,
      itens: fifo?.itens ?? [],
    },
    vaiVirarProvisao: {
      totalItens: provisao?.totalItens ?? 0,
      totalPeso: provisao?.totalPeso ?? 0,
      itens: provisao?.itens ?? [],
    },
    delta: calcularDelta(
      itens,
      anterior
        ? {
            enviadoEm: String(anterior.enviado_em),
            itens: (anterior.itens as ItemNoRetrato[]) ?? [],
          }
        : null
    ),
    url: URL_DA_PLATAFORMA,
  };
  const assunto = `[PRÉVIA] ${assuntoDoAviso(dados)}`;
  const falha = await enviarEmail(destino, assunto, corpoDoAviso(dados));
  return NextResponse.json(
    falha
      ? { ok: false, erro: `o e-mail não saiu: ${falha}` }
      : { ok: true, previa: true, assunto, mensagem: "prévia enviada, histórico intacto" },
    { status: 200, headers: semCache }
  );
}

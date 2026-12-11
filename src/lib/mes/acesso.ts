if (typeof window !== "undefined") {
  throw new Error("lib/mes/acesso.ts é de servidor: usa a chave de serviço e não pode ir para o navegador.");
}

import { NextResponse } from "next/server";
import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { criarClienteServidor } from "@/lib/supabase/server";
import { clienteDeServico, empresaUnica } from "@/lib/supabase/admin";
import { autorizarCron } from "@/lib/integracoes/autorizarCron";
import { barreiraDoAutenticador } from "@/lib/auth/autenticadorNoServidor";

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

async function acessoDeAquecimento(modo: ModoDeAcesso): Promise<Acesso | null> {
  if (modo !== "ver") return null;
  let cabecalhos: Awaited<ReturnType<typeof headers>>;
  try {
    cabecalhos = await headers();
  } catch {
    return null;
  }
  if (cabecalhos.get("x-aquecimento") !== "1") return null;
  const segredo = process.env.CRON_SECRET;
  const autorizacao = cabecalhos.get("authorization") ?? "";
  if (!segredo || !iguais(autorizacao, `Bearer ${segredo}`)) return null;
  const servico = clienteDeServico();
  if (!servico) return null;
  const empresa = await empresaUnica(servico);
  if (!empresa.id) return null;
  return { ok: true, usuario: servico, servico, empresaId: empresa.id, aquecimento: true };
}

export const SEM_CACHE = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
} as const;

export type Acesso =

  | { ok: true; usuario: SupabaseClient; servico: SupabaseClient; empresaId: string; aquecimento?: boolean }
  | { ok: false; resposta: NextResponse };

export async function acessoAdmin(): Promise<Acesso> {
  return acessoPapeis(["admin"]);
}

export type ModoDeAcesso = "ver" | "editar";

export async function acessoPapeis(
  papeis: string[],
  recurso?: string | string[],
  modo: ModoDeAcesso = "ver"
): Promise<Acesso> {

  const aquecimento = await acessoDeAquecimento(modo);
  if (aquecimento) return aquecimento;

  const usuario = await criarClienteServidor();

  const { data: sessao } = await usuario.auth.getUser();
  if (!sessao?.user) {
    return {
      ok: false,
      resposta: NextResponse.json(
        { erro: "não autenticado" },
        { status: 401, headers: SEM_CACHE }
      ),
    };
  }

  const buscarPerfil = (colunas: string) => usuario.from("perfis").select(colunas).eq("id", sessao.user.id).maybeSingle();

  let { data: perfil, error: erroPerfil } = await buscarPerfil("papel, empresa_id, grupo_id, liberado");
  if (erroPerfil?.code === "42703") ({ data: perfil, error: erroPerfil } = await buscarPerfil("papel, empresa_id, grupo_id"));

  const linha = perfil as { papel?: string | null; empresa_id?: string | null; grupo_id?: string | null; liberado?: boolean } | null;
  const papel = linha?.papel ?? null;
  const grupoId = linha?.grupo_id ?? null;

  if (linha?.liberado === false) {
    return {
      ok: false,
      resposta: NextResponse.json(
        { erro: "conta bloqueada" },
        { status: 403, headers: SEM_CACHE }
      ),
    };
  }

  const semCodigo = await barreiraDoAutenticador(usuario, sessao.user, papel === "admin");
  if (semCodigo) return { ok: false, resposta: semCodigo };

  let liberado: boolean;
  if (papel === "admin") {
    liberado = true;
  } else if (grupoId && recurso) {

    const recursos = Array.isArray(recurso) ? recurso : [recurso];
    const { data: permissao } = await usuario
      .from("grupo_permissao")
      .select("recurso, ver, editar")
      .eq("grupo_id", grupoId)
      .in("recurso", recursos);

    liberado = (permissao ?? []).some((p) =>
      modo === "editar" ? (p as { editar?: boolean }).editar === true : (p as { ver?: boolean }).ver === true
    );
  } else {

    void papeis;
    liberado = false;
  }

  if (!liberado) {
    return {
      ok: false,
      resposta: NextResponse.json(
        { erro: "não autorizado" },
        { status: 403, headers: SEM_CACHE }
      ),
    };
  }

  const empresaId = linha?.empresa_id ?? null;
  if (!empresaId) {
    return {
      ok: false,
      resposta: NextResponse.json(
        {
          ok: false,
          mensagem: "Seu usuário não está ligado a nenhuma empresa.",
          oQueFazer: "Confira a tabela `perfis` no Supabase.",
        },
        { status: 200, headers: SEM_CACHE }
      ),
    };
  }

  const servico = clienteDeServico();
  if (!servico) {
    return {
      ok: false,
      resposta: NextResponse.json(
        {
          ok: false,
          mensagem: "A plataforma está sem a chave de serviço configurada.",
          oQueFazer:
            "Criar `SUPABASE_SERVICE_ROLE_KEY` nas variáveis de ambiente da Vercel e fazer um novo deploy.",
        },
        { status: 200, headers: SEM_CACHE }
      ),
    };
  }

  return { ok: true, usuario, servico, empresaId };
}

export async function acessoDeRotaQueGrava(
  req: Request,
  papeis: string[],
  recurso: string | string[]
): Promise<Acesso> {
  if (req.method !== "GET") return acessoPapeis(papeis, recurso, "editar");

  const temChave = !!req.headers.get("authorization") || !!req.headers.get("x-chave-integracao");
  if (!temChave) {
    return {
      ok: false,
      resposta: NextResponse.json(
        { ok: false, erro: "esta rota grava: use POST", mensagem: "Esta conferência grava no banco e só aceita POST." },
        { status: 405, headers: { ...SEM_CACHE, Allow: "POST" } }
      ),
    };
  }
  const cron = autorizarCron(req);
  if (!cron.ok) return cron;
  const servico = clienteDeServico();
  if (!servico) {
    return { ok: false, resposta: NextResponse.json({ ok: false, mensagem: "A plataforma está sem a chave de serviço configurada." }, { status: 503, headers: SEM_CACHE }) };
  }
  const empresa = await empresaUnica(servico);
  if (!empresa.id) {
    return { ok: false, resposta: NextResponse.json({ ok: false, mensagem: "Não achei a empresa." }, { status: 500, headers: SEM_CACHE }) };
  }
  return { ok: true, usuario: servico, servico, empresaId: empresa.id };
}

export function respostaDeFalha(erro: string, faltaTabela: boolean): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      mensagem: faltaTabela
        ? "A integração com o MES não está ligada nesta demonstração."
        : "A leitura do histórico falhou no meio.",
      oQueFazer: faltaTabela
        ? "Numa instalação real, o coletor do MES grava as paradas das máquinas e esta tela passa a cruzá-las com os chamados."
        : "Os números viriam incompletos, então não mostro nenhum. Tente de novo. Erro do banco: " +
          erro,
    },
    { status: 200, headers: SEM_CACHE }
  );
}

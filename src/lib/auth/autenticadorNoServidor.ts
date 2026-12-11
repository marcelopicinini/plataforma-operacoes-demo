import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  MENSAGEM_CADASTRO_OBRIGATORIO,
  MENSAGEM_CODIGO_PENDENTE,
  decidirAutenticador,
  interruptorLigado,
  nivelConhecido,
  nivelDoToken,
  proximoNivelPelosFatores,
  temFatorVerificado,
  type FatorMinimo,
} from "@/lib/auth/autenticador";

const SEM_CACHE = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

export function exigirAutenticadorParaAdmin(): boolean {
  return interruptorLigado(process.env.EXIGIR_AUTENTICADOR_ADMIN);
}

export async function barreiraDoAutenticador(
  cliente: SupabaseClient,
  usuarioConferido: { factors?: readonly FatorMinimo[] | null },
  ehAdmin: boolean
): Promise<NextResponse | null> {
  const exigir = exigirAutenticadorParaAdmin();
  const fatores = usuarioConferido.factors ?? [];

  if (!temFatorVerificado(fatores) && !(ehAdmin && exigir)) return null;

  const { data } = await cliente.auth.mfa.getAuthenticatorAssuranceLevel();

  const nivelAtual = nivelConhecido(data?.currentLevel) ?? "aal1";
  const decisao = decidirAutenticador({
    nivelAtual,
    proximoNivel: proximoNivelPelosFatores(nivelAtual, fatores),
    ehAdmin,
    exigirParaAdmin: exigir,
  });
  if (decisao === "pedir_codigo") {
    return NextResponse.json(
      { erro: "falta o código do autenticador", codigo: "autenticador_pendente", mensagem: MENSAGEM_CODIGO_PENDENTE },
      { status: 401, headers: SEM_CACHE }
    );
  }
  if (decisao === "cadastrar") {
    return NextResponse.json(
      { erro: "autenticador obrigatório", codigo: "autenticador_obrigatorio", mensagem: MENSAGEM_CADASTRO_OBRIGATORIO },
      { status: 403, headers: SEM_CACHE }
    );
  }
  return null;
}

export async function exigeAal2(cliente: SupabaseClient): Promise<NextResponse | null> {
  const { data, error } = await cliente.auth.getClaims();
  const nivel = error ? null : nivelDoToken(data?.claims);
  if (nivel === "aal2") return null;
  return NextResponse.json(
    {
      erro: nivel ? "exige o código do autenticador" : "não autenticado",
      codigo: "exige_aal2",
      mensagem: nivel
        ? "Esta área exige o autenticador. Cadastre em Segurança da conta e entre de novo com o código."
        : "Sua sessão terminou. Entre de novo.",
    },
    { status: 401, headers: SEM_CACHE }
  );
}

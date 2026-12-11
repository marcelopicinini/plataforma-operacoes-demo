import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { lerConfiabilidade } from "@/lib/manutencao/confiabilidadeNoServidor";

export const maxDuration = 60;

export async function GET() {
  const acesso = await acessoPapeis(["admin"], "manutencao.confiabilidade");
  if (!acesso.ok) return acesso.resposta;
  const corpo = await lerConfiabilidade(acesso.servico, acesso.empresaId);
  return NextResponse.json(corpo, { status: 200, headers: SEM_CACHE });
}

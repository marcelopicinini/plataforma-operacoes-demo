import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { lerSetupMedido, type SetupMedidoLido } from "@/lib/pcp/sugestaoDePosicaoNoServidor";

export const maxDuration = 60;

const hojeLocal = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

const guardado = new Map<string, { em: number; dia: string; corpo: SetupMedidoLido }>();
const VALIDADE_MS = 30 * 60_000;

export async function GET() {
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], "pcp.sequenciar");
  if (!acesso.ok) return acesso.resposta;
  const hoje = hojeLocal();
  const naMemoria = guardado.get(acesso.empresaId);
  if (naMemoria && naMemoria.dia === hoje && Date.now() - naMemoria.em < VALIDADE_MS) {
    return NextResponse.json(naMemoria.corpo, { status: 200, headers: SEM_CACHE });
  }
  const corpo = await lerSetupMedido(acesso.servico, acesso.empresaId, hoje);
  if (corpo.ok) guardado.set(acesso.empresaId, { em: Date.now(), dia: hoje, corpo });
  return NextResponse.json(corpo, { status: 200, headers: SEM_CACHE });
}

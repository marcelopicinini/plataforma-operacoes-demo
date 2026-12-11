import { NextResponse } from "next/server";
import { acessoPapeis, respostaDeFalha, SEM_CACHE } from "@/lib/mes/acesso";
import { comPrazo } from "@/lib/mes/passo";
import type { RespostaSetupReal } from "@/lib/mes/matrizDeSetup";
import { montarSetupReal } from "@/lib/mes/setupRealNoServidor";

export const maxDuration = 60;

const hojeLocal = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

const passo = <T,>(nome: string, tarefa: Promise<T>) => comPrazo("mes/setup-real", nome, tarefa);

const guardado = new Map<string, { em: number; dia: string; corpo: RespostaSetupReal }>();
const VALIDADE_MS = 5 * 60_000;

export async function GET() {
  const acesso = await passo("conferir o acesso", acessoPapeis(["admin"], "eficiencia.setup"));
  if (!acesso.ok) return acesso.resposta;

  const { data: coleta } = await acesso.usuario
    .from("mes_coleta")
    .select("quando, ok, eventos_novos, mensagem")
    .order("quando", { ascending: false })
    .limit(1)
    .maybeSingle();
  const ultimaColeta = coleta
    ? { quando: coleta.quando as string, ok: coleta.ok as boolean, novos: Number(coleta.eventos_novos ?? 0), mensagem: (coleta.mensagem as string | null) ?? null }
    : null;

  const hoje = hojeLocal();
  const naMemoria = guardado.get(acesso.empresaId);
  if (naMemoria && naMemoria.dia === hoje && Date.now() - naMemoria.em < VALIDADE_MS) {
    return NextResponse.json({ ...naMemoria.corpo, ultimaColeta }, { status: 200, headers: SEM_CACHE });
  }

  const montado = await montarSetupReal(acesso.servico, acesso.empresaId, hoje);
  if (!montado.ok) {
    if (montado.mes) return respostaDeFalha(montado.mes.erro, montado.mes.faltaTabela);
    return NextResponse.json(
      { ok: false, mensagem: montado.mensagem, oQueFazer: montado.oQueFazer } satisfies RespostaSetupReal,
      { status: 200, headers: SEM_CACHE }
    );
  }

  const corpo: RespostaSetupReal = { ...montado.corpo, ultimaColeta };
  guardado.set(acesso.empresaId, { em: Date.now(), dia: hoje, corpo });
  return NextResponse.json(corpo, { status: 200, headers: SEM_CACHE });
}

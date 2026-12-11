if (typeof window !== "undefined") {
  throw new Error("lib/pcp/sugestaoDePosicaoNoServidor.ts é de servidor: usa a chave de serviço.");
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { lerRetrato } from "@/lib/cache/retrato";
import { classificarTrocas, matrizDeSetup } from "@/lib/mes/matrizDeSetup";
import type { MapaDeFamilias } from "@/lib/mes/familiaDoDw";
import { montarSetupReal } from "@/lib/mes/setupRealNoServidor";
import { CENTRO_DO_DW } from "@/lib/dw/maquinas";
import { resumoDaMatriz, type SetupMedido } from "./sugestaoDePosicao";

export type SetupMedidoLido =
  | {
      ok: true;
      setupMedido: SetupMedido;

      janela: { de: string; ate: string };

      trocas: Record<string, number>;

      familiasDoCadastro: boolean;
    }
  | { ok: false; mensagem: string };

export async function lerMapaDeFamilias(servico: SupabaseClient, empresaId: string): Promise<MapaDeFamilias | null> {
  const r = await lerRetrato(servico, empresaId, "mes.familias.v1");
  const dado = r?.dado as { ok?: boolean; familias?: MapaDeFamilias } | undefined;
  return dado?.ok && dado.familias ? dado.familias : null;
}

export async function lerSetupMedido(servico: SupabaseClient, empresaId: string, hoje: string): Promise<SetupMedidoLido> {
  const montado = await montarSetupReal(servico, empresaId, hoje);
  if (!montado.ok) return { ok: false, mensagem: montado.mensagem };
  const mapa = await lerMapaDeFamilias(servico, empresaId);
  const { janela, maquinas } = montado.corpo;
  const setupMedido: SetupMedido = {};
  const trocas: Record<string, number> = {};
  for (const [centro, recurso] of Object.entries(CENTRO_DO_DW)) {
    const dados = maquinas[recurso];
    if (!dados) continue;
    const classificadas = classificarTrocas(dados.trocas, mapa, janela.de, janela.ate);
    setupMedido[centro] = resumoDaMatriz(matrizDeSetup(classificadas));
    trocas[centro] = classificadas.length;
  }
  return { ok: true, setupMedido, janela, trocas, familiasDoCadastro: !!mapa };
}

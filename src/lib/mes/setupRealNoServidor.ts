if (typeof window !== "undefined") {
  throw new Error("lib/mes/setupRealNoServidor.ts é de servidor: usa a chave de serviço e não pode ir para o navegador.");
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { lerEventos } from "@/lib/mes/ler";
import { comPrazo } from "@/lib/mes/passo";
import { lerPaginado } from "@/lib/supabase/paginar";
import { CENTRO_DO_DW } from "@/lib/dw/maquinas";
import {
  assumidoPeloRoteiro,
  mapaDaProgramacao,
  sugestaoParaOsParametros,
  trocasDaMaquina,
  type MaquinaDaRota,
  type OpNaProgramacao,
  type RespostaSetupReal,
  type TrocaDaRota,
} from "@/lib/mes/matrizDeSetup";

export const DIAS_DA_JANELA_DO_SETUP = 120;

const MAQUINAS: { recurso: string; centro: string }[] = Object.entries(CENTRO_DO_DW)
  .filter(([, recurso]) => recurso === "LA-01" || recurso === "LB-01")
  .map(([centro, recurso]) => ({ recurso, centro }));

function diasAtras(hoje: string, dias: number): string {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

const passo = <T,>(nome: string, tarefa: Promise<T>) => comPrazo("mes/setup-real", nome, tarefa);

export type SetupRealMontado =
  | { ok: true; corpo: Omit<Extract<RespostaSetupReal, { ok: true }>, "ultimaColeta"> }
  | { ok: false; mensagem: string; oQueFazer?: string; mes?: { erro: string; faltaTabela: boolean } };

export async function montarSetupReal(servico: SupabaseClient, empresaId: string, hoje: string): Promise<SetupRealMontado> {
  const de = diasAtras(hoje, DIAS_DA_JANELA_DO_SETUP);

  type Foto = { referencia: string; centro: string; itens: { op?: unknown; item?: unknown; ferramenta?: unknown }[] | null };
  const fotos = await passo(
    "ler as fotos da programação",
    lerPaginado<Foto>(
      (inicio, fim, contar) =>
        servico
          .from("programacao_snapshot")
          .select("referencia, centro, itens", contar ? { count: "exact" } : undefined)
          .eq("empresa_id", empresaId)
          .in(
            "centro",
            MAQUINAS.map((m) => m.centro)
          )
          .gte("referencia", de)
          .order("referencia")
          .order("centro")
          .range(inicio, fim),
      { porPagina: 50 }
    )
  );
  if (!fotos.ok) return { ok: false, mensagem: "Não consegui ler as fotos da programação.", oQueFazer: "Tente de novo em instantes." };
  const programacaoDesde = fotos.linhas.length > 0 ? fotos.linhas[0].referencia : null;

  const inicio = programacaoDesde && programacaoDesde > de ? programacaoDesde : de;
  const leitura = await passo(
    "ler os eventos do MES",
    lerEventos(servico, empresaId, { inicio: `${inicio}T00:00:00-03:00`, fim: `${hoje}T23:59:59-03:00` })
  );
  if (!leitura.ok) {
    return {
      ok: false,
      mensagem: leitura.faltaTabela ? "As tabelas do MES não existem no banco." : `A leitura dos eventos do MES falhou (${leitura.erro}).`,
      mes: { erro: leitura.erro, faltaTabela: !!leitura.faltaTabela },
    };
  }

  const { data: params } = await servico
    .from("parametros_maquina")
    .select("centro, velocidade, setup_min, parada_min")
    .eq("empresa_id", empresaId)
    .in(
      "centro",
      MAQUINAS.map((m) => m.centro)
    );

  const porCentro = new Map<string, Map<string, OpNaProgramacao>>();
  for (const m of MAQUINAS) {
    porCentro.set(
      m.centro,
      mapaDaProgramacao(fotos.linhas.filter((f) => f.centro === m.centro))
    );
  }

  const maquinas: Record<string, MaquinaDaRota> = {};
  for (const m of MAQUINAS) {
    const propria = porCentro.get(m.centro)!;
    const outras = MAQUINAS.filter((x) => x.centro !== m.centro).map((x) => porCentro.get(x.centro)!);
    const daOp = (op: string): OpNaProgramacao | null => propria.get(op) ?? outras.map((o) => o.get(op)).find(Boolean) ?? null;

    const p = (params ?? []).find((x) => x.centro === m.centro);
    const premissa = p
      ? { setupMin: Number(p.setup_min) || 0, paradaMin: Number(p.parada_min) || 0, velocidade: Number(p.velocidade) || null }
      : null;

    const medidas = trocasDaMaquina(leitura.eventos, m.recurso);
    const trocas: TrocaDaRota[] = medidas.trocas.map((t) => {
      const a = daOp(t.opAntes);
      const b = daOp(t.opDepois);
      const ferramentaAntes = a?.ferramenta || null;
      const ferramentaDepois = b?.ferramenta || null;
      return {
        ...t,
        ferramentaAntes,
        ferramentaDepois,
        itemCompletoAntes: a?.item || null,
        itemCompletoDepois: b?.item || null,
        assumido: premissa ? assumidoPeloRoteiro(ferramentaAntes, ferramentaDepois, premissa) : null,
      };
    });
    maquinas[m.recurso] = { trocas, foraDaConta: medidas.foraDaConta, premissa, sugestao: sugestaoParaOsParametros(trocas) };
  }

  return { ok: true, corpo: { ok: true, janela: { de: inicio, ate: hoje }, programacaoDesde, maquinas } };
}

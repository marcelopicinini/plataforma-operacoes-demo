import { baseDoPlano } from "@/lib/pcp/plano";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ConfigMaquina } from "@/lib/pcp/useParametros";
import { configDasLinhas, cortesDasLinhas, extrasDasLinhas, paradasDasLinhas } from "@/lib/pcp/configDoBanco";
import type { MaquinaProgramacao, ItemProgramacao } from "@/lib/pcp/parse";
import type { RoteiroOp } from "@/lib/pcp/roteiro";
import { montarCenario } from "@/lib/pcp/cenario";
import type { CorteDoDia } from "@/lib/pcp/estimativa";
import { chaveOp } from "@/lib/dw/producao";

export type CenarioNoServidor =
  | {
      ok: true;
      maquinas: MaquinaProgramacao[];

      cortes: Map<string, Map<string, CorteDoDia>>;

      leu: { calendario: boolean; paradas: number; cortes: number };

      importadoEm: string | null;

      roteiroPorOp: Map<string, RoteiroOp>;

      semParametro: string[];
      configDe: (centro: string, descricao: string) => ConfigMaquina | null;

      base: Date;
      agora: Date;
    }
  | { ok: false; mensagem: string; oQueFazer: string };

function diaLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function previsoesDoCenario(roteiroPorOp: ReadonlyMap<string, RoteiroOp>): Record<string, string> {
  const previsoes: Record<string, string> = {};
  for (const [chave, rot] of roteiroPorOp) {
    if (rot.fimComRevisao) previsoes[chave] = diaLocal(rot.fimComRevisao);
  }
  return previsoes;
}

export function previsoesComHoraDoCenario(roteiroPorOp: ReadonlyMap<string, RoteiroOp>): Record<string, string> {
  const p = (n: number) => String(n).padStart(2, "0");
  const previsoes: Record<string, string> = {};
  for (const [chave, rot] of roteiroPorOp) {
    const d = rot.fimComRevisao;
    if (d) previsoes[chave] = `${diaLocal(d)}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  return previsoes;
}

export async function montarCenarioNoServidor(
  servico: SupabaseClient,
  empresaId: string,

  agora: Date = (() => {
    const d = new Date();
    return new Date(d.getTime() + (d.getTimezoneOffset() - 180) * 60_000);
  })()
): Promise<CenarioNoServidor> {
  const prog = await servico
    .from("programacao_pcp")
    .select("centro, descricao, itens, importado_em")
    .eq("empresa_id", empresaId);

  if (prog.error) {
    return {
      ok: false,
      mensagem: `Não consegui ler a programação importada: ${prog.error.message}`,
      oQueFazer:
        "🔴 A programação NÃO foi perdida: foi a leitura dela que falhou, e " +
        "reimportar o TXT apagaria a atual junto com a sequência publicada. " +
        "Recarregue; se persistir, é a leitura de `programacao_pcp` no Supabase.",
    };
  }

  const maquinas: MaquinaProgramacao[] = (prog.data ?? []).map((r) => ({
    centro: String(r.centro),
    descricao: String(r.descricao),
    itens: (r.itens as ItemProgramacao[]) ?? [],
  }));
  const importadoEm =
    (prog.data ?? []).reduce((mx, r) => {
      const v = String(r.importado_em ?? "");
      return v > mx ? v : mx;
    }, "") || null;

  const par = await servico
    .from("parametros_maquina")
    .select(
      "centro, velocidade, setup_min, parada_min, hora_inicio, jornada_horas, inicio_de_dia_min, fim_de_dia_min, intercala_intervalo, intervalo_min"
    )
    .eq("empresa_id", empresaId);

  if (par.error) {
    return {
      ok: false,
      mensagem: `Não consegui ler os parâmetros das máquinas: ${par.error.message}`,
      oQueFazer:
        "Sem eles não calculo o roteiro da OP. Preferir isto a calcular com " +
        "valores padrão é proposital.",
    };
  }

  const dias = await servico
    .from("parametros_maquina")
    .select("centro, sabado_inicio, sabado_fim, domingo_inicio, domingo_fim")
    .eq("empresa_id", empresaId);

  const extras = extrasDasLinhas((dias.error ? [] : dias.data ?? []) as Record<string, unknown>[]);
  const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
  const par2 = await servico.from("pcp_parada_fabrica").select("dia, centro").eq("empresa_id", empresaId).gte("dia", hoje).limit(5000);
  if (par2.error && par2.error.code !== "PGRST205" && par2.error.code !== "42P01") {
    return {
      ok: false,
      mensagem: `Não consegui ler a parada de fábrica: ${par2.error.message}`,
      oQueFazer: "Sem saber que dia a fábrica para, a data sairia otimista. Recarregue; se persistir, é a leitura de `pcp_parada_fabrica`.",
    };
  }
  const linhasDeParada = (par2.error ? [] : par2.data ?? []) as Record<string, unknown>[];
  const paradasPorCentro = paradasDasLinhas(linhasDeParada);
  const paradasLidas = linhasDeParada.length;
  const marcas = await servico.from("pcp_corte_do_dia").select("centro, op, seq, pecas_para_amanha, dia_calculado, criado_em, atualizado_em").eq("empresa_id", empresaId).limit(5000);

  const cortes = cortesDasLinhas((marcas.error ? [] : marcas.data ?? []) as Record<string, unknown>[]);

  const configDe = configDasLinhas((par.data ?? []) as Record<string, unknown>[], extras, paradasPorCentro);

  const importacaoNoRelogio = importadoEm
    ? (() => {
        const d = new Date(importadoEm);
        return new Date(d.getTime() + (d.getTimezoneOffset() - 180) * 60_000).toISOString();
      })()
    : null;
  const base = baseDoPlano(agora, importacaoNoRelogio);

  const roteiroPorOp = new Map<string, RoteiroOp>();
  const semParametro: string[] = [];
  if (maquinas.length > 0) {
    const r = montarCenario({ maquinas, configDe, base, ...(cortes.size ? { cortes } : {}) });
    for (const c of r.semParametro) {
      semParametro.push(maquinas.find((m) => m.centro === c)?.descricao ?? c);
    }
    for (const rot of r.roteiros) roteiroPorOp.set(chaveOp(rot.op), rot);
  }

  return {
    ok: true,
    maquinas,
    cortes,
    leu: { calendario: !dias.error, paradas: paradasLidas, cortes: [...cortes.values()].reduce((n, m) => n + m.size, 0) },
    importadoEm,
    roteiroPorOp,
    semParametro,
    configDe,
    base,
    agora,
  };
}

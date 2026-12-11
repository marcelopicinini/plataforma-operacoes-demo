if (typeof window !== "undefined") {
  throw new Error("lib/manutencao/confiabilidadeNoServidor.ts é de servidor: usa a chave de serviço e não pode ir para o navegador.");
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { lerEventos } from "@/lib/mes/ler";
import { DESLOCAMENTO_DO_MES_MS } from "@/lib/mes/horaDoMes";
import { hojeNaFabricaISO, HORAS_ATRAS_DO_UTC } from "@/lib/dw/hoje";
import {
  comecoDosChamados,
  chamadoDoBanco,
  diasDoMes,
  paradasDeManutencao,
  type ChamadoNoBanco,
  type MesDaConfiabilidade,
  type EquipamentoDoCadastro,
  type RespostaDaConfiabilidade,
} from "./confiabilidade";

const VALIDADE_MS = 30 * 60_000;
const guardado = new Map<string, { quando: number; mes: Omit<MesDaConfiabilidade, "ultimaColeta"> }>();

const MAXIMO_DE_DIAS = 400;

const COLUNAS_BASE = "id, aberto_em, local, tipo, estado, urgencia, descricao, iniciado_em, realizado_em, fechado_em";
const COLUNAS_NOVAS = "tecnico_em, horas_trabalhadas";

export async function lerConfiabilidade(servico: SupabaseClient, empresaId: string): Promise<RespostaDaConfiabilidade> {

  const lerChamados = async (colunas: string) => {
    const todas: ChamadoNoBanco[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await servico
        .from("manutencao_chamados")
        .select(colunas)
        .eq("empresa_id", empresaId)
        .order("id", { ascending: true })
        .range(de, de + 999);
      if (error) return { linhas: null, erro: error };
      todas.push(...((data ?? []) as unknown as ChamadoNoBanco[]));
      if (!data || data.length < 1000) break;
    }
    return { linhas: todas, erro: null };
  };
  let chamados = await lerChamados(`${COLUNAS_BASE}, ${COLUNAS_NOVAS}`);

  if (chamados.erro?.code === "42703") chamados = await lerChamados(COLUNAS_BASE);
  if (!chamados.linhas) {
    return { ok: false, mensagem: "Não consegui ler os chamados da manutenção.", oQueFazer: `Tente de novo. Erro do banco: ${chamados.erro?.message ?? "?"}` };
  }

  const lerCadastro = (colunas: string) => servico.from("manutencao_equipamento").select(colunas).eq("empresa_id", empresaId);
  let criticidadeNoCadastro = true;
  let eq = await lerCadastro("nome, ativo, criticidade");
  if (eq.error?.code === "42703") {
    criticidadeNoCadastro = false;
    eq = await lerCadastro("nome, ativo");
  }
  const equipamentos: EquipamentoDoCadastro[] = ((eq.data ?? []) as unknown as { nome: string; ativo: boolean; criticidade?: string | null }[]).map(
    (e) => ({ nome: e.nome, ativo: e.ativo, criticidade: e.criticidade ?? null })
  );

  let mes: MesDaConfiabilidade | null = null;
  let mesErro: string | null = null;
  const comeco = comecoDosChamados(chamados.linhas.map(chamadoDoBanco));
  if (comeco) {
    const hoje = hojeNaFabricaISO();
    const limite = hojeNaFabricaISO(new Date(Date.now() - MAXIMO_DE_DIAS * 86_400_000));
    const primeiroDia = hojeNaFabricaISO(comeco) < limite ? limite : hojeNaFabricaISO(comeco);
    const chave = `${empresaId}|${primeiroDia}`;
    const emMemoria = guardado.get(chave);
    let lido = emMemoria && Date.now() - emMemoria.quando < VALIDADE_MS ? emMemoria.mes : null;

    if (!lido) {

      const leitura = await lerEventos(servico, empresaId, { inicio: `${primeiroDia}T00:00:00`, fim: `${hoje}T23:59:59` });
      if (!leitura.ok) {
        mesErro = leitura.faltaTabela ? "A integração com o MES não está ligada nesta demonstração." : `A leitura do MES falhou: ${leitura.erro}`;
      } else {
        const eventos = leitura.eventos.map((e) => ({
          recurso: e.recurso,
          inicio: String(e.inicio),
          duracao_min: e.duracao_min,
          estado: e.estado,
          parada_nome: e.parada_nome,
          parada_tipo: e.parada_tipo,
        }));
        let ultimo = 0;
        for (const e of eventos) {
          const fim = Date.parse(e.inicio) + Math.max(0, Number(e.duracao_min ?? 0) || 0) * 60_000;
          if (Number.isFinite(fim) && fim > ultimo) ultimo = fim;
        }
        const [a, m, d] = primeiroDia.split("-").map(Number);
        lido = {
          de: new Date(Date.UTC(a, m - 1, d, HORAS_ATRAS_DO_UTC)).toISOString(),

          ate: new Date((ultimo || Date.UTC(a, m - 1, d)) + DESLOCAMENTO_DO_MES_MS).toISOString(),
          dias: diasDoMes(eventos),
          paradas: paradasDeManutencao(eventos),
          eventos: eventos.length,
          truncado: leitura.truncado,
          lidoEm: new Date().toISOString(),
        };
        guardado.set(chave, { quando: Date.now(), mes: lido });
      }
    }

    if (lido) {
      const { data: coleta } = await servico
        .from("mes_coleta")
        .select("quando")
        .eq("empresa_id", empresaId)
        .order("quando", { ascending: false })
        .limit(1)
        .maybeSingle();
      mes = { ...lido, ultimaColeta: (coleta as { quando?: string } | null)?.quando ?? null };
    }
  }

  return { ok: true, chamados: chamados.linhas, equipamentos, criticidadeNoCadastro, mes, mesErro };
}

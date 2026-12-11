"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import type { ItemParada } from "./parada";

export interface Parada {
  id: string;
  nome: string;
  ano: number;
  inicio: string | null;
  fim: string | null;
  situacao: string;
}

interface LinhaItem {
  id: string;
  equipamento: string;
  atividade: string;
  tipo: string;
  grupo_custo: string | null;
  fornecedor: string | null;
  executor: string;
  valor_previsto: string | number;
  valor_material: string | number | null;
  valor_mao_obra: string | number | null;
  valor_realizado: string | number | null;
  status_orcamento: string;
  status_execucao: string;
  prioridade: string;
  inicio_previsto: string | null;
  fim_previsto: string | null;
  recorrente: boolean;
  observacoes: string | null;
}

const num = (v: string | number | null): number | null =>
  v === null || v === "" ? null : Number(v);

function daLinha(r: LinhaItem): ItemParada {
  return {
    id: r.id,
    equipamento: r.equipamento,
    atividade: r.atividade,
    tipo: r.tipo as ItemParada["tipo"],
    grupoCusto: r.grupo_custo ?? "",
    fornecedor: r.fornecedor ?? "",
    executor: r.executor as ItemParada["executor"],
    valorPrevisto: num(r.valor_previsto) ?? 0,
    valorMaterial: num(r.valor_material),
    valorMaoObra: num(r.valor_mao_obra),
    valorRealizado: num(r.valor_realizado),
    statusOrcamento: r.status_orcamento,
    statusExecucao: r.status_execucao,
    prioridade: r.prioridade,
    inicioPrevisto: r.inicio_previsto,
    fimPrevisto: r.fim_previsto,
    recorrente: r.recorrente,
    observacoes: r.observacoes ?? "",
  };
}

export function useParada(ano?: number) {
  const [parada, setParada] = useState<Parada | null>(null);
  const [itens, setItens] = useState<ItemParada[]>([]);
  const [anos, setAnos] = useState<number[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();

    const { data: paradas, error: e1 } = await supabase
      .from("manutencao_parada")
      .select("id, nome, ano, inicio, fim, situacao")
      .order("ano", { ascending: false });

    if (e1) {
      setErro(mensagemErroBanco(e1, "Falha ao carregar a parada"));
      setCarregado(true);
      return;
    }
    const lista = (paradas ?? []) as unknown as Parada[];
    setAnos(lista.map((p) => p.ano));

    const alvo = ano ? lista.find((p) => p.ano === ano) : lista[0];
    setParada(alvo ?? null);

    if (!alvo) {
      setItens([]);
      setErro(null);
      setCarregado(true);
      return;
    }

    const { data, error: e2 } = await supabase
      .from("manutencao_parada_item")
      .select(
        "id, equipamento, atividade, tipo, grupo_custo, fornecedor, executor, valor_previsto, valor_material, valor_mao_obra, valor_realizado, status_orcamento, status_execucao, prioridade, inicio_previsto, fim_previsto, recorrente, observacoes"
      )
      .eq("parada_id", alvo.id)
      .order("equipamento", { ascending: true });

    if (e2) {
      setErro(mensagemErroBanco(e2, "Falha ao carregar os itens da parada"));
      setCarregado(true);
      return;
    }
    setItens((data ?? []).map((r) => daLinha(r as unknown as LinhaItem)));
    setErro(null);
    setCarregado(true);
  }, [ano]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const salvar = useCallback(
    async (i: ItemParada): Promise<string | null> => {
      if (!i.id) return "Item sem identificador.";

      setItens((atual) => atual.map((x) => (x.id === i.id ? i : x)));

      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("manutencao_parada_item")
        .update({
          equipamento: i.equipamento.trim(),
          atividade: i.atividade.trim(),
          tipo: i.tipo,
          grupo_custo: i.grupoCusto.trim() || null,
          fornecedor: i.fornecedor.trim() || null,
          executor: i.executor,
          valor_previsto: i.valorPrevisto,
          valor_material: i.valorMaterial,
          valor_mao_obra: i.valorMaoObra,
          valor_realizado: i.valorRealizado,
          status_orcamento: i.statusOrcamento,
          status_execucao: i.statusExecucao,
          prioridade: i.prioridade,
          inicio_previsto: i.inicioPrevisto,
          fim_previsto: i.fimPrevisto,
          recorrente: i.recorrente,
          observacoes: i.observacoes.trim() || null,
          atualizado_em: new Date().toISOString(),
        })
        .eq("id", i.id);

      if (error) {

        await recarregar();
        return mensagemErroBanco(error, "Não foi possível salvar");
      }
      return null;
    },
    [recarregar]
  );

  const acrescentar = useCallback(async (): Promise<{ erro: string | null; id: string | null }> => {
    if (!parada) return { erro: "Nenhuma parada selecionada.", id: null };
    const supabase = criarClienteNavegador();
    const { data, error } = await supabase
      .from("manutencao_parada_item")
      .insert({
        parada_id: parada.id,
        equipamento: "",
        atividade: "",
        tipo: "Manutencao",
        executor: "Interno",
        valor_previsto: 0,
      })
      .select("id")
      .single();
    if (error) return { erro: mensagemErroBanco(error, "Não foi possível acrescentar"), id: null };
    await recarregar();
    return { erro: null, id: (data?.id as string) ?? null };
  }, [parada, recarregar]);

  const criarAno = useCallback(
    async (novoAno: number): Promise<string | null> => {
      const supabase = criarClienteNavegador();

      const { data: existente } = await supabase
        .from("manutencao_parada")
        .select("id")
        .eq("ano", novoAno)
        .maybeSingle();
      if (existente) return `A parada de ${novoAno} já existe.`;

      const { data: criada, error: e1 } = await supabase
        .from("manutencao_parada")
        .insert({ nome: `Parada de final de ano ${novoAno}`, ano: novoAno, situacao: "rascunho" })
        .select("id")
        .single();

      if (e1 || !criada) {
        return mensagemErroBanco(e1, "Não foi possível criar o ano");
      }

      const recorrentes = itens.filter((i) => i.recorrente);
      if (recorrentes.length > 0) {
        const { error: e2 } = await supabase.from("manutencao_parada_item").insert(
          recorrentes.map((i) => ({
            parada_id: criada.id,
            equipamento: i.equipamento,
            atividade: i.atividade,
            tipo: i.tipo,
            grupo_custo: i.grupoCusto || null,
            executor: i.executor,
            prioridade: i.prioridade,
            recorrente: true,
            valor_previsto: 0,
          }))
        );
        if (e2) {
          return mensagemErroBanco(
            e2,
            `Ano ${novoAno} criado, mas não consegui trazer as demandas recorrentes`
          );
        }
      }

      await recarregar();
      return null;
    },
    [itens, recarregar]
  );

  const remover = useCallback(
    async (id: string): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const { error } = await supabase.from("manutencao_parada_item").delete().eq("id", id);
      if (error) return mensagemErroBanco(error, "Não foi possível remover");
      await recarregar();
      return null;
    },
    [recarregar]
  );

  return { parada, itens, anos, carregado, erro, salvar, acrescentar, criarAno, remover, recarregar };
}

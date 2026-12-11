"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import type { TarefaPlano } from "./plano";

interface LinhaBanco {
  id: string;
  setor: string | null;
  maquina: string;
  componente: string;
  servico: string | null;
  meses: number[] | null;
  horas_intervalo: number | null;
  ativo: boolean | null;
}

function daLinha(r: LinhaBanco): TarefaPlano {
  return {
    id: r.id,
    setor: r.setor ?? "",
    maquina: r.maquina,
    componente: r.componente,
    servico: r.servico ?? "",
    meses: (r.meses ?? []).slice().sort((a, b) => a - b),
    horasIntervalo: r.horas_intervalo,
    ativo: r.ativo ?? true,
  };
}

export function usePlano() {
  const [tarefas, setTarefas] = useState<TarefaPlano[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();

    const { data, error } = await supabase
      .from("manutencao_plano")
      .select("id, setor, maquina, componente, servico, meses, horas_intervalo, ativo")
      .order("maquina", { ascending: true })
      .order("componente", { ascending: true });

    if (error) {
      setErro(mensagemErroBanco(error, "Falha ao carregar o plano de preventivas"));
      setCarregado(true);
      return;
    }
    setTarefas((data ?? []).map((r) => daLinha(r as unknown as LinhaBanco)));
    setErro(null);
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const salvar = useCallback(
    async (t: TarefaPlano): Promise<string | null> => {
      if (!t.id) return "Tarefa sem identificador.";
      setTarefas((atual) => atual.map((x) => (x.id === t.id ? t : x)));

      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("manutencao_plano")
        .update({
          setor: t.setor.trim() || null,
          maquina: t.maquina.trim(),
          componente: t.componente.trim(),
          servico: t.servico.trim() || null,
          meses: [...new Set(t.meses)].sort((a, b) => a - b),
          horas_intervalo: t.horasIntervalo,
          ativo: t.ativo,
          atualizado_em: new Date().toISOString(),
        })
        .eq("id", t.id);

      if (error) {

        await recarregar();
        return mensagemErroBanco(error, "Não foi possível salvar");
      }
      return null;
    },
    [recarregar]
  );

  const criar = useCallback(
    async (t: Omit<TarefaPlano, "id" | "ativo">): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const { data, error } = await supabase
        .from("manutencao_plano")
        .insert({
          setor: t.setor.trim() || null,
          maquina: t.maquina.trim(),
          componente: t.componente.trim(),
          servico: t.servico.trim() || null,
          meses: [...new Set(t.meses)].sort((a, b) => a - b),
          horas_intervalo: t.horasIntervalo,
          ativo: false,
        })
        .select("id, setor, maquina, componente, servico, meses, horas_intervalo, ativo")
        .single();

      if (error || !data) {
        return mensagemErroBanco(error, "Não foi possível criar a preventiva");
      }

      setTarefas((atual) =>
        [...atual, daLinha(data as unknown as LinhaBanco)].sort(
          (a, b) => a.maquina.localeCompare(b.maquina) || a.componente.localeCompare(b.componente)
        )
      );
      return null;
    },
    []
  );

  return { tarefas, carregado, erro, salvar, criar, recarregar };
}

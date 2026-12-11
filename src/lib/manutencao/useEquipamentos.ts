"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";

export interface Equipamento {
  id: string;
  nome: string;
  ativo: boolean;
}

const CADASTRO_INDISPONIVEL = ["42P01", "PGRST205", "42501"];

export function useEquipamentos() {
  const [equipamentos, setEquipamentos] = useState<Equipamento[]>([]);
  const [carregado, setCarregado] = useState(false);

  const [tabelaExiste, setTabelaExiste] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();
    const { data, error } = await supabase
      .from("manutencao_equipamento")
      .select("id, nome, ativo")
      .order("nome", { ascending: true });

    if (error) {
      if (CADASTRO_INDISPONIVEL.includes(error.code ?? "")) {
        setTabelaExiste(false);
        setEquipamentos([]);
        setErro(null);
      } else {
        setErro(mensagemErroBanco(error, "Falha ao carregar os equipamentos"));
      }
      setCarregado(true);
      return;
    }
    setTabelaExiste(true);
    setEquipamentos((data ?? []) as Equipamento[]);
    setErro(null);
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const acrescentar = useCallback(
    async (nome: string): Promise<string | null> => {
      const limpo = nome.trim();
      if (!limpo) return "Escreva o nome.";
      if (equipamentos.some((e) => e.nome.toLowerCase() === limpo.toLowerCase())) {
        return `${limpo} já está no cadastro.`;
      }
      const supabase = criarClienteNavegador();
      const { error } = await supabase.from("manutencao_equipamento").insert({ nome: limpo });
      if (error) return mensagemErroBanco(error, "Não consegui cadastrar");
      await recarregar();
      return null;
    },
    [equipamentos, recarregar]
  );

  const alternarAtivo = useCallback(
    async (e: Equipamento): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("manutencao_equipamento")
        .update({ ativo: !e.ativo, atualizado_em: new Date().toISOString() })
        .eq("id", e.id);
      if (error) return mensagemErroBanco(error, "Não consegui alterar");
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const renomear = useCallback(
    async (e: Equipamento, nome: string): Promise<string | null> => {
      const limpo = nome.trim();
      if (!limpo || limpo === e.nome) return null;
      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("manutencao_equipamento")
        .update({ nome: limpo, atualizado_em: new Date().toISOString() })
        .eq("id", e.id);
      if (error) return mensagemErroBanco(error, "Não consegui renomear");
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const ativos = useMemo(
    () => equipamentos.filter((e) => e.ativo).map((e) => e.nome),
    [equipamentos]
  );

  return useMemo(
    () => ({
      equipamentos,
      ativos,
      carregado,
      tabelaExiste,
      erro,
      acrescentar,
      alternarAtivo,
      renomear,
      recarregar,
    }),
    [equipamentos, ativos, carregado, tabelaExiste, erro, acrescentar, alternarAtivo, renomear, recarregar]
  );
}

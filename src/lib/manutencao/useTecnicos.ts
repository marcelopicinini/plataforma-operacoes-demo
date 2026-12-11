"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita, mensagemErroBanco } from "@/lib/supabase/erros";

export interface Tecnico {
  id: string;
  nome: string;
  ativo: boolean;

  usuarioId: string | null;
}

const COLUNA_AUSENTE = ["42703", "PGRST204"];

const CADASTRO_INDISPONIVEL = ["42P01", "PGRST205", "42501"];

export function useTecnicos() {
  const [tecnicos, setTecnicos] = useState<Tecnico[]>([]);
  const [carregado, setCarregado] = useState(false);

  const [tabelaExiste, setTabelaExiste] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [temVinculo, setTemVinculo] = useState(true);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();
    const buscar = (colunas: string) =>
      supabase.from("manutencao_tecnico").select(colunas).order("nome", { ascending: true });

    let { data, error } = await buscar("id, nome, ativo, usuario_id");
    let comVinculo = true;
    if (error && COLUNA_AUSENTE.includes(error.code ?? "")) {
      comVinculo = false;
      ({ data, error } = await buscar("id, nome, ativo"));
    }

    if (error) {
      if (CADASTRO_INDISPONIVEL.includes(error.code ?? "")) {
        setTabelaExiste(false);
        setTecnicos([]);
        setErro(null);
      } else {
        setErro(mensagemErroBanco(error, "Falha ao carregar os técnicos"));
      }
      setCarregado(true);
      return;
    }
    setTabelaExiste(true);
    setTemVinculo(comVinculo);
    type Linha = { id: string; nome: string; ativo: boolean; usuario_id?: string | null };
    setTecnicos(
      ((data ?? []) as unknown as Linha[]).map((t) => ({
        id: t.id,
        nome: t.nome,
        ativo: t.ativo,
        usuarioId: t.usuario_id ?? null,
      }))
    );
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

      if (tecnicos.some((t) => t.nome.toLowerCase() === limpo.toLowerCase())) {
        return `${limpo} já está no cadastro.`;
      }
      const supabase = criarClienteNavegador();
      const { error } = await supabase.from("manutencao_tecnico").insert({ nome: limpo });
      if (error) return mensagemErroBanco(error, "Não consegui cadastrar");
      await recarregar();
      return null;
    },
    [tecnicos, recarregar]
  );

  const alternarAtivo = useCallback(
    async (t: Tecnico): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("manutencao_tecnico")
        .update({ ativo: !t.ativo, atualizado_em: new Date().toISOString() })
        .eq("id", t.id);
      if (error) return mensagemErroBanco(error, "Não consegui alterar");
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const renomear = useCallback(
    async (t: Tecnico, nome: string): Promise<string | null> => {
      const limpo = nome.trim();
      if (!limpo || limpo === t.nome) return null;
      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("manutencao_tecnico")
        .update({ nome: limpo, atualizado_em: new Date().toISOString() })
        .eq("id", t.id);
      if (error) return mensagemErroBanco(error, "Não consegui renomear");
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const vincular = useCallback(
    async (t: Tecnico, usuarioId: string | null): Promise<string | null> => {
      const outro = usuarioId ? tecnicos.find((o) => o.id !== t.id && o.usuarioId === usuarioId) : undefined;
      if (outro) return `Esta conta já está ligada a ${outro.nome}. Solte lá antes.`;
      const supabase = criarClienteNavegador();

      const r = await supabase
        .from("manutencao_tecnico")
        .update({ usuario_id: usuarioId, atualizado_em: new Date().toISOString() })
        .eq("id", t.id)
        .select("id");
      const problema = conferirEscrita(r, "ligar a conta");
      if (problema) return problema;
      await recarregar();
      return null;
    },
    [tecnicos, recarregar]
  );

  const ativos = useMemo(() => tecnicos.filter((t) => t.ativo).map((t) => t.nome), [tecnicos]);

  return useMemo(
    () => ({
      tecnicos, ativos, carregado, tabelaExiste, temVinculo, erro,
      acrescentar, alternarAtivo, renomear, vincular, recarregar,
    }),
    [tecnicos, ativos, carregado, tabelaExiste, temVinculo, erro, acrescentar, alternarAtivo, renomear, vincular, recarregar]
  );
}

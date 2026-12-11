"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import type { Ficha } from "./tipos";
import { hojeLocal } from "./fila";
import type { LinhaDaFila, RepeticaoDaFila } from "./filaComRepeticoes";

const INDISPONIVEL = ["42P01", "PGRST205", "PGRST204", "42501", "42703"];

const EM_ABERTO = ["aguardando", "desenvolvendo"] as const;

const COLUNAS_DA_MAE =
  "id, ficha, versao, seq, cliente, cliente_codigo, cliente_grupo, marca, representante, " +
  "solicitante, canal_venda, motivo, produto, geometria, familia_base, variante_base, variante_comercial, dp, " +
  "item, urgente, entrada_em, entrega_prevista, entrega_manual, estado, eng_responsavel, origem";

const FALTA_A_COLUNA =
  "Falta rodar a migração desta tela (supabase/158-repeticao-na-programacao.sql, e a 171 para a variante de base).";

export interface EscritaDaRepeticao {

  prioridade?: number | null;
  programada_para?: string | null;
  programada_hora?: string | null;
  eng_responsavel?: string | null;
  familia_base?: string | null;

  variante_base?: string | null;
  eng_inicio?: string | null;

  eng_fim?: string | null;
  estado?: RepeticaoDaFila["estado"];
  entregue_em?: string | null;

  entrega_no_dia?: boolean;
  entrega_hora?: string | null;

  entrega_a_partir_de?: string | null;
}

export function useRepeticoes(ligado = true) {
  const [repeticoes, setRepeticoes] = useState<RepeticaoDaFila[]>([]);

  const [maes, setMaes] = useState<Ficha[]>([]);

  const [prontas, setProntas] = useState<RepeticaoDaFila[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    if (!ligado) {
      setRepeticoes([]);
      setMaes([]);
      setCarregado(true);
      return;
    }
    const sb = criarClienteNavegador();
    const { data, error } = await sb
      .from("projetos_repeticao")
      .select("*")
      .in("estado", EM_ABERTO as unknown as string[])
      .order("entrada_em");

    if (error) {
      setRepeticoes([]);
      setMaes([]);
      setCarregado(true);

      setErro(
        INDISPONIVEL.includes(error.code ?? "")
          ? null
          : mensagemErroBanco(error, "Não consegui ler as repetições")
      );
      return;
    }

    const lista = (data ?? []) as RepeticaoDaFila[];
    setRepeticoes(lista);
    setErro(null);

    const pr = await sb
      .from("projetos_repeticao")
      .select("*")
      .eq("estado", "aguardando_envio")
      .order("entrada_em");
    setProntas(pr.error ? [] : ((pr.data ?? []) as RepeticaoDaFila[]));

    if (lista.length === 0 && (pr.data ?? []).length === 0) {
      setMaes([]);
      setCarregado(true);
      return;
    }

    const numeros = [...new Set([...lista, ...(pr.data ?? []) as RepeticaoDaFila[]].map((r) => r.ficha))];
    const { data: fichas, error: erroMaes } = await sb
      .from("projetos_ficha")
      .select(COLUNAS_DA_MAE)
      .in("ficha", numeros);
    if (erroMaes) {
      setMaes([]);
      setErro(mensagemErroBanco(erroMaes, "Não consegui ler as fichas das repetições"));
    } else {
      setMaes((fichas ?? []) as unknown as Ficha[]);
    }
    setCarregado(true);
  }, [ligado]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const gravar = useCallback(
    async (id: string, campos: EscritaDaRepeticao): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const { data, error } = await sb
        .from("projetos_repeticao")
        .update({ ...campos, atualizado_em: new Date().toISOString() })
        .eq("id", id)
        .select("id");
      if (error) {
        if (error.code === "PGRST204" || error.code === "42703") return FALTA_A_COLUNA;
        return mensagemErroBanco(error, "Não consegui gravar a repetição");
      }
      if (!data || data.length === 0) {
        return "A repetição não foi alterada: seu grupo não tem permissão de editar aqui (falta rodar a migração 159).";
      }
      return null;
    },
    []
  );

  const mudarEstado = useCallback(
    async (r: { idReal: string }, novo: RepeticaoDaFila["estado"]): Promise<string | null> => {
      const campos: EscritaDaRepeticao = { estado: novo };
      if (novo === "desenvolvendo") campos.eng_inicio = new Date().toISOString();
      if (novo === "aguardando_envio") campos.eng_fim = new Date().toISOString();
      if (novo === "entregue") campos.entregue_em = hojeLocal();
      let erro = await gravar(r.idReal, campos);
      if (erro === FALTA_A_COLUNA && campos.eng_fim) {
        delete campos.eng_fim;
        erro = await gravar(r.idReal, campos);
      }
      if (erro) return erro;
      await recarregar();
      return null;
    },
    [gravar, recarregar]
  );

  const assumir = useCallback(
    async (r: { idReal: string }, responsavel: string | null): Promise<string | null> => {
      const erro = await gravar(r.idReal, { eng_responsavel: responsavel?.trim() || null });
      if (erro) return erro;
      await recarregar();
      return null;
    },
    [gravar, recarregar]
  );

  const definirVarianteDeBase = useCallback(
    async (r: { idReal: string }, cor: string | null): Promise<string | null> => {
      const limpa = cor?.trim() || null;
      const erro = await gravar(r.idReal, { variante_base: limpa });

      if (erro === FALTA_A_COLUNA) {
        const deNovo = await gravar(r.idReal, { familia_base: limpa });
        if (deNovo) return deNovo;
      } else if (erro) {
        return erro;
      }
      await recarregar();
      return null;
    },
    [gravar, recarregar]
  );

  const marcarEntregaNoDia = useCallback(
    async (r: { idReal: string }, hora: string | null): Promise<string | null> => {
      const erro = await gravar(r.idReal, { entrega_no_dia: hora !== null, entrega_hora: hora });
      if (erro === FALTA_A_COLUNA) {
        return "Falta rodar a migração 219 (supabase/219-repeticao-entrega-no-dia-e-acompanhamento.sql).";
      }
      if (erro) return erro;
      await recarregar();
      return null;
    },
    [gravar, recarregar]
  );

  const marcarEntregaAPartirDe = useCallback(
    async (r: { idReal: string }, dia: string | null): Promise<string | null> => {
      const erro = await gravar(r.idReal, { entrega_a_partir_de: dia });
      if (erro === FALTA_A_COLUNA) return "Falta rodar a migração 251 (supabase/251-repeticao-de-outro-cliente-e-entrega-a-partir-de.sql).";
      if (erro) return erro;
      await recarregar();
      return null;
    },
    [gravar, recarregar]
  );

  const entregarRepeticao = useCallback(
    async (r: { idReal: string }): Promise<string | null> => {
      const erro = await gravar(r.idReal, { estado: "entregue", entregue_em: new Date().toISOString().slice(0, 10) });
      if (erro) return erro;
      await recarregar();
      return null;
    },
    [gravar, recarregar]
  );

  const publicarOrdem = useCallback(
    async (
      linhas: readonly { idReal: string; prioridade: number; entrega?: { dia: string; hora: string | null } }[]
    ): Promise<string | null> => {
      if (linhas.length === 0) return null;
      const respostas = await Promise.all(
        linhas.map((l) =>
          gravar(l.idReal, {
            prioridade: l.prioridade,
            ...(l.entrega ? { programada_para: l.entrega.dia, programada_hora: l.entrega.hora } : {}),
          })
        )
      );
      return respostas.find((r) => r !== null) ?? null;
    },
    [gravar]
  );

  return useMemo(
    () => ({
      repeticoes,
      maes,
      carregado,
      erro,
      prontas,
      recarregar,
      mudarEstado,
      assumir,
      definirVarianteDeBase,
      marcarEntregaNoDia,
      marcarEntregaAPartirDe,
      entregarRepeticao,
      publicarOrdem,
    }),
    [repeticoes, prontas, maes, carregado, erro, recarregar, mudarEstado, assumir, definirVarianteDeBase, marcarEntregaNoDia, marcarEntregaAPartirDe, entregarRepeticao, publicarOrdem]
  );
}

export const ehRepeticao = (l: Pick<LinhaDaFila, "deOnde">) => l.deOnde === "repeticao";

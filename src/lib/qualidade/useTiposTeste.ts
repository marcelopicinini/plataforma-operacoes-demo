"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { normalizarNomeTeste } from "./graficos";
import { TIPOS_TESTE_PADRAO } from "./tipos-teste";
import type { TipoMedida, SentidoMelhor, EscalaEnsaio } from "./escala";
import { COLUNAS_DO_CATALOGO, escalaDosTipos, tipoDaLinhaDoCatalogo } from "./catalogoDeTipos";

export type GrupoTipo = "inicial" | "envelhecimento";

export interface TipoTeste {

  id?: string;
  nome: string;
  subMedidas: string[];
  especificacaoPadrao: string;
  grupo: GrupoTipo;
  ativo: boolean;

  tipoMedida: TipoMedida | null;
  unidade: string;

  sentidoMelhor: SentidoMelhor | null;

  escalaValores: string[];
  rotuloOk: string;
  rotuloFalha: string;

  medeDirecoes: boolean;

  medePosicoes: boolean;

  posicoesValores: string[];

  medeCiclos: boolean;
}

export function tiposDaSemente(): TipoTeste[] {
  return TIPOS_TESTE_PADRAO.map((t) => ({
    nome: t.nome,
    subMedidas: t.subMedidas,
    especificacaoPadrao: t.exemploEspecificacao,

    grupo: /\b[123]W\b/i.test(t.nome) ? "envelhecimento" : "inicial",
    ativo: true,

    tipoMedida: null,
    sentidoMelhor: null,
    unidade: "",
    escalaValores: [],
    rotuloOk: "",
    rotuloFalha: "",
    medeDirecoes: t.subMedidas.includes("L") && t.subMedidas.includes("T"),
    medePosicoes: false,
    posicoesValores: [],
    medeCiclos: false,
  }));
}

export function useTiposTeste() {
  const [tipos, setTipos] = useState<TipoTeste[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [tabelaExiste, setTabelaExiste] = useState(true);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();

    const BASE = COLUNAS_DO_CATALOGO;

    type Linha = Record<string, unknown>;
    type ErroBanco = { code?: string; message: string } | null;

    const comCiclos = await supabase
      .from("tipos_teste")
      .select(`${BASE}, mede_ciclos`)
      .order("grupo", { ascending: true })
      .order("nome", { ascending: true });
    let data = comCiclos.data as Linha[] | null;
    let error = comCiclos.error as ErroBanco;

    if (error && /mede_ciclos/.test(error.message)) {
      console.warn(
        "Catálogo: coluna mede_ciclos ausente, lendo sem ela.",
        "Rodar supabase/31-mede-ciclos.sql para habilitar os campos de ciclos."
      );
      const semCiclos = await supabase
        .from("tipos_teste")
        .select(BASE)
        .order("grupo", { ascending: true })
        .order("nome", { ascending: true });
      data = semCiclos.data as Linha[] | null;
      error = semCiclos.error as ErroBanco;
    }

    if (error) {

      const semTabela = error.code === "42P01" || /relation .* does not exist/i.test(error.message);
      setTabelaExiste(!semTabela);
      setErro(semTabela ? null : error.message);
      setTipos(tiposDaSemente());
      setCarregado(true);
      return;
    }

    setTabelaExiste(true);
    setErro(null);

    setTipos((data ?? []).map(tipoDaLinhaDoCatalogo));
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const ativos = tipos.filter((t) => t.ativo);

  const nomeJaUsado = useCallback(
    (nome: string, ignorarId?: string) => {
      const chave = normalizarNomeTeste(nome);
      return tipos.some((t) => t.id !== ignorarId && normalizarNomeTeste(t.nome) === chave);
    },
    [tipos]
  );

  async function criar(t: Omit<TipoTeste, "id" | "ativo">): Promise<string | null> {
    const nome = t.nome.trim();
    if (!nome) return "Informe o nome do ensaio.";
    if (nomeJaUsado(nome)) return `Já existe um ensaio chamado "${nome}".`;

    const supabase = criarClienteNavegador();
    const { error } = await supabase.from("tipos_teste").insert({
      nome,
      nome_chave: normalizarNomeTeste(nome),
      sub_medidas: t.subMedidas,
      especificacao_padrao: t.especificacaoPadrao.trim() || null,
      grupo: t.grupo,
      tipo_medida: t.tipoMedida,
      unidade: t.unidade.trim() || null,
      sentido_melhor: t.sentidoMelhor,
      escala_valores: t.escalaValores,
      rotulo_ok: t.rotuloOk.trim() || null,
      rotulo_falha: t.rotuloFalha.trim() || null,
      mede_direcoes: t.medeDirecoes,
      mede_posicoes: t.medePosicoes,
      posicoes_valores: t.posicoesValores,
      mede_ciclos: t.medeCiclos,
    });
    if (error) return error.message;
    await recarregar();
    return null;
  }

  async function atualizar(id: string, t: Partial<TipoTeste>): Promise<string | null> {
    if (t.nome !== undefined) {
      const nome = t.nome.trim();
      if (!nome) return "Informe o nome do ensaio.";
      if (nomeJaUsado(nome, id)) return `Já existe um ensaio chamado "${nome}".`;
    }
    const supabase = criarClienteNavegador();
    const patch: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
    if (t.nome !== undefined) {
      patch.nome = t.nome.trim();
      patch.nome_chave = normalizarNomeTeste(t.nome);
    }
    if (t.subMedidas !== undefined) patch.sub_medidas = t.subMedidas;
    if (t.especificacaoPadrao !== undefined)
      patch.especificacao_padrao = t.especificacaoPadrao.trim() || null;
    if (t.grupo !== undefined) patch.grupo = t.grupo;
    if (t.ativo !== undefined) patch.ativo = t.ativo;
    if (t.tipoMedida !== undefined) patch.tipo_medida = t.tipoMedida;
    if (t.unidade !== undefined) patch.unidade = t.unidade.trim() || null;
    if (t.sentidoMelhor !== undefined) patch.sentido_melhor = t.sentidoMelhor;
    if (t.escalaValores !== undefined) patch.escala_valores = t.escalaValores;
    if (t.rotuloOk !== undefined) patch.rotulo_ok = t.rotuloOk.trim() || null;
    if (t.rotuloFalha !== undefined) patch.rotulo_falha = t.rotuloFalha.trim() || null;
    if (t.medeDirecoes !== undefined) patch.mede_direcoes = t.medeDirecoes;
    if (t.medePosicoes !== undefined) patch.mede_posicoes = t.medePosicoes;
    if (t.posicoesValores !== undefined) patch.posicoes_valores = t.posicoesValores;
    if (t.medeCiclos !== undefined) patch.mede_ciclos = t.medeCiclos;

    const { error } = await supabase.from("tipos_teste").update(patch).eq("id", id);
    if (error) return error.message;
    await recarregar();
    return null;
  }

  const escalaDe = useMemo<(nomeTeste: string) => EscalaEnsaio | null>(() => escalaDosTipos(tipos), [tipos]);

  return { tipos, ativos, carregado, erro, tabelaExiste, nomeJaUsado, criar, atualizar, recarregar, escalaDe };
}

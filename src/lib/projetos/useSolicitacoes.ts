"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { nomeDoEmail } from "@/lib/perfil/useMeuNome";
import {
  linhasDaSolicitacao,
  linhaDoRepresentante,
  paraRepresentante,
  paraSolicitacao,
  vinculoDoEmail,
  type CabecalhoDaSolicitacao,
  type ItemDaSolicitacao,
  type Representante,
  type Solicitacao,
} from "./solicitacao";

const INDISPONIVEL = ["42P01", "PGRST205"];
type L = Record<string, unknown>;

export async function responderSolicitacao(
  sb: SupabaseClient,
  id: string,
  estado: "atendida" | "recusada",
  extras: { fichaId?: string | null; resposta?: string | null } = {}
): Promise<string | null> {
  const quem = (await sb.auth.getUser()).data.user?.id ?? null;
  const { error } = await sb
    .from("projetos_solicitacao")
    .update({
      estado,
      respondida_em: new Date().toISOString(),
      respondida_por: quem,
      resposta: extras.resposta?.trim() || null,
      ficha_id: extras.fichaId ?? null,
    })
    .eq("id", id);
  return error ? error.message : null;
}

export async function lerSolicitacao(sb: SupabaseClient, id: string): Promise<Solicitacao | null> {
  const { data, error } = await sb.from("projetos_solicitacao").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return paraSolicitacao(data as L);
}

export function useSolicitacoes(escopo: "minhas" | "todas") {
  const [solicitacoes, setSolicitacoes] = useState<Solicitacao[]>([]);
  const [representantes, setRepresentantes] = useState<Representante[]>([]);
  const [meuVinculo, setMeuVinculo] = useState<Representante | null>(null);
  const [meuEmail, setMeuEmail] = useState<string | null>(null);
  const [meuId, setMeuId] = useState<string | null>(null);
  const [carregado, setCarregado] = useState(false);
  const [existeTabela, setExisteTabela] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const sb = criarClienteNavegador();
    const usuario = (await sb.auth.getUser()).data.user;
    const email = usuario?.email ?? null;
    setMeuEmail(email);
    setMeuId(usuario?.id ?? null);

    const reps = await sb.from("projetos_representante").select("*").order("email");
    if (reps.error) {
      if (INDISPONIVEL.includes(reps.error.code ?? "")) setExisteTabela(false);
      else setErro(reps.error.message);
      setCarregado(true);
      return;
    }
    const lista = ((reps.data ?? []) as L[]).map(paraRepresentante);
    setRepresentantes(lista);
    setMeuVinculo(vinculoDoEmail(lista, email));

    let consulta = sb.from("projetos_solicitacao").select("*").order("criado_em", { ascending: false });
    if (escopo === "minhas" && usuario?.id) consulta = consulta.eq("criado_por", usuario.id);

    const sol = await consulta.limit(500);
    if (sol.error) {
      if (INDISPONIVEL.includes(sol.error.code ?? "")) setExisteTabela(false);
      else setErro(sol.error.message);
      setCarregado(true);
      return;
    }
    setSolicitacoes(((sol.data ?? []) as L[]).map(paraSolicitacao));
    setExisteTabela(true);
    setErro(null);
    setCarregado(true);
  }, [escopo]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const criar = useCallback(
    async (cabecalho: CabecalhoDaSolicitacao, itens: ItemDaSolicitacao[]): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const usuario = (await sb.auth.getUser()).data.user;
      if (!usuario) return "Você precisa estar logado para solicitar.";
      if (itens.length === 0) return "Inclua pelo menos um item.";
      const nome = meuVinculo?.nome ?? nomeDoEmail(usuario.email) ?? usuario.email ?? null;
      const { error } = await sb
        .from("projetos_solicitacao")
        .insert(linhasDaSolicitacao(cabecalho, itens, { criadoPor: usuario.id, email: usuario.email ?? null, representante: nome }, crypto.randomUUID()));
      if (error) {
        if (INDISPONIVEL.includes(error.code ?? "")) return "Falta rodar a migração 121 (supabase/121-variantes-solicitacao-de-representante.sql).";
        if (error.code === "PGRST204" || error.code === "42703") return "Falta rodar a migração 269 (supabase/269-solicitacao-com-itens-e-quantidade.sql).";
        if (error.code === "42501") return "Seu grupo de acesso não tem 'Solicitar ficha' liberado para editar. Fale com o comercial.";
        return error.message;
      }
      await recarregar();
      return null;
    },
    [meuVinculo, recarregar]
  );

  const responder = useCallback(
    async (id: string, estado: "atendida" | "recusada", extras: { fichaId?: string | null; resposta?: string | null } = {}) => {
      const erro = await responderSolicitacao(criarClienteNavegador(), id, estado, extras);
      if (!erro) await recarregar();
      return erro;
    },
    [recarregar]
  );

  const salvarRepresentante = useCallback(
    async (r: Omit<Representante, "id"> & { id?: string }): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const quem = (await sb.auth.getUser()).data.user?.id ?? null;
      const linha = { ...linhaDoRepresentante(r), atualizado_em: new Date().toISOString(), atualizado_por: quem };
      const res = r.id ? await sb.from("projetos_representante").update(linha).eq("id", r.id) : await sb.from("projetos_representante").insert(linha);
      if (res.error) {
        if (INDISPONIVEL.includes(res.error.code ?? "")) return "Falta rodar a migração 121 (supabase/121-variantes-solicitacao-de-representante.sql).";
        if (res.error.code === "23505") return `Já existe um representante com o e-mail ${r.email.trim().toLowerCase()}.`;
        return res.error.message;
      }
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const apagarRepresentante = useCallback(
    async (id: string): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const { error } = await sb.from("projetos_representante").delete().eq("id", id);
      if (error) return error.message;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  return {
    solicitacoes,
    representantes,
    meuVinculo,
    meuEmail,
    meuId,
    carregado,
    existeTabela,
    erro,
    recarregar,
    criar,
    responder,
    salvarRepresentante,
    apagarRepresentante,
  };
}

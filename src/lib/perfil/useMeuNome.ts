"use client";

import { useSessao } from "./useSessao";

const CONTAS_DE_MAQUINA = [
  "injetora",
  "extrusora",
  "prensa",
  "manutencao",
  "qualidade",
  "tv",
];

export function nomeDoEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const usuario = email.split("@")[0].trim().toLowerCase();
  if (!usuario) return null;

  if (CONTAS_DE_MAQUINA.includes(usuario.replace(/[0-9]+$/, "")) ||
      CONTAS_DE_MAQUINA.includes(usuario)) {
    return null;
  }
  const partes = usuario.split(/[._-]+/).filter(Boolean);
  if (partes.length === 0) return null;
  return partes
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}

export function useMeuNome(): { nome: string | null; carregado: boolean } {

  const { sessao, carregado } = useSessao();
  const cadastrado = sessao?.nomeCadastrado?.trim();
  return { nome: cadastrado || nomeDoEmail(sessao?.email), carregado };
}

export function nomeParaSolicitante(
  nomeCadastrado: string | null | undefined,
  email: string | null | undefined
): string {
  const cadastrado = String(nomeCadastrado ?? "").trim();
  if (cadastrado) return cadastrado;

  return nomeDoEmail(email) ?? "";
}

"use client";

import { useCallback, useEffect, useState } from "react";

export type Tema = "escuro" | "claro" | "sistema";

export const CHAVE_DO_TEMA = "plataforma.tema";

export const TEMA_PADRAO: Tema = "escuro";

const ehTema = (v: unknown): v is Tema => v === "escuro" || v === "claro" || v === "sistema";

function sistemaEstaEscuro(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function temaEfetivo(t: Tema): "claro" | "escuro" {
  if (t === "sistema") return sistemaEstaEscuro() ? "escuro" : "claro";
  return t;
}

export function marcarNoDocumento(t: Tema) {
  document.documentElement.classList.toggle("dark", temaEfetivo(t) === "escuro");
}

export function useTema() {
  const [tema, setTema] = useState<Tema>(TEMA_PADRAO);
  const [carregado, setCarregado] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const salvo = window.localStorage.getItem(CHAVE_DO_TEMA);
      if (ehTema(salvo)) setTema(salvo);
    } catch {

    }
    setCarregado(true);
  }, []);

  /* eslint-enable react-hooks/set-state-in-effect */
  const escolher = useCallback((v: Tema) => {
    setTema(v);
    marcarNoDocumento(v);
    try {
      window.localStorage.setItem(CHAVE_DO_TEMA, v);
    } catch {

    }

    window.dispatchEvent(new Event("plataforma:tema"));
  }, []);

  useEffect(() => {
    const ler = () => {
      try {
        const salvo = window.localStorage.getItem(CHAVE_DO_TEMA);
        const v = ehTema(salvo) ? salvo : TEMA_PADRAO;
        setTema(v);
        marcarNoDocumento(v);
      } catch {

      }
    };
    window.addEventListener("plataforma:tema", ler);
    return () => window.removeEventListener("plataforma:tema", ler);
  }, []);

  useEffect(() => {
    if (tema !== "sistema") return;
    if (typeof window.matchMedia !== "function") return;
    const consulta = window.matchMedia("(prefers-color-scheme: dark)");
    const aoMudar = () => marcarNoDocumento("sistema");
    consulta.addEventListener("change", aoMudar);
    return () => consulta.removeEventListener("change", aoMudar);
  }, [tema]);

  return { tema, escolher, carregado, efetivo: temaEfetivo(tema) };
}

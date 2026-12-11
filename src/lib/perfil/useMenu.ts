"use client";

import { useCallback, useEffect, useState } from "react";

const CHAVE = "plataforma.menu";

const ESTREITO = "(max-width: 1023px)";

export function menuNasceAberto(estreito: boolean, salvo: string | null): boolean {
  if (estreito) return false;
  return salvo !== "recolhido";
}

export function guardaAEscolha(estreito: boolean): boolean {
  return !estreito;
}

const ehEstreito = (): boolean => {
  try {
    return window.matchMedia(ESTREITO).matches;
  } catch {
    return false;
  }
};

export function useMenu() {

  const [aberto, setAberto] = useState(true);
  const [estreito, setEstreito] = useState(false);
  const [carregado, setCarregado] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    let mq: MediaQueryList | null = null;
    try {
      mq = window.matchMedia(ESTREITO);
    } catch {

    }
    const aplicar = () => {
      const pequeno = mq?.matches ?? false;
      setEstreito(pequeno);

      if (pequeno) setAberto(false);
    };

    const pequeno = mq?.matches ?? false;
    setEstreito(pequeno);
    let salvo: string | null = null;
    try {
      salvo = window.localStorage.getItem(CHAVE);
    } catch {

    }
    setAberto(menuNasceAberto(pequeno, salvo));
    setCarregado(true);

    mq?.addEventListener("change", aplicar);
    return () => mq?.removeEventListener("change", aplicar);
  }, []);

  /* eslint-enable react-hooks/set-state-in-effect */
  const alternar = useCallback(() => {
    setAberto((v) => {
      const novo = !v;

      if (guardaAEscolha(ehEstreito())) {
        try {
          window.localStorage.setItem(CHAVE, novo ? "aberto" : "recolhido");
        } catch {

        }
      }
      return novo;
    });
  }, []);

  const fechar = useCallback(() => setAberto(false), []);

  return { aberto, estreito, carregado, alternar, fechar };
}

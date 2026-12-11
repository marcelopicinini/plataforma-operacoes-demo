"use client";

import { useCallback, useEffect, useState } from "react";

export type Largura = "compacto" | "cheia";

const CHAVE = "plataforma.largura";

function marcarNoDocumento(v: Largura) {
  if (v === "compacto") document.documentElement.dataset.largura = "compacto";
  else delete document.documentElement.dataset.largura;
}

export function useLargura() {
  const [largura, setLargura] = useState<Largura>("cheia");
  const [carregado, setCarregado] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const salvo = window.localStorage.getItem(CHAVE);
      if (salvo === "compacto" || salvo === "cheia") setLargura(salvo);
    } catch {

    }
    setCarregado(true);
  }, []);

  /* eslint-enable react-hooks/set-state-in-effect */
  const escolher = useCallback((v: Largura) => {
    setLargura(v);
    marcarNoDocumento(v);
    try {
      window.localStorage.setItem(CHAVE, v);
    } catch {

    }

    window.dispatchEvent(new Event("plataforma:largura"));
  }, []);

  useEffect(() => {
    const ler = () => {
      try {
        const salvo = window.localStorage.getItem(CHAVE);
        if (salvo === "compacto" || salvo === "cheia") {
          setLargura(salvo);
          marcarNoDocumento(salvo);
        }
      } catch {

      }
    };
    window.addEventListener("plataforma:largura", ler);
    return () => window.removeEventListener("plataforma:largura", ler);
  }, []);

  return { largura, escolher, carregado };
}

"use client";

import { useEffect, useState } from "react";

export const TELA_DE_CELULAR = "(max-width: 1023px)";

export function useTelaEstreita(): boolean {
  const [estreita, setEstreita] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(TELA_DE_CELULAR);
    const aplicar = () => setEstreita(m.matches);
    aplicar();
    m.addEventListener("change", aplicar);
    return () => m.removeEventListener("change", aplicar);
  }, []);
  return estreita;
}

"use client";

import { useEffect, useRef } from "react";

export const INTERVALO_MINIMO_AO_VOLTAR_MS = 30_000;

export function useAoVoltar(reler: () => void, intervaloMinimoMs = INTERVALO_MINIMO_AO_VOLTAR_MS): void {
  const ultima = useRef(0);
  useEffect(() => {
    function aoVoltar() {
      if (document.visibilityState !== "visible") return;
      const agora = Date.now();
      if (agora - ultima.current < intervaloMinimoMs) return;
      ultima.current = agora;
      reler();
    }
    window.addEventListener("focus", aoVoltar);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.removeEventListener("focus", aoVoltar);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [reler, intervaloMinimoMs]);
}

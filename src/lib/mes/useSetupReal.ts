"use client";

import { useEffect, useState } from "react";
import type { RespostaSetupReal } from "./matrizDeSetup";

let cache: Promise<RespostaSetupReal> | null = null;

function buscar(): Promise<RespostaSetupReal> {
  if (!cache) {
    cache = fetch("/api/mes/setup-real")
      .then(async (r) => {
        if (r.status === 401 || r.status === 403) {
          return { ok: false, mensagem: "Sem acesso à matriz de setup." } as RespostaSetupReal;
        }
        return (await r.json()) as RespostaSetupReal;
      })
      .catch(() => {

        cache = null;
        return { ok: false, mensagem: "Não consegui falar com a plataforma." } as RespostaSetupReal;
      });
  }
  return cache;
}

export function useSetupReal(ativo = true): RespostaSetupReal | null {
  const [r, setR] = useState<RespostaSetupReal | null>(null);
  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    buscar().then((d) => vivo && setR(d));
    return () => {
      vivo = false;
    };
  }, [ativo]);
  return r;
}

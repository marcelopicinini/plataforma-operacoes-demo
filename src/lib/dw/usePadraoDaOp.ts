"use client";

import { useEffect, useState } from "react";
import type { EstadoDoCache } from "@/lib/cache/estado";
import type { PadraoDaOp } from "./padraoDaOp";

export interface PadroesDaMaquina {
  padroes: Record<string, PadraoDaOp>;
  carregado: boolean;

  erro: string | null;

  semMes: boolean;

  lidoEm: string | null;

  cache: EstadoDoCache | null;
}

const VAZIO: PadroesDaMaquina = {
  padroes: {},
  carregado: false,
  erro: null,
  semMes: false,
  lidoEm: null,
  cache: null,
};

export function usePadraoDaOp(maquina: string): PadroesDaMaquina {
  const [estado, setEstado] = useState<PadroesDaMaquina>(VAZIO);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!maquina) {
      setEstado({ ...VAZIO, carregado: true });
      return;
    }
    let vivo = true;
    (async () => {
      try {
        const r = await fetch(`/api/dw/padrao-op?maquina=${encodeURIComponent(maquina)}`, {
          cache: "no-store",
        });
        const j = (await r.json()) as {
          ok?: boolean;
          semMes?: boolean;
          padroes?: Record<string, PadraoDaOp>;
          mensagem?: string;
          lidoEm?: string;
          cache?: EstadoDoCache;
        };
        if (!vivo) return;
        setEstado({
          padroes: j.padroes ?? {},
          carregado: true,
          erro: j.ok === false ? (j.mensagem ?? "o ERP não respondeu") : null,
          semMes: j.semMes === true,
          lidoEm: j.lidoEm ?? null,
          cache: j.cache ?? null,
        });
      } catch (e) {
        if (!vivo) return;
        setEstado({
          ...VAZIO,
          carregado: true,
          erro: e instanceof Error ? e.message : "não consegui falar com o ERP",
        });
      }
    })();
    return () => {
      vivo = false;
    };
  }, [maquina]);

  /* eslint-enable react-hooks/set-state-in-effect */
  return estado;
}

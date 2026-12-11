"use client";

import { useEffect, useState } from "react";
import type { ParametrosMedidos } from "./parametrosMedidos";
import type { FamiliaMedida } from "./velocidadeDaFamilia";
import type { PadraoDaFamilia } from "@/lib/eficiencia/metaTeorica";

export type RespostaMedidos = {
  ok: boolean;
  medidos?: Record<string, ParametrosMedidos>;
  familias?: Record<string, FamiliaMedida[]>;

  padroes?: Record<string, PadraoDaFamilia[]>;
  janela?: { de: string; ate: string };
  mensagem?: string;
};

let cache: Promise<RespostaMedidos> | null = null;

function buscar(): Promise<RespostaMedidos> {
  if (!cache) {
    cache = fetch("/api/mes/parametros-medidos")
      .then((r) => r.json() as Promise<RespostaMedidos>)
      .catch(() => {

        cache = null;
        return { ok: false, mensagem: "sem conexão" };
      });
  }
  return cache;
}

export function useMedidos(): RespostaMedidos & { carregado: boolean } {
  const [r, setR] = useState<RespostaMedidos | null>(null);

  useEffect(() => {
    let vivo = true;
    buscar().then((d) => vivo && setR(d));
    return () => {
      vivo = false;
    };
  }, []);

  return { ok: false, ...r, carregado: r !== null };
}

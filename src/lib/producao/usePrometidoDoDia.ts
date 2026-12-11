"use client";

import { useEffect, useState } from "react";
import type { CorpoPrometidoDoDia } from "@/app/api/pcp/prometido-do-dia/route";
import type { BaseDoPrometido } from "./prometidoDoDia";
import { telaVisivel } from "@/lib/app/telaVisivel";

const RELER_A_CADA_MS = 10 * 60 * 1000;

export type EstadoDoPrometido =

  | { tipo: "nada" }

  | { tipo: "esperando"; mensagem: string }
  | { tipo: "ok"; base: BaseDoPrometido };

export function usePrometidoDoDia(): EstadoDoPrometido {
  const [estado, setEstado] = useState<EstadoDoPrometido>({ tipo: "nada" });

  useEffect(() => {
    let vivo = true;
    const ler = () =>
      fetch("/api/pcp/prometido-do-dia", { cache: "no-store" })
        .then(async (r) => {
          if (!vivo) return;
          if (r.status === 401 || r.status === 403) return setEstado({ tipo: "nada" });
          const j = (await r.json()) as CorpoPrometidoDoDia;
          if (!vivo) return;
          if (!r.ok || j.ok !== true) {
            return setEstado({ tipo: "esperando", mensagem: "aguardando a leitura da programação importada" });
          }
          const { ok: _ok, ...base } = j;
          void _ok;
          setEstado({ tipo: "ok", base });
        })
        .catch(() => {

        });
    void ler();
    const t = setInterval(() => telaVisivel() && ler(), RELER_A_CADA_MS);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, []);

  return estado;
}

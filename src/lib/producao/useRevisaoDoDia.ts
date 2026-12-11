"use client";

import { useEffect, useState } from "react";
import type { CorpoRevisaoDoDia } from "@/app/api/dw/revisao-do-dia/route";
import { telaVisivel } from "@/lib/app/telaVisivel";

const RELER_A_CADA_MS = 10 * 60 * 1000;

export type EstadoDaRevisaoDoDia =

  | { tipo: "nada" }

  | { tipo: "esperando"; mensagem: string }
  | { tipo: "ok"; corpo: Extract<CorpoRevisaoDoDia, { ok: true }>; lidoEm: string | null };

const hojeLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function useRevisaoDoDia(): EstadoDaRevisaoDoDia {
  const [estado, setEstado] = useState<EstadoDaRevisaoDoDia>({ tipo: "nada" });

  useEffect(() => {
    let vivo = true;
    const ler = () =>
      fetch("/api/dw/revisao-do-dia", { cache: "no-store" })
        .then(async (r) => {
          if (!vivo) return;

          if (r.status === 401 || r.status === 403) return setEstado({ tipo: "nada" });
          const j = (await r.json()) as CorpoRevisaoDoDia & { lidoEm?: string | null };
          if (!vivo) return;
          if (!r.ok || j.ok !== true) {
            return setEstado({ tipo: "esperando", mensagem: (j as { mensagem?: string }).mensagem ?? `O ERP ainda não respondeu (HTTP ${r.status}).` });
          }

          if (j.dia !== hojeLocal()) {
            return setEstado({ tipo: "esperando", mensagem: "A leitura de hoje chega na próxima coleta do ERP (ela roda de 30 em 30 minutos no PC da fábrica)." });
          }
          setEstado({ tipo: "ok", corpo: j, lidoEm: j.lidoEm ?? null });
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

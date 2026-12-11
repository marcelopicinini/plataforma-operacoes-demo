"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { HORA_PADRAO_DE_ENTREGA } from "./diasDaFila";
import { telaVisivel } from "@/lib/app/telaVisivel";

export function corteDeHoje(agora = new Date()): string {
  const [h, m] = HORA_PADRAO_DE_ENTREGA.split(":").map(Number);
  const d = new Date(agora);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

export function useEntreguesHoje(atualizarACadaMs = 3 * 60_000): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let vivo = true;
    const ler = async () => {
      const sb = criarClienteNavegador();
      const desde = corteDeHoje();
      const [f, r] = await Promise.all([
        sb.from("projetos_ficha").select("id", { count: "exact", head: true }).gte("eng_fim", desde),
        sb.from("projetos_repeticao").select("id", { count: "exact", head: true }).gte("eng_fim", desde),
      ]);
      if (vivo) setN((f.error ? 0 : f.count ?? 0) + (r.error ? 0 : r.count ?? 0));
    };
    void ler();
    const t = setInterval(() => telaVisivel() && void ler(), atualizarACadaMs);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [atualizarACadaMs]);
  return n;
}

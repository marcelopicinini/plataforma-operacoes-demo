"use client";

import { useEffect, useState } from "react";
import { buscarJson } from "@/lib/buscar";
import type { DiaDaTv } from "@/lib/mes/hoje";
import { telaVisivel } from "@/lib/app/telaVisivel";

export type RespostaDoMes = {
  ok: boolean;

  semMes?: boolean;

  fonte?: "mes" | "sensor";
  painel?: DiaDaTv;
  ultimaColeta?: { quando: string; ok: boolean } | null;
  mensagem?: string;
};

const RECARREGAR_MS = 5 * 60_000;

export type LeituraDoMes = {
  dados: RespostaDoMes;
  minutosDaColeta: number | null;
} | null;

export function useDiaDoMes(maquina: string): LeituraDoMes {
  const [r, setR] = useState<LeituraDoMes>(null);

  useEffect(() => {
    let vivo = true;
    const guardar = (dados: RespostaDoMes) => {
      if (!vivo) return;
      setR({
        dados,
        minutosDaColeta: dados.ultimaColeta
          ? Math.floor((Date.now() - new Date(dados.ultimaColeta.quando).getTime()) / 60_000)
          : null,
      });
    };

    const buscar = () =>
      buscarJson<RespostaDoMes>(`/api/mes/hoje?maquina=${encodeURIComponent(maquina)}`).then((r) =>
        guardar(r.ok ? r.dados : { ok: false, mensagem: r.mensagem })
      );
    buscar();
    const t = setInterval(() => telaVisivel() && buscar(), RECARREGAR_MS);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [maquina]);

  return r;
}

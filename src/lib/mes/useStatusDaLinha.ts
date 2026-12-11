"use client";

import { useEffect, useState } from "react";
import { buscarJson } from "@/lib/buscar";
import { telaVisivel } from "@/lib/app/telaVisivel";

export type StatusDaLinha = {
  situacao: "produzindo" | "parada" | "outro";
  ordem: string | null;
  item: string | null;
  motivo: string | null;
  desde: string;
  padraoDoItem: number | null;
};

type Resposta = {
  ok: boolean;
  semMes?: boolean;

  fonte?: "mes" | "sensor";
  agora?: StatusDaLinha | null;
  mensagem?: string;
};

const RECARREGAR_MS = 2 * 60_000;

export function useStatusDaLinha(maquina: string): {
  status: StatusDaLinha | null;
  semMes: boolean;
  fonte: "mes" | "sensor" | null;
  carregado: boolean;
} {
  const [r, setR] = useState<Resposta | null>(null);

  useEffect(() => {
    let vivo = true;
    const buscar = () =>
      buscarJson<Resposta>(`/api/mes/agora?maquina=${encodeURIComponent(maquina)}`).then((res) => {
        if (!vivo) return;

        if (res.ok) setR(res.dados);
        else if (r === null) setR({ ok: false, mensagem: res.mensagem });
      });
    buscar();
    const t = setInterval(() => telaVisivel() && buscar(), RECARREGAR_MS);
    return () => {
      vivo = false;
      clearInterval(t);
    };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maquina]);

  return {
    status: r?.agora ?? null,
    semMes: r?.semMes === true,
    fonte: r?.fonte ?? null,
    carregado: r !== null,
  };
}

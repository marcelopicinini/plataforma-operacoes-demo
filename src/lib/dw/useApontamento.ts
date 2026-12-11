"use client";

import { useCallback, useEffect, useState } from "react";
import { buscarJson } from "@/lib/buscar";
import type { LinhaApontada } from "@/components/eficiencia/vivo/DiaApontado";

type Resposta =
  | { ok: true; lidoEm: string; dias: number; linhas: LinhaApontada[]; ms: number }
  | { ok: false; mensagem: string; oQueFazer?: string };

export type Apontamento = {
  linhas: LinhaApontada[];
  carregando: boolean;
  erro: string | null;
  lidoEm: string | null;
  recarregar: () => void;
};

export function useApontamentoDw(): Apontamento {
  const [linhas, setLinhas] = useState<LinhaApontada[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [lidoEm, setLidoEm] = useState<string | null>(null);
  const [vez, setVez] = useState(0);

  const recarregar = useCallback(() => setVez((v) => v + 1), []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    buscarJson<Resposta>(`/api/dw/centros${vez > 0 ? "?recarregar=1" : ""}`).then((r) => {
      if (!vivo) return;
      if (!r.ok) {

        setErro(r.mensagem);
      } else if (!r.dados.ok) {
        setErro(r.dados.mensagem);
      } else {
        setLinhas(r.dados.linhas);
        setLidoEm(r.dados.lidoEm);
        setErro(null);
      }
      setCarregando(false);
    });
    return () => {
      vivo = false;
    };
  }, [vez]);

  /* eslint-enable react-hooks/set-state-in-effect */
  return { linhas, carregando, erro, lidoEm, recarregar };
}

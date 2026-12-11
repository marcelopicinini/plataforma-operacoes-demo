"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { chaveMaquina } from "@/lib/manutencao/plano";
import { apontamentosDeHoje, resumirApontamentos, type ApontamentoLido } from "./regua";
import { telaVisivel } from "@/lib/app/telaVisivel";

const A_CADA_MS = 3 * 60_000;

export interface ApontadoHoje {
  carregado: boolean;

  pecas: number | null;
  minutosParados: number;
  registros: number;
  semTabela: boolean;
  lista: ApontamentoLido[];
}

export function useApontamentosDeHoje(maquina: string): ApontadoHoje {
  const [estado, setEstado] = useState<ApontadoHoje>({ carregado: false, pecas: null, minutosParados: 0, registros: 0, semTabela: false, lista: [] });

  useEffect(() => {
    let vivo = true;
    const chave = chaveMaquina(maquina);
    const ler = async () => {
      const inicio = new Date();
      inicio.setHours(0, 0, 0, 0);
      const r = await criarClienteNavegador()
        .from("apontamento")
        .select("id, maquina, tipo, op, pecas, motivo, minutos, observacao, quem, criado_em")
        .eq("maquina", chave)
        .gte("criado_em", inicio.toISOString())
        .order("criado_em", { ascending: false })
        .limit(300);
      if (!vivo) return;
      if (r.error) {
        const semTabela = r.error.code === "42P01" || r.error.code === "PGRST205";
        setEstado((e) => ({ ...e, carregado: true, semTabela, pecas: null }));
        return;
      }
      const lista = apontamentosDeHoje((r.data ?? []) as ApontamentoLido[]);
      const resumo = resumirApontamentos(lista);
      setEstado({ carregado: true, pecas: resumo.pecas, minutosParados: resumo.minutosParados, registros: resumo.registros, semTabela: false, lista });
    };
    void ler();
    const timer = setInterval(() => telaVisivel() && void ler(), A_CADA_MS);
    return () => {
      vivo = false;
      clearInterval(timer);
    };
  }, [maquina]);

  return estado;
}

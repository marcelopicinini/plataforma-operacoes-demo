"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { faltaTabela } from "@/lib/supabase/erros";
import { hojeNaFabricaISO } from "@/lib/dw/hoje";
import type { LinhaDeIndicador } from "./planoDoPcp";

export interface SerieDoPcp {

  linhas: LinhaDeIndicador[] | null;
  semTabela: boolean;
  erro: string | null;
}

export function useSerieDoPcp(prefixo: string, dias = 28): SerieDoPcp {
  const [estado, setEstado] = useState<SerieDoPcp>({ linhas: null, semTabela: false, erro: null });

  useEffect(() => {
    let vivo = true;
    const corte = new Date(Date.parse(`${hojeNaFabricaISO()}T12:00:00Z`) - dias * 86_400_000).toISOString().slice(0, 10);
    (async () => {
      const sb = criarClienteNavegador();
      const r = await sb
        .from("obs_indicador")
        .select("dia, nome, valor, detalhe")
        .eq("area", "pcp")
        .gte("dia", corte)
        .or(`nome.eq.${prefixo},nome.like.${prefixo}.*`)
        .order("dia", { ascending: false })
        .limit(2000);
      if (!vivo) return;
      if (r.error) {
        const sem = faltaTabela(r.error.code);
        setEstado({ linhas: [], semTabela: sem, erro: sem ? null : r.error.message });
        return;
      }
      setEstado({
        linhas: ((r.data ?? []) as Record<string, unknown>[]).map((l) => ({
          dia: String(l.dia).slice(0, 10),
          nome: String(l.nome),

          valor: l.valor === null || l.valor === undefined ? null : Number(l.valor),
          detalhe: (l.detalhe ?? null) as Record<string, unknown> | null,
        })),
        semTabela: false,
        erro: null,
      });
    })();
    return () => {
      vivo = false;
    };
  }, [prefixo, dias]);

  return estado;
}

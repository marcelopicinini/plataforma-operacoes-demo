"use client";

import { useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { useTiposTeste } from "./useTiposTeste";
import {
  achadoSpecIlegivel,
  CORTE_AVISOS,
  escalaPorNome,
  type Achado,
  type BuscarEscala,
  type LaudoParaAnalise,
  type ModeloParaAnalise,
} from "./consistencia";

export function useSpecIlegivel(ligado: boolean): {
  carregando: boolean;
  erro: string | null;
  achado: Achado | null;
  escalaDe: BuscarEscala | undefined;
} {
  const { tipos, carregado: tiposCarregados } = useTiposTeste();
  const [laudos, setLaudos] = useState<LaudoParaAnalise[] | null>(null);
  const [modelos, setModelos] = useState<ModeloParaAnalise[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!ligado) return;
    let vivo = true;
    (async () => {
      const sb = criarClienteNavegador();
      try {
        const todos: LaudoParaAnalise[] = [];
        for (let i = 0; ; i += 1000) {
          const { data, error } = await sb
            .from("ensaios")
            .select("id, numero, produto, familia, op, tipo_material, criado_em, criado_por, data_texto, testado, testes")
            .gte("criado_em", CORTE_AVISOS)
            .order("criado_em", { ascending: false })
            .range(i, i + 999);
          if (error) throw error;
          todos.push(...((data ?? []) as LaudoParaAnalise[]));
          if (!data || data.length < 1000) break;
        }
        const { data: mods, error: e2 } = await sb.from("modelos").select("familia, testes");
        if (e2) throw e2;
        if (!vivo) return;
        setModelos((mods ?? []) as ModeloParaAnalise[]);
        setLaudos(todos);
      } catch (e) {
        if (vivo) setErro((e as Error).message);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [ligado]);

  const achado = useMemo(
    () => (laudos && tiposCarregados ? achadoSpecIlegivel(laudos, modelos, tipos) : null),
    [laudos, modelos, tipos, tiposCarregados]
  );
  const escalaDe = useMemo(() => (tiposCarregados ? escalaPorNome(tipos) : undefined), [tipos, tiposCarregados]);

  return { carregando: ligado && !erro && achado === null, erro, achado, escalaDe };
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { faltaTabela } from "@/lib/supabase/erros";
import { dispositivoDaMaquina } from "./terminal";

type Aparelho = { maquina: string; ativo: boolean };

export function useSensoresDasMaquinas() {
  const [aparelhos, setAparelhos] = useState<Aparelho[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [semTabela, setSemTabela] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const sb = criarClienteNavegador();
        const { data, error } = await sb.from("sensor_dispositivo").select("maquina, ativo").eq("ativo", true).limit(200);
        if (!vivo) return;
        if (error) setSemTabela(faltaTabela(error.code));
        else setAparelhos((data ?? []) as Aparelho[]);
      } catch {

      }
      if (vivo) setCarregado(true);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const temSensor = useCallback(
    (m: { descricao: string; centro?: string | null }) => dispositivoDaMaquina(aparelhos, m) !== null,
    [aparelhos]
  );

  return useMemo(() => ({ carregado, semTabela, temSensor }), [carregado, semTabela, temSensor]);
}

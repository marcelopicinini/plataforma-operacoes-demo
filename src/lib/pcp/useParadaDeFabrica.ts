"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";

export interface ParadaDeFabrica {
  id: string;

  dia: string;
  centro: string;
  motivo: string | null;
}

const SEM_TABELA = new Set(["42P01", "PGRST205"]);

export function useParadaDeFabrica() {
  const [paradas, setParadas] = useState<ParadaDeFabrica[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [faltaMigracao, setFaltaMigracao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const sb = criarClienteNavegador();
    const { data, error } = await sb
      .from("pcp_parada_fabrica")
      .select("id, dia, centro, motivo")
      .order("dia");

    if (error) {
      if (SEM_TABELA.has(error.code)) {

        setFaltaMigracao(true);
        setCarregado(true);
        return;
      }

      setErro(error.message);
      setCarregado(true);
      return;
    }
    setParadas((data ?? []) as ParadaDeFabrica[]);
    setErro(null);
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const porCentro = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const p of paradas) {
      if (!m.has(p.centro)) m.set(p.centro, new Set());
      m.get(p.centro)!.add(p.dia);
    }
    return m;
  }, [paradas]);

  const porDia = useMemo(() => {
    const m = new Map<string, ParadaDeFabrica[]>();
    for (const p of paradas) {
      if (!m.has(p.dia)) m.set(p.dia, []);
      m.get(p.dia)!.push(p);
    }
    return m;
  }, [paradas]);

  const marcar = useCallback(
    async (dia: string, centros: readonly string[], motivo: string | null): Promise<string | null> => {
      if (centros.length === 0) return "escolha ao menos uma máquina";
      const sb = criarClienteNavegador();
      const { error } = await sb.from("pcp_parada_fabrica").upsert(
        centros.map((centro) => ({ dia, centro, motivo })),
        { onConflict: "empresa_id,dia,centro", ignoreDuplicates: true }
      );
      if (error) return error.message;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const desmarcar = useCallback(
    async (id: string): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const { error } = await sb.from("pcp_parada_fabrica").delete().eq("id", id);
      if (error) return error.message;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const desmarcarDia = useCallback(
    async (dia: string): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const { error } = await sb.from("pcp_parada_fabrica").delete().eq("dia", dia);
      if (error) return error.message;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  return {
    paradas,
    porCentro,
    porDia,
    carregado,
    faltaMigracao,
    erro,
    recarregar,
    marcar,
    desmarcar,
    desmarcarDia,
  };
}

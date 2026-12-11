"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { chaveSeparacao } from "@/lib/pcp/padroes";

export function useMarcasDeProduzido(centro: string | null) {
  const [chaves, setChaves] = useState<Set<string>>(new Set());
  const [carregado, setCarregado] = useState(false);

  const recarregar = useCallback(async () => {
    if (!centro) {
      setCarregado(true);
      return;
    }
    try {
      const sb = criarClienteNavegador();
      const { data, error } = await sb
        .from("producao_marca")
        .select("centro, op, seq")
        .eq("centro", centro.trim().toUpperCase())
        .limit(5000);

      if (!error) {
        const s = new Set<string>();
        for (const m of (data ?? []) as { centro: string; op: string; seq: number }[]) {
          s.add(chaveSeparacao(m.centro, m.op, m.seq));
        }
        setChaves(s);
      }
    } catch {

    }
    setCarregado(true);
  }, [centro]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const produzido = useCallback(
    (op: string, seq: string | number) => (centro ? chaves.has(chaveSeparacao(centro, op, seq)) : false),
    [chaves, centro]
  );

  return useMemo(() => ({ produzido, carregado, recarregar }), [produzido, carregado, recarregar]);
}

export function useRiscadasDaFabrica() {
  const [chaves, setChaves] = useState<Set<string>>(new Set());
  const recarregar = useCallback(async () => {
    try {
      const { data, error } = await criarClienteNavegador().from("producao_marca").select("centro, op, seq").limit(5000);
      if (!error) {
        const s = new Set<string>();
        for (const m of (data ?? []) as { centro: string; op: string; seq: number }[]) s.add(chaveSeparacao(m.centro, m.op, m.seq));
        setChaves(s);
      }
    } catch {

    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial dos dados
    recarregar();
  }, [recarregar]);

  const riscada = useCallback((centro: string, op: string, seq: string | number) => chaves.has(chaveSeparacao(centro, op, seq)), [chaves]);
  return useMemo(() => ({ riscada, quantas: chaves.size, recarregar }), [riscada, chaves.size, recarregar]);
}

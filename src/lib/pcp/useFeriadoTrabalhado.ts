"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita, faltaTabela } from "@/lib/supabase/erros";

export interface FeriadoTrabalhado {
  id: string;

  dia: string;
  nome: string | null;
  observacao: string | null;
  decidido_em: string;
}

export function useFeriadoTrabalhado() {
  const [lista, setLista] = useState<FeriadoTrabalhado[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [faltaMigracao, setFaltaMigracao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const { data, error } = await criarClienteNavegador()
      .from("pcp_feriado_trabalhado")
      .select("id, dia, nome, observacao, decidido_em")
      .order("dia")
      .limit(1000);
    if (error) {
      if (faltaTabela(error.code)) setFaltaMigracao(true);
      else setErro(error.message);
      setCarregado(true);
      return;
    }
    setFaltaMigracao(false);
    setErro(null);
    setLista(((data ?? []) as FeriadoTrabalhado[]).map((l) => ({ ...l, dia: String(l.dia).slice(0, 10) })));
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const registrar = useCallback(
    async (dia: string, nome: string | null, observacao: string | null): Promise<string | null> => {
      const r = await criarClienteNavegador()
        .from("pcp_feriado_trabalhado")
        .insert({ dia, nome, observacao: observacao?.trim() ? observacao.trim().slice(0, 500) : null })
        .select("id");
      if (r.error?.code === "23505") {
        await recarregar();
        return null;
      }
      if (r.error && faltaTabela(r.error.code)) {
        setFaltaMigracao(true);
        return "A opção ainda não está no banco: falta rodar a migração 232-feriado-trabalhado.sql.";
      }
      const problema = conferirEscrita(r, "registrar que a fábrica vai trabalhar");
      if (problema) return problema;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const desfazer = useCallback(
    async (id: string): Promise<string | null> => {
      const r = await criarClienteNavegador().from("pcp_feriado_trabalhado").delete().eq("id", id).select("id");
      const problema = conferirEscrita(r, "desfazer a decisão de trabalhar no feriado");
      if (problema) return problema;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  return { lista, carregado, faltaMigracao, erro, recarregar, registrar, desfazer };
}

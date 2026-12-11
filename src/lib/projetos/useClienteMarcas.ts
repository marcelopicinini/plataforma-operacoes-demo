"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";

const SEM_TABELA = new Set(["42P01", "PGRST205"]);

export interface ClienteMarca {
  id: string;
  cliente_id: string;
  marca: string;
}

const chave = (v: string) => v.trim().toUpperCase();

export function useClienteMarcas() {
  const [linhas, setLinhas] = useState<ClienteMarca[]>([]);
  const [carregado, setCarregado] = useState(false);

  const [tabelaExiste, setTabelaExiste] = useState(true);

  const carregar = useCallback(async () => {
    const sb = criarClienteNavegador();
    const r = await sb.from("projetos_cliente_marca").select("id, cliente_id, marca").order("marca");
    if (r.error) {
      if (SEM_TABELA.has(r.error.code ?? "")) setTabelaExiste(false);
      setCarregado(true);
      return;
    }
    setTabelaExiste(true);
    setLinhas((r.data ?? []) as ClienteMarca[]);
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    carregar();
  }, [carregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const porCliente = useMemo(() => {
    const m = new Map<string, ClienteMarca[]>();
    for (const l of linhas) m.set(l.cliente_id, [...(m.get(l.cliente_id) ?? []), l]);
    for (const [k, v] of m) m.set(k, [...v].sort((a, b) => a.marca.localeCompare(b.marca, "pt-BR")));
    return m;
  }, [linhas]);

  const vincular = useCallback(
    async (clienteId: string, marca: string): Promise<string | null> => {
      const nome = marca.trim();
      if (!nome) return "Escolha ou digite a marca.";
      const jaTem = (porCliente.get(clienteId) ?? []).some((l) => chave(l.marca) === chave(nome));
      if (jaTem) return `Este cliente já tem a marca ${nome}.`;
      const sb = criarClienteNavegador();
      const r = await sb.from("projetos_cliente_marca").insert({ cliente_id: clienteId, marca: nome }).select("id");
      const problema = conferirEscrita(r, `vincular a marca ${nome}`);
      if (problema) return problema;
      await carregar();
      return null;
    },
    [porCliente, carregar]
  );

  const desvincular = useCallback(
    async (id: string): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const r = await sb.from("projetos_cliente_marca").delete().eq("id", id).select("id");
      const problema = conferirEscrita(r, "tirar a marca deste cliente");
      if (problema) return problema;
      await carregar();
      return null;
    },
    [carregar]
  );

  const clientesComMarca = useMemo(() => porCliente.size, [porCliente]);

  return { porCliente, clientesComMarca, carregado, tabelaExiste, vincular, desvincular, recarregar: carregar };
}

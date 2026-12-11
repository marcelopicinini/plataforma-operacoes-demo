"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";

export interface ClienteComMarcas {
  id: string;
  nome: string;
  ativo: boolean;
  marcas: string[];
}

const chave = (v: string) => v.trim().toUpperCase();

export function useClientesComMarcas() {
  const [clientes, setClientes] = useState<ClienteComMarcas[]>([]);
  const [carregado, setCarregado] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const sb = criarClienteNavegador();
      const [c, m] = await Promise.all([
        sb.from("projetos_cliente").select("id, nome, ativo").order("nome"),
        sb.from("projetos_cliente_marca").select("cliente_id, marca").order("marca"),
      ]);
      if (!vivo) return;
      const marcas = new Map<string, string[]>();
      for (const l of (m.data ?? []) as { cliente_id: string; marca: string }[]) {
        marcas.set(l.cliente_id, [...(marcas.get(l.cliente_id) ?? []), l.marca]);
      }
      setClientes(
        ((c.data ?? []) as { id: string; nome: string; ativo: boolean | null }[]).map((x) => ({
          id: x.id,
          nome: x.nome,
          ativo: x.ativo !== false,
          marcas: marcas.get(x.id) ?? [],
        }))
      );
      setCarregado(true);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const porNome = useMemo(() => new Map(clientes.map((c) => [chave(c.nome), c])), [clientes]);

  const marcasDe = useCallback((nome: string): string[] => porNome.get(chave(nome))?.marcas ?? [], [porNome]);

  const desativado = useCallback((nome: string): boolean => porNome.get(chave(nome))?.ativo === false, [porNome]);

  return { clientes, carregado, marcasDe, desativado };
}

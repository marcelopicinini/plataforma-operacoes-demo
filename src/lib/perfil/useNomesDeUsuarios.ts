"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { nomeDoEmail } from "./useMeuNome";

export function useNomesDeUsuarios(ids: (string | null | undefined)[]): Record<string, string> {
  const [nomes, setNomes] = useState<Record<string, string>>({});

  const chave = [...new Set(ids.filter((x): x is string => Boolean(x)))].sort().join(",");

  useEffect(() => {
    if (!chave) return;
    let vivo = true;
    (async () => {
      try {
        const sb = criarClienteNavegador();
        const { data } = await sb
          .from("perfis")
          .select("id, nome, email")
          .in("id", chave.split(","));
        if (!vivo) return;
        const mapa: Record<string, string> = {};
        for (const p of (data ?? []) as { id: string; nome: string | null; email: string | null }[]) {
          const nome = p.nome?.trim() || nomeDoEmail(p.email);
          if (nome) mapa[p.id] = nome;
        }
        setNomes(mapa);
      } catch {

      }
    })();
    return () => {
      vivo = false;
    };
  }, [chave]);

  return nomes;
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { lerPaginado } from "@/lib/supabase/paginar";

const INDISPONIVEL = ["42P01", "PGRST205", "42501", "42703"];

export type CampoDoVocabulario =
  | "produto"
  | "geometria"
  | "familia_base"
  | "cliente"
  | "marca"
  | "canal_venda"
  | "representante";

type Linha = { campo: string; valor: string; vezes: number };

export function maisUsado(
  linhas: Linha[],
  campo: CampoDoVocabulario
): { valor: string; unico: boolean } | null {
  const doCampo = linhas.filter((l) => l.campo === campo);
  if (doCampo.length === 0) return null;
  const topo = doCampo.reduce((a, b) => (b.vezes > a.vezes ? b : a));
  return { valor: topo.valor, unico: doCampo.length === 1 };
}

export function porUso(linhas: Linha[], campo: CampoDoVocabulario): string[] {
  return linhas
    .filter((l) => l.campo === campo)
    .sort((a, b) => b.vezes - a.vezes || a.valor.localeCompare(b.valor, "pt-BR"))
    .map((l) => l.valor);
}

export function useVocabulario() {
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [disponivel, setDisponivel] = useState(true);
  const [carregado, setCarregado] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const sb = criarClienteNavegador();

      const lido = await lerPaginado<Linha>((de, ate, contar) =>
        sb
          .from("projetos_vocabulario")
          .select("campo, valor, vezes", contar ? { count: "exact" } : undefined)
          .order("campo")
          .order("vezes", { ascending: false })

          .order("valor")
          .range(de, ate)
      );
      if (!vivo) return;
      if (!lido.ok) {

        if (INDISPONIVEL.includes(lido.erro.code ?? "")) setDisponivel(false);
        setCarregado(true);
        return;
      }
      setLinhas(lido.linhas);
      setCarregado(true);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const listas = useMemo(
    () => ({
      produtos: porUso(linhas, "produto"),
      geometrias: porUso(linhas, "geometria"),
      bases: porUso(linhas, "familia_base"),
      clientes: porUso(linhas, "cliente").sort((a, b) => a.localeCompare(b, "pt-BR")),
    }),
    [linhas]
  );

  const doCliente = useCallback(async (nome: string): Promise<Linha[] | null> => {
    const chave = nome.trim().toUpperCase();
    if (!chave) return [];
    const sb = criarClienteNavegador();

    const lido = await lerPaginado<Linha>((de, ate, contar) =>
      sb
        .from("projetos_vocabulario_por_cliente")
        .select("campo, valor, vezes", contar ? { count: "exact" } : undefined)
        .eq("cliente", chave)
        .order("campo")
        .order("valor")
        .range(de, ate)
    );
    if (!lido.ok) return null;
    return lido.linhas;
  }, []);

  return { listas, linhas, doCliente, disponivel, carregado };
}

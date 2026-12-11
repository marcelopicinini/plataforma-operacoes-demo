"use client";

import { useCallback, useEffect, useState } from "react";
import { ItemProgramacao, MaquinaProgramacao } from "./parse";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { useAoVoltar } from "@/lib/app/useAoVoltar";

export type Publicacao = {

  em: string | null;

  maquinas: number;

  por: string | null;

  colunaFalta: boolean;

  porCentro: Record<string, { em: string | null; por: string | null }>;
};

export function useProgramacao() {
  const [maquinas, setMaquinas] = useState<MaquinaProgramacao[]>([]);
  const [importadoEm, setImportadoEm] = useState<string | null>(null);

  const [importadoEmIso, setImportadoEmIso] = useState<string | null>(null);
  const [publicacao, setPublicacao] = useState<Publicacao>({
    em: null,
    maquinas: 0,
    por: null,
    colunaFalta: false,
    porCentro: {},
  });
  const [carregado, setCarregado] = useState(false);

  const [lidoEm, setLidoEm] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();

    const COM = "centro, descricao, itens, importado_em, publicado_em, publicado_por";
    const SEM = "centro, descricao, itens, importado_em";
    let linhas: Record<string, unknown>[] = [];
    let faltaColuna = false;

    const completo = await supabase
      .from("programacao_pcp")
      .select(COM)
      .order("descricao", { ascending: true });
    if (completo.error?.code === "42703") {
      faltaColuna = true;
      const antigo = await supabase
        .from("programacao_pcp")
        .select(SEM)
        .order("descricao", { ascending: true });
      if (antigo.error) {
        setErro(antigo.error.message);
        setCarregado(true);
        return;
      }
      linhas = (antigo.data ?? []) as Record<string, unknown>[];
    } else if (completo.error) {
      setErro(completo.error.message);
      setCarregado(true);
      return;
    } else {
      linhas = (completo.data ?? []) as unknown as Record<string, unknown>[];
    }

    setErro(null);
    const lista: MaquinaProgramacao[] = linhas.map((r) => ({
      centro: r.centro as string,
      descricao: r.descricao as string,
      itens: (r.itens as ItemProgramacao[]) ?? [],
    }));
    setMaquinas(lista);

    const maxIso = linhas.reduce(
      (mx, r) => ((r.importado_em as string) > mx ? (r.importado_em as string) : mx),
      ""
    );
    setImportadoEm(maxIso ? new Date(maxIso).toLocaleString("pt-BR") : null);
    setImportadoEmIso(maxIso || null);

    let ultima = "";
    let porUltima: string | null = null;
    let comCarimbo = 0;
    const porCentro: Record<string, { em: string | null; por: string | null }> = {};
    for (const r of linhas) {
      const centro = r.centro as string;
      const em = (r.publicado_em as string | null) ?? null;
      const por = (r.publicado_por as string | null) ?? null;
      porCentro[centro] = { em, por };
      if (!em) continue;
      comCarimbo++;
      if (em > ultima) {
        ultima = em;
        porUltima = por;
      }
    }
    setPublicacao({
      em: ultima || null,
      maquinas: comCarimbo,
      por: porUltima,
      colunaFalta: faltaColuna,
      porCentro,
    });

    setLidoEm(Date.now());
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  useAoVoltar(recarregar);

  return {
    maquinas,
    importadoEm,
    importadoEmIso,
    publicacao,
    lidoEm,
    carregado,
    erro,
    recarregar,
  };
}

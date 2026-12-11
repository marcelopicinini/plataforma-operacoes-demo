"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { REGRA_PADRAO, type RegraEtiqueta } from "./etiqueta";

const TABELA_AUSENTE = "PGRST205";

type LinhaRegra = {
  id: string;
  cliente: string | null;
  por_prancheta: number;
  por_prova: number;
  extras: number;
  observacao: string | null;
  mostrar_geometria?: boolean | null;
};

const COLUNAS = "id, cliente, por_prancheta, por_prova, extras, observacao";
const COLUNA_AUSENTE = "42703";

export type RegraComId = RegraEtiqueta & { id: string; observacao: string | null };

export function useRegrasEtiqueta() {
  const [regras, setRegras] = useState<RegraComId[]>([]);
  const [existeTabela, setExisteTabela] = useState(true);

  const [semColunaDaGeometria, setSemColunaDaGeometria] = useState(false);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const ler = useCallback(async () => {
    const supabase = criarClienteNavegador();
    const ler162 = () =>
      supabase
        .from("projetos_regra_etiqueta")
        .select(`${COLUNAS}, mostrar_geometria`)
        .eq("ativo", true)

        .order("cliente", { ascending: true, nullsFirst: true });
    const comGeometria = await ler162();
    let data: LinhaRegra[] | null = (comGeometria.data ?? null) as LinhaRegra[] | null;
    let error: { code?: string; message: string } | null = comGeometria.error;
    if (comGeometria.error?.code === COLUNA_AUSENTE) {
      setSemColunaDaGeometria(true);
      const semGeometria = await supabase
        .from("projetos_regra_etiqueta")
        .select(COLUNAS)
        .eq("ativo", true)
        .order("cliente", { ascending: true, nullsFirst: true });
      data = (semGeometria.data ?? null) as LinhaRegra[] | null;
      error = semGeometria.error;
    } else if (!comGeometria.error) {
      setSemColunaDaGeometria(false);
    }

    if (error) {
      if (error.code === TABELA_AUSENTE) {
        setExisteTabela(false);
        setRegras([]);
      } else {
        setErro(error.message);
      }
      setCarregado(true);
      return;
    }

    setRegras(
      (data ?? []).map((l) => {
        const r = l as LinhaRegra;
        return {
          id: r.id,
          cliente: r.cliente,
          porPrancheta: r.por_prancheta,
          porProva: r.por_prova,
          extras: r.extras,
          observacao: r.observacao,

          mostrarGeometria: r.mostrar_geometria !== false,
        };
      })
    );
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    ler();
  }, [ler]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const gravar = useCallback(
    async (r: { cliente: string | null; porPrancheta: number; porProva: number; extras: number; observacao?: string | null; mostrarGeometria?: boolean }) => {
      setErro(null);
      const supabase = criarClienteNavegador();
      const linha: Record<string, unknown> = {
        cliente: r.cliente?.trim() || null,
        por_prancheta: Math.max(0, Math.round(r.porPrancheta)),
        por_prova: Math.max(0, Math.round(r.porProva)),
        extras: Math.max(0, Math.round(r.extras)),
        observacao: r.observacao ?? null,
        ativo: true,
      };

      if (!semColunaDaGeometria) linha.mostrar_geometria = r.mostrarGeometria !== false;
      const { error } = await supabase.from("projetos_regra_etiqueta").upsert(linha, { onConflict: "empresa_id,cliente" });
      if (error) {
        setErro(error.message);
        return false;
      }
      await ler();
      return true;
    },
    [ler, semColunaDaGeometria]
  );

  const apagar = useCallback(
    async (id: string) => {
      const alvo = regras.find((r) => r.id === id);
      if (!alvo || alvo.cliente === null) return false;
      setErro(null);
      const supabase = criarClienteNavegador();
      const { error } = await supabase.from("projetos_regra_etiqueta").delete().eq("id", id);
      if (error) {
        setErro(error.message);
        return false;
      }
      await ler();
      return true;
    },
    [regras, ler]
  );

  const paraCalculo: RegraEtiqueta[] = existeTabela && regras.length > 0 ? regras : [REGRA_PADRAO];

  return { regras, paraCalculo, existeTabela, semColunaDaGeometria, carregado, erro, gravar, apagar };
}

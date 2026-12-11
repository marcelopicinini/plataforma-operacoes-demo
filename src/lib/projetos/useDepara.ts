"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";

const INDISPONIVEL = ["42P01", "PGRST205", "42501", "42703"];

export type Depara = {
  id: string;
  familia: string;

  geometria: string | null;

  geometrias: string[];
  base: string | null;
  observacao: string | null;
};

export type GeometriaDoDepara = { id: string; depara_id: string; geometria: string };

const chave = (s: string) => s.trim().toLowerCase();

export function useDepara() {
  const [regras, setRegras] = useState<Depara[]>([]);
  const [linhasDeGeometria, setLinhasDeGeometria] = useState<GeometriaDoDepara[]>([]);
  const [existeTabela, setExisteTabela] = useState(true);

  const [existeTabelaDeGeometrias, setExisteTabelaDeGeometrias] = useState(true);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const ler = useCallback(async () => {
    const sb = criarClienteNavegador();
    const { data, error } = await sb
      .from("projetos_depara")
      .select("id, familia, geometria, base, observacao")
      .eq("ativo", true)
      .order("familia");
    if (error) {
      if (INDISPONIVEL.includes(error.code ?? "")) setExisteTabela(false);
      else setErro(error.message);
      setCarregado(true);
      return;
    }

    const est = await sb.from("projetos_depara_geometria").select("id, depara_id, geometria").order("geometria");
    const semTabela = !!est.error && INDISPONIVEL.includes(est.error.code ?? "");
    setExisteTabelaDeGeometrias(!semTabela);
    const linhas = (est.error ? [] : (est.data ?? [])) as GeometriaDoDepara[];
    setLinhasDeGeometria(linhas);

    const porDepara = new Map<string, string[]>();
    for (const l of linhas) porDepara.set(l.depara_id, [...(porDepara.get(l.depara_id) ?? []), l.geometria]);

    setRegras(
      ((data ?? []) as Omit<Depara, "geometrias">[]).map((r) => ({
        ...r,

        geometrias: porDepara.get(r.id) ?? (r.geometria?.trim() ? [r.geometria.trim()] : []),
      }))
    );
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    ler();
  }, [ler]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const paraFamilia = useCallback(
    (familia: string | null | undefined): Depara | null => {
      if (!familia) return null;
      const k = chave(familia);
      return regras.find((r) => chave(r.familia) === k) ?? null;
    },
    [regras]
  );

  const gravar = useCallback(
    async (r: { familia: string; geometria: string; base: string; observacao?: string }) => {
      const familia = r.familia.trim();
      if (!familia) return "Escolha a família.";
      setErro(null);
      const sb = criarClienteNavegador();

      const jaTem = regras.find((x) => chave(x.familia) === chave(familia));
      const { error } = await sb.from("projetos_depara").upsert(
        {
          ...(jaTem ? { id: jaTem.id } : {}),
          familia: jaTem ? jaTem.familia : familia,
          geometria: r.geometria.trim() || null,
          base: r.base.trim() || null,
          observacao: r.observacao?.trim() || null,
          ativo: true,
        },
        { onConflict: "empresa_id,familia" }
      );
      if (error) {
        setErro(error.message);
        return error.message;
      }
      await ler();
      return null;
    },
    [regras, ler]
  );

  const acrescentarGeometria = useCallback(
    async (deparaId: string, geometria: string): Promise<string | null> => {
      const nome = geometria.trim();
      if (!nome) return "Escolha ou digite a geometria.";
      if (!existeTabelaDeGeometrias) return "Falta rodar a migração supabase/168: até lá cada família tem uma geometria só.";
      const daFamilia = linhasDeGeometria.filter((l) => l.depara_id === deparaId);
      if (daFamilia.some((l) => chave(l.geometria) === chave(nome))) return `Esta família já tem a geometria ${nome}.`;
      const sb = criarClienteNavegador();
      const r = await sb.from("projetos_depara_geometria").insert({ depara_id: deparaId, geometria: nome }).select("id");
      const problema = conferirEscrita(r, `acrescentar a geometria ${nome}`);
      if (problema) return problema;
      await ler();
      return null;
    },
    [existeTabelaDeGeometrias, linhasDeGeometria, ler]
  );

  const tirarGeometria = useCallback(
    async (id: string): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const r = await sb.from("projetos_depara_geometria").delete().eq("id", id).select("id");
      const problema = conferirEscrita(r, "tirar a geometria");
      if (problema) return problema;
      await ler();
      return null;
    },
    [ler]
  );

  const geometriasDe = useCallback(
    (deparaId: string) => linhasDeGeometria.filter((l) => l.depara_id === deparaId),
    [linhasDeGeometria]
  );

  const apagar = useCallback(
    async (id: string) => {
      setErro(null);
      const sb = criarClienteNavegador();
      const { error } = await sb.from("projetos_depara").delete().eq("id", id);
      if (error) {
        setErro(error.message);
        return false;
      }
      await ler();
      return true;
    },
    [ler]
  );

  return {
    regras, paraFamilia, existeTabela, carregado, erro, gravar, apagar,
    geometriasDe, acrescentarGeometria, tirarGeometria, existeTabelaDeGeometrias,
  };
}

"use client";

import { useCallback, useMemo } from "react";
import { esquecerSessao } from "./sessaoDoNavegador";
import { useSessao } from "./useSessao";
import { usePapel } from "./usePapel";
import { CATALOGO } from "./catalogo";

export type LinhaPermissao = { recurso: string; ver: boolean; editar: boolean };

const SEM_PERMISSAO: LinhaPermissao[] = [];

export function usePermissoes() {
  const { papel, carregado: papelCarregado } = usePapel();
  const { sessao, carregado } = useSessao();

  const linhas: LinhaPermissao[] = sessao?.permissoes ?? SEM_PERMISSAO;
  const temGrupo = sessao?.temGrupo ?? false;

  const recarregar = useCallback(async () => {
    esquecerSessao();
  }, []);

  return useMemo(() => {
    const mapa = new Map(linhas.map((l) => [l.recurso, l]));

    const podeVer = (recursoId: string): boolean => {
      if (papel === "admin") return true;
      return temGrupo && mapa.get(recursoId)?.ver === true;
    };

    const podeEditar = (recursoId: string): boolean => {
      if (papel === "admin") return true;
      return temGrupo && mapa.get(recursoId)?.editar === true;
    };

    const podeVerModulo = (moduloId: string): boolean => {

      if (!moduloId) return true;
      const mod = CATALOGO.find((m) => m.id === moduloId);
      if (!mod || !mod.disponivel) return false;
      if (papel === "admin") return true;

      if (mod.recursos.length === 0) return false;
      return mod.recursos.some((r) => podeVer(r.id));
    };

    return {
      papel,
      linhas,

      temGrupo,
      carregado: carregado && papelCarregado,
      podeVer,
      podeEditar,
      podeVerModulo,
      recarregar,
    };
  }, [linhas, temGrupo, papel, carregado, papelCarregado, recarregar]);
}

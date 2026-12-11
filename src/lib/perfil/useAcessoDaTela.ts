"use client";

import { usePermissoes } from "./usePermissoes";
import type { Papel } from "./usePapel";

export type AcessoDaTela = {

  carregado: boolean;

  podeVer: boolean;

  podeEditar: boolean;
};

export function useAcessoDaTela(recurso: string, papeisLegado: Papel[]): AcessoDaTela {
  const { papel, temGrupo, carregado, podeVer, podeEditar } = usePermissoes();

  if (!carregado) return { carregado: false, podeVer: false, podeEditar: false };
  if (papel === "admin") return { carregado: true, podeVer: true, podeEditar: true };

  if (temGrupo) {
    return { carregado: true, podeVer: podeVer(recurso), podeEditar: podeEditar(recurso) };
  }

  void papeisLegado;
  return { carregado: true, podeVer: false, podeEditar: false };
}

export function useAcessoDoModulo(modulo: string, papeisLegado: Papel[]): AcessoDaTela {
  const { papel, temGrupo, carregado, podeVerModulo } = usePermissoes();

  if (!carregado) return { carregado: false, podeVer: false, podeEditar: false };
  if (papel === "admin") return { carregado: true, podeVer: true, podeEditar: true };

  if (temGrupo) {
    const ver = podeVerModulo(modulo);

    return { carregado: true, podeVer: ver, podeEditar: false };
  }

  void papeisLegado;
  return { carregado: true, podeVer: false, podeEditar: false };
}

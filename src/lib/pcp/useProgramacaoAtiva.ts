"use client";

import { useMemo } from "react";
import { concluidasQueValem, semAsConcluidasPeloPcp } from "./concluidaPeloPcp";
import { useProgramacao, type Publicacao } from "./useProgramacao";
import { useSequencia } from "./useSequencia";
import type { MaquinaProgramacao } from "./parse";

export type FonteProgramacao = "plataforma" | "erp" | "vazio";

export const PLATAFORMA_E_OFICIAL = false;

export type ProgramacaoAtiva = {
  maquinas: MaquinaProgramacao[];
  importadoEm: string | null;
  importadoEmIso: string | null;

  publicacao: Publicacao;

  lidoEm: number | null;
  carregado: boolean;
  erro: string | null;
  fonte: FonteProgramacao;
  recarregar: () => Promise<void>;
};

export function useProgramacaoAtiva(): ProgramacaoAtiva {
  const erp = useProgramacao();
  const plataforma = useSequencia();

  const temPlataforma = PLATAFORMA_E_OFICIAL && plataforma.maquinas.length > 0;
  const carregado = erp.carregado && plataforma.carregado;

  const concluidas = useMemo(
    () => concluidasQueValem(plataforma.concluidasPeloPcp, erp.importadoEmIso),
    [plataforma.concluidasPeloPcp, erp.importadoEmIso]
  );
  const maquinasDoTxt = useMemo(() => semAsConcluidasPeloPcp(erp.maquinas, concluidas), [erp.maquinas, concluidas]);

  const erro = temPlataforma ? plataforma.erro : erp.erro;

  const recarregar = async () => {
    await Promise.all([erp.recarregar(), plataforma.recarregar()]);
  };

  if (temPlataforma) {
    return {
      maquinas: plataforma.maquinas,
      importadoEm: erp.importadoEm,
      importadoEmIso: erp.importadoEmIso,
      publicacao: erp.publicacao,
      lidoEm: erp.lidoEm,
      carregado,
      erro,
      fonte: "plataforma",
      recarregar,
    };
  }

  return {
    maquinas: maquinasDoTxt,
    importadoEm: erp.importadoEm,
    importadoEmIso: erp.importadoEmIso,
    publicacao: erp.publicacao,
    lidoEm: erp.lidoEm,
    carregado,
    erro,
    fonte: maquinasDoTxt.length > 0 ? "erp" : "vazio",
    recarregar,
  };
}


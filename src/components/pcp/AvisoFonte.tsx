"use client";

import { useEffect, useState } from "react";
import type { ProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { estadoDaFonte, idadeDaLeitura } from "@/lib/pcp/fonteDaProgramacao";
import { idadeDoDado } from "@/lib/pcp/idade";
import { useNomesDeUsuarios } from "@/lib/perfil/useNomesDeUsuarios";

export function AvisoFonte({ prog }: { prog: ProgramacaoAtiva }) {
  const { maquinas, importadoEm, importadoEmIso, publicacao, lidoEm } = prog;

  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const quem = useNomesDeUsuarios(publicacao.por ? [publicacao.por] : []);
  const e = estadoDaFonte(
    maquinas.length > 0,
    importadoEmIso ?? null,
    publicacao,
    publicacao.por ? quem[publicacao.por] ?? null : null
  );
  if (e.quemManda === "vazio") return null;

  const daPlataforma = e.quemManda === "plataforma";

  const idade = daPlataforma ? null : idadeDoDado(importadoEmIso);
  const leitura = idadeDaLeitura(lidoEm, agora);

  const tomDoSelo = daPlataforma
    ? "text-teal-700 ring-teal-300 dark:text-teal-300 dark:ring-teal-800"
    : e.quemManda === "nao-sei" || e.publicacaoSobrescrita
      ? "text-amber-700 ring-amber-300 dark:text-amber-300 dark:ring-amber-800"
      : "text-slate-500 ring-slate-300 dark:text-slate-300 dark:ring-slate-700";

  return (
    <p className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
      <span className={`rounded px-1.5 py-0.5 font-medium ring-1 ${tomDoSelo}`}>{e.selo}</span>
      {idade && idade.nivel !== "recente" && (
        <span
          className={`rounded px-1.5 py-0.5 font-medium ring-1 ${
            idade.nivel === "velho"
              ? "text-red-700 ring-red-300 dark:text-red-300 dark:ring-red-800"
              : "text-amber-700 ring-amber-300 dark:text-amber-300 dark:ring-amber-800"
          }`}
        >
          {idade.rotulo}
        </span>
      )}
      <span className={e.publicacaoSobrescrita ? "text-amber-600 dark:text-amber-400" : undefined}>
        {e.frase}
      </span>

      {leitura && (
        <span className="text-slate-500" title="A tela relê sozinha quando você volta para esta aba. Clique para reler agora.">
          · {leitura}
        </span>
      )}
      <button
        type="button"
        onClick={() => void prog.recarregar()}
        className="underline hover:text-slate-300"
      >
        reler agora
      </button>
      {importadoEm === null && <span>Sem data de importação.</span>}
    </p>
  );
}

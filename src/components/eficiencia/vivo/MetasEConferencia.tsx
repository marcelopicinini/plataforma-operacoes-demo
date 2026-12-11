"use client";

import { useState } from "react";
import MetasGestao from "./MetasGestao";
import ConferenciaDaMeta from "./ConferenciaDaMeta";

type Qual = "cadastro" | "conferencia";

export default function MetasEConferencia() {
  const [qual, setQual] = useState<Qual>("cadastro");
  const ABAS: [Qual, string, string][] = [
    ["cadastro", "Cadastro das metas", "Os tempos-meta por máquina, com o medido do MES ao lado."],
    [
      "conferencia",
      "Conferir o dia",
      "A sequência de hoje calculada com as metas, linha a linha, para somar junto.",
    ],
  ];
  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {ABAS.map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            onClick={() => setQual(id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${
              qual === id
                ? "border-teal-500 text-teal-700 dark:text-teal-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {rotulo}
          </button>
        ))}
      </nav>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {ABAS.find(([id]) => id === qual)?.[2]}
      </p>

      <div hidden={qual !== "cadastro"}>
        <MetasGestao />
      </div>
      <div hidden={qual !== "conferencia"}>
        <ConferenciaDaMeta />
      </div>
    </div>
  );
}

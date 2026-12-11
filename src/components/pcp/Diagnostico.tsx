"use client";

import { useState } from "react";
import Sequenciamento, { type Filtro } from "./Sequenciamento";
import AnaliseDesempenho from "./AnaliseDesempenho";
import VisaoGantt from "./VisaoGantt";
import { Glossario } from "./Glossario";

import type { Vista } from "@/lib/pcp/filtros";

export default function Diagnostico({
  inicial = "op",
  filtroInicial,
}: {
  inicial?: Vista;

  filtroInicial?: Filtro;
}) {
  const [vista, setVista] = useState<Vista>(inicial);

  const abas: { id: Vista; rotulo: string; sub: string }[] = [
    {
      id: "op",
      rotulo: "Por OP",
      sub: "o caminho de cada OP pela fábrica, e quem a segura",
    },
    {
      id: "maquina",
      rotulo: "Por máquina",
      sub: "o que acontece dentro de cada máquina",
    },
    {
      id: "gantt",
      rotulo: "Linha do tempo (Gantt)",
      sub: "todas as máquinas na mesma linha do tempo",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {abas.map((a) => (
          <button
            key={a.id}
            onClick={() => setVista(a.id)}
            className={`rounded-lg border px-4 py-2 text-left transition ${
              vista === a.id
                ? "border-teal-500 bg-teal-50 dark:bg-teal-500/10"
                : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
            }`}
          >
            <span
              className={`block text-sm font-medium ${
                vista === a.id
                  ? "text-teal-700 dark:text-teal-300"
                  : "text-slate-700 dark:text-slate-200"
              }`}
            >
              {a.rotulo}
            </span>
            <span className="block text-xs text-slate-400">{a.sub}</span>
          </button>
        ))}
      </div>

      <Glossario
        termos={
          vista === "op"
            ? [
                "Datas impossíveis entre máquinas",
                "Fila fora de ordem",
                "Data de entrega impossível",
                "Prazo já vencido",
                "Passa por +1 máquina",
                "Gargalo da OP",
              ]
            : vista === "maquina"
              ? [
                  "Risco de entrega",
                  "Setup x parada",
                  "Setups evitáveis",
                  "Carga por dia",
                ]
              : ["Data de entrega impossível", "Setup x parada"]
        }
      />

      {vista === "op" ? (
        <Sequenciamento filtroInicial={filtroInicial} />
      ) : vista === "maquina" ? (
        <AnaliseDesempenho />
      ) : (
        <VisaoGantt />
      )}
    </div>
  );
}

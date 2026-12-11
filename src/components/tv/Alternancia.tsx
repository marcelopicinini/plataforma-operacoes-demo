"use client";

import { useEffect, useState } from "react";
import PainelLinha from "./PainelLinha";
import PainelFabrica from "./PainelFabrica";
import BotaoTelaCheia from "./BotaoTelaCheia";
import CaberNaTela from "./CaberNaTela";

const SEGUNDOS_MAQUINA = 180;
const SEGUNDOS_FABRICA = 60;

const SEGUNDOS_PAUSA_APOS_CLIQUE = 600;

export default function Alternancia({ maquina }: { maquina: string }) {
  const [mostrando, setMostrando] = useState<"maquina" | "fabrica">("maquina");

  const [fixada, setFixada] = useState(false);

  const [cliques, setCliques] = useState(0);

  useEffect(() => {
    const espera = fixada
      ? SEGUNDOS_PAUSA_APOS_CLIQUE * 1000
      : (mostrando === "maquina" ? SEGUNDOS_MAQUINA : SEGUNDOS_FABRICA) * 1000;
    const t = setTimeout(() => {

      if (fixada) setFixada(false);
      else setMostrando((m) => (m === "maquina" ? "fabrica" : "maquina"));
    }, espera);
    return () => clearTimeout(t);

  }, [mostrando, fixada, cliques]);

  function escolher(qual: "maquina" | "fabrica") {
    setMostrando(qual);
    setFixada(true);
    setCliques((n) => n + 1);
  }

  return (
    <div className="relative h-screen flex-1 overflow-hidden">

      <div className="absolute top-2 right-3 z-20 flex items-center gap-2">
        {fixada && (
          <span
            className="text-xs text-slate-500"
            title={`A alternância automática volta em até ${Math.round(SEGUNDOS_PAUSA_APOS_CLIQUE / 60)} min.`}
          >
            fixada
          </span>
        )}
        {(
          [
            ["maquina", maquina],
            ["fabrica", "a fábrica"],
          ] as const
        ).map(([qual, rotulo]) => (
          <button
            key={qual}
            type="button"
            onClick={() => escolher(qual)}
            title={`Mostrar ${rotulo}`}
            className="p-2"
          >
            <span
              className={`block h-2.5 w-8 rounded-full transition ${
                mostrando === qual ? "bg-teal-400" : "bg-slate-700 hover:bg-slate-500"
              }`}
            />
          </button>
        ))}
        <BotaoTelaCheia />
      </div>

      <div className={mostrando === "maquina" ? "flex h-full flex-col" : "hidden"}>
        <CaberNaTela ativo={mostrando === "maquina"}>
          <PainelLinha maquina={maquina} />
        </CaberNaTela>
      </div>
      <div className={mostrando === "fabrica" ? "flex h-full flex-col" : "hidden"}>
        <CaberNaTela ativo={mostrando === "fabrica"}>
          <PainelFabrica />
        </CaberNaTela>
      </div>
    </div>
  );
}

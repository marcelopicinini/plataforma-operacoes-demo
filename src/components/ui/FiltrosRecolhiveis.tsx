"use client";

import { useState, type ReactNode } from "react";

export function BotaoDosFiltros({ ativos, aberto, alternar }: { ativos: number; aberto: boolean; alternar: () => void }) {
  return (
    <button
      type="button"
      onClick={alternar}
      aria-expanded={aberto}
      className={`flex min-h-11 items-center justify-between gap-2 rounded-md border px-3 text-sm font-medium transition lg:hidden ${
        ativos
          ? "border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
          : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
      }`}
    >
      <span>Filtros{ativos ? ` (${ativos})` : ""}</span>
      <span aria-hidden className={`transition ${aberto ? "rotate-180" : ""}`}>▾</span>
    </button>
  );
}

export function classeDosFiltros(aberto: boolean): string {
  return aberto ? "" : "max-lg:hidden";
}

export default function FiltrosRecolhiveis({ ativos, children }: { ativos: number; children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <BotaoDosFiltros ativos={ativos} aberto={aberto} alternar={() => setAberto((v) => !v)} />
      <div className={`flex flex-col gap-3 lg:contents ${classeDosFiltros(aberto)}`}>{children}</div>
    </>
  );
}

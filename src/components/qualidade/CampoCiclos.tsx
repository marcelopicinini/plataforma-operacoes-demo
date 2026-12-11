"use client";

import { useState } from "react";

export default function CampoCiclos({
  previsto,
  valor,
  onChange,
  disabled = false,
}: {
  previsto: number | null | undefined;

  valor: string;
  onChange: (valor: string) => void;
  disabled?: boolean;
}) {
  const [abrir, setAbrir] = useState(false);
  const rodouOPrevisto = previsto != null && (valor === "" || Number(valor) === previsto);
  if (rodouOPrevisto && !abrir) {
    return (
      <div className="mb-1 flex items-center gap-2 text-xs">
        <span className="font-medium text-slate-600 dark:text-slate-300">{previsto.toLocaleString("pt-BR")} ciclos</span>
        {!disabled && (
          <button
            type="button"
            onClick={() => setAbrir(true)}
            className="text-slate-400 underline decoration-dotted hover:text-teal-600 dark:hover:text-teal-400"
            title="O ensaio rodou outro número de ciclos (o corpo de prova quebrou antes, por exemplo)"
          >
            outro número
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="mb-1 flex items-center gap-1">
      <input
        inputMode="numeric"
        value={valor}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        disabled={disabled}
        placeholder="ciclos"
        title="Ciclos efetivamente rodados. Registro: quem aprova ou reprova é a escala."
        className="w-20 rounded border border-slate-300 px-1 py-0.5 text-sm outline-none focus:border-teal-500 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-950"
      />
      <span className="text-xs text-slate-400">
        ciclos
        {previsto != null && ` (previsto ${previsto.toLocaleString("pt-BR")})`}
      </span>
    </div>
  );
}

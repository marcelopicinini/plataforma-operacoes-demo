"use client";

import { useEffect, useState } from "react";

export function ControleCorte({
  op,
  qtd,
  corte,
  calculado,
  disabled = false,
  onMarcar,
  onDesmarcar,
}: {
  op: string;
  qtd: number;
  corte: { pecasParaAmanha: number } | null;

  calculado: { dia: number; fim: string } | null;
  disabled?: boolean;
  onMarcar: (op: string, pecas: number, calculado: { dia: number; fim: string }) => void;
  onDesmarcar: (op: string) => void;
}) {
  const gravado = corte?.pecasParaAmanha ?? 0;
  const [pecas, setPecas] = useState<string>(String(gravado));

  const [confirmou, setConfirmou] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setPecas(String(gravado));
  }, [gravado]);

  /* eslint-enable react-hooks/set-state-in-effect */
  function gravar() {
    const n = Math.max(0, Math.min(qtd, Math.round(Number(pecas) || 0)));
    setPecas(String(n));
    if (!calculado) return;
    if (n !== gravado) onMarcar(op, n, calculado);
    setConfirmou(true);
    setTimeout(() => setConfirmou(false), 1200);
  }

  if (!corte) {
    return (
      <button
        type="button"
        onClick={() => calculado && onMarcar(op, 0, calculado)}
        disabled={disabled || !calculado}
        className="rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-500 transition hover:border-amber-500 hover:text-amber-700 disabled:opacity-40 dark:border-slate-600 dark:text-slate-400 dark:hover:text-amber-400"
        title="Marcar esta OP como a última do dia. A estimativa passa a obedecer, aqui, no Visualizar, na impressão, na tela da máquina e no Gantt."
      >
        fecha o dia
      </button>
    );
  }

  return (
    <span className="flex items-center gap-1.5">
      <SeloFimDeDia pecasParaAmanha={0} />
      <input
        type="number"
        min={0}
        max={qtd}
        step={100}
        value={pecas}
        disabled={disabled}
        onChange={(e) => setPecas(e.target.value)}
        onBlur={gravar}
        onKeyDown={(e) => {

          if (e.key === "Enter") {
            e.preventDefault();
            gravar();
          }

          if (e.key === "Escape") setPecas(String(gravado));
        }}
        className={`w-20 rounded border bg-white px-1.5 py-0.5 text-right text-[11px] text-slate-800 transition dark:bg-slate-900 dark:text-slate-100 ${
          confirmou
            ? "border-teal-500 ring-1 ring-teal-400/60"
            : "border-slate-300 dark:border-slate-600"
        }`}
        title={`Peças desta OP que passam para o dia seguinte. 0 = ela fecha o dia inteira. Máximo ${qtd.toLocaleString("pt-BR")} pç. Enter grava.`}
      />
      <span
        className={`text-[10px] transition ${
          confirmou ? "font-medium text-teal-600 dark:text-teal-400" : "text-slate-400"
        }`}
      >
        {confirmou ? "salvo" : "pç amanhã"}
      </span>
      <button
        type="button"
        onClick={() => onDesmarcar(op)}
        disabled={disabled}
        className="px-1 text-[11px] text-slate-400 transition hover:text-red-600 disabled:opacity-40 dark:hover:text-red-400"
        title="Tirar a marca e voltar ao cálculo da plataforma"
      >
        ×
      </button>
    </span>
  );
}

export function SeloFimDeDia({
  pecasParaAmanha,
  claro = false,
}: {
  pecasParaAmanha: number;
  claro?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
        claro
          ? "bg-amber-500/25 text-amber-200"
          : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
      }`}
      title={
        pecasParaAmanha > 0
          ? `O analista marcou: o dia fecha dentro desta OP, e ${pecasParaAmanha.toLocaleString("pt-BR")} pç dela passam para o dia seguinte. Marcado na aba Sequenciar.`
          : "O analista marcou: esta OP fecha o dia."
      }
    >
      fecha o dia
      {pecasParaAmanha > 0 && (
        <span className="ml-1 font-normal normal-case tracking-normal">
          · {pecasParaAmanha.toLocaleString("pt-BR")} pç amanhã
        </span>
      )}
    </span>
  );
}

"use client";

export default function Contador({
  valor,
  onChange,
  min = 0,
  max = 99,
  passo = 1,
  sufixo,
  disabled,
}: {

  valor: string;
  onChange: (v: string) => void;
  min?: number;
  max?: number;
  passo?: number;
  sufixo?: string;
  disabled?: boolean;
}) {
  const n = Number(valor);
  const atual = Number.isFinite(n) && valor.trim() !== "" ? n : null;

  const ajustar = (delta: number) => {

    const base = atual ?? (delta > 0 ? min - passo : min);
    const novo = Math.min(max, Math.max(min, base + delta));
    onChange(String(novo));
  };

  const botao =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-300 text-base font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => ajustar(-passo)}
        disabled={disabled || (atual !== null && atual <= min)}
        className={botao}
        aria-label="diminuir"
      >
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={valor}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}

        className="h-9 w-16 appearance-none rounded-md border border-slate-300 px-2 text-center text-sm tabular-nums text-slate-900 focus:border-teal-500 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => ajustar(passo)}
        disabled={disabled || (atual !== null && atual >= max)}
        className={botao}
        aria-label="aumentar"
      >
        +
      </button>
      {sufixo && <span className="ml-0.5 text-xs text-slate-400">{sufixo}</span>}
    </div>
  );
}

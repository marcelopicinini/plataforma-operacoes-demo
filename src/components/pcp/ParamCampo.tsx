"use client";

export function ParamCampo({
  rotulo,
  sufixo,
  valor,
  editavel,
  onChange,
  onBlur,
}: {
  rotulo: string;
  sufixo: string;
  valor: number;
  editavel: boolean;
  onChange: (v: number) => void;
  onBlur: () => void;
}) {
  if (!editavel) {
    return (
      <span>
        {rotulo}: <strong>{valor}</strong> {sufixo}
      </span>
    );
  }
  return (
    <label className="flex items-center gap-1">
      {rotulo}:
      <input
        type="number"
        step="0.1"
        min="0"
        value={valor}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        onBlur={onBlur}
        className="w-20 rounded border border-slate-300 px-1 py-0.5 text-right text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
      {sufixo}
    </label>
  );
}

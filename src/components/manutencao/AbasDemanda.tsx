"use client";

export type AbaDemanda = "manutencao" | "preventiva";

const ABAS: { id: AbaDemanda; rotulo: string; sub: string }[] = [
  {
    id: "manutencao",
    rotulo: "Demandas de manutenção",
    sub: "o que quebrou, predial e melhorias",
  },
  {
    id: "preventiva",
    rotulo: "Demandas de preventiva",
    sub: "o que estava planejado para o mês",
  },
];

export default function AbasDemanda({
  aba,
  onTrocar,
  contagem,
}: {
  aba: AbaDemanda;
  onTrocar: (a: AbaDemanda) => void;

  contagem: Record<AbaDemanda, number>;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {ABAS.map((a) => (
        <button
          key={a.id}
          type="button"
          onClick={() => onTrocar(a.id)}
          aria-pressed={aba === a.id}
          className={`rounded-lg border px-4 py-2 text-left transition ${
            aba === a.id
              ? "border-teal-500 bg-teal-50 dark:bg-teal-500/10"
              : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
          }`}
        >
          <span
            className={`block text-sm font-medium ${
              aba === a.id
                ? "text-teal-700 dark:text-teal-300"
                : "text-slate-700 dark:text-slate-200"
            }`}
          >
            {a.rotulo}

            <span className="ml-2 font-normal text-slate-400">
              {contagem[a.id]}
            </span>
          </span>
          <span className="block text-xs text-slate-400">{a.sub}</span>
        </button>
      ))}
    </div>
  );
}

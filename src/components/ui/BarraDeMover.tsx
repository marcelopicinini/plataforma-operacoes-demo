"use client";

import { useEffect } from "react";

export type AcaoDeMover = { rotulo: string; direcao: number; titulo: string; tecla: string };

export const ACOES: AcaoDeMover[] = [
  { rotulo: "⇈ topo", direcao: 0, titulo: "põe a leva no início da fila", tecla: "Alt+Home" },
  { rotulo: "↑ sobe", direcao: -1, titulo: "sobe uma posição", tecla: "Alt+↑" },
  { rotulo: "↓ desce", direcao: 1, titulo: "desce uma posição", tecla: "Alt+↓" },
  { rotulo: "⇊ fim", direcao: Infinity, titulo: "manda a leva para o fim", tecla: "Alt+End" },
];

export default function BarraDeMover({
  quantas,
  fila,
  posicoes,
  total,
  podeEditar,
  ocupado,
  onMover,
  onLimpar,
}: {
  quantas: number;

  fila: string;

  posicoes: number[];
  total: number;
  podeEditar: boolean;
  ocupado: boolean;
  onMover: (direcao: number) => void;
  onLimpar: () => void;
}) {

  useEffect(() => {
    if (quantas === 0 || !podeEditar) return;
    function aoTeclar(e: KeyboardEvent) {
      const alvo = e.target as HTMLElement | null;
      const digitando =
        alvo?.tagName === "INPUT" || alvo?.tagName === "TEXTAREA" || alvo?.isContentEditable;
      if (e.key === "Escape" && !digitando) {
        onLimpar();
        return;
      }
      if (!e.altKey || digitando) return;
      const mapa: Record<string, number> = {
        ArrowUp: -1,
        ArrowDown: 1,
        Home: 0,
        End: Infinity,
      };
      const d = mapa[e.key];
      if (d === undefined) return;
      e.preventDefault();
      onMover(d);
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [quantas, podeEditar, onMover, onLimpar]);

  if (quantas === 0 || !podeEditar) return null;

  const min = Math.min(...posicoes);
  const max = Math.max(...posicoes);

  const onde =
    quantas === 1
      ? `posição ${min}`
      : max - min + 1 === quantas
        ? `posições ${min} a ${max}`
        : `${quantas} espalhadas entre ${min} e ${max}`;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-4 print:hidden">
      <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-lg border border-teal-400 bg-white px-3 py-2 shadow-lg dark:border-teal-600 dark:bg-slate-900">
        <span className="text-xs">
          <strong className="text-teal-800 dark:text-teal-300">
            {quantas} marcada{quantas === 1 ? "" : "s"}
          </strong>
          <span className="ml-1.5 text-slate-500 dark:text-slate-400">
            {fila} · {onde} de {total}
          </span>
        </span>

        {ACOES.map((a) => (
          <button
            key={a.rotulo}
            type="button"
            disabled={ocupado}
            onClick={() => onMover(a.direcao)}
            title={`${a.titulo} (${a.tecla})`}
            className="rounded border border-teal-400 px-2.5 py-1 text-xs font-medium text-teal-800 transition hover:bg-teal-50 disabled:opacity-40 dark:text-teal-300 dark:hover:bg-teal-500/20"
          >
            {a.rotulo}
          </button>
        ))}

        <button
          type="button"
          onClick={onLimpar}
          title="desmarcar (Esc)"
          className="px-1.5 text-xs text-slate-500 underline dark:text-slate-400"
        >
          limpar
        </button>

        <span className="hidden text-[0.7rem] text-slate-400 sm:inline">
          Alt+↑ ↓ · Alt+Home/End · Esc
        </span>
      </div>
    </div>
  );
}

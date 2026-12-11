"use client";

import { emConstrucaoPorCaminho } from "@/lib/perfil/catalogo";

export function ChipEmConstrucao({ caminho, className = "" }: { caminho: string; className?: string }) {
  const { emConstrucao, porQue } = emConstrucaoPorCaminho(caminho);
  if (!emConstrucao) return null;
  return (
    <span
      title={porQue}
      className={`inline-flex shrink-0 items-center rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:border-amber-700/60 dark:bg-amber-500/10 dark:text-amber-300 ${className}`}
    >
      em construção
    </span>
  );
}

export function TarjaDaRota({ caminho }: { caminho: string }) {
  if (!emConstrucaoPorCaminho(caminho).emConstrucao) return null;
  return (
    <div className="px-6 pt-4 sm:px-10">
      <TarjaEmConstrucao caminho={caminho} />
    </div>
  );
}

export default function TarjaEmConstrucao({ caminho }: { caminho: string }) {
  const { emConstrucao, porQue } = emConstrucaoPorCaminho(caminho);
  if (!emConstrucao) return null;

  return (
    <div className="mb-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-800/60 dark:bg-amber-950/25">
      <p className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-500">
        Em construção
      </p>
      <p className="mt-1 text-sm leading-relaxed text-amber-900 dark:text-amber-200/90">
        {porQue ??
          "Esta tela funciona, mas ainda não é a que o PCP usa para decidir. Confira contra o ERP antes de agir pelo que está aqui."}
      </p>
    </div>
  );
}

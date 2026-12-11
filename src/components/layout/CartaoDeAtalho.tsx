"use client";

import Link from "next/link";
import { ChipEmConstrucao } from "@/components/layout/TarjaEmConstrucao";
import { emConstrucaoPorCaminho } from "@/lib/perfil/catalogo";

export default function CartaoDeAtalho({ caminho, titulo, descricao }: { caminho: string; titulo: string; descricao: string }) {
  const { emConstrucao } = emConstrucaoPorCaminho(caminho);
  return (
    <Link
      href={caminho}
      title={descricao}
      className={
        "block rounded-lg border bg-white px-3 py-3 shadow-sm transition hover:shadow-md active:scale-[0.98] sm:px-3.5 sm:py-2.5 dark:bg-slate-950 " +
        (emConstrucao
          ? "border-slate-200 opacity-75 hover:border-amber-300 hover:opacity-100 dark:border-slate-800 dark:hover:border-amber-700"
          : "border-slate-200 hover:border-teal-300 dark:border-slate-800 dark:hover:border-teal-700")
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${emConstrucao ? "bg-amber-400" : "bg-teal-500"}`} />
          {titulo}
        </h3>
        <ChipEmConstrucao caminho={caminho} />
      </div>
      <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-500 dark:text-slate-400">{descricao}</p>
    </Link>
  );
}

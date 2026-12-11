"use client";

import type { useDadosDw } from "@/components/dw/ProducaoDw";

export function TarjaValidacao({ geradoEm, texto }: { geradoEm?: string; texto: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
      <p>
        {texto} Os números vêm do ERP (atualização de hora em hora).
        {geradoEm && (
          <span className="block pt-1 text-xs">
            Dado lido em {new Date(geradoEm).toLocaleString("pt-BR")} (cache de 10 min).
          </span>
        )}
      </p>
    </div>
  );
}

export function EsperandoDw({ dados }: { dados: ReturnType<typeof useDadosDw>["dados"] }) {
  if (dados === null) {
    return <p className="py-10 text-center text-sm text-slate-400">Lendo o ERP…</p>;
  }
  if (!dados.ok) {
    return (
      <div className="rounded-lg border border-slate-300 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-900">
        <p className="font-semibold text-slate-800 dark:text-slate-200">{dados.mensagem}</p>
        {dados.oQueFazer && (
          <p className="mt-1 text-slate-600 dark:text-slate-400">{dados.oQueFazer}</p>
        )}
      </div>
    );
  }
  return null;
}

"use client";

import type { DiaDoPlano } from "@/lib/pcp/plano";
import { formatarDuracao } from "@/lib/pcp/estimativa";
import { formatarDiaSemana, formatarHora } from "@/lib/pcp/calendario";

export default function FaixaDoDia({
  dia,
  numero,
  quando,
  colunas,
}: {

  dia: DiaDoPlano | undefined;

  numero: number;

  quando: Date;

  colunas: number;
}) {
  return (
    <tr className="bg-slate-50 dark:bg-slate-900/60">
      <td
        colSpan={colunas}
        className="px-3 py-1 text-[0.7rem] text-slate-500 dark:text-slate-400"
      >
        <strong className="text-slate-700 dark:text-slate-200">Dia {numero}</strong>
        {" · "}
        {formatarDiaSemana(quando)}
        {dia && (
          <>
            {" · "}
            {formatarHora(dia.comeca)} → {formatarHora(dia.termina)} ·{" "}
            {formatarDuracao(dia.capacidadeMin)} de produção · ocupado{" "}
            {formatarDuracao(dia.ocupadoMin)}
            {" · "}
            {dia.livreMin > 0 ? (
              <span className="text-emerald-700 dark:text-emerald-400">
                livre {formatarDuracao(dia.livreMin)}
              </span>
            ) : (
              <span>cheio</span>
            )}
            {dia.fechadoPor && (
              <span className="text-amber-700 dark:text-amber-400">
                {" · "}fecha na OP {dia.fechadoPor} (marcado por você
                {dia.faltamMin > 0.5 ? `, faltam ${formatarDuracao(dia.faltamMin)}` : ""})
              </span>
            )}
          </>
        )}
      </td>
    </tr>
  );
}

"use client";

import { useMemo, useState } from "react";
import {
  PERIODOS,
  entregaDoPeriodo,
  entregaAnterior,
  type ChavePeriodo,
} from "@/lib/manutencao/periodo";
import type { ChamadoVivo } from "@/lib/manutencao/chamadoVivo";

const dia = (d: Date | null) =>
  d ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` : "";

export default function QuemEntregou({
  chamados,
  agora,
}: {
  chamados: ChamadoVivo[];
  agora: Date;
}) {

  const [periodo, setPeriodo] = useState<ChavePeriodo>("d30");

  const atual = useMemo(() => entregaDoPeriodo(chamados, periodo, agora), [chamados, periodo, agora]);
  const antes = useMemo(() => entregaAnterior(chamados, periodo, agora), [chamados, periodo, agora]);

  const maior = Math.max(1, ...atual.porPessoa.map((p) => p.concluidos));

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Quem entregou no período
        </h2>
        <div className="flex flex-wrap gap-1">
          {PERIODOS.map((p) => (
            <button
              key={p.chave}
              type="button"
              onClick={() => setPeriodo(p.chave)}
              title={p.ajuda}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                periodo === p.chave
                  ? "bg-teal-600 text-white"
                  : "border border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {p.rotulo}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-1 text-xs text-slate-400">
        {atual.janela.de ? `de ${dia(atual.janela.de)} a ${dia(atual.janela.ate)}` : "todo o histórico"}
        {antes && antes.janela.de && (
          <> · comparado com {dia(antes.janela.de)} a {dia(antes.janela.ate)}</>
        )}
      </p>

      <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
          {atual.total}
        </span>
        <span className="text-sm text-slate-600 dark:text-slate-400">
          serviços concluídos · <strong>{atual.corretivas}</strong> de chamado ·{" "}
          <strong>{atual.preventivas}</strong> de plano preventivo
        </span>
        {antes !== null && (
          <Variacao atual={atual.corretivas} anterior={antes.corretivas} rotulo="chamados" />
        )}
      </div>

      {atual.porPessoa.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
          Nenhum serviço concluído com data de conclusão neste período.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {atual.porPessoa.map((p) => {
            const antesDele = antes?.porPessoa.find((x) => x.tecnico === p.tecnico);
            return (
              <li key={p.tecnico}>
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span className="w-24 shrink-0 text-sm font-medium text-slate-800 dark:text-slate-200">
                    {p.tecnico}
                  </span>
                  <span className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {p.concluidos}
                  </span>
                  {antes !== null && (
                    <Variacao atual={p.concluidos} anterior={antesDele?.concluidos ?? 0} rotulo="" />
                  )}
                </div>

                <div className="mt-1 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded bg-teal-500"
                      style={{ width: `${Math.round((p.concluidos / maior) * 100)}%` }}
                    />
                  </div>
                  <span className="w-56 shrink-0 text-right text-xs text-slate-500 dark:text-slate-400">
                    {p.corretivas} de chamado · {p.preventivas} de plano

                    {p.comHoras > 0 && (
                      <>
                        {" · "}
                        {p.horas.toLocaleString("pt-BR")} h em {p.comHoras} de {p.concluidos}
                      </>
                    )}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {atual.concluidosSemData > 0 && (
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <strong>{atual.concluidosSemData} serviços concluídos não têm data</strong> e ficam fora
          de qualquer período. São os herdados da planilha antiga, que já vieram fechados e sem
          data. ⚠️ Eles não estão distribuídos por igual entre a equipe, então este ranking
          subconta quem tem mais serviço antigo — compare pessoas dentro do mesmo período, não o
          total de uma pessoa contra a memória.
        </p>
      )}
    </section>
  );
}

function Variacao({
  atual,
  anterior,
  rotulo,
}: {
  atual: number;
  anterior: number;
  rotulo: string;
}) {
  const d = atual - anterior;

  if (d === 0) return null;
  return (
    <span
      className={`text-sm font-medium ${
        d > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-500 dark:text-slate-400"
      }`}
      title={`${anterior} no período anterior`}
    >
      {d > 0 ? "▲" : "▼"} {Math.abs(d)}
      {rotulo && ` ${rotulo}`}{" "}
      <span className="font-normal text-slate-400">vs. anterior</span>
    </span>
  );
}

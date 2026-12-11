"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  EnsaioGrafico,
  coberturaMensal,
  totaisCobertura,
} from "@/lib/qualidade/graficos";

function CardKpi({ titulo, valor, cor }: { titulo: string; valor: string; cor?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 text-center shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <p className={`text-2xl font-semibold ${cor ?? "text-slate-900 dark:text-slate-100"}`}>
        {valor}
      </p>
      <p className="mt-0.5 text-xs text-slate-400">{titulo}</p>
    </div>
  );
}

export default function CoberturaTestes({ ensaios }: { ensaios: EnsaioGrafico[] }) {
  const totais = useMemo(() => totaisCobertura(ensaios), [ensaios]);
  const cobertura = useMemo(() => coberturaMensal(ensaios), [ensaios]);

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <CardKpi titulo="registros" valor={String(totais.total)} />
        <CardKpi
          titulo="testados"
          valor={String(totais.testados)}
          cor="text-teal-600 dark:text-teal-400"
        />
        <CardKpi titulo="guardados (sem teste)" valor={String(totais.guardados)} />
        <CardKpi
          titulo="% testado"
          valor={`${totais.percTestado}%`}
          cor="text-teal-600 dark:text-teal-400"
        />
      </div>

      {cobertura.length > 0 ? (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={cobertura}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v) => Number(v).toLocaleString("pt-BR")} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar
                dataKey="testados"
                name="Testados"
                stackId="a"
                fill="#0d9488"
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="guardados"
                name="Guardados"
                stackId="a"
                fill="#94a3b8"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-slate-400">
          Sem dados com data válida para montar a série mensal.
        </p>
      )}

      <p className="mt-3 text-xs text-slate-400">
        O marcador &quot;guardado sem teste&quot; (skip-lot) só passou a ser registrado
        recentemente. Meses antigos aparecem como 100% testados porque o que não era testado não
        era lançado. A métrica fica fiel de agora em diante.
      </p>
    </>
  );
}

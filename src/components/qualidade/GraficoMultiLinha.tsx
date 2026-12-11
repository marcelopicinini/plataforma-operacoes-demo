"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PontoSerie } from "@/lib/qualidade/graficos";

const CORES = [
  "#0d9488",
  "#dc2626",
  "#f59e0b",
  "#6366f1",
  "#059669",
  "#db2777",
  "#0891b2",
  "#7c3aed",
];

export default function GraficoMultiLinha({
  dados,
  series,
  sufixo = "",
  altura = "h-80",
}: {
  dados: PontoSerie[];
  series: string[];
  sufixo?: string;
  altura?: string;
}) {
  return (
    <div className={`w-full ${altura}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} domain={["auto", "auto"]} />
          <Tooltip
            formatter={(v) =>
              v === null || v === undefined
                ? "—"
                : `${Number(v).toLocaleString("pt-BR")}${sufixo}`
            }
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {series.map((s, i) => (
            <Line
              key={s}
              type="monotone"
              dataKey={s}
              stroke={CORES[i % CORES.length]}
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

"use client";

import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";
import { dataCurtaBr } from "@/lib/formato";
import type { Reclamacao } from "@/lib/qualidade/reclamacoes";

export const n0 = (v: number | null | undefined) => (v === null || v === undefined ? "" : Math.round(v).toLocaleString("pt-BR"));
export const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
export const dataCurta = (iso: string | null) => dataCurtaBr(iso);
export const mesBr = (mes: string) => `${mes.slice(5, 7)}/${mes.slice(2, 4)}`;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const mesPorExtenso = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1] ?? mes} de ${mes.slice(0, 4)}`;
export const pct = (v: number | null | undefined, casas = 2) =>
  v === null || v === undefined ? "sem dado" : `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
export const PROCEDE: Record<Reclamacao["procede"], string> = { sim: "procede", nao: "não procede", analise: "em análise" };
export const curto = (t: string, n = 140) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

export const CURSOR = { fill: "rgba(148, 163, 184, 0.15)" };

export const COR = { procede: "#2563eb", analise: "#f59e0b", nao: "#94a3b8", acimaDaMeta: "#e11d48", meta: "#475569", grade: "#e2e8f0" } as const;

export function TabelaSimples<T extends Record<string, unknown>>({
  linhas,
  colunas,
  ordemNatural = "a de cima",
}: {
  linhas: readonly T[];
  colunas: [keyof T & string, string, boolean][];
  ordemNatural?: string;
}) {
  return (
    <div className="overflow-x-auto">
      <Ordenavel linhas={linhas} ordemNatural={ordemNatural}>
        {(o) => (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                {colunas.map(([campo, titulo, numero]) => (
                  <ThOrdenavel
                    key={campo}
                    {...o.cabecalho(campo, !numero)}
                    alinhamento={numero ? "direita" : undefined}
                    maiusculas={false}
                    className="pb-1 font-normal"
                  >
                    {titulo}
                  </ThOrdenavel>
                ))}
              </tr>
            </thead>
            <tbody>
              {o.linhas.map((l, i) => (
                <tr key={i} className="border-b border-slate-100 dark:border-slate-800/60">
                  {colunas.map(([campo, , numero]) => (
                    <td key={campo} className={`py-1.5 pr-2 align-top ${numero ? "text-right tabular-nums" : ""}`}>
                      {numero ? n0(l[campo] as number | null) : String(l[campo] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Ordenavel>
    </div>
  );
}

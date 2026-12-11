"use client";

import { useEffect, useState } from "react";
import { analiseGuardada, buscarAnalise, type RespostaAnalise } from "@/lib/mes/cacheAnalise";
import { filtrarOps } from "@/lib/mes/eficiencia";
import { velocidadeDaMaquina } from "@/lib/mes/velocidadeDaFamilia";
import { faixasDeLote, type OperacaoDaMaquina } from "@/lib/dw/maquinasErp";
import { Cartao } from "@/components/ui/base";

export const MAQUINAS_COM_VELOCIDADE = new Set(["LA-01", "LB-01"]);

const m0 = (n: number) => Math.round(n).toLocaleString("pt-BR");
const pct = (p: number) => `${(p * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

export function CartaoVelocidade({ maquina, de, ate }: { maquina: string; de: string; ate: string }) {
  const tem = MAQUINAS_COM_VELOCIDADE.has(maquina);

  const [r, setR] = useState<RespostaAnalise | null>(() => (tem ? analiseGuardada(["ops"]) : null));
  useEffect(() => {
    if (!tem) return;
    let vivo = true;
    void buscarAnalise(false, ["ops"]).then((d) => {
      if (vivo) setR((antes) => (d.ok || antes === null ? d : antes));
    });
    return () => {
      vivo = false;
    };
  }, [tem]);
  if (!tem) return null;
  const v = r?.ops ? velocidadeDaMaquina(filtrarOps(r.ops, de, ate, maquina), maquina) : null;
  return (
    <div
      title={
        v
          ? `A mesma conta da aba Velocidades: ${m0(v.pecas)} peças boas ÷ ${m0(v.minutos)} min produzindo, em ${v.ops} OPs (só as que medem velocidade). Nunca a média das velocidades.`
          : "Sem minuto produzindo no MES neste período."
      }
    >
      <Cartao titulo="Velocidade (MES)" valor={!r ? "…" : v ? String(v.vel).replace(".", ",") : ""} sufixo={!r ? "lendo o MES" : v ? "pç/min produzindo" : "sem MES no período"} />
    </div>
  );
}

export function TamanhosDeLote({ ops, titulo }: { ops: readonly OperacaoDaMaquina[]; titulo: string }) {
  const r = faixasDeLote(ops);
  if (!r.ops) return null;
  const maior = Math.max(...r.faixas.map((f) => f.pctOps), 0.0001);
  return (
    <section className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{titulo}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {m0(r.ops)} OPs · lote médio {m0(r.pecas / r.ops)} pç · mediana {r.mediana === null ? "" : `${m0(r.mediana)} pç`}
        </p>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400">
              <th className="py-1 pr-3 font-medium">Lote</th>
              <th className="w-1/2 py-1 pr-3 font-medium" />
              <th className="py-1 pr-3 text-right font-medium">OPs</th>
              <th className="py-1 pr-3 text-right font-medium" title="Das OPs, somando da menor faixa até esta">Acumulado</th>
              <th className="py-1 text-right font-medium" title="Quanto das peças do período saiu desta faixa">Das peças</th>
            </tr>
          </thead>
          <tbody>
            {r.faixas.map((f) => (
              <tr key={f.rotulo}>
                <td className="whitespace-nowrap py-1 pr-3 text-slate-700 dark:text-slate-200">{f.rotulo}</td>
                <td className="py-1 pr-3">
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800">
                    {f.ops > 0 && <div className="h-2.5 rounded-full bg-teal-500" style={{ width: `${Math.max(1, (f.pctOps / maior) * 100)}%` }} />}
                  </div>
                </td>
                <td className="whitespace-nowrap py-1 pr-3 text-right tabular-nums text-slate-800 dark:text-slate-100">
                  {m0(f.ops)} <span className="text-xs text-slate-400">({pct(f.pctOps)})</span>
                </td>
                <td className="py-1 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{pct(f.pctAcumulado)}</td>
                <td className="py-1 text-right tabular-nums text-slate-600 dark:text-slate-300">{pct(f.pctPecas)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-400">
        Cada OP pelas peças boas apontados nesta máquina no período. A OP que atravessa o começo ou o fim do período entra só com a parte dela dentro.
      </p>
    </section>
  );
}

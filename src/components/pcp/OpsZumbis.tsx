"use client";

import { useState } from "react";
import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";

export type OpZumbi = { op: string; descricao: string; inicio: string; saldo: number };

const fmtM = (n: number | null | undefined) =>
  n === null || n === undefined ? "…" : Math.round(n).toLocaleString("pt-BR");
const diaBR = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");

export default function OpsZumbis({ zumbis }: { zumbis: OpZumbi[] }) {
  const [aberto, setAberto] = useState(false);
  const totalM = zumbis.reduce((s, z) => s + (z.saldo || 0), 0);
  if (zumbis.length === 0) return null;

  function baixarTxt() {
    const linhas = [
      `OPs ZUMBIS PARA O PCP LIMPAR NO ERP · ${new Date().toLocaleString("pt-BR")}`,
      `OP de material nao terminada, com mais de 7 dias e fora da programacao.`,
      `Total: ${zumbis.length} OPs · ${Math.round(totalM).toLocaleString("pt-BR")} pç de saldo`,
      "",
      "OP".padEnd(12) + "INICIO".padEnd(12) + "SALDO (M)".padStart(10) + "  ITEM",
      "-".repeat(70),
      ...zumbis.map(
        (z) =>
          String(z.op).padEnd(12) +
          diaBR(z.inicio).padEnd(12) +
          String(Math.round(z.saldo || 0)).padStart(10) +
          "  " +
          z.descricao
      ),
    ];
    const blob = new Blob([linhas.join("\r\n")], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ops-zumbis-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
        OPs zumbis · {zumbis.length} para olhar
      </h2>
      <p className="mt-1 mb-3 text-xs text-slate-500 dark:text-slate-400">
        OP de material não terminada, com mais de 7 dias e fora da programação:{" "}
        <strong>{fmtM(totalM)} pç</strong> de saldo que não é carteira de verdade e por isso fica
        FORA da soma acima. A limpeza é no ERP; enquanto existirem, há o risco de real e zumbi se
        misturarem.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
        >
          {aberto ? "Esconder a lista" : `Ver as ${zumbis.length} OPs`}
        </button>
        <button
          type="button"
          onClick={baixarTxt}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
        >
          Baixar TXT
        </button>
      </div>
      {aberto && (
        <div className="mt-3 max-h-96 overflow-auto rounded-md border border-slate-200 dark:border-slate-800">
          <Ordenavel linhas={zumbis} ordemNatural="da mais antiga">
            {(o) => (
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white dark:bg-slate-950">
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    <ThOrdenavel {...o.cabecalho("op")} className="px-3 py-2 font-medium">OP</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("descricao", true)} className="px-3 py-2 font-medium">Item</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("inicio")} className="px-3 py-2 font-medium">Início</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("saldo")} alinhamento="direita" className="px-3 py-2 font-medium">Saldo (pç)</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((z) => (
                    <tr key={z.op} className="border-b border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-1.5 tabular-nums">{z.op}</td>
                      <td className="px-3 py-1.5">{z.descricao}</td>
                      <td className="px-3 py-1.5 tabular-nums">{diaBR(z.inicio)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{fmtM(z.saldo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      )}
    </section>
  );
}

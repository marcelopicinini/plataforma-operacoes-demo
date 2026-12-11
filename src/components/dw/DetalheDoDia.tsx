"use client";

import { useEffect, useState } from "react";
import type { CorpoEntradaSaidaDia } from "@/app/api/dw/entrada-saida-dia/route";
import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";

const n0 = (n: number) => Math.round(n).toLocaleString("pt-BR");
const diaBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

let promessa: Promise<CorpoEntradaSaidaDia> | null = null;

function lerDetalhe(): Promise<CorpoEntradaSaidaDia> {
  promessa ??= fetch("/api/dw/entrada-saida-dia", { cache: "no-store" })
    .then((r) => r.json() as Promise<CorpoEntradaSaidaDia>)
    .catch(() => {
      promessa = null;
      return { ok: false, mensagem: "Não consegui ler o detalhe agora." } as CorpoEntradaSaidaDia;
    });
  return promessa;
}

export default function DetalheDoDia({ dia, fechar }: { dia: string; fechar: () => void }) {
  const [corpo, setCorpo] = useState<CorpoEntradaSaidaDia | null>(null);
  useEffect(() => {
    let vivo = true;
    void lerDetalhe().then((c) => vivo && setCorpo(c));
    return () => {
      vivo = false;
    };
  }, []);

  const entrou = corpo?.ok ? corpo.entrou.filter((l) => l.dia === dia).sort((a, b) => b.pecas - a.pecas) : [];
  const saiu = corpo?.ok ? corpo.saiu.filter((l) => l.dia === dia).sort((a, b) => b.pecas - a.pecas) : [];
  const somaE = entrou.reduce((s, l) => s + l.pecas, 0);
  const somaS = saiu.reduce((s, l) => s + l.pecas, 0);

  return (
    <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
      <div className="mb-2 flex items-baseline gap-3">
        <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">O que entrou e o que saiu em {diaBR(dia)}</h4>
        <button type="button" onClick={fechar} className="ml-auto text-xs text-slate-500 underline decoration-dotted hover:text-teal-700 dark:text-slate-400">
          fechar
        </button>
      </div>
      {!corpo ? (
        <p className="py-4 text-center text-xs text-slate-400">Lendo o detalhe…</p>
      ) : !corpo.ok ? (
        <p className="py-4 text-center text-xs text-amber-700 dark:text-amber-400">{corpo.mensagem}</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-1 text-xs font-medium text-teal-700 dark:text-teal-400">
              Entrou · {entrou.length} {entrou.length === 1 ? "linha de pedido" : "linhas de pedido"} · {n0(somaE)} pç
            </p>
            {entrou.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum pedido implantado neste dia.</p>
            ) : (
              <div className="max-h-80 overflow-y-auto">
                <Ordenavel linhas={entrou} ordemNatural="dos maiores peças">
                  {(o) => (
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-white text-left text-slate-400 dark:bg-slate-950">
                    <tr>
                      <ThOrdenavel {...o.cabecalho("pedido", true)} maiusculas={false} className="py-1 pr-2 font-medium">Pedido</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("cliente", true)} maiusculas={false} className="py-1 pr-2 font-medium">Cliente</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("descricao", true)} maiusculas={false} className="py-1 pr-2 font-medium">Item</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("pecas")} alinhamento="direita" maiusculas={false} className="py-1 font-medium">Peças</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((l, i) => (
                      <tr key={`${l.pedido}|${l.item}|${i}`} className="border-t border-slate-100 dark:border-slate-900">
                        <td className="py-1 pr-2 font-mono tabular-nums text-slate-600 dark:text-slate-300">{l.pedido || "—"}</td>
                        <td className="py-1 pr-2 text-slate-700 dark:text-slate-200">{l.cliente}</td>
                        <td className="max-w-64 truncate py-1 pr-2 text-slate-600 dark:text-slate-300" title={`${l.item} · ${l.descricao}`}>
                          {l.descricao || l.item}
                        </td>
                        <td className="py-1 text-right tabular-nums text-slate-800 dark:text-slate-100">{n0(l.pecas)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                  )}
                </Ordenavel>
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="mb-1 text-xs font-medium text-amber-600 dark:text-amber-400">
              Saiu · {saiu.length} {saiu.length === 1 ? "OP" : "OPs"} · {n0(somaS)} pç
            </p>
            {saiu.length === 0 ? (
              <p className="text-xs text-slate-400">Nada entrou no estoque neste dia.</p>
            ) : (
              <div className="max-h-80 overflow-y-auto">
                <Ordenavel linhas={saiu} ordemNatural="dos maiores peças">
                  {(o) => (
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-white text-left text-slate-400 dark:bg-slate-950">
                    <tr>
                      <ThOrdenavel {...o.cabecalho("op")} maiusculas={false} className="py-1 pr-2 font-medium">OP</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("descricao", true)} maiusculas={false} className="py-1 pr-2 font-medium">Item</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("familia", true)} maiusculas={false} className="py-1 pr-2 font-medium">Família</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("pecas")} alinhamento="direita" maiusculas={false} className="py-1 font-medium">Peças</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((l, i) => (
                      <tr key={`${l.op}|${i}`} className="border-t border-slate-100 dark:border-slate-900">
                        <td className="py-1 pr-2 font-mono tabular-nums text-slate-600 dark:text-slate-300">{l.op}</td>
                        <td className="max-w-64 truncate py-1 pr-2 text-slate-700 dark:text-slate-200" title={l.descricao}>
                          {l.descricao}
                        </td>
                        <td className="max-w-40 truncate py-1 pr-2 text-slate-500 dark:text-slate-400">{l.familia}</td>
                        <td className="py-1 text-right tabular-nums text-slate-800 dark:text-slate-100">{n0(l.pecas)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                  )}
                </Ordenavel>
              </div>
            )}
            <p className="mt-1 text-[0.7rem] text-slate-400">Saiu = o que entrou no estoque, lote parcial pela metade (a régua da barra).</p>
          </div>
        </div>
      )}
    </div>
  );
}

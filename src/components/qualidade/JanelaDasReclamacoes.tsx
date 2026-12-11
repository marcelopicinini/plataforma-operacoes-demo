"use client";

import { useMemo } from "react";
import Janela from "@/components/ui/Janela";
import { mesDaReclamacao, type Reclamacao } from "@/lib/qualidade/reclamacoes";
import { PROCEDE, curto, dataCurta, mesBr, n0, reais } from "./reclamacoesComuns";

export const clienteDaRnc = (r: Reclamacao) => r.cliente.replace(/\s+/g, " ").trim().toUpperCase() || "(sem cliente)";

const COR_DA_SITUACAO: Record<Reclamacao["procede"], string> = {
  sim: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300",
  analise: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  nao: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
};

function dozeMesesAte(mes: string): Set<string> {
  const [a, m] = mes.split("-").map(Number);
  const s = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const d = new Date(a, m - 1 - i, 1);
    s.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return s;
}

interface HistoricoDoCliente {
  cliente: string;
  noRecorte: number;
  em12: number;
  procedentes12: number;
  pecas12: number;
  motivoMaisComum: { motivo: string; vezes: number } | null;
  ultimaAntes: Reclamacao | null;
}

function historicoDosClientes(doRecorte: readonly Reclamacao[], todas: readonly Reclamacao[], mes: string): HistoricoDoCliente[] {
  const janela = dozeMesesAte(mes);
  const clientes = [...new Set(doRecorte.map(clienteDaRnc))];
  return clientes
    .map((cliente) => {
      const dele = todas.filter((r) => clienteDaRnc(r) === cliente);
      const em12 = dele.filter((r) => janela.has(mesDaReclamacao(r)));
      const motivos = new Map<string, number>();
      for (const r of em12) motivos.set(r.problema || "(sem motivo)", (motivos.get(r.problema || "(sem motivo)") ?? 0) + 1);
      const top = [...motivos.entries()].sort((a, b) => b[1] - a[1])[0];
      const antes = dele.filter((r) => mesDaReclamacao(r) < mes).sort((a, b) => (b.ocorrencia ?? "").localeCompare(a.ocorrencia ?? ""))[0] ?? null;
      return {
        cliente,
        noRecorte: doRecorte.filter((r) => clienteDaRnc(r) === cliente).length,
        em12: em12.length,
        procedentes12: em12.filter((r) => r.procede === "sim").length,
        pecas12: em12.filter((r) => r.procede === "sim").reduce((s, r) => s + (r.qtdProblema ?? 0), 0),
        motivoMaisComum: top ? { motivo: top[0], vezes: top[1] } : null,
        ultimaAntes: antes,
      };
    })
    .sort((a, b) => b.noRecorte - a.noRecorte || b.em12 - a.em12);
}

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] uppercase tracking-wide text-slate-400">{rotulo}</p>
      <div className="text-sm text-slate-800 dark:text-slate-100">{children || "·"}</div>
    </div>
  );
}

export default function JanelaDasReclamacoes({
  titulo,
  tipo,
  rncs,
  todas,
  mes,
  aoFechar,
}: {
  titulo: string;

  tipo: "motivo" | "cliente";

  rncs: readonly Reclamacao[];

  todas: readonly Reclamacao[];
  mes: string;
  aoFechar: () => void;
}) {
  const ordenadas = useMemo(
    () => [...rncs].sort((a, b) => ["sim", "analise", "nao"].indexOf(a.procede) - ["sim", "analise", "nao"].indexOf(b.procede) || (b.ocorrencia ?? "").localeCompare(a.ocorrencia ?? "")),
    [rncs],
  );
  const historico = useMemo(() => historicoDosClientes(rncs, todas, mes), [rncs, todas, mes]);
  const conta = (p: Reclamacao["procede"]) => rncs.filter((r) => r.procede === p).length;
  const pecas = rncs.filter((r) => r.procede === "sim").reduce((s, r) => s + (r.qtdProblema ?? 0), 0);
  const despesa = rncs.reduce((s, r) => s + (r.despesa ?? 0), 0);

  return (
    <Janela titulo={`${tipo === "motivo" ? "Motivo" : "Cliente"}: ${titulo} · ${mesBr(mes)}`} aoFechar={aoFechar} largura="max-w-5xl">
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded bg-slate-100 px-2 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">{rncs.length} RNC{rncs.length === 1 ? "" : "s"} no mês</span>
          <span className={`rounded px-2 py-1 ${COR_DA_SITUACAO.sim}`}>{conta("sim")} procedem</span>
          {conta("analise") > 0 && <span className={`rounded px-2 py-1 ${COR_DA_SITUACAO.analise}`}>{conta("analise")} em análise</span>}
          {conta("nao") > 0 && <span className={`rounded px-2 py-1 ${COR_DA_SITUACAO.nao}`}>{conta("nao")} não procedem</span>}
          {pecas > 0 && <span className="rounded bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{n0(pecas)} pç procedentes</span>}
          {despesa > 0 && <span className="rounded bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">despesa {reais(despesa)}</span>}
        </div>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {tipo === "motivo" ? "Os clientes, e o histórico de cada um" : "O histórico do cliente"}
          </h3>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Últimos 12 meses até {mesBr(mes)}, todos os motivos. Peças são os das procedentes.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-1 pr-3 font-normal">Cliente</th>
                  {tipo === "motivo" && <th className="pb-1 pr-3 text-right font-normal">Neste motivo, no mês</th>}
                  <th className="pb-1 pr-3 text-right font-normal">RNCs em 12 meses</th>
                  <th className="pb-1 pr-3 text-right font-normal">Procedentes</th>
                  <th className="pb-1 pr-3 text-right font-normal">Peças</th>
                  <th className="pb-1 pr-3 font-normal">Motivo que mais se repete</th>
                  <th className="pb-1 font-normal">Última antes deste mês</th>
                </tr>
              </thead>
              <tbody>
                {historico.map((h) => (
                  <tr key={h.cliente} className="border-b border-slate-100 align-top dark:border-slate-800/60">
                    <td className="py-1.5 pr-3 font-medium text-slate-800 dark:text-slate-100">{h.cliente}</td>
                    {tipo === "motivo" && <td className="py-1.5 pr-3 text-right tabular-nums">{h.noRecorte}</td>}
                    <td className="py-1.5 pr-3 text-right tabular-nums">{h.em12}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{h.procedentes12}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{h.pecas12 ? n0(h.pecas12) : ""}</td>
                    <td className="py-1.5 pr-3">{h.motivoMaisComum ? `${h.motivoMaisComum.motivo} (${h.motivoMaisComum.vezes})` : ""}</td>
                    <td className="py-1.5 text-xs text-slate-600 dark:text-slate-300">
                      {h.ultimaAntes ? `${dataCurta(h.ultimaAntes.ocorrencia)} · ${h.ultimaAntes.problema} · ${PROCEDE[h.ultimaAntes.procede]}` : "nenhuma"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">As reclamações</h3>
          {ordenadas.map((r) => (
            <article key={r.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-medium text-slate-800 dark:text-slate-100">{r.id}</span>
                <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${COR_DA_SITUACAO[r.procede]}`}>{PROCEDE[r.procede]}</span>
                {r.devolucao && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">com devolução</span>}
                <span className="text-xs text-slate-500">{r.aberta ? `aberta · ${r.etapa}` : `encerrada ${dataCurta(r.encerradaEm)}`}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                <Campo rotulo="Ocorrência">{dataCurta(r.ocorrencia)}</Campo>
                <Campo rotulo={tipo === "motivo" ? "Cliente" : "Motivo"}>{tipo === "motivo" ? r.cliente : r.problema}</Campo>
                <Campo rotulo="Produto">{[r.item, r.descricaoItem].filter(Boolean).join(" · ")}</Campo>
                <Campo rotulo="OP · NF">{[r.op && `OP ${r.op}`, r.nf && `NF ${r.nf}`].filter(Boolean).join(" · ")}</Campo>
                <Campo rotulo="Peças reclamados">{r.qtdProblema !== null ? `${n0(r.qtdProblema)}${r.qtdPedido ? ` de ${n0(r.qtdPedido)}` : ""}` : ""}</Campo>
                <Campo rotulo="Processo">{r.processo}</Campo>
                <Campo rotulo="Despesa">{r.despesa ? reais(r.despesa) : ""}</Campo>
                <Campo rotulo="Aberta por">{r.iniciador}</Campo>
              </div>
              {(r.resumo || r.descricao) && (
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{curto(r.resumo || r.descricao, 400)}</p>
              )}
            </article>
          ))}
        </section>
      </div>
    </Janela>
  );
}

"use client";

import { useMemo, useState } from "react";
import { buscarJson } from "@/lib/buscar";
import { baixarPlanilha } from "@/lib/pcp/exportarPlanilha";
import type { LinhaFaturamento, LinhaOpDaLista } from "@/lib/dw/leadTime";
import { dataBr } from "@/lib/formato";
import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";

type Resposta = {
  ok: boolean;
  mensagem?: string;
  oQueFazer?: string;
  lidoEm?: string;
  teto?: number;
  faturamentos?: LinhaFaturamento[];
  ops?: LinhaOpDaLista[];
  ms?: number;

  aquecidaPeloColetor?: boolean;
};

type Qual = "faturamentos" | "ops";

const inteiro = (n: number) => Math.round(n).toLocaleString("pt-BR");
const qtdBr = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function contraPromessa(n: number | null): { texto: string; classe: string } {
  if (n === null) return { texto: "—", classe: "text-slate-400" };
  if (n === 0) return { texto: "no dia", classe: "text-slate-600 dark:text-slate-300" };
  const abs = Math.abs(n);
  const d = abs === 1 ? "dia" : "dias";
  return n < 0
    ? { texto: `${abs} ${d} antes`, classe: "text-emerald-700 dark:text-emerald-400" }
    : { texto: `${abs} ${d} depois`, classe: "text-rose-700 dark:text-rose-400" };
}

function uteisDaLinha(dias: number | null, uteis: number | null | undefined): string | number {
  if (dias === null || dias === undefined) return "—";
  return uteis === null || uteis === undefined ? "sem dado" : uteis;
}

function dataExcel(iso: string | null | undefined): Date | null {
  return iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? new Date(`${iso.slice(0, 10)}T12:00:00`) : null;
}

export default function ListasLeadTime({
  dias,
  cliente,
  familia,
  totalFaturamentos,
  totalOps,
}: {
  dias: number;
  cliente: string;

  familia: string | null;

  totalFaturamentos: number;
  totalOps: number;
}) {
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [qual, setQual] = useState<Qual>("faturamentos");
  const [busca, setBusca] = useState("");
  const [exportando, setExportando] = useState(false);

  const chave = `${dias}|${cliente}|${familia ?? ""}`;
  const [chaveCarregada, setChaveCarregada] = useState<string | null>(null);
  const atual = dados && chaveCarregada === chave ? dados : null;

  async function carregar() {
    setCarregando(true);
    setErro(null);
    const q = new URLSearchParams({ dias: String(dias), lista: "1" });
    if (cliente) q.set("cliente", cliente);
    if (familia) q.set("familia", familia);
    const r = await buscarJson<Resposta>(`/api/comercial/lead-time?${q.toString()}`);
    setCarregando(false);
    if (!r.ok) return setErro(r.mensagem);
    if (!r.dados.ok)
      return setErro(
        [
          r.dados.mensagem,
          r.dados.oQueFazer,
          r.dados.aquecidaPeloColetor === false
            ? "Fora da rede da empresa a lista só tem retrato para a empresa inteira em produto acabado. Volte o cliente para “a empresa inteira” e o recorte da OP para produto acabado, ou peça de dentro da fábrica."
            : "Fora da rede da empresa esta lista é o retrato que o coletor trouxe, e ainda não há um para este recorte: ele vem na próxima passada.",
        ]
          .filter(Boolean)
          .join(" ")
      );
    setDados(r.dados);
    setChaveCarregada(chave);
  }

  const termo = busca.trim().toLowerCase();
  const faturamentos = useMemo(() => {
    const lista = atual?.faturamentos ?? [];
    if (!termo) return lista;
    return lista.filter((l) =>
      [l.nota, l.cliente, l.pedido, l.item, l.descricao, l.usuario ?? "", l.faturamento, l.promessa ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(termo)
    );
  }, [atual, termo]);
  const ops = useMemo(() => {
    const lista = atual?.ops ?? [];
    if (!termo) return lista;
    return lista.filter((l) =>
      [l.op, l.item, l.descricao, l.cliente, l.estado, l.inicio, l.fim ?? ""].join(" ").toLowerCase().includes(termo)
    );
  }, [atual, termo]);

  async function exportar() {
    setExportando(true);
    try {
      if (qual === "faturamentos") {
        await baixarPlanilha(
          `lead-time-faturamentos-${dias}d`,
          ["Nota", "Série", "Data da nota", "Cliente", "Pedido do cliente", "Seq", "Item", "Descrição", "Qtd", "Entrada do pedido", "Entrega prometida", "Dias corridos até a nota", "Dias úteis até a nota", "Dias contra a promessa", "Analista"],
          faturamentos.map((l) => [
            l.nota, l.serie, dataExcel(l.faturamento), l.cliente, l.pedido, l.sequencia, l.item, l.descricao,
            l.qtd ?? "", dataExcel(l.entrada), dataExcel(l.promessa), l.dias ?? "", l.diasUteis ?? "", l.contraPromessa ?? "", l.usuario ?? "",
          ])
        );
      } else {
        await baixarPlanilha(
          `lead-time-ops-${dias}d`,
          ["OP", "Item", "Descrição", "Cliente", "Estado", "Início", "Fim da revisão", "Dias corridos", "Dias úteis", "Qt ordem", "Produzido"],
          ops.map((l) => [
            l.op, l.item, l.descricao, l.cliente, l.estado, dataExcel(l.inicio), dataExcel(l.fim),
            l.dias ?? "", l.diasUteis ?? "", Math.round(l.qtdOrdem), Math.round(l.pecas),
          ])
        );
      }
    } finally {
      setExportando(false);
    }
  }

  const teto = atual?.teto ?? 2000;
  const total = qual === "faturamentos" ? totalFaturamentos : totalOps;
  const carregadas = qual === "faturamentos" ? (atual?.faturamentos?.length ?? 0) : (atual?.ops?.length ?? 0);
  const visiveis = qual === "faturamentos" ? faturamentos.length : ops.length;

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          3. As linhas por trás dos números
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
          Cada faturamento (a primeira nota de cada item de pedido) com a data em que o pedido
          entrou, a <strong>entrega prometida</strong> e a data da nota. E cada OP concluída com o
          início e o fim da revisão final. Seguem a janela, o cliente e o recorte escolhidos acima.
        </p>
      </div>

      {!atual && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => void carregar()}
            disabled={carregando}
            className="rounded-md border border-teal-500 bg-teal-50 px-3 py-1.5 text-sm font-medium text-teal-800 disabled:opacity-50 dark:border-teal-600 dark:bg-teal-500/10 dark:text-teal-300"
          >
            {carregando ? "lendo o ERP…" : "carregar as listas"}
          </button>
          <span className="text-xs text-slate-400">
            até {inteiro(teto)} linhas de cada, as mais recentes. Cerca de 8 segundos na primeira vez.

            {(cliente || familia !== "700") && " Este recorte só é lido de dentro da rede da empresa."}
          </span>
        </div>
      )}
      {erro && (
        <p className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300">
          {erro}
        </p>
      )}

      {atual && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { chave: "faturamentos", rotulo: "faturamentos" },
                { chave: "ops", rotulo: "OPs concluídas" },
              ] as { chave: Qual; rotulo: string }[]
            ).map((o) => (
              <button
                key={o.chave}
                onClick={() => setQual(o.chave)}
                className={`rounded-md border px-2.5 py-1 text-xs ${
                  qual === o.chave
                    ? "border-teal-500 bg-teal-50 font-semibold text-teal-800 dark:border-teal-600 dark:bg-teal-500/10 dark:text-teal-300"
                    : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                {o.rotulo} ({inteiro(o.chave === "faturamentos" ? (atual.faturamentos?.length ?? 0) : (atual.ops?.length ?? 0))})
              </button>
            ))}
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="filtrar por nota, OP, cliente, item, pedido…"
              className="min-w-[16rem] flex-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <span className="text-xs text-slate-400">
              {termo ? `${inteiro(visiveis)} de ` : ""}
              {inteiro(carregadas)}
              {total > carregadas ? ` (as mais recentes de ${inteiro(total)})` : ""}
            </span>
            <button
              onClick={() => void exportar()}
              disabled={exportando || visiveis === 0}
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
            >
              {exportando ? "gerando…" : "Exportar para Excel"}
            </button>
            <button
              onClick={() => void carregar()}
              disabled={carregando}
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
            >
              {carregando ? "lendo…" : "recarregar"}
            </button>
          </div>

          {qual === "faturamentos" ? (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <Ordenavel linhas={faturamentos} ordemNatural="da nota mais recente" valorDe={(l, c) => (c === "item" ? l.descricao || l.item : (l as unknown as Record<string, unknown>)[c])}>
                {(o) => (
                  <table className="w-full min-w-[68rem] text-sm">
                    <thead className="text-left text-xs uppercase text-slate-400">
                      <tr className="border-b border-slate-200 dark:border-slate-800">
                        <ThOrdenavel {...o.cabecalho("nota")} className="px-3 py-2">nota</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("faturamento")} className="px-3 py-2">data da nota</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("cliente", true)} className="px-3 py-2">cliente</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("pedido")} className="px-3 py-2">pedido</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("item", true)} className="px-3 py-2">item</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("qtd")} alinhamento="direita" className="px-3 py-2">qtd</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("entrada")} className="px-3 py-2">entrada</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("promessa")} className="px-3 py-2">prometida</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("dias")} alinhamento="direita" className="px-3 py-2" title="dias corridos da entrada do pedido até a nota">corridos</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("diasUteis")} alinhamento="direita" className="px-3 py-2" title="dias úteis (segunda a sexta, sem feriados) da entrada do pedido até a nota">úteis</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("contraPromessa")} className="px-3 py-2" title="a data da nota contra a entrega prometida no pedido">contra a promessa</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("usuario", true)} className="px-3 py-2">analista</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((l) => {
                        const cp = contraPromessa(l.contraPromessa);
                        return (
                          <tr key={`${l.nota}-${l.serie}-${l.pedido}-${l.sequencia}-${l.item}`} className="border-b border-slate-100 dark:border-slate-800/60">
                            <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap">{l.nota}</td>
                            <td className="px-3 py-1.5 text-xs whitespace-nowrap">{dataBr(l.faturamento)}</td>
                            <td className="px-3 py-1.5 text-xs">{l.cliente}</td>
                            <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap">{l.pedido}</td>
                            <td className="px-3 py-1.5 text-xs">
                              {l.descricao || l.item}
                              <span className="ml-1 font-mono text-[10px] text-slate-400">{l.item}</span>
                            </td>
                            <td className="px-3 py-1.5 text-right text-xs tabular-nums">{qtdBr(l.qtd)}</td>
                            <td className="px-3 py-1.5 text-xs whitespace-nowrap">{dataBr(l.entrada)}</td>
                            <td className="px-3 py-1.5 text-xs whitespace-nowrap">{dataBr(l.promessa)}</td>
                            <td className="px-3 py-1.5 text-right text-xs tabular-nums font-semibold">{l.dias ?? "—"}</td>
                            <td className="px-3 py-1.5 text-right text-xs tabular-nums font-semibold text-slate-600 dark:text-slate-300">{uteisDaLinha(l.dias, l.diasUteis)}</td>
                            <td className={`px-3 py-1.5 text-xs whitespace-nowrap ${cp.classe}`}>{cp.texto}</td>
                            <td className="px-3 py-1.5 text-xs text-slate-500">{l.usuario ?? "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
              {faturamentos.length === 0 && (
                <p className="px-3 py-4 text-sm text-slate-500">Nenhuma linha com este filtro.</p>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <Ordenavel linhas={ops} ordemNatural="da OP" valorDe={(l, c) => (c === "item" ? l.descricao || l.item : (l as unknown as Record<string, unknown>)[c])}>
                {(o) => (
                  <table className="w-full min-w-[60rem] text-sm">
                    <thead className="text-left text-xs uppercase text-slate-400">
                      <tr className="border-b border-slate-200 dark:border-slate-800">
                        <ThOrdenavel {...o.cabecalho("op")} className="px-3 py-2">OP</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("item", true)} className="px-3 py-2">item</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("cliente", true)} className="px-3 py-2">cliente</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("inicio")} className="px-3 py-2">início</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("fim")} className="px-3 py-2">fim da revisão</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("dias")} alinhamento="direita" className="px-3 py-2" title="dias corridos do início da OP ao fim da revisão final">corridos</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("diasUteis")} alinhamento="direita" className="px-3 py-2" title="dias úteis (segunda a sexta, sem feriados) do início da OP ao fim da revisão final">úteis</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("qtdOrdem")} alinhamento="direita" className="px-3 py-2">qt ordem</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("pecas")} alinhamento="direita" className="px-3 py-2">produzido</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("estado", true)} className="px-3 py-2">estado</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((l) => (
                        <tr key={l.op} className="border-b border-slate-100 dark:border-slate-800/60">
                          <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap">{l.op}</td>
                          <td className="px-3 py-1.5 text-xs">
                            {l.descricao || l.item}
                            <span className="ml-1 font-mono text-[10px] text-slate-400">{l.item}</span>
                          </td>
                          <td className="px-3 py-1.5 text-xs">{l.cliente || <span className="text-slate-400">—</span>}</td>
                          <td className="px-3 py-1.5 text-xs whitespace-nowrap">{dataBr(l.inicio)}</td>
                          <td className="px-3 py-1.5 text-xs whitespace-nowrap">
                            {l.fim ? dataBr(l.fim) : <span className="text-amber-700 dark:text-amber-400">sem revisão apontada</span>}
                          </td>
                          <td className="px-3 py-1.5 text-right text-xs tabular-nums font-semibold">{l.dias ?? "—"}</td>
                          <td className="px-3 py-1.5 text-right text-xs tabular-nums font-semibold text-slate-600 dark:text-slate-300">{uteisDaLinha(l.dias, l.diasUteis)}</td>
                          <td className="px-3 py-1.5 text-right text-xs tabular-nums">{inteiro(l.qtdOrdem)}</td>
                          <td className="px-3 py-1.5 text-right text-xs tabular-nums">{inteiro(l.pecas)}</td>
                          <td className="px-3 py-1.5 text-xs text-slate-500">{l.estado}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
              {ops.length === 0 && <p className="px-3 py-4 text-sm text-slate-500">Nenhuma linha com este filtro.</p>}
            </div>
          )}
          <p className="text-xs text-slate-400">
            Dias em duas réguas, nos dois quadros: corridos (no calendário) e úteis (segunda a sexta, sem feriados;
            de sexta para segunda são 3 corridos e 1 útil). A coluna contra a promessa compara a
            data da nota com a entrega registrada no pedido: antes é verde, depois é vermelho.
          </p>
        </>
      )}
    </section>
  );
}

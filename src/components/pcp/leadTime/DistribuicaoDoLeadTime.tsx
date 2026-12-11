"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Secao, ThOrdenavel } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import LeadTime from "@/components/comercial/LeadTime";
import { calendarioCompleto } from "@/lib/datas/feriados";
import type { RespostaDaProducao, RespostaDoCliente } from "@/lib/leadTime/contrato";
import {
  TRECHOS_DA_OP,
  TRECHOS_DO_ITEM,
  estatisticaDe,
  histograma,
  mesesAte,
  trechosDaOp,
  trechosDoItem,
  type Dias,
  type Estatistica,
  type TrechoDaOp,
  type TrechoDoItem,
} from "@/lib/leadTime/tela";
import {
  AvisosDoDado,
  Escolha,
  EstadoDaLeitura,
  IdadeDoRetrato,
  LegendaDoPeriodo,
  dec,
  extraDoPeriodo,
  int,
  mesBr,
  temPeriodo,
  urlDaProducao,
  urlDoCliente,
  useCalendario,
  useRota,
  type CorpoDaProducao,
} from "./comum";
import type { PropsDaSubAba } from "./AbaLeadTime";

type Regua = "corridos" | "uteis";
const COR_BARRA = "#0d9488";

function Estatisticas<T extends string>({ titulo, linhas, regua }: { titulo: string; linhas: { id: T; rotulo: string; explica: string; c: Estatistica; u: Estatistica }[]; regua: Regua }) {
  const dados = linhas.map((l) => ({ ...l, n: l.c.n, mediana: (regua === "corridos" ? l.c : l.u).mediana, p10: (regua === "corridos" ? l.c : l.u).p10, p90: (regua === "corridos" ? l.c : l.u).p90, media: (regua === "corridos" ? l.c : l.u).media, medianaOutra: (regua === "corridos" ? l.u : l.c).mediana }));
  return (
    <div className="overflow-x-auto">
      <Ordenavel linhas={dados} ordemNatural="do trecho">
        {(o) => (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <ThOrdenavel {...o.cabecalho("rotulo", true)} className="py-1.5 pr-2">{titulo}</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("n")} alinhamento="direita" className="py-1.5 pr-2">Amostra</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("mediana")} alinhamento="direita" className="py-1.5 pr-2">Mediana</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("medianaOutra")} alinhamento="direita" className="py-1.5 pr-2">{regua === "corridos" ? "Mediana (úteis)" : "Mediana (corridos)"}</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("p10")} alinhamento="direita" className="py-1.5 pr-2">p10</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("media")} alinhamento="direita" className="py-1.5">Média</ThOrdenavel>
              </tr>
            </thead>
            <tbody>
              {o.linhas.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                  <td className="py-1.5 pr-2">
                    <div className="font-medium text-slate-800 dark:text-slate-100">{l.rotulo}</div>
                    <div className="text-[11px] text-slate-400">{l.explica}</div>
                  </td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{int(l.n)}</td>
                  <td className="py-1.5 pr-2 text-right font-semibold tabular-nums">{l.mediana === null ? "sem base" : dec(l.mediana)}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums text-slate-500">{l.medianaOutra === null ? "" : dec(l.medianaOutra)}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{l.p10 === null ? "" : dec(l.p10)}</td>
                  <td className="py-1.5 text-right tabular-nums text-slate-500">{l.media === null ? "" : dec(l.media)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Ordenavel>
    </div>
  );
}

function Histograma({ valores, regua }: { valores: number[]; regua: Regua }) {
  const h = histograma(valores);
  return (
    <div>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={h.faixas} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} vertical={false} />
            <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={44} />
            <Tooltip {...TOOLTIP} formatter={(v) => [int(typeof v === "number" ? v : 0), "quantos"]} labelFormatter={(r) => `${r} ${regua === "corridos" ? "dias corridos" : "dias úteis"}`} />
            <Bar dataKey="n" fill={COR_BARRA} radius={[3, 3, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {h.negativos > 0 && <p className="text-[11px] text-amber-700 dark:text-amber-400">{int(h.negativos)} com a data final antes da inicial ficaram fora do gráfico (dado a conferir).</p>}
    </div>
  );
}

const valoresDe = (lista: Dias[], regua: Regua) => lista.map((d) => (regua === "corridos" ? d.corridos : d.uteis)).filter((x): x is number => x !== null);

export default function DistribuicaoDoLeadTime({ producao, cliente, hoje, periodo, escopo }: PropsDaSubAba) {
  const calendario = useCalendario();
  const feriados = useMemo(() => calendarioCompleto(calendario.feriados), [calendario.feriados]);
  const [regua, setRegua] = useState<Regua>("uteis");
  const [trechoOp, setTrechoOp] = useState<TrechoDaOp>("emissaoAoFim");
  const [trechoItem, setTrechoItem] = useState<TrechoDoItem>("pedidoAOp");
  const [grupo, setGrupo] = useState<"todas" | "meia" | "sem_meia">("todas");
  const meses12 = useMemo(() => mesesAte(hoje, 12), [hoje]);
  const comPeriodo = temPeriodo(periodo);
  const extra = extraDoPeriodo(periodo);

  const noAlvo = useMemo(() => {
    const doze = new Set(meses12);
    return (mes: string | null | undefined) => !!mes && (comPeriodo || doze.has(mes));
  }, [meses12, comPeriodo]);

  const prod = useRota<CorpoDaProducao>(urlDaProducao(producao, { visao: "ops", limite: 8000, ...extra }));
  const p = prod.r?.ok && prod.r.dados.ok ? (prod.r.dados as RespostaDaProducao) : null;
  const itensLidos = useRota<RespostaDoCliente>(urlDoCliente(cliente, { visao: "itens", familia: "700", estado: "com_elo", limite: 5000, ...extra }));
  const c = itensLidos.r?.ok ? itensLidos.r.dados : null;

  const daOp = useMemo(() => {
    const ops = (p?.ops ?? []).filter((l) => noAlvo(l.emissao?.slice(0, 7)) && (grupo === "todas" || (grupo === "meia") === l.loteParcial));
    const trechos = ops.map((l) => ({ mes: (l.emissao ?? "").slice(0, 7), t: trechosDaOp(l, feriados) }));
    const linhas = TRECHOS_DA_OP.map((tr) => ({
      ...tr,
      c: estatisticaDe(valoresDe(trechos.map((x) => x.t[tr.id]), "corridos")),
      u: estatisticaDe(valoresDe(trechos.map((x) => x.t[tr.id]), "uteis")),
    }));
    const meses = comPeriodo ? [...new Set(trechos.map((x) => x.mes))].sort() : meses12;
    const porMes = meses
      .map((m) => {
        const doMes = trechos.filter((x) => x.mes === m);
        const linha: Record<string, string | number | null> = { mes: m, ops: doMes.length };
        for (const tr of TRECHOS_DA_OP) linha[tr.id] = estatisticaDe(valoresDe(doMes.map((x) => x.t[tr.id]), regua)).mediana;
        return linha;
      });
    return { ops: ops.length, trechos, linhas, porMes };
  }, [p, noAlvo, grupo, feriados, meses12, regua, comPeriodo]);

  const doItem = useMemo(() => {
    const itens = (c?.itens ?? []).filter((l) => noAlvo(l.veredito.mes));
    const trechos = itens.map((l) => trechosDoItem(l, feriados));
    return {
      itens: itens.length,
      notaAntesDoPronto: trechos.filter((t) => t.notaAntesDoPronto).length,
      trechos,
      linhas: TRECHOS_DO_ITEM.map((tr) => ({ ...tr, c: estatisticaDe(valoresDe(trechos.map((t) => t[tr.id]), "corridos")), u: estatisticaDe(valoresDe(trechos.map((t) => t[tr.id]), "uteis")) })),
    };
  }, [c, noAlvo, feriados]);

  const comEloNaBase = c?.qualidade ? c.qualidade.item700ComElo + c.qualidade.item700SemElo : 0;

  return (
    <div className="space-y-4">
      <LegendaDoPeriodo periodo={periodo} lado="ambos" escopo="producao" dataPcp={producao.dataPcp} semPeriodo={`sem filtro de data, de ${mesBr(meses12[0])} a ${mesBr(meses12[11])} (a OP pelo mês da emissão, o item pelo da data comprometida).`} />
      <div className="flex flex-wrap items-center gap-3">
        <Escolha rotulo="dias" valor={regua} mudar={setRegua} opcoes={[{ id: "uteis", rotulo: "úteis (com feriados)" }, { id: "corridos", rotulo: "corridos" }]} />
      </div>
      <AvisosDoDado avisos={[calendario.aviso]} />
      <p className="text-[11px] text-slate-400">
        Dias úteis: segunda a sexta, menos os {int(calendario.feriados.length)} feriados e paradas do calendário ({calendario.fonte === "tabela" ? "o da plataforma" : "a lista escrita no código"}), contados de (início, fim]: sexta para segunda é 1.
      </p>

      <Secao titulo="Os trechos da OP" explica="Cada OP de produto acabado do retrato, pelo mês da emissão: quanto ela espera para começar, quanto leva na fábrica até a revisão final e quanto leva da revisão até a última entrada no estoque.">
        {!p ? (
          <EstadoDaLeitura leitura={prod} oQue="as OPs do retrato (400 dias)" titulo="Trechos da OP" />
        ) : (
          <div className="space-y-3">
            <IdadeDoRetrato rotulo="OPs de produto acabado" lidoEm={p.lidoEm} corpo={p} recarregar={prod.recarregar} />
            <Escolha rotulo="OPs" valor={grupo} mudar={setGrupo} opcoes={[{ id: "todas", rotulo: "todas" }, { id: "meia", rotulo: "só lote parcial" }, { id: "sem_meia", rotulo: "sem lotes parciais" }]} />
            <p className="text-xs text-slate-500 dark:text-slate-400">{int(daOp.ops)} OPs emitidas no período. Trecho sem uma das pontas (OP aberta, sem fim na revisora) fica fora daquele trecho e só dele.</p>
            <Estatisticas titulo={`Trecho (${regua === "uteis" ? "dias úteis" : "dias corridos"})`} linhas={daOp.linhas} regua={regua} />
            <div>
              <Escolha rotulo="histograma de" valor={trechoOp} mudar={setTrechoOp} opcoes={TRECHOS_DA_OP.map((t) => ({ id: t.id, rotulo: t.rotulo }))} />
              <Histograma valores={valoresDe(daOp.trechos.map((x) => x.t[trechoOp]), regua)} regua={regua} />
            </div>
            {daOp.porMes.length > 1 && (
              <div className="overflow-x-auto">
                <Ordenavel linhas={daOp.porMes} ordemNatural="do mês">
                  {(o) => (
                    <table className="w-full min-w-[720px] text-sm">
                      <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <tr>
                          <ThOrdenavel {...o.cabecalho("mes", true)} className="py-1.5 pr-2">Mês (mediana, {regua === "uteis" ? "úteis" : "corridos"})</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("ops")} alinhamento="direita" className="py-1.5 pr-2">OPs</ThOrdenavel>
                          {TRECHOS_DA_OP.map((t) => (
                            <ThOrdenavel key={t.id} {...o.cabecalho(t.id)} alinhamento="direita" className="py-1.5 pr-2">{t.rotulo}</ThOrdenavel>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {o.linhas.map((l) => (
                          <tr key={String(l.mes)} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                            <td className="py-1.5 pr-2 font-medium">{mesBr(String(l.mes))}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{int(Number(l.ops))}</td>
                            {TRECHOS_DA_OP.map((t) => (
                              <td key={t.id} className="py-1.5 pr-2 text-right tabular-nums">{l[t.id] === null ? "" : dec(Number(l[t.id]))}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Ordenavel>
              </div>
            )}
          </div>
        )}
      </Secao>

      <Secao titulo="Do pedido à OP e do estoque à nota" explica="Os dois trechos que só existem quando o item de pedido 700 tem elo com a OP (o ERP não liga pedido a OP; o elo é o da plataforma).">
        {!c ? (
          <EstadoDaLeitura leitura={itensLidos} oQue="os itens 700 com elo" titulo="Pedido → OP" />
        ) : !c.ok ? (
          <p className="text-sm text-slate-500">Sem retrato do item 700 ainda: os trechos aparecem depois da primeira coleta.</p>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {int(doItem.itens)} itens 700 com elo no período{comEloNaBase ? `; ${comPeriodo ? "no período" : "nos 12 meses"}, ${int(c.qualidade.item700ComElo)} dos ${int(comEloNaBase)} itens 700 julgados têm elo (${dec((c.qualidade.item700ComElo / comEloNaBase) * 100)}%)` : ""}. Com essa
              cobertura, o trecho descreve os itens vinculados, não a carteira inteira.
              {doItem.notaAntesDoPronto ? ` ${int(doItem.notaAntesDoPronto)} têm nota ANTES da primeira entrada da OP do elo: o elo pode estar errado, e o trecho estoque → nota delas fica fora.` : ""}
            </p>
            {(c.totalItens ?? 0) > (c.limite ?? 0) && <p className="text-xs text-amber-700 dark:text-amber-400">A rota trouxe os primeiros {int(c.limite)} de {int(c.totalItens)} itens com elo.</p>}
            <Estatisticas titulo={`Trecho (${regua === "uteis" ? "dias úteis" : "dias corridos"})`} linhas={doItem.linhas} regua={regua} />
            <div>
              <Escolha rotulo="histograma de" valor={trechoItem} mudar={setTrechoItem} opcoes={TRECHOS_DO_ITEM.map((t) => ({ id: t.id, rotulo: t.rotulo }))} />
              <Histograma valores={valoresDe(doItem.trechos.map((t) => t[trechoItem]), regua)} regua={regua} />
            </div>
          </div>
        )}
      </Secao>

      <Secao titulo="Pedido → nota e OP → revisão, por cliente e canal" explica="A distribuição do lead time de antes, inteira: a mediana e as faixas do pedido até a primeira nota e da OP até a revisão final, por cliente, canal e analista, as listas e o lead time × carteira.">
        {(comPeriodo || escopo === "producao") && (
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
            Esta parte lê outra fonte, com a própria janela e os próprios filtros: não segue {comPeriodo ? "o período nem " : ""}a escolha dos itens da barra de cima (o pedido → nota
            dela tem 700 e 711; a quebra por tipo de item separa os dois).
          </p>
        )}
        <LeadTime />
      </Secao>
    </div>
  );
}

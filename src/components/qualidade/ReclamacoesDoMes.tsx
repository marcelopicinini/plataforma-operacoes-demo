"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Cartao, Secao, botaoMiudo } from "@/components/ui/base";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { META_RECLAMACOES } from "@/lib/indicadores/metasDoMes";
import { DIAS_DE_RNC_PARADA, idadeEmDias, mesDaReclamacao, porRnc, type MesDoIndicador, type Reclamacao } from "@/lib/qualidade/reclamacoes";
import JanelaDasReclamacoes, { clienteDaRnc } from "./JanelaDasReclamacoes";
import { COR, CURSOR, TabelaSimples, curto, dataCurta, mesBr, mesPorExtenso, n0, pct, reais } from "./reclamacoesComuns";

export function porSituacao(rncs: readonly Reclamacao[], chave: (r: Reclamacao) => string, limite = 10) {
  const m = new Map<string, { chave: string; procede: number; analise: number; nao: number; total: number }>();
  for (const r of rncs) {
    const k = chave(r);
    const g = m.get(k) ?? { chave: k, procede: 0, analise: 0, nao: 0, total: 0 };
    g[r.procede === "sim" ? "procede" : r.procede === "nao" ? "nao" : "analise"]++;
    g.total++;
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.procede - a.procede || b.total - a.total).slice(0, limite);
}

export function GraficoPorSituacao({ dados, altura, aoClicar }: { dados: { chave: string; procede: number; analise: number; nao: number }[]; altura?: number; aoClicar?: (chave: string) => void }) {
  if (!dados.length) return <p className="text-xs text-slate-500">Nada no período.</p>;
  return (
    <div style={{ height: altura ?? Math.max(160, 34 * dados.length + 50), cursor: aoClicar ? "pointer" : undefined }} title={aoClicar ? "Clique numa barra para ver as reclamações" : undefined}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={dados}
          layout="vertical"
          margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
          onClick={aoClicar ? (e) => { if (e?.activeLabel !== undefined && e.activeLabel !== null) aoClicar(String(e.activeLabel)); } : undefined}
        >
          <CartesianGrid strokeDasharray="3 3" stroke={COR.grade} horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
          <YAxis type="category" dataKey="chave" width={170} tick={{ fontSize: 12 }} />
          <Tooltip {...TOOLTIP} cursor={CURSOR} />
          <Legend />
          <Bar dataKey="procede" name="procedem" stackId="s" fill={COR.procede} />
          <Bar dataKey="analise" name="em análise" stackId="s" fill={COR.analise} />
          <Bar dataKey="nao" name="não procedem" stackId="s" fill={COR.nao} radius={[0, 3, 3, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function ReclamacoesDoMes({ rs, indicador, hoje }: { rs: readonly Reclamacao[]; indicador: readonly MesDoIndicador[]; hoje: string }) {
  const meses = useMemo(() => [...indicador].map((m) => m.mes).reverse(), [indicador]);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const mes = escolhido && meses.includes(escolhido) ? escolhido : (meses[0] ?? hoje.slice(0, 7));
  const i = meses.indexOf(mes);
  const doIndicador = indicador.find((m) => m.mes === mes) ?? null;
  const corrente = mes === hoje.slice(0, 7);

  const rncs = useMemo(() => porRnc(rs), [rs]);
  const doMes = useMemo(() => rncs.filter((r) => mesDaReclamacao(r) === mes), [rncs, mes]);

  const emAnalise = useMemo(
    () =>
      rncs
        .filter((r) => r.procede === "analise" && mesDaReclamacao(r) <= mes)
        .map((r) => ({ ...r, idade: idadeEmDias(r, hoje) }))
        .sort((a, b) => (b.idade ?? 0) - (a.idade ?? 0)),
    [rncs, mes, hoje],
  );
  const procedentes = doMes.filter((r) => r.procede === "sim");
  const abertasHoje = rncs.filter((r) => r.aberta);
  const paradas = abertasHoje.filter((r) => (idadeEmDias(r, hoje) ?? 0) > DIAS_DE_RNC_PARADA).length;

  const [aberto, setAberto] = useState<{ tipo: "motivo" | "cliente"; chave: string } | null>(null);
  const motivoDe = (r: Reclamacao) => r.problema;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={botaoMiudo(false)} disabled={i >= meses.length - 1} onClick={() => setEscolhido(meses[i + 1])}>
          ‹ mês anterior
        </button>
        <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">{mesPorExtenso(mes)}</h2>
        <button type="button" className={botaoMiudo(false)} disabled={i <= 0} onClick={() => setEscolhido(meses[i - 1])}>
          mês seguinte ›
        </button>
        {corrente && <span className="text-xs text-amber-700 dark:text-amber-400">mês em andamento: as em análise ainda podem virar procedentes</span>}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        <Cartao titulo="Reclamações no mês" valor={doMes.length} sufixo="RNCs, pela ocorrência" />
        <Cartao titulo="Procedem" valor={doMes.filter((r) => r.procede === "sim").length} />
        <Cartao
          titulo="Em análise"
          valor={doMes.filter((r) => r.procede === "analise").length}
          tom={doMes.some((r) => r.procede === "analise") ? "atencao" : "neutro"}
        />
        <Cartao titulo="Não procedem" valor={doMes.filter((r) => r.procede === "nao").length} />
        <Cartao
          titulo="Procedentes da venda direta ÷ OPs"
          valor={pct(doIndicador?.indicador)}

          tom={corrente || doIndicador?.bateu === null || doIndicador?.bateu === undefined ? "neutro" : doIndicador.bateu ? "bom" : "ruim"}
          sufixo={doIndicador?.ops ? `${doIndicador.procedentes} ÷ ${n0(doIndicador.ops)} OPs · meta até ${pct(META_RECLAMACOES)}` : "sem as OPs do mês"}
        />
        <Cartao titulo="Peças procedentes" valor={n0(doIndicador?.pecasProcedentes ?? 0)} sufixo="soma dos itens reclamados" />
        <Cartao titulo="Com devolução" valor={doMes.filter((r) => r.devolucao).length} />
        <Cartao titulo="Despesa direta" valor={reais(doIndicador?.despesa ?? 0)} />
      </div>
      <p className="-mt-3 text-xs text-slate-500 dark:text-slate-400">
        Hoje há {abertasHoje.length} RNCs abertas no sistema da qualidade (de qualquer mês), {paradas} delas há mais de {DIAS_DE_RNC_PARADA} dias.
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <Secao titulo="Motivos do mês" explica="O problema registrado em cada RNC do mês, aberto por situação. Os que mais procedem primeiro.">
          <GraficoPorSituacao dados={porSituacao(doMes, motivoDe)} aoClicar={(chave) => setAberto({ tipo: "motivo", chave })} />
        </Secao>
        <Secao titulo="Clientes do mês" explica='Como foi digitado no sistema da qualidade, juntando maiúscula e minúscula ("Bombas Caldera" e "BOMBAS CALDERA").'>
          <GraficoPorSituacao dados={porSituacao(doMes, clienteDaRnc)} aoClicar={(chave) => setAberto({ tipo: "cliente", chave })} />
        </Secao>
      </div>
      {aberto && (
        <JanelaDasReclamacoes
          titulo={aberto.chave}
          tipo={aberto.tipo}
          rncs={doMes.filter((r) => (aberto.tipo === "motivo" ? motivoDe(r) : clienteDaRnc(r)) === aberto.chave)}
          todas={rncs}
          mes={mes}
          aoFechar={() => setAberto(null)}
        />
      )}

      <Secao
        titulo={`Em análise: o que falta decidir (${emAnalise.length})`}
        explica="As RNCs deste mês e dos anteriores que ainda não foram classificadas como procedentes ou não. As mais velhas primeiro: é a quem cobrar."
      >
        {emAnalise.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma em análise.</p>
        ) : (
          <TabelaSimples
            ordemNatural="da mais velha"
            linhas={emAnalise.map((r) => ({
              chave: r.id,
              mes: mesBr(mesDaReclamacao(r)),
              cliente: r.cliente,
              produto: r.descricaoItem,
              problema: r.problema,
              etapa: r.etapa,
              dias: r.idade,
              pecas: r.qtdProblema,
              resumo: curto(r.resumo || r.descricao),
            }))}
            colunas={[
              ["chave", "RNC", false],
              ["mes", "mês", false],
              ["cliente", "cliente", false],
              ["produto", "produto", false],
              ["problema", "problema", false],
              ["etapa", "etapa", false],
              ["dias", "dias aberta", true],
              ["pecas", "peças", true],
              ["resumo", "tratativa até agora", false],
            ]}
          />
        )}
      </Secao>

      <Secao
        titulo={`As procedentes do mês (${procedentes.length})`}
        explica="O resumo de cada uma, para a reunião. As peças são a soma dos itens reclamados da RNC."
      >
        {procedentes.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma procedente no mês.</p>
        ) : (
          <TabelaSimples
            linhas={procedentes.map((r) => ({
              chave: r.id,
              ocorrencia: dataCurta(r.ocorrencia),
              cliente: r.cliente,
              produto: r.descricaoItem,
              problema: r.problema,
              processo: r.processo,
              pecas: r.qtdProblema,
              devolucao: r.devolucao ? "sim" : "não",
              situacao: r.aberta ? r.etapa : `encerrada ${dataCurta(r.encerradaEm)}`,
              resumo: curto(r.resumo || r.descricao),
            }))}
            colunas={[
              ["chave", "RNC", false],
              ["ocorrencia", "ocorrência", false],
              ["cliente", "cliente", false],
              ["produto", "produto", false],
              ["problema", "problema", false],
              ["processo", "processo", false],
              ["pecas", "peças", true],
              ["devolucao", "devolução", false],
              ["situacao", "situação", false],
              ["resumo", "tratativa", false],
            ]}
          />
        )}
      </Secao>
    </div>
  );
}

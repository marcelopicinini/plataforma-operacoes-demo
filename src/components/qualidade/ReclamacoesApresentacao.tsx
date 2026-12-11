"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Cartao, Secao, botaoMiudo } from "@/components/ui/base";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { META_RECLAMACOES, metaDeReclamacoes } from "@/lib/indicadores/metasDoMes";
import { chaveDoCliente, mesDaReclamacao, porRnc, type MesDoIndicador, type Reclamacao } from "@/lib/qualidade/reclamacoes";
import { GraficoPorSituacao, porSituacao } from "./ReclamacoesDoMes";
import { COR, CURSOR, TabelaSimples, mesBr, mesPorExtenso, n0, pct, reais } from "./reclamacoesComuns";

function contarProcedentes(rncs: readonly Reclamacao[], chave: (r: Reclamacao) => string, limite = 8) {
  const m = new Map<string, number>();
  for (const r of rncs) if (r.procede === "sim") m.set(chave(r), (m.get(chave(r)) ?? 0) + 1);
  return [...m]
    .map(([nome, n]) => ({ nome, n }))
    .sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome))
    .slice(0, limite);
}

function BarraDeitada({ dados }: { dados: { nome: string; n: number }[] }) {
  if (!dados.length) return <p className="text-xs text-slate-500">Nenhuma procedente no período.</p>;
  return (
    <div style={{ height: Math.max(150, 34 * dados.length + 30) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} layout="vertical" margin={{ top: 4, right: 36, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={COR.grade} horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
          <YAxis type="category" dataKey="nome" width={170} tick={{ fontSize: 12 }} />
          <Tooltip {...TOOLTIP} cursor={CURSOR} />
          <Bar dataKey="n" name="procedentes" fill={COR.procede} radius={[0, 3, 3, 0]}>
            <LabelList dataKey="n" position="right" style={{ fontSize: 12, fill: COR.meta }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function ReclamacoesApresentacao({ rs, indicador, hoje }: { rs: readonly Reclamacao[]; indicador: readonly MesDoIndicador[]; hoje: string }) {
  const [comCorrente, setComCorrente] = useState(false);
  const mesDeHoje = hoje.slice(0, 7);
  const meses = useMemo(() => indicador.filter((m) => comCorrente || m.mes < mesDeHoje), [indicador, comCorrente, mesDeHoje]);
  const doPeriodo = useMemo(() => {
    const vale = new Set(meses.map((m) => m.mes));
    return porRnc(rs).filter((r) => vale.has(mesDaReclamacao(r)));
  }, [rs, meses]);

  const soma = (f: (m: MesDoIndicador) => number) => meses.reduce((s, m) => s + f(m), 0);
  const procedentes = soma((m) => m.procedentes);
  const comOps = meses.filter((m) => m.ops);

  const acumulado = comOps.length
    ? metaDeReclamacoes(
        comOps.reduce((s, m) => s + m.procedentes, 0),
        comOps.reduce((s, m) => s + (m.ops ?? 0), 0),
      )
    : null;
  const periodo = meses.length ? `${mesBr(meses[0].mes)} a ${mesBr(meses[meses.length - 1].mes)}` : "";
  const grafico = meses.map((m) => ({ ...m, rotulo: mesBr(m.mes), pct: m.indicador === null ? null : Math.round(m.indicador * 10000) / 100 }));

  if (!indicador.length) return <p className="text-sm text-slate-500">Nenhuma reclamação ainda.</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>
          {periodo
            ? `De ${mesPorExtenso(meses[0].mes)} a ${mesPorExtenso(meses[meses.length - 1].mes)}, pela data da ocorrência.`
            : "Ainda não há mês fechado."}
        </span>
        <button type="button" className={botaoMiudo(comCorrente)} onClick={() => setComCorrente(!comCorrente)}>
          {comCorrente ? "com o mês corrente" : "só meses fechados"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Cartao
          titulo="Procedentes da venda direta ÷ OPs"
          valor={pct(acumulado?.valor)}
          tom={acumulado?.bateu === null || acumulado?.bateu === undefined ? "neutro" : acumulado.bateu ? "bom" : "ruim"}
          sufixo={`acumulado ${periodo} · meta até ${pct(META_RECLAMACOES)}`}
        />
        <Cartao titulo="Reclamações" valor={soma((m) => m.rncs)} sufixo="RNCs registradas" />
        <Cartao
          titulo="Procedem"
          valor={procedentes}
          sufixo={soma((m) => m.rncs) ? `${pct(procedentes / soma((m) => m.rncs), 0)} das registradas` : undefined}
        />
        <Cartao titulo="Peças procedentes" valor={n0(soma((m) => m.pecasProcedentes))} />
        <Cartao titulo="Com devolução" valor={soma((m) => m.devolucoes)} />
        <Cartao titulo="Despesa direta" valor={reais(soma((m) => m.despesa))} />
      </div>

      <Secao
        titulo="Indicador da indústria: procedentes da venda direta ÷ OPs, mês a mês"
        explica={`RNCs procedentes da VENDA DIRETA no mês (sistema da qualidade, pela ocorrência; a distribuidora revende e fica fora) ÷ OPs com produto pronto aprovado no mês (ERP, lote parcial incluída). A linha é a meta de ${pct(META_RECLAMACOES)}. É a mesma conta da meta nos Indicadores de produção.`}
      >
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={grafico} margin={{ top: 24, right: 84, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={COR.grade} vertical={false} />
              <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
              <YAxis
                tick={{ fontSize: 12 }}
                tickFormatter={(v: number) => `${v.toLocaleString("pt-BR")}%`}
                width={48}
                domain={[0, (max: number) => Math.ceil(Math.max(max, META_RECLAMACOES * 100) * 1.2)]}
                allowDecimals={false}
              />
              <Tooltip
                {...TOOLTIP}
                cursor={CURSOR}
                formatter={(_v, _n, item) => {
                  const m = item.payload as MesDoIndicador;
                  return [`${pct(m.indicador)} (${m.procedentes} ÷ ${n0(m.ops)} OPs)`, "procedentes ÷ OPs"];
                }}
              />
              <ReferenceLine
                y={META_RECLAMACOES * 100}
                stroke={COR.meta}
                strokeDasharray="6 4"
                label={{ value: `meta ${pct(META_RECLAMACOES)}`, position: "right", fontSize: 11, fill: COR.meta }}
              />
              <Bar dataKey="pct" name="procedentes ÷ OPs" radius={[3, 3, 0, 0]} maxBarSize={110}>
                {grafico.map((m) => (
                  <Cell key={m.mes} fill={m.bateu === false ? COR.acimaDaMeta : COR.procede} />
                ))}
                <LabelList
                  dataKey="pct"
                  position="top"
                  style={{ fontSize: 12, fill: COR.meta }}
                  formatter={(v: unknown) => (v === null || v === undefined ? "" : `${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}%`)}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Secao>

      <Secao
        titulo="Reclamações por mês e como terminaram"
        explica="Cada RNC uma vez, por mais itens que tenha. Em análise é o que ainda não foi classificado."
      >
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={grafico} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={COR.grade} vertical={false} />
              <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={36} />
              <Tooltip {...TOOLTIP} cursor={CURSOR} />
              <Legend />
              <Bar dataKey="procedentes" name="procedem" stackId="s" fill={COR.procede} maxBarSize={110} />
              <Bar dataKey="emAnalise" name="em análise" stackId="s" fill={COR.analise} />
              <Bar dataKey="naoProcedem" name="não procedem" stackId="s" fill={COR.nao} radius={[3, 3, 0, 0]}>
                <LabelList dataKey="rncs" position="top" style={{ fontSize: 12, fill: COR.meta }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Secao>

      <div className="grid gap-6 lg:grid-cols-2">
        <Secao titulo="Os motivos das procedentes" explica={`O problema registrado na RNC, ${periodo}.`}>
          <BarraDeitada dados={contarProcedentes(doPeriodo, (r) => r.problema)} />
        </Secao>
        <Secao titulo="Os clientes com mais procedentes" explica="Como foi digitado no sistema da qualidade, juntando maiúscula e minúscula.">
          <BarraDeitada dados={contarProcedentes(doPeriodo, (r) => chaveDoCliente(r.cliente))} />
        </Secao>
        <Secao titulo="O processo afetado nas procedentes">
          <BarraDeitada dados={contarProcedentes(doPeriodo, (r) => r.processo)} />
        </Secao>
        <Secao titulo="Por unidade" explica="Todas as RNCs do período, por situação.">
          <GraficoPorSituacao dados={porSituacao(doPeriodo, (r) => r.unidade || "(sem unidade)")} />
        </Secao>
      </div>

      <Secao titulo="Mês a mês, em números" explica="A tabela por trás dos gráficos, para copiar para a apresentação.">
        <TabelaSimples
          ordemNatural="do calendário"
          linhas={meses.map((m) => ({
            chave: mesBr(m.mes),
            mes: m.mes,
            rncs: m.rncs,
            procedentes: m.procedentes,
            emAnalise: m.emAnalise,
            naoProcedem: m.naoProcedem,
            ops: m.ops,
            indicador: pct(m.indicador),
            situacao: m.bateu === null ? "" : m.bateu ? "dentro da meta" : "acima da meta",
            pecas: m.pecasProcedentes,
            devolucoes: m.devolucoes,
            despesa: reais(m.despesa),
          }))}
          colunas={[
            ["chave", "mês", false],
            ["rncs", "RNCs", true],
            ["procedentes", "procedem", true],
            ["emAnalise", "em análise", true],
            ["naoProcedem", "não procedem", true],
            ["ops", "OPs", true],
            ["indicador", "procedentes ÷ OPs", false],
            ["situacao", "meta", false],
            ["pecas", "peças procedentes", true],
            ["devolucoes", "devoluções", true],
            ["despesa", "despesa direta", false],
          ]}
        />
      </Secao>
    </div>
  );
}

"use client";

import { mediana } from "@/lib/estatistica";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { filtrar, resumirPeriodo } from "@/lib/mes/eficiencia";
import { baldeDoRecorte } from "@/lib/mes/eficiencia";
import type { DiaMaquina } from "@/lib/mes/eficiencia";

import {
  BotaoRotulos,
  COR,
  ESTILO_ROTULO,
  ParetoDeParadas,
  Secao,
  SetupEmFoco,
  TendenciaDeMotivos,
  nf,
} from "@/components/mes/AnaliseProducao";
import {
  ComAnalise,
  FiltroRecorte,
  maquinaParaFiltro,
  nomeDoRecorte,
  resumoDeSetups,
  setupsLongosDoRecorte,
  useRecorte,
} from "./Vivo";
import type { RespostaAnalise } from "@/lib/mes/cacheAnalise";

export default function ParadasVivo() {
  return <ComAnalise partes={["dias"]}>{(r) => <Conteudo r={r} />}</ComAnalise>;
}

function Conteudo({ r }: { r: RespostaAnalise }) {

  const recorte = useRecorte({ permitirTodas: true });
  const { maquina, de, ate } = recorte;

  const diasF = useMemo(
    () => filtrar(r.dias!, de, ate, maquinaParaFiltro(maquina)),
    [r.dias, de, ate, maquina]
  );
  const resumo = useMemo(() => resumirPeriodo(diasF), [diasF]);
  const setups = useMemo(() => resumoDeSetups(diasF), [diasF]);
  const longos = useMemo(() => setupsLongosDoRecorte(diasF), [diasF]);

  return (
    <div className="space-y-5">
      <FiltroRecorte r={recorte} />

      <ParetoDaMaquina diasF={diasF} recorte={nomeDoRecorte(maquina)} />

      <ParetoDeParadas dias={diasF} totalOps={resumo.ops} recorte={nomeDoRecorte(maquina)} />

      <TendenciaDeMotivos dias={diasF} />

      <TrocasDeMatriz diasF={diasF} maquina={maquina} />

      <SetupEmFoco
        setups={setups}
        longos={longos}
        totalOps={resumo.ops}
        minutosLigado={resumo.minutosProduzindo + resumo.minutosParadaProducao}
      />
    </div>
  );
}

function segundaDaSemana(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function TrocasDeMatriz({ diasF, maquina }: { diasF: DiaMaquina[]; maquina: string }) {
  const [rotulos, setRotulos] = useState(false);

  const balde =

    baldeDoRecorte(diasF);

  const serie = useMemo(() => {
    type Acc = { dias: number; transicoes: number; apontadas: number; minutos: number };
    const baldes = new Map<string, Acc>();
    for (const d of diasF) {
      if (d.minutosProduzindo <= 0) continue;
      const chave = balde === "mes" ? d.dia.slice(0, 7) : segundaDaSemana(d.dia);
      const troca = d.paradas.find((p) => p.motivo.toLowerCase().includes("troca de ferramenta"));
      const a = baldes.get(chave) ?? { dias: 0, transicoes: 0, apontadas: 0, minutos: 0 };
      a.dias += 1;
      a.transicoes += d.transicoesDeMatriz;
      a.apontadas += troca?.ocorrencias ?? 0;
      a.minutos += troca?.minutos ?? 0;
      baldes.set(chave, a);
    }
    return [...baldes.entries()]
      .sort((x, y) => x[0].localeCompare(y[0]))
      .map(([chave, a]) => ({
        rotulo:
          balde === "mes"
            ? `${chave.slice(5, 7)}/${chave.slice(2, 4)}`
            : `${chave.slice(8, 10)}/${chave.slice(5, 7)}`,
        trocasPorDia: Math.round((a.transicoes / a.dias) * 10) / 10,
        apontadasPorDia: Math.round((a.apontadas / a.dias) * 10) / 10,
        minPorTroca: a.apontadas > 0 ? Math.round((a.minutos / a.apontadas) * 10) / 10 : null,
        transicoes: a.transicoes,
        apontadas: a.apontadas,
      }));
  }, [diasF, balde]);

  const totais = useMemo(() => {
    const transicoes = serie.reduce((s, p) => s + p.transicoes, 0);
    const apontadas = serie.reduce((s, p) => s + p.apontadas, 0);
    const minPorTroca = serie.map((p) => p.minPorTroca).filter((v): v is number => v !== null);
    return {
      transicoes,
      apontadas,

      mediana: mediana(minPorTroca),
    };
  }, [serie]);

  return (
    <Secao
      titulo="Troca de ferramenta: quantas por dia, e quão lentas"
      responde="Muitas trocas com duração normal pedem revisão da programação; trocas mais demoradas que o normal pedem atenção ao método de troca. São remédios diferentes."
    >
      <div className="mb-2 flex justify-end">
        <BotaoRotulos ativo={rotulos} onClick={() => setRotulos((v) => !v)} />
      </div>

      {serie.length < 2 ? (
        <p className="py-8 text-center text-sm text-slate-400">
          O recorte tem menos de {balde === "mes" ? "dois meses" : "duas semanas"} com produção.
        </p>
      ) : (
        <>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={serie} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
                <CartesianGrid vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  label={{ value: "trocas/dia", angle: -90, position: "insideLeft", fontSize: 11 }}
                />
                <Tooltip
                  {...TOOLTIP}
                  formatter={(v, nome) => [nf(Number(v), 1), String(nome)]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="trocasPorDia"
                  name="trocas reais por dia (sequência produzida)"
                  fill={COR.produzindo}
                  radius={[3, 3, 0, 0]}
                >
                  {rotulos && (
                    <LabelList
                      dataKey="trocasPorDia"
                      position="top"
                      formatter={(v) => nf(Number(v), 1)}
                      style={ESTILO_ROTULO}
                    />
                  )}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="apontadasPorDia"
                  name="apontadas por dia como TROCA DE FERRAMENTA"
                  stroke={COR.parada}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                >
                  {rotulos && (
                    <LabelList
                      dataKey="apontadasPorDia"
                      position="bottom"
                      formatter={(v) => nf(Number(v), 1)}
                      style={ESTILO_ROTULO}
                    />
                  )}
                </Line>
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={serie} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
                <CartesianGrid vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  label={{ value: "min/troca", angle: -90, position: "insideLeft", fontSize: 11 }}
                />
                <Tooltip
                  {...TOOLTIP}
                  formatter={(v) => [`${nf(Number(v), 1)} min`, "por troca apontada"]}
                />
                <Line
                  type="monotone"
                  connectNulls
                  dataKey="minPorTroca"
                  name="min por troca apontada"
                  stroke={COR.parada}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                >
                  {rotulos && (
                    <LabelList
                      dataKey="minPorTroca"
                      position="top"
                      formatter={(v) => nf(Number(v), 1)}
                      style={ESTILO_ROTULO}
                    />
                  )}
                </Line>
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <p className="mt-2 text-xs text-slate-400">
            {nomeDoRecorte(maquina)} ·{" "}
            {balde === "mes" ? "médias por dia, um ponto por mês" : "médias por dia, um ponto por semana"} ·{" "}
            {totais.apontadas} trocas apontadas no recorte · mediana{" "}
            {totais.mediana !== null ? nf(totais.mediana, 1) : "—"} min por troca apontada 
          </p>
        </>
      )}
    </Secao>
  );
}

function ParetoDaMaquina({ diasF, recorte }: { diasF: DiaMaquina[]; recorte: string }) {
  const dados = useMemo(() => {
    let ligado = 0;
    const porMotivo = new Map<string, { minutos: number; ocorrencias: number }>();
    for (const d of diasF) {
      ligado += d.minutosProduzindo;
      for (const p of d.paradas) {
        ligado += p.minutos;
        const a = porMotivo.get(p.motivo) ?? { minutos: 0, ocorrencias: 0 };
        a.minutos += p.minutos;
        a.ocorrencias += p.ocorrencias;
        porMotivo.set(p.motivo, a);
      }
    }
    const linhas = [...porMotivo.entries()]
      .filter(([motivo, a]) => a.minutos > 0 && !/FIM DE TURNO|INTERVALO|REFEI/i.test(motivo))
      .map(([motivo, a]) => ({ motivo, ...a, porOcorrencia: a.ocorrencias ? a.minutos / a.ocorrencias : 0 }))
      .sort((x, y) => y.minutos - x.minutos);
    const total = linhas.reduce((s, l) => s + l.minutos, 0);
    const medianaOc = mediana(linhas.map((l) => l.ocorrencias)) ?? 0;
    const medianaDur = mediana(linhas.map((l) => l.porOcorrencia)) ?? 0;
    const acumulados = linhas.reduce<number[]>((acc, l) => [...acc, (acc.at(-1) ?? 0) + l.minutos], []);
    return {
      ligado,
      linhas: linhas.map((l, i) => {
        const acumulado = acumulados[i];
        return {
          ...l,
          pctLinha: ligado ? (l.minutos / ligado) * 100 : 0,
          acumulado: total ? (acumulado / total) * 100 : 0,
          raraELonga: l.ocorrencias <= Math.max(2, medianaOc / 2) && l.porOcorrencia >= Math.max(30, medianaDur * 2),
        };
      }),
    };
  }, [diasF]);

  return (
    <Secao
      titulo="Pareto das paradas: quanto do tempo da linha cada motivo consome"
      responde="Os primeiros motivos da lista concentram a maior parte do tempo perdido e são onde a ação do dia a dia rende mais. As marcadas como rara e longa acontecem pouco, mas cada ocorrência custa caro: pedem um plano de engenharia, não uma ação do turno."
    >
      {dados.linhas.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">Nenhuma parada no recorte.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">Motivo</th>
                <th className="py-2 pr-3 text-right font-medium">% do tempo da linha</th>
                <th className="py-2 pr-3 text-right font-medium">Acumulado</th>
                <th className="py-2 pr-3 text-right font-medium">Ocorrências</th>
                <th className="py-2 pr-3 text-right font-medium">Min por ocorrência</th>
                <th className="py-2 pr-3 text-right font-medium">Horas no total</th>
              </tr>
            </thead>
            <tbody>
              {dados.linhas.map((l) => (
                <tr key={l.motivo} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="py-1.5 pr-3 text-slate-800 dark:text-slate-200">
                    {l.motivo}
                    {l.raraELonga && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                        rara e longa
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    <span className="inline-flex items-center gap-2">
                      <span className="hidden h-1.5 rounded bg-teal-500 sm:inline-block" style={{ width: `${Math.max(2, Math.min(80, l.pctLinha * 4))}px` }} />
                      {nf(l.pctLinha, 1)}%
                    </span>
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-slate-500">{nf(l.acumulado, 0)}%</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{nf(l.ocorrencias, 0)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{nf(l.porOcorrencia, 0)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{nf(l.minutos / 60, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-400">
            {recorte} · base: {nf(dados.ligado / 60, 0)} horas de máquina ligada no período, sem fim de turno e intervalos.
          </p>
        </div>
      )}
    </Secao>
  );
}

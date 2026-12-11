"use client";

import EstadoDoErp from "@/components/ui/EstadoDoErp";

import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  analisar,
  serieDiaria,
  diasComProducao,
  ultimoDiaAntesDe,
  mesesComProducao,
  somarSemRoteiro,
  type OpsSemRoteiro,
  type OpSemRoteiro,
} from "@/lib/dw/analiseProducao";
import type { ProducaoOpDia } from "@/lib/dw/producao";
import type { MotivoDeOp } from "@/lib/dw/reuniao";
import { EXPLICACAO_DA_PERDA, ROTULO_DA_PERDA } from "@/lib/producao/perda";
import { ROTULO_LOTE_COMO_O_BI } from "@/lib/producao/loteMedio";
import Ordenavel from "@/components/ui/Ordenavel";
import ComboBox from "@/components/ui/ComboBox";
import { ThOrdenavel } from "@/components/ui/base";

type Resposta =
  | { ok: false; mensagem?: string; oQueFazer?: string; erro?: string }
  | {
      ok: true;
      geradoEm: string;
      linhas: ProducaoOpDia[];
      motivos: MotivoDeOp[];
      semRoteiro: OpsSemRoteiro[];

      semRoteiroLista?: OpSemRoteiro[];
    };

const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
const pct = (v: number | null) => (v === null ? "" : `${(v * 100).toFixed(2).replace(".", ",")}%`);
const diaBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const nomeDoDia = (iso: string) => DIAS_SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const NOMES_DE_MES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const rotuloDoMes = (mes: string) => {
  const i = Number(mes.slice(5, 7)) - 1;
  return i >= 0 && i < 12 ? `${NOMES_DE_MES[i]}/${mes.slice(0, 4)}` : mes;
};
const hojeLocal = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

const COR_ALVO = "#d97706";
const COR_NEUTRA = "#94a3b8";
const COR_PRODUCAO = "#0d9488";

function Cartao({ titulo, valor, nota, destaque, dica }: { titulo: string; valor: string; nota?: string; destaque?: boolean; dica?: string }) {
  return (
    <div
      title={dica}
      className={`rounded-lg border px-4 py-3 ${
        destaque
          ? "border-amber-300 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-500/10"
          : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
      }`}
    >
      <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">{titulo}</p>
      <p
        className={`mt-1 text-2xl font-bold tabular-nums ${
          destaque ? "text-amber-800 dark:text-amber-300" : "text-slate-900 dark:text-slate-100"
        }`}
      >
        {valor}
      </p>
      {nota && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{nota}</p>}
    </div>
  );
}

function Secao({ titulo, responde, acao, children }: { titulo: string; responde: string; acao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{titulo}</h3>
          <p className="mt-0.5 mb-4 max-w-3xl text-xs text-slate-400">{responde}</p>
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

const th = "px-2 py-2 text-xs uppercase text-slate-400";
const td = "px-2 py-1.5 tabular-nums";

type Modo = "dia" | "mes" | "periodo";

export default function AnaliseProducao() {
  const [dados, setDados] = useState<Resposta | null>(null);
  const [modo, setModo] = useState<Modo>("dia");
  const [diaEscolhido, setDiaEscolhido] = useState<string | null>(null);
  const [mesEscolhido, setMesEscolhido] = useState<string | null>(null);
  const [livre, setLivre] = useState<{ de: string; ate: string } | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch("/api/dw/analise-producao")
      .then((r) => r.json() as Promise<Resposta>)
      .then((d) => {
        if (vivo) setDados(d);
      })
      .catch(() => {
        if (vivo) setDados({ ok: false, mensagem: "Não consegui falar com a plataforma." });
      });
    return () => {
      vivo = false;
    };
  }, []);

  const hoje = useMemo(() => hojeLocal(), []);

  const visao = useMemo(() => {
    if (!dados?.ok) return null;
    const dias = diasComProducao(dados.linhas);
    const meses = mesesComProducao(dados.linhas);

    const dia = diaEscolhido ?? ultimoDiaAntesDe(dados.linhas, hoje) ?? dias[0] ?? hoje;
    const mes = mesEscolhido ?? dia.slice(0, 7);
    const primeiro = dias[dias.length - 1] ?? dia;
    const periodo = livre ?? { de: `${dia.slice(0, 7)}-01` < primeiro ? primeiro : `${dia.slice(0, 7)}-01`, ate: dia };
    const [de, ate] = modo === "dia" ? [dia, dia] : modo === "mes" ? [`${mes}-01`, `${mes}-31`] : [periodo.de, periodo.ate];
    return {
      dias,
      meses,
      dia,
      mes,
      de,
      ate,
      analise: analisar(dados.linhas, dados.motivos, de, ate),
      primeiro,
      serie: modo === "periodo" ? serieDiaria(dados.linhas, de, ate) : serieDiaria(dados.linhas, `${mes}-01`, `${mes}-31`),
      semRoteiro: somarSemRoteiro(dados.semRoteiro, de, ate),
      semRoteiroLista: (dados.semRoteiroLista ?? []).filter((o) => o.dia >= de && o.dia <= ate),
    };
  }, [dados, modo, diaEscolhido, mesEscolhido, livre, hoje]);

  if (dados === null) {
    return <p className="py-10 text-center text-sm text-slate-400">Lendo o ERP…</p>;
  }
  if (!dados.ok) {
    return (
      <div className="rounded-lg border border-slate-300 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-900">
        <p className="font-semibold text-slate-800 dark:text-slate-200">
          {dados.mensagem ?? dados.erro ?? "Não deu para ler o ERP."}
        </p>
        {dados.oQueFazer && <p className="mt-1 text-slate-600 dark:text-slate-400">{dados.oQueFazer}</p>}
      </div>
    );
  }
  if (!visao) return null;

  const { analise, dias, meses, dia, mes, serie, semRoteiro, semRoteiroLista, primeiro } = visao;
  const t = analise.totais;
  const indiceDoDia = dias.indexOf(dia);
  const diaAnterior = indiceDoDia >= 0 && indiceDoDia < dias.length - 1 ? dias[indiceDoDia + 1] : null;
  const diaSeguinte = indiceDoDia > 0 ? dias[indiceDoDia - 1] : null;

  const rotulo = modo === "dia" ? `${nomeDoDia(dia)}, ${diaBR(dia)}` : modo === "mes" ? rotuloDoMes(mes) : `${diaBR(visao.de)} a ${diaBR(visao.ate)}`;
  const dadosMotivos = analise.motivos.slice(0, 12).map((m) => ({
    motivo: m.motivo.length > 24 ? `${m.motivo.slice(0, 23)}…` : m.motivo,
    completo: m.motivo,
    pecas: Math.round(m.pecas),
    fatia: m.fatia,
    ops: m.ops,
  }));
  const dadosSerie = serie.map((d) => ({ dia: d.dia.slice(8, 10), realizado: Math.round(d.realizado), perda: Math.round(d.perda), lotes: d.lotes }));

  const foraDaRegua = t.cq > 0 || t.estorno > 0 || semRoteiro.ops > 0 || (semRoteiro.cq ?? 0) > 0;

  return (
    <div className="space-y-5">

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex gap-1.5">
          {(
            [
              ["dia", "Um dia"],
              ["mes", "O mês"],
              ["periodo", "Período"],
            ] as [Modo, string][]
          ).map(([id, nome]) => (
            <button
              key={id}
              type="button"
              onClick={() => setModo(id)}
              className={`rounded-md border px-3 py-1.5 text-sm transition ${
                modo === id
                  ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                  : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {nome}
            </button>
          ))}
        </div>
        {modo === "dia" ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!diaAnterior}
              onClick={() => diaAnterior && setDiaEscolhido(diaAnterior)}
              className="rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
              title="dia anterior com produção"
            >
              ◂
            </button>
            <div className="w-56">
              <ComboBox opcoes={dias.map((d) => ({ value: d, label: `${diaBR(d)} (${nomeDoDia(d)})` }))} valor={dia} onChange={setDiaEscolhido} />
            </div>
            <button
              type="button"
              disabled={!diaSeguinte}
              onClick={() => diaSeguinte && setDiaEscolhido(diaSeguinte)}
              className="rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
              title="dia seguinte com produção"
            >
              ▸
            </button>
          </div>
        ) : modo === "mes" ? (
          <div className="w-48">
            <ComboBox opcoes={meses.map((m) => ({ value: m, label: rotuloDoMes(m) }))} valor={mes} onChange={setMesEscolhido} />
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm" title={`O ERP desta tela vai de ${diaBR(primeiro)} até hoje.`}>
            <input type="date" value={visao.de} min={primeiro} max={hoje} onChange={(e) => e.target.value && setLivre({ de: e.target.value, ate: visao.ate < e.target.value ? e.target.value : visao.ate })} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
            <span className="text-slate-400">a</span>
            <input type="date" value={visao.ate} min={visao.de} max={hoje} onChange={(e) => e.target.value && setLivre({ de: visao.de, ate: e.target.value })} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
          </div>
        )}
        <span className="ml-auto text-xs text-slate-400">
          {rotulo} · {t.lotes} {t.lotes === 1 ? "lote" : "lotes"} · ERP lido{" "}
          {new Date(dados.geradoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}{" "}
          <EstadoDoErp corpo={dados} />
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Cartao titulo="Real. Geral" valor={`${fmt(t.geral)} pç`} nota="realizado + perdido" />
        <Cartao titulo="Realizado" valor={`${fmt(t.realizado)} pç`} nota="produzido bom: entrou no estoque menos o fora de especificação" />
        <Cartao titulo="Perdido" valor={`${fmt(t.perda)} pç`} nota={`refugo ${fmt(t.refugo)} pç (a OP inteira, uma vez) + fora de especificação ${fmt(t.fora)} pç`} destaque={t.perda > 0} />
        <Cartao titulo={ROTULO_DA_PERDA} valor={t.pct === null ? "sem base" : pct(t.pct)} nota={`refugo ${pct(t.pctRefugo)} + fora de especificação ${pct(t.pctFora)}`} dica={EXPLICACAO_DA_PERDA} destaque={(t.pct ?? 0) > 0.047} />
        <Cartao titulo="Nº Lotes" valor={String(t.lotes)} nota="OPs que produziram" />

        <Cartao
          titulo="Lote méd"
          valor={t.loteMedioSemLoteParcial === null ? "" : `${fmt(t.loteMedioSemLoteParcial)} pç`}
          nota={
            t.loteMedioBi === null
              ? "média da ordem, sem lote parcial"
              : `sem lote parcial${t.lotesDeLoteParcial > 0 ? ` (${t.lotesDeLoteParcial} fora)` : ""} · ${ROTULO_LOTE_COMO_O_BI}: ${fmt(t.loteMedioBi)} pç`
          }
        />
      </div>

      {foraDaRegua && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <p className="font-semibold">O que a régua deixa fora, e o BI também:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {t.cq > 0 && (
              <li>
                <span className="font-medium">{fmt(t.cq)} pç</span> entraram no depósito CQ. Não contam como produção boa nem como perda: é
                material parado para avaliação.
              </li>
            )}
            {t.estorno > 0 && (
              <li>
                <span className="font-medium">{fmt(t.estorno)} pç</span> de estorno de acabado, já descontados do realizado.
              </li>
            )}
            {(semRoteiro.cq ?? 0) > 0 && (
              <li>

                <span className="font-medium">{fmt(semRoteiro.cq ?? 0)} pç</span> dessas OPs sem roteiro entraram no
                depósito CQ. <strong>Não estão no número abaixo</strong>: é material parado para avaliação, como o CQ
                das demais OPs.
              </li>
            )}
            {semRoteiro.ops > 0 && (
              <li>
                <span className="font-medium">
                  {fmt(semRoteiro.pecas)} pç em {semRoteiro.ops} {semRoteiro.ops === 1 ? "OP" : "OPs"}
                </span>{" "}
                entraram no estoque como acabado <strong>sem nenhuma operação de roteiro no ERP</strong> (estorno já
                descontado). É produto bom no estoque que o BI não conta, e esta tela segue o BI; mas elas existem.

                {semRoteiroLista.length > 0 && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-teal-700 underline decoration-dotted dark:text-teal-400">
                      quais são
                    </summary>
                    <Ordenavel linhas={semRoteiroLista} ordemNatural="da análise">
                      {(o) => (
                        <table className="mt-1 text-xs">
                          <thead>
                            <tr className="text-left text-slate-500 dark:text-slate-400">
                              <ThOrdenavel maiusculas={false} {...o.cabecalho("op")} className="pr-3 font-medium">OP</ThOrdenavel>
                              <ThOrdenavel maiusculas={false} {...o.cabecalho("descr", true)} className="pr-3 font-medium">Item</ThOrdenavel>
                              <ThOrdenavel maiusculas={false} {...o.cabecalho("familia", true)} className="pr-3 font-medium">Família</ThOrdenavel>
                              <ThOrdenavel maiusculas={false} {...o.cabecalho("dia")} className="pr-3 font-medium">Entrou em</ThOrdenavel>
                              <ThOrdenavel maiusculas={false} {...o.cabecalho("dep", true)} className="pr-3 font-medium">Depósito</ThOrdenavel>
                              <ThOrdenavel maiusculas={false} {...o.cabecalho("pecas")} alinhamento="direita" className="pr-3 font-medium">Peças</ThOrdenavel>
                              <ThOrdenavel maiusculas={false} {...o.cabecalho("estado", true)} className="font-medium">OP no ERP</ThOrdenavel>
                            </tr>
                          </thead>
                          <tbody>
                            {o.linhas.map((o) => (
                              <tr key={o.op} className="border-t border-slate-200 dark:border-slate-800">
                                <td className="pr-3 font-mono">{o.op}</td>
                                <td className="pr-3">
                                  {o.descr} <span className="font-mono text-slate-400">{o.item}</span>
                                </td>
                                <td className="pr-3">{o.familia}</td>
                                <td className="pr-3 tabular-nums">{diaBR(o.dia)}</td>
                                <td className="pr-3">{o.dep}</td>
                                <td className="pr-3 text-right tabular-nums">{fmt(o.pecas)} pç</td>
                                <td className="text-slate-500 dark:text-slate-400">
                                  {o.estado ?? "—"}
                                  {o.qtdOrdem ? ` · ordem de ${fmt(o.qtdOrdem)} pç` : ""}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </Ordenavel>
                  </details>
                )}
              </li>
            )}
          </ul>
        </div>
      )}

      <Secao
        titulo="Por família"
        responde="A tabela de cima da página do BI: a família do cadastro, o que produziu, o que perdeu, o lote médio e quantas OPs. O lote médio DESTA tabela é o do BI com o filtro sem lote parcial (real. geral das OPs cheias ÷ lotes cheios), o mesmo número como o BI da reunião; o cartão do topo é o da regra da reunião (quantidade da ordem ÷ OPs cheias). As OPs de lote parcial seguem em produção, perda e Nº lotes."
      >
        <div className="overflow-x-auto">
          <Ordenavel linhas={analise.familias} ordemNatural="da análise">
            {(o) => (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("familia", true)} className={th}>Família de materiais</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("geral")} alinhamento="direita" className={`${th}`}>Real. geral</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("realizado")} alinhamento="direita" className={`${th}`}>Realizado</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("perda")} alinhamento="direita" className={`${th}`}>Perdido</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("pct")} alinhamento="direita" className={`${th}`} title={EXPLICACAO_DA_PERDA}>{ROTULO_DA_PERDA}</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("loteMedio")} alinhamento="direita" className={`${th}`}>Lote méd</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("lotes")} alinhamento="direita" className={`${th}`}>Nº lotes</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((f) => (
                    <tr key={f.familia} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                      <td className="px-2 py-1.5 text-slate-800 dark:text-slate-100">{f.familia}</td>
                      <td className={`${td} text-right`}>{fmt(f.geral)}</td>
                      <td className={`${td} text-right`}>{fmt(f.realizado)}</td>
                      <td className={`${td} text-right`}>{f.perda > 0 ? fmt(f.perda) : ""}</td>
                      <td className={`${td} text-right ${(f.pct ?? 0) > 0.047 ? "font-semibold text-amber-700 dark:text-amber-400" : "text-slate-600 dark:text-slate-400"}`}>
                        {f.perda > 0 ? pct(f.pct) : ""}
                      </td>
                      <td className={`${td} text-right text-slate-600 dark:text-slate-400`}>{f.loteMedio === null ? "" : fmt(f.loteMedio)}</td>
                      <td className={`${td} text-right text-slate-600 dark:text-slate-400`}>{f.lotes}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-300 font-semibold dark:border-slate-700">
                    <td className="px-2 py-2">Total</td>
                    <td className={`${td} text-right`}>{fmt(t.geral)}</td>
                    <td className={`${td} text-right`}>{fmt(t.realizado)}</td>
                    <td className={`${td} text-right`}>{fmt(t.perda)}</td>
                    <td className={`${td} text-right`}>{pct(t.pct)}</td>
                    <td className={`${td} text-right`}>{t.loteMedioBi === null ? "" : fmt(t.loteMedioBi)}</td>
                    <td className={`${td} text-right`}>{t.lotes}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </Ordenavel>
        </div>
      </Secao>

      <Secao
        titulo="Cada OP"
        responde="A tabela de baixo da página do BI, OP por OP. Uma OP que produziu em mais de um dia aparece em cada dia com a perda inteira, como no BI; no mês, ela conta uma vez."
      >
        <div className="overflow-x-auto">
          <Ordenavel linhas={analise.ops} ordemNatural="da análise">
            {(o) => (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("familia", true)} className={th}>Família</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("op")} className={th}>OP</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("descr", true)} className={th}>Descrição</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("realizado")} alinhamento="direita" className={`${th}`}>Realizado</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("perda")} alinhamento="direita" className={`${th}`}>Perdido</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("geral")} alinhamento="direita" className={`${th}`}>Real. geral</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("qtdOrdem")} alinhamento="direita" className={`${th}`}>Qtd OP</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("pct")} alinhamento="direita" className={`${th}`} title={EXPLICACAO_DA_PERDA}>{ROTULO_DA_PERDA}</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("lote")} alinhamento="direita" className={`${th}`}>Lote</ThOrdenavel>
                    {modo === "mes" && <ThOrdenavel {...o.cabecalho("dias")} alinhamento="direita" className={`${th}`}>Dias</ThOrdenavel>}
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((o) => (
                    <tr key={o.op} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                      <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">{o.familia}</td>
                      <td className="px-2 py-1.5 font-mono text-xs whitespace-nowrap">{o.op}</td>
                      <td className="px-2 py-1.5 text-slate-800 dark:text-slate-100">
                        {o.descr}
                        {o.loteParcial && <span className="ml-1 text-xs text-slate-400">lote parcial</span>}
                      </td>
                      <td className={`${td} text-right`}>{fmt(o.realizado)}</td>
                      <td className={`${td} text-right`}>{o.perda > 0 ? fmt(o.perda) : ""}</td>
                      <td className={`${td} text-right`}>{fmt(o.geral)}</td>
                      <td className={`${td} text-right text-slate-600 dark:text-slate-400`}>{o.qtdOrdem === null ? "" : fmt(o.qtdOrdem)}</td>
                      <td className={`${td} text-right ${(o.pct ?? 0) > 0.047 ? "font-semibold text-amber-700 dark:text-amber-400" : "text-slate-600 dark:text-slate-400"}`}>
                        {o.perda > 0 ? pct(o.pct) : ""}
                      </td>
                      <td className={`${td} text-right text-slate-600 dark:text-slate-400`}>{o.lote === null ? "" : fmt(o.lote)}</td>
                      {modo === "mes" && <td className={`${td} text-right text-slate-600 dark:text-slate-400`}>{o.dias}</td>}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-300 font-semibold dark:border-slate-700">
                    <td className="px-2 py-2" colSpan={3}>
                      Total
                    </td>
                    <td className={`${td} text-right`}>{fmt(t.realizado)}</td>
                    <td className={`${td} text-right`}>{fmt(t.perda)}</td>
                    <td className={`${td} text-right`}>{fmt(t.geral)}</td>
                    <td className={`${td} text-right`}>{fmt(t.qtdOrdem)}</td>
                    <td className={`${td} text-right`}>{pct(t.pct)}</td>
                    <td />
                    {modo === "mes" && <td />}
                  </tr>
                </tfoot>
              </table>
            )}
          </Ordenavel>
        </div>
      </Secao>

      <div className="grid gap-4 lg:grid-cols-2">
        <Secao
          titulo="Motivos do refugo"
          responde="As peças do refugo (a parte da perda que tem motivo), abertos pelo motivo que a revisão apontou no ERP; a soma dos motivos é o refugo. O fora de especificação não tem motivo apontado. A página “Análise Perdas” do BI desenha esta lista."
        >
          {dadosMotivos.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Nenhum refugo apontado nas OPs do período.</p>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dadosMotivos} layout="vertical" margin={{ top: 4, right: 56, bottom: 4, left: 8 }}>
                  <CartesianGrid horizontal={false} strokeOpacity={0.15} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="motivo" width={160} tick={{ fontSize: 11 }} />
                  <Tooltip
                    {...TOOLTIP}
                    formatter={(valor, _nome, item) => {
                      const p = (item as { payload?: { fatia?: number; completo?: string; ops?: number } })?.payload;
                      return [
                        `${fmt(Number(valor) || 0)} pç (${Math.round((p?.fatia ?? 0) * 100)}% do refugo, ${p?.ops ?? 0} OPs)`,
                        p?.completo ?? "motivo",
                      ];
                    }}
                  />
                  <Bar dataKey="pecas" radius={[0, 3, 3, 0]}>
                    {dadosMotivos.map((m, i) => (
                      <Cell key={m.completo} fill={i === 0 ? COR_ALVO : COR_NEUTRA} />
                    ))}
                    <LabelList dataKey="pecas" position="right" formatter={(v) => `${fmt(Number(v) || 0)} pç`} style={{ fontSize: 10, fill: "#94a3b8" }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Secao>

        <Secao
          titulo="Perda por tamanho de lote"
          responde="A perda contra o lote que rodou. ⚠️ As faixas são desta tela, pelo lote planejado na linha; NÃO são o “Grupo de Lote” do BI, cuja regra não foi identificada."
        >
          <Ordenavel linhas={analise.faixas} ordemNatural="da faixa">
            {(o) => (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("faixa", true)} className={th}>Faixa</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("lotes")} alinhamento="direita" className={`${th}`}>Lotes</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("geral")} alinhamento="direita" className={`${th}`}>Real. geral</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("perda")} alinhamento="direita" className={`${th}`}>Perdido</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("pct")} alinhamento="direita" className={`${th}`} title={EXPLICACAO_DA_PERDA}>{ROTULO_DA_PERDA}</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((f) => (
                    <tr key={f.faixa} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                      <td className="px-2 py-1.5 text-slate-800 dark:text-slate-100">{f.faixa}</td>
                      <td className={`${td} text-right`}>{f.lotes}</td>
                      <td className={`${td} text-right`}>{fmt(f.geral)}</td>
                      <td className={`${td} text-right`}>{f.perda > 0 ? fmt(f.perda) : ""}</td>
                      <td className={`${td} text-right ${(f.pct ?? 0) > 0.047 ? "font-semibold text-amber-700 dark:text-amber-400" : "text-slate-600 dark:text-slate-400"}`}>
                        {f.perda > 0 ? pct(f.pct) : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </Secao>
      </div>

      <Secao
        titulo={`Dia a dia de ${rotuloDoMes(mes)}`}
        responde="O produzido bom de cada dia do mês. O perdido de cada dia é o refugo das OPs que produziram nele (a OP inteira, como o BI) mais o fora de especificação do dia."
      >
        {dadosSerie.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">Sem produção neste mês.</p>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dadosSerie} margin={{ top: 16, right: 8, bottom: 4, left: 8 }}>
                <CartesianGrid vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="dia" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={56} />
                <Tooltip
                  {...TOOLTIP}
                  formatter={(valor, nome) => [`${fmt(Number(valor) || 0)} pç`, nome === "realizado" ? "realizado" : "perdido"]}
                  labelFormatter={(d) => `dia ${d}`}
                />
                <Bar dataKey="realizado" fill={COR_PRODUCAO} radius={[3, 3, 0, 0]}>
                  <LabelList dataKey="realizado" position="top" formatter={(v) => fmt(Number(v) || 0)} style={{ fontSize: 10, fill: "#64748b" }} />
                </Bar>
                <Bar dataKey="perda" fill={COR_ALVO} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Secao>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Realizado é o produto acabado que entrou no estoque, menos estornos e fora de especificação. Perdido é o refugo apontado mais o fora de especificação. A mesma conta vale no PCP e na reunião, então os números batem entre as telas.
      </p>
    </div>
  );
}

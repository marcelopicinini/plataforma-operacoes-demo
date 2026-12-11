"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Carregando, Cartao, INPUT, SemAcesso, Secao, Vazio, botaoMiudo } from "@/components/ui/base";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { dataBr } from "@/components/projetos/comuns";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { hojeLocal } from "@/lib/projetos/fila";
import {
  PERIODOS_DE_GESTAO,
  ROTULO_DA_FONTE,
  chaveDaMae,
  projetosEntregues,
  projetosPorProjetistaNoTempo,
  intervaloDoPeriodo,
  leadTimeNoTempo,
  resumoDoPeriodo,
  topClientesDaCarteira,
  topClientesDoPeriodo,
  type ClienteNoTopo,
  type FonteDaEntrega,
  type Granularidade,
  type PeriodoDeGestao,
  type RepeticaoDoIndicador,
} from "@/lib/projetos/indicadoresGestao";
import { useIndicadoresGestao } from "@/lib/projetos/useIndicadoresGestao";
import ComparativoAnual from "@/components/projetos/ComparativoAnual";

const PALETA = ["#0d9488", "#3b82f6", "#f59e0b", "#e11d48", "#7c3aed", "#059669", "#0891b2", "#db2777"];

const um = (v: number | null) =>
  v === null ? "—" : v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const PASSO: Record<Granularidade, string> = { dia: "por dia", semana: "por semana", mes: "por mês" };

export default function IndicadoresGestao() {

  const acesso = useAcessoDaTela("projetos.indicadores", []);
  const hoje = hojeLocal();
  const [vista, setVista] = useState<"dia" | "anual">("dia");
  const [periodo, setPeriodo] = useState<PeriodoDeGestao>("semana_atual");
  const [livre, setLivre] = useState<{ de: string; ate: string }>({ de: "", ate: "" });
  const intervalo = useMemo(() => intervaloDoPeriodo(periodo, hoje, livre), [periodo, hoje, livre]);
  const { foto, entregues, lendoEntregues, truncou, erro } = useIndicadoresGestao(
    intervalo,
    acesso.carregado && acesso.podeVer && vista === "dia"
  );

  const clienteDaMae = useMemo(() => {
    const m = foto?.clienteDaMae ?? new Map<string, string | null>();

    return (r: RepeticaoDoIndicador) => r.cliente?.trim() || m.get(chaveDaMae(r)) || null;
  }, [foto]);
  const feriados = useMemo(() => foto?.feriados ?? new Set<string>(), [foto]);
  const projetos = useMemo(
    () => (entregues && foto ? projetosEntregues(entregues, foto.repeticoes, clienteDaMae, feriados) : []),
    [entregues, foto, clienteDaMae, feriados]
  );
  const resumo = useMemo(
    () => (intervalo ? resumoDoPeriodo(projetos, intervalo, hoje, feriados) : null),
    [projetos, intervalo, hoje, feriados]
  );
  const porProjetista = useMemo(
    () => (intervalo ? projetosPorProjetistaNoTempo(projetos, intervalo, feriados) : null),
    [projetos, intervalo, feriados]
  );
  const lead = useMemo(() => (intervalo ? leadTimeNoTempo(projetos, intervalo, feriados) : null), [projetos, intervalo, feriados]);
  const topPeriodo = useMemo(() => (intervalo ? topClientesDoPeriodo(projetos, intervalo) : []), [projetos, intervalo]);
  const topCarteira = useMemo(
    () => (foto ? topClientesDaCarteira(foto.abertas, foto.repeticoes, clienteDaMae) : { top: [], total: 0 }),
    [foto, clienteDaMae]
  );

  if (!acesso.carregado) return <Carregando />;
  if (!acesso.podeVer) return <SemAcesso deQuem="da gestão da engenharia" />;

  const seletorDaVista = (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Vista dos indicadores">
      <button type="button" role="tab" aria-selected={vista === "dia"} onClick={() => setVista("dia")} className={botaoMiudo(vista === "dia")}>
        Dia a dia
      </button>
      <button type="button" role="tab" aria-selected={vista === "anual"} onClick={() => setVista("anual")} className={botaoMiudo(vista === "anual")}>
        Comparativo ano a ano
      </button>
    </div>
  );
  if (vista === "anual") {
    return (
      <div className="space-y-4">
        {seletorDaVista}
        <ComparativoAnual />
      </div>
    );
  }
  if (erro) {
    return (
      <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">{erro}</p>
    );
  }
  if (!foto) {
    return (
      <div className="space-y-4">
        {seletorDaVista}
        <Carregando oQue="os indicadores" />
      </div>
    );
  }

  const fontesUsadas = resumo
    ? (Object.entries(resumo.fontes) as [FonteDaEntrega, number][]).filter(([, n]) => n > 0)
    : [];

  return (
    <div className="space-y-4">
      {seletorDaVista}

      <div className="flex flex-wrap items-end gap-2">
        {PERIODOS_DE_GESTAO.map((p) => (
          <button key={p.id} type="button" onClick={() => setPeriodo(p.id)} className={botaoMiudo(periodo === p.id)}>
            {p.rotulo}
          </button>
        ))}
        {periodo === "livre" && (
          <span className="flex items-center gap-1">
            <input
              type="date"
              value={livre.de}
              max={livre.ate || hoje}
              onChange={(e) => setLivre((l) => ({ ...l, de: e.target.value }))}
              className={`${INPUT} w-auto py-1`}
              aria-label="De"
            />
            <span className="text-xs text-slate-400">até</span>
            <input
              type="date"
              value={livre.ate}
              min={livre.de || undefined}
              onChange={(e) => setLivre((l) => ({ ...l, ate: e.target.value }))}
              className={`${INPUT} w-auto py-1`}
              aria-label="Até"
            />
          </span>
        )}
        <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
          {intervalo ? (
            <>
              de <strong>{dataBr(intervalo.de)}</strong> a <strong>{dataBr(intervalo.ate)}</strong>
              {resumo ? ` · ${resumo.diasTrabalhados} ${resumo.diasTrabalhados === 1 ? "dia trabalhado" : "dias trabalhados"}` : ""}
              {lendoEntregues ? " · lendo…" : ""}
            </>
          ) : (
            "escolha a data inicial (a final, se vazia, é hoje)"
          )}
        </span>
      </div>

      {truncou && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          O período tem mais variantes do que a leitura alcança, e os números abaixo estão incompletos. Escolha um período menor.
        </p>
      )}

      {!intervalo || !resumo || !porProjetista || !lead ? null : (
        <>

          <Secao
            titulo="Variantes entregues"
            explica={
              <>
                Variante entregue é a que a engenharia passou ao comercial: o clique em <strong>Variante finalizada</strong>. Variante
                que o próprio engenharia reprovou e teste de formulação interno não contam.
              </>
            }
          >
            <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Cartao
                titulo="Variantes entregues"
                valor={resumo.total.toLocaleString("pt-BR")}
                sufixo={resumo.repeticoes > 0 ? `${resumo.fichas} fichas e ${resumo.repeticoes} repetições` : "no período"}
              />
              <Cartao
                titulo="Por dia trabalhado"
                valor={um(resumo.porDia)}
                sufixo={`${resumo.total} em ${resumo.diasTrabalhados} ${resumo.diasTrabalhados === 1 ? "dia" : "dias"}`}
              />
              <Cartao
                titulo="Por projetista"
                valor={um(resumo.porProjetista)}
                sufixo={
                  resumo.projetistas.length > 0
                    ? `${resumo.projetistas.length} ${resumo.projetistas.length === 1 ? "projetista" : "projetistas"}`
                    : "nenhum projetista registrado"
                }
              />
              <Cartao
                titulo="Lead time médio"
                valor={resumo.leadTimeMedio === null ? "—" : `${um(resumo.leadTimeMedio)} d`}
                sufixo="dias úteis, da entrada à entrega"
              />
            </div>
            <div className="mt-2 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <p>
                <strong>Dia trabalhado</strong> é dia útil do período até hoje (fora sábado, domingo e os feriados
                cadastrados na engenharia), mais qualquer outro dia em que saiu variante. <strong>Por projetista</strong> divide
                as variantes com projetista registrado pelos projetistas que entregaram
                {resumo.semProjetista > 0 ? `; ${resumo.semProjetista} ${resumo.semProjetista === 1 ? "variante ficou" : "variantes ficaram"} sem projetista registrado e não entram nessa média` : ""}.
              </p>
              {fontesUsadas.length > 1 && (
                <p>
                  Neste período as datas vêm de réguas diferentes:{" "}
                  {fontesUsadas.map(([f, n]) => `${n} ${ROTULO_DA_FONTE[f]}`).join("; ")}.
                </p>
              )}
            </div>
          </Secao>

          <Secao
            titulo="Variantes por projetista"
            explica={`Quantas variantes cada projetista entregou, ${PASSO[porProjetista.granularidade]}. Uma linha por projetista.`}
          >
            {porProjetista.series.length === 0 ? (
              <div className="mt-3">
                <Vazio
                  titulo="Nenhuma variante com projetista registrado neste período."
                  comoResolver="O projetista é quem assume a ficha na Programação engenharia. Variantes de antes desse registro existir não têm projetista."
                />
              </div>
            ) : (
              <>
                <div className="mt-3 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={porProjetista.pontos} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} vertical={false} />
                      <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip {...TOOLTIP} formatter={(v) => [`${v} ${Number(v) === 1 ? "cor" : "projetos"}`]} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      {porProjetista.series.map((s, n) => (
                        <Line
                          key={s}
                          type="monotone"
                          dataKey={s}
                          stroke={PALETA[n % PALETA.length]}
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          isAnimationActive={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  No período:{" "}
                  {resumo.projetistas.map((c) => `${c.nome} ${c.projetos}`).join(" · ")}
                  {resumo.semProjetista > 0 ? ` · sem projetista registrado ${resumo.semProjetista}` : ""}
                </p>
              </>
            )}
          </Secao>

          <Secao
            titulo="Lead time até a variante finalizada"
            explica={`Média de dias úteis da entrada da ficha até a variante ser entregue ao comercial, ${PASSO[lead.granularidade]}. Cada ponto é o que saiu naquele ${lead.granularidade === "mes" ? "mês" : lead.granularidade}.`}
          >
            {lead.pontos.every((p) => p.media === null) ? (
              <div className="mt-3">
                <Vazio titulo="Nenhuma variante entregue neste período." />
              </div>
            ) : (
              <div className="mt-3 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={lead.pontos} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} vertical={false} />
                    <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
                    <YAxis unit=" d" tick={{ fontSize: 12 }} domain={[0, "auto"]} width={52} />
                    <Tooltip
                      {...TOOLTIP}
                      formatter={(v) => [`${um(Number(v))} dias úteis`, "lead time médio"]}
                      labelFormatter={(rotulo, itens) => {
                        const n = (itens?.[0]?.payload as { projetos?: number } | undefined)?.projetos ?? 0;
                        return `${rotulo} · ${n} ${n === 1 ? "cor" : "projetos"}`;
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="media"
                      stroke="#0d9488"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Ponto sem variante entregue fica em branco, e não em zero: zero seria entregar no mesmo dia da entrada.
            </p>
          </Secao>

          <Secao
            titulo="Principais clientes"
            explica="Quem mais deu trabalho no período (variantes entregues) e quem mais vai dar agora (variantes aguardando ou em desenvolvimento na engenharia)."
          >
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <ListaDeClientes titulo="No período" itens={topPeriodo} total={resumo.total} unidade="entregues" />
              <ListaDeClientes
                titulo="Na carteira agora"
                itens={topCarteira.top}
                total={topCarteira.total}
                unidade="em aberto"
              />
            </div>
          </Secao>
        </>
      )}
    </div>
  );
}

function ListaDeClientes({
  titulo,
  itens,
  total,
  unidade,
}: {
  titulo: string;
  itens: ClienteNoTopo[];
  total: number;
  unidade: string;
}) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {titulo} <span className="font-normal normal-case tracking-normal">· {total} {total === 1 ? "cor" : "projetos"} {unidade}</span>
      </h3>
      {itens.length === 0 ? (
        <p className="mt-2 text-sm text-slate-400">nenhuma</p>
      ) : (
        <ol className="mt-2 space-y-1.5">
          {itens.map((c, n) => (
            <li key={c.nome} className="text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-slate-800 dark:text-slate-200">
                  <span className="mr-1.5 tabular-nums text-slate-400">{n + 1}.</span>
                  {c.nome}
                </span>
                <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-300">
                  {c.projetos} <span className="text-xs text-slate-400">· {Math.round(c.fatia * 100)}%</span>
                </span>
              </div>
              <div className="mt-0.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-1.5 rounded-full bg-teal-500" style={{ width: `${Math.max(2, c.fatia * 100)}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

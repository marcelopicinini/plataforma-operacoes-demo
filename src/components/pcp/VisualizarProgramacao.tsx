"use client";

import { baseDoPlano } from "@/lib/pcp/plano";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { AvisoFonte } from "./AvisoFonte";
import { UltimaPublicacao } from "./UltimaPublicacao";
import { useParametros } from "@/lib/pcp/useParametros";
import { formatarDuracao } from "@/lib/pcp/estimativa";
import { diasDoPlano, planoDaFabrica, planoDaMaquina } from "@/lib/pcp/plano";
import { useEtapasFeitas } from "@/lib/pcp/useEtapasFeitas";
import PainelDeParametros from "./PainelDeParametros";
import { useMedidos } from "@/lib/mes/useMedidos";
import { familiaDoItemProgramado } from "@/lib/mes/velocidadeDaFamilia";
import { corteDaOp, cortesDaMaquina, useTodosOsCortes } from "@/lib/pcp/useCortesDoDia";
import { gerarTxtDaProgramacao, nomeDoArquivoTxt } from "@/lib/pcp/exportarTxt";
import type { MaquinaProgramacao } from "@/lib/pcp/parse";
import { CelulaVizinha } from "./CelulaVizinha";
import { SeloFimDeDia } from "./ControleCorte";
import FaixaDoDia from "./FaixaDoDia";
import Ordenavel from "@/components/ui/Ordenavel";
import { Carregando, ThOrdenavel } from "@/components/ui/base";
import { useRiscadasDaFabrica } from "@/lib/producao/useMarcasDeProduzido";

function baixarTxt(maquinas: MaquinaProgramacao[], rotulo: string) {
  const agora = new Date();
  const blob = new Blob([gerarTxtDaProgramacao(maquinas, agora)], {
    type: "text/plain;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeDoArquivoTxt(rotulo, agora);
  a.click();
  URL.revokeObjectURL(url);
}

export default function VisualizarProgramacao() {
  const prog = useProgramacaoAtiva();
  const { maquinas, carregado } = prog;
  return (
    <VisaoDaProgramacao
      maquinas={maquinas}
      carregado={carregado}
      importadoEmIso={prog.importadoEmIso}
      aviso={<AvisoFonte prog={prog} />}
      publicacaoDe={(centro) => <UltimaPublicacao prog={prog} centro={centro} />}
    />
  );
}

export function VisaoDaProgramacao({
  maquinas,
  carregado,
  importadoEmIso = null,
  aviso,
  publicacaoDe,
}: {
  maquinas: MaquinaProgramacao[];
  carregado: boolean;

  importadoEmIso?: string | null;
  aviso: React.ReactNode;

  publicacaoDe?: (centro: string) => React.ReactNode;
}) {
  const { configDe, carregado: paramsOk } = useParametros();

  const [selecionada, setSelecionada] = useState<string>("");

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const centro = new URLSearchParams(window.location.search).get("centro");
    if (centro) setSelecionada(centro);
  }, []);

  /* eslint-enable react-hooks/set-state-in-effect */
  const [velPorFamilia, setVelPorFamilia] = useState(false);
  const { familias, medidos } = useMedidos();

  const riscadas = useRiscadasDaFabrica();
  const maquina = useMemo(() => {
    if (maquinas.length === 0) return null;
    return maquinas.find((m) => m.centro === selecionada) ?? maquinas[0];
  }, [maquinas, selecionada]);

  const base = useMemo(() => baseDoPlano(new Date(), importadoEmIso), [importadoEmIso]);

  const todosOsCortes = useTodosOsCortes();
  const cortes = useMemo(
    () => cortesDaMaquina(todosOsCortes.porCentro, maquina?.centro),
    [todosOsCortes.porCentro, maquina]
  );
  const corteDoItem = (op: string, seq: string) =>
    maquina ? corteDaOp(todosOsCortes.porCentro, maquina.centro, op, seq, base) : null;

  const totalQtd = maquina
    ? maquina.itens.reduce((s, i) => s + (i.qtdPrev ?? 0), 0)
    : 0;

  const config = useMemo(
    () => (maquina ? configDe(maquina.centro, maquina.descricao) : null),
    [maquina, configDe]
  );

  const famDaMaquina = useMemo(
    () => (maquina ? familias?.[maquina.centro] ?? [] : []),
    [familias, maquina]
  );
  const pontes = useMemo(
    () =>
      maquina && famDaMaquina.length > 0
        ? maquina.itens.map((it) => familiaDoItemProgramado(famDaMaquina, it.item ?? ""))
        : [],
    [maquina, famDaMaquina]
  );

  const estimativas = useMemo(() => {
    if (!maquina || !config) return null;

    const velPorNome = new Map<string, number | null>();
    maquina.itens.forEach((it, i) => {
      const nome = it.item ?? "";
      if (!velPorNome.has(nome)) velPorNome.set(nome, pontes[i]?.vel ?? null);
    });
    return planoDaMaquina(maquina, config, {
      base,
      cortes,
      velDoItem:
        velPorFamilia && famDaMaquina.length > 0
          ? (item) => velPorNome.get(item) ?? null
          : undefined,
    });
  }, [maquina, config, base, cortes, velPorFamilia, famDaMaquina, pontes]);

  const dias = useMemo(
    () => (maquina && config && estimativas ? diasDoPlano(maquina.itens, estimativas, config) : []),
    [maquina, config, estimativas]
  );

  const etapasFeitas = useEtapasFeitas();
  const plano = useMemo(
    () =>
      maquinas.length && paramsOk
        ? planoDaFabrica(maquinas, configDe, { base, cortesPorCentro: todosOsCortes.porCentro, etapasFeitas })
        : null,
    [maquinas, configDe, base, paramsOk, todosOsCortes.porCentro, etapasFeitas]
  );

  if (carregado && maquinas.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        Nenhuma programação importada ainda.
      </p>
    );
  }
  if (!maquina || !config) {
    return <Carregando />;
  }

  return (
    <div className="space-y-4">
      {aviso}

      {todosOsCortes.erro && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-500/10 dark:text-red-400">
          Não foi possível ler as marcas de fim de dia: {todosOsCortes.erro}
        </p>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0">
        {maquinas.map((m) => (
          <button
            key={m.centro}
            onClick={() => setSelecionada(m.centro)}
            className={`shrink-0 whitespace-nowrap rounded-md border px-3 py-1.5 text-sm transition ${
              maquina.centro === m.centro
                ? "border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {m.descricao}{" "}
            <span className="text-xs text-slate-400">({m.itens.length})</span>
          </button>
        ))}
      </div>

      {publicacaoDe?.(maquina.centro)}

      <div className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{maquina.descricao}</h2>
          <span className="flex items-center gap-3 text-xs text-slate-400">
            {maquina.itens.length} itens · {totalQtd.toLocaleString("pt-BR")} un
            {estimativas && ` · ~${estimativas[estimativas.length - 1]?.dia ?? 0} dias`}

          </span>
        </div>

        <p className="border-b border-slate-100 px-4 py-1.5 text-[11px] text-slate-400 dark:border-slate-800">
          A programação desta máquina como a fábrica recebe, aberta em qualquer computador da planta. Tempos, turnos e fins de semana são definidos no Sequenciamento.
          {cortes.size > 0 &&
            ` ${cortes.size === 1 ? "1 OP marcada" : `${cortes.size} OPs marcadas`} como fim de dia nesta máquina: a estimativa obedece, adiando o que vem depois e antecipando o que o cálculo empurrou para além do dia marcado.`}
        </p>

        {famDaMaquina.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-100 px-4 py-2 text-xs dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Velocidade da estimativa:</span>
            <label className="flex cursor-pointer items-center gap-1 text-slate-700 dark:text-slate-200">
              <input
                type="radio"
                name="modo-velocidade"
                checked={!velPorFamilia}
                onChange={() => setVelPorFamilia(false)}
                className="accent-teal-600"
              />
              única da máquina ({config.vel} pç/min)
            </label>
            <label className="flex cursor-pointer items-center gap-1 text-slate-700 dark:text-slate-200">
              <input
                type="radio"
                name="modo-velocidade"
                checked={velPorFamilia}
                onChange={() => setVelPorFamilia(true)}
                className="accent-teal-600"
              />
              medida por família no MES
            </label>
            {velPorFamilia && estimativas && (
              <span className="text-slate-500 dark:text-slate-400">
                · {estimativas.filter((e) => e.velMedida).length} de {estimativas.length} itens
                com família medida (etiqueta verde); os demais usam a única
              </span>
            )}
          </div>
        )}

        <div className="overflow-x-auto">

          <Ordenavel linhas={maquina.itens.map((_, i) => i)} ordemNatural="da fila, com os dias" valorDe={(i, c) => { const it = maquina.itens[i]; const est = estimativas?.[i]; return c === "inicio" ? est?.inicioEm ?? null : c === "fim" ? est?.fimEm ?? null : (it as unknown as Record<string, unknown>)[c]; }}>
            {(o) => (
              <table className="w-full table-fixed text-sm">
                <colgroup>
                  <col className="w-[4.5rem]" />
                  <col className="w-[5.5rem]" />
                  <col className="w-[3.5rem]" />
                  <col className="w-[13rem]" />
                  <col className="w-[9rem]" />
                  <col className="w-[9rem]" />
                  <col className="w-[3rem]" />
                  <col className="w-[7rem]" />
                  <col className="w-[9rem]" />
                  <col className="w-[9rem]" />
                  <col className="w-[9rem]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("dtTermino")} className="px-3 py-2">Entrega</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("op")} className="px-3 py-2">OP</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("qtdPrev")} alinhamento="direita" className="px-3 py-2">Qtd</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("item", true)} className="px-3 py-2">Item</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("referencia", true)} className="px-3 py-2">Base</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("ferramenta", true)} className="px-3 py-2">Ferramenta</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("seq")} className="px-3 py-2">Seq</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("inicio")} className="px-3 py-2">Início est.</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("fim")} className="px-3 py-2">Fim est.</ThOrdenavel>
                    <th className="px-3 py-2" title="A etapa ANTERIOR do roteiro desta OP: em que máquina ela está e quando termina lá. Vermelho = termina depois desta começar, ou seja, esta máquina vai esperar material.">
                      Vem de
                    </th>
                    <th className="px-3 py-2" title="A etapa SEGUINTE do roteiro desta OP: em que máquina ela está e quando começa lá. Vermelho = começa antes desta terminar, ou seja, a próxima etapa está furada.">
                      Vai para
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((i, k) => {

                    const it = maquina.itens[i];

                    const deCima = k > 0 ? maquina.itens[o.linhas[k - 1]] : undefined;
                    const mesmaFerr =
                      deCima !== undefined &&
                      deCima.ferramenta === it.ferramenta &&
                      it.ferramenta !== "";
                    const est = estimativas?.[i];
                    const vz = plano?.vizinhasDe(it.op, it.seq) ?? {
                      anterior: null,
                      seguinte: null,
                      semRoteiro: true,
                      anteriorFeita: false,
                    };
                    const corte = corteDoItem(it.op, it.seq);

                    const diaAnterior = i > 0 ? estimativas?.[i - 1]?.dia : undefined;

                    const abreDia = !o.ordem && est !== undefined && est.dia !== diaAnterior;
                    const oDia = abreDia ? dias.find((d) => d.dia === est.dia) : undefined;
                    return (
                      <Fragment key={i}>
                      {abreDia && est && (
                        <FaixaDoDia dia={oDia} numero={est.dia} quando={est.inicioEm} colunas={11} />
                      )}
                      <tr
                        className={`border-b border-slate-100 dark:border-slate-800/60 ${riscadas.riscada(maquina.centro, it.op, it.seq) ? "line-through opacity-60" : ""}`}
                        title={riscadas.riscada(maquina.centro, it.op, it.seq) ? "A produção riscou esta etapa na tela da máquina (produzi). Sai da programação quando o PCP concluir no Sequenciar ou na próxima importação do TXT." : undefined}
                      >
                        <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400">{it.dtTermino}</td>
                        <td className="px-3 py-1.5 font-mono text-xs text-slate-700 dark:text-slate-200">{it.op}</td>
                        <td className="px-3 py-1.5 text-right text-slate-800 dark:text-slate-100">
                          {it.qtdPrev !== null ? it.qtdPrev.toLocaleString("pt-BR") : "—"}
                        </td>
                        <td className="px-3 py-1.5 text-slate-800 dark:text-slate-100">
                          {it.item}

                          {velPorFamilia && est?.velMedida && (
                            <span
                              className="ml-1.5 rounded bg-teal-100 px-1 py-0.5 align-middle text-[10px] font-medium text-teal-800 dark:bg-teal-500/15 dark:text-teal-300"
                              title={`família medida: ${pontes[i]?.familia} · ${pontes[i]?.ops} OPs nos últimos 60 dias`}
                            >
                              {est.velUsada.toLocaleString("pt-BR")} pç/min
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400">
                          {it.referencia || "—"}
                        </td>
                        <td className={`px-3 py-1.5 ${mesmaFerr ? "text-slate-300 dark:text-slate-600" : "font-medium text-slate-700 dark:text-slate-200"}`}>
                          {it.ferramenta || "—"}
                        </td>
                        <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400">{it.seq}</td>

                        <td className="px-3 py-1.5 font-medium tabular-nums text-slate-700 dark:text-slate-200">
                          {est?.inicio ?? "—"}
                        </td>
                        <td className="px-3 py-1.5 tabular-nums text-slate-600 dark:text-slate-300">
                          {est ? (
                            <>
                              {est.fim}{" "}
                              <span className="text-slate-400 dark:text-slate-500">
                                ({formatarDuracao(est.duracaoMin)})
                              </span>

                              {corte && (
                                <span className="ml-1 align-middle">
                                  <SeloFimDeDia pecasParaAmanha={corte.pecasParaAmanha} claro />
                                </span>
                              )}

                              {est.diaSemCorte !== undefined && est.diaSemCorte !== est.dia && (
                                <span
                                  className="ml-1 text-[10px] text-slate-300/80"
                                  title={`Sem as marcas de fim de dia, esta OP cairia no dia ${est.diaSemCorte} da produção.`}
                                >
                                  (cálculo: dia {est.diaSemCorte})
                                </span>
                              )}

                              {est.antecipada && est.duracaoCalculadaMin !== undefined && (
                                <span
                                  className="ml-1 text-[10px] text-amber-200/90"
                                  title={`Antecipada para caber no dia marcado. O cálculo dava ${formatarDuracao(est.duracaoCalculadaMin)}, ou seja ${Math.round((1 - (est.fatorDoAnalista ?? 1)) * 100)}% a mais.`}
                                >
                                  (cálculo: {formatarDuracao(est.duracaoCalculadaMin)})
                                </span>
                              )}
                              {est.faltamMin !== undefined && est.faltamMin > 0.5 && (
                                <span
                                  className="ml-1 text-[10px] font-medium text-amber-300"
                                  title="O turno não comporta o que foi marcado. A programação mostra o que o analista disse; este é o tamanho da diferença."
                                >
                                  faltam {formatarDuracao(est.faltamMin)}
                                </span>
                              )}
                            </>
                          ) : (
                            "—"
                          )}
                        </td>

                        <CelulaVizinha lado="anterior" className="px-3" vizinhas={vz} />
                        <CelulaVizinha lado="seguinte" className="px-3" vizinhas={vz} />
                      </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-400 dark:border-slate-800">
          Tempo por OP = peças/velocidade + <strong>mesma ferramenta</strong> (quando só muda o
          acabamento) ou <strong>troca de ferramenta</strong> — os tempos ajustados na aba
          Sequenciar. O tom das colunas de estimativa (Início/Fim) muda a cada dia de produção (verde
          → azul = mais distante). Entrega = data prometida do item (ERP). Ferramenta esmaecida = a
          mesma da linha anterior.
        </p>
      </div>
    </div>
  );
}


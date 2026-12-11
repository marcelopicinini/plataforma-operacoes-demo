"use client";

import { useMemo, useState } from "react";
import JanelaDaOp, { NumeroDaOp } from "@/components/comercial/JanelaDaOp";
import { useSerieDoPcp } from "@/lib/observatorio/useIndicadoresDoPcp";
import { acertoPorMaquina } from "@/lib/observatorio/planoDoPcp";
import { porcento } from "@/lib/formato";
import { diaMes, hojeNaFabrica, somarDias } from "@/lib/reuniao/acoes";
import type { OperacaoSequencia } from "@/lib/pcp/useSequencia";
import type { Vizinhas } from "@/lib/pcp/vizinhas";
import type { ItemEstimado } from "@/lib/pcp/estimativa";
import type { DiaDoPlano } from "@/lib/pcp/plano";
import type { ConfigMaquina } from "@/lib/pcp/useParametros";
import type { ParametrosMedidos } from "@/lib/mes/parametrosMedidos";
import type { CorteGravado } from "@/lib/pcp/useCortesDoDia";
import { PRAZO, folgaCurta, folgaEmPalavras, situacaoDoPrazo } from "@/lib/pcp/prazo";
import { formatarDuracao } from "@/lib/pcp/estimativa";
import { formatarDiaSemana, formatarHora } from "@/lib/pcp/calendario";
import { formatarData } from "@/lib/pcp/roteiro";
import { CelulaVizinha } from "./CelulaVizinha";
import PainelDeParametros from "./PainelDeParametros";
import { ControleCorte, SeloFimDeDia } from "./ControleCorte";
import FaixaDoDia from "./FaixaDoDia";
import SugestaoDoFuro, { type AcoesDoFuro } from "./SugestaoDoFuro";

export type ColunaDeMaquina = {
  centro: string;
  descricao: string;
  operacoes: OperacaoSequencia[];
};

export interface PlanoDaLista {
  estimativaDe: (o: OperacaoSequencia) => ItemEstimado | undefined;
  diasDe: (centro: string) => DiaDoPlano[];
  resumoDe: (centro: string) => { dias: number; termina: Date | null } | null;

  vizinhasDe: (o: OperacaoSequencia) => Vizinhas;

  folgaDe: (o: OperacaoSequencia) => number | null;

  prontaEm?: (o: OperacaoSequencia) => Date | null;
  temFuro: (op: string) => boolean;
}

export interface FimDeDiaDaLista {

  disponivel: boolean;
  corteDe: (centro: string, op: string, seq: string | number) => CorteGravado | null;
  marcar: (centro: string, op: string, seq: string | number, pecas: number, calculado: { dia: number; fim: string }) => void;
  desmarcar: (centro: string, op: string, seq: string | number) => void;
}

export interface TemposDaLista {

  configDe: (centro: string, descricao: string) => ConfigMaquina | null;

  sementeDe: (descricao: string) => ConfigMaquina;
  medidoDe: (centro: string) => ParametrosMedidos | null;
  aplicar: (centro: string, descricao: string, patch: Partial<ConfigMaquina>) => void;
  salvar: (centro: string, descricao: string) => void;
}

export interface ArrastoDaLista {
  arrastando: string | null;
  iniciar: (o: OperacaoSequencia) => void;
  terminar: () => void;

  soltar: (centro: string, antesDe: string | null) => void;
}

function antesDeQuem(tbody: HTMLElement, clientY: number, ids: string[]): string | null {
  const linhas = [...tbody.querySelectorAll<HTMLElement>("tr[data-indice]")];
  for (const el of linhas) {
    const r = el.getBoundingClientRect();
    if (clientY < r.top + r.height / 2) return ids[Number(el.dataset.indice)] ?? null;
  }
  return null;
}

export default function ListaSequencia({
  colunas,
  marcadas,
  pintadas,
  novas,
  podeEditar,
  ocupado,
  onClicar,
  onLeva,
  plano,
  fimDeDia,
  tempos,
  arrasto,
  riscadaDe,
  concluir,
  furo: acoesDoFuro,
}: {
  colunas: ColunaDeMaquina[];
  marcadas: Set<string>;

  pintadas?: Set<string>;

  novas?: ReadonlySet<string>;
  podeEditar: boolean;
  ocupado: boolean;
  onClicar: (o: OperacaoSequencia, e: React.MouseEvent) => void;
  onLeva: (centro: string, campo: "ferramenta" | "item", valor: string) => void;
  plano: PlanoDaLista;
  fimDeDia: FimDeDiaDaLista;
  tempos: TemposDaLista;
  arrasto: ArrastoDaLista;

  riscadaDe?: (o: OperacaoSequencia) => boolean;

  concluir?: (o: OperacaoSequencia) => void;

  furo?: AcoesDoFuro;
}) {

  const [temposAbertos, setTemposAbertos] = useState<Set<string>>(new Set());

  const [alvo, setAlvo] = useState<{ centro: string; antesDe: string | null } | null>(null);

  const [opAberta, setOpAberta] = useState<string | null>(null);

  const serieDoPlano = useSerieDoPcp("plano_cumprido_pct", 28);
  const acertos = useMemo(() => (serieDoPlano.linhas ? acertoPorMaquina(serieDoPlano.linhas) : null), [serieDoPlano.linhas]);
  const ontem = useMemo(() => somarDias(hojeNaFabrica(), -1), []);

  const COLUNAS = 11;

  return (
    <div className="space-y-4">
      {colunas.map((col) => {
        const marcadasAqui = col.operacoes.filter((o) => marcadas.has(o.id)).length;
        const ids = col.operacoes.map((o) => o.id);
        const dias = plano.diasDe(col.centro);
        const resumo = plano.resumoDe(col.centro);
        const config = tempos.configDe(col.centro, col.descricao);
        const temposAberto = temposAbertos.has(col.centro);
        const acerto = acertos?.get(col.centro) ?? null;
        let diaAnterior: number | null = null;

        return (
          <section
            key={col.centro}
            className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
          >

            <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {col.descricao}
              </h3>
              <span className="text-xs text-slate-400">
                {col.operacoes.length} operaç{col.operacoes.length === 1 ? "ão" : "ões"}
              </span>

              {resumo && resumo.termina && (
                <span
                  className="text-xs text-slate-500 dark:text-slate-400"
                  title="Quantos dias de produção esta fila ocupa e quando a última OP termina, pelo plano da máquina (a mesma conta do Visualizar e da impressão)."
                >
                  ~{resumo.dias} dia{resumo.dias === 1 ? "" : "s"} · termina{" "}
                  <strong className="tabular-nums">{formatarData(resumo.termina)}</strong>
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  setTemposAbertos((s) => {
                    const n = new Set(s);
                    if (n.has(col.centro)) n.delete(col.centro);
                    else n.add(col.centro);
                    return n;
                  })
                }
                title="Os tempos desta máquina: velocidade, mesma ferramenta, troca de ferramenta, turno, bordas do dia, fim de semana. Mudar aqui recalcula a fila na hora."
                className={`rounded border px-2 py-0.5 text-xs transition ${
                  temposAberto
                    ? "border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300"
                    : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                tempos {temposAberto ? "▴" : "▾"}
                {!temposAberto && (
                  <span className="ml-1 text-slate-400">
                    {config === null
                      ? "sem parâmetro cadastrado"
                      : `${config.vel} pç/min · turno ${config.horaInicio}`}
                  </span>
                )}
              </button>

              {marcadasAqui > 0 && (
                <span className="ml-auto text-xs font-medium text-teal-800 dark:text-teal-300">
                  {marcadasAqui} marcada{marcadasAqui === 1 ? "" : "s"} aqui
                </span>
              )}
              {acerto && acerto.n > 0 && (
                <span
                  className="basis-full text-[11px] text-slate-400 dark:text-slate-500"
                  title="Das etapas que o plano desta máquina punha terminando num dia, quantas saíram da fila até a manhã seguinte (saíram da programação importada ou foram riscadas como produzidas). Medido todo dia pela rotina; o detalhe do que não saiu está na Reunião diária."
                >
                  Nos últimos 28 dias, {porcento(acerto.pct, 0)} das etapas saíram no dia que o plano desta máquina dizia ({acerto.n} etapa{acerto.n === 1 ? "" : "s"} em {acerto.dias} dia{acerto.dias === 1 ? "" : "s"})
                  {acerto.ultimo && (
                    <>
                      {" · "}o plano de {acerto.ultimo.dia === ontem ? "ontem" : diaMes(acerto.ultimo.dia)}: {porcento(acerto.ultimo.pct, 0)} ({acerto.ultimo.sairam} de {acerto.ultimo.n})
                    </>
                  )}
                </span>
              )}
            </div>

            {temposAberto && (
              <>
                {config === null && (
                  <p className="border-t border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
                    Esta máquina ainda não tem parâmetros cadastrados, então a fila dela
                    aparece sem horário. Os valores abaixo são sugestão: salvar cadastra.
                  </p>
                )}
              <PainelDeParametros
                config={config ?? tempos.sementeDe(col.descricao)}
                medido={tempos.medidoDe(col.centro)}
                podeEditar={podeEditar}
                aplicar={(patch) => tempos.aplicar(col.centro, col.descricao, patch)}
                salvar={() => tempos.salvar(col.centro, col.descricao)}
                centro={col.centro}
              />
              </>
            )}

            <div className="overflow-x-auto">

              <table className="w-full text-xs leading-tight [&_td]:pr-2 [&_td:last-child]:pr-0 [&_th]:pr-2 [&_th:last-child]:pr-0">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500 dark:border-slate-900">

                    <th className="py-1 pl-3 text-right font-medium" title="A posição desta OP na fila desta máquina.">
                      ordem
                    </th>
                    <th className="py-1 font-medium">OP</th>

                    <th className="py-1 font-medium">Entrega</th>
                    <th className="py-1 font-medium">Item</th>
                    <th className="py-1 font-medium">Ferramenta</th>
                    <th className="py-1 text-right font-medium">Qtd</th>
                    <th className="py-1 font-medium" title="Quando esta máquina começa a OP, pelo plano dela (a mesma hora do Visualizar e da impressão).">
                      Início
                    </th>
                    <th className="py-1 font-medium" title="Quando termina, com a duração. Âmbar = troca de ferramenta (a parada maior).">
                      Fim
                    </th>
                    <th className="py-1 font-medium" title="A etapa ANTERIOR do roteiro desta OP: em que máquina está e quando termina lá. Vermelho = termina depois desta começar: esta máquina vai esperar material.">
                      Vem de
                    </th>
                    <th className="py-1 font-medium" title="A etapa SEGUINTE do roteiro: em que máquina está e quando começa lá. Vermelho = começa antes desta terminar: a próxima etapa está furada.">
                      Vai para
                    </th>
                    <th className="py-1 font-medium" title="Marque a OP que fecha o dia. O plano passa a obedecer em todas as telas.">
                      Fecha o dia
                    </th>
                  </tr>
                </thead>
                <tbody
                  onDragOver={(e) => {
                    if (!arrasto.arrastando) return;
                    e.preventDefault();
                    setAlvo({ centro: col.centro, antesDe: antesDeQuem(e.currentTarget, e.clientY, ids) });
                  }}
                  onDragLeave={(e) => {

                    if (!e.currentTarget.contains(e.relatedTarget as Node)) setAlvo(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    arrasto.soltar(col.centro, antesDeQuem(e.currentTarget, e.clientY, ids));
                    setAlvo(null);
                  }}
                >
                  {col.operacoes.map((o, i) => {
                    const marcada = marcadas.has(o.id);
                    const folga = plano.folgaDe(o);
                    const situacao = situacaoDoPrazo(folga);
                    const est = plano.estimativaDe(o);
                    const corte = fimDeDia.corteDe(col.centro, o.op, o.seq);
                    const vizinhas = plano.vizinhasDe(o);
                    const furo = plano.temFuro(o.op);

                    const riscada = riscadaDe?.(o) ?? false;
                    const pronta = plano.prontaEm?.(o) ?? null;
                    const prontaBr = pronta
                      ? pronta.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
                      : null;
                    const guiaAqui = alvo?.centro === col.centro && alvo.antesDe === o.id;

                    const abreDia = est !== undefined && est.dia !== diaAnterior;
                    if (est) diaAnterior = est.dia;
                    const dia = abreDia ? dias.find((d) => d.dia === est.dia) : undefined;

                    return (
                      <FragmentoDaLinha key={o.id}>

                        {abreDia && est && (
                          <FaixaDoDia
                            dia={dia}
                            numero={est.dia}
                            quando={est.inicioEm}
                            colunas={COLUNAS}
                          />
                        )}
                        <tr

                          data-op={o.id}
                          data-indice={i}
                          title={pintadas?.has(o.id) ? "Mexida pela sugestão: confira antes de publicar." : undefined}
                          className={`border-b border-slate-100 last:border-0 dark:border-slate-900 ${
                            marcada ? "bg-teal-50 dark:bg-teal-500/10" : pintadas?.has(o.id) ? "bg-amber-100/70 dark:bg-amber-500/15" : ""
                          } ${guiaAqui ? "border-t-2 border-t-sky-500" : ""} ${
                            arrasto.arrastando === o.id ? "opacity-40" : ""
                          }`}
                        >

                          <td className="py-0.5 pl-3 align-top">
                            <button
                              type="button"
                              disabled={!podeEditar}
                              onClick={(e) => onClicar(o, e)}
                              draggable={podeEditar}
                              onDragStart={() => arrasto.iniciar(o)}
                              onDragEnd={arrasto.terminar}
                              title={
                                o.fixada
                                  ? "travada: não se move e não é atravessada"
                                  : "clique para marcar · Ctrl soma · Shift faz faixa · arraste para mover"
                              }
                              className={`h-5 w-7 rounded border text-[11px] tabular-nums transition ${
                                marcada
                                  ? "border-teal-500 bg-teal-600 font-semibold text-white"
                                  : "border-slate-300 text-slate-500 hover:border-teal-400 dark:border-slate-700 dark:text-slate-400"
                              } ${podeEditar ? "" : "opacity-60"}`}
                            >
                              {i + 1}
                            </button>
                          </td>
                          <td className="py-0.5">

                            <span
                              className={`px-1.5 font-mono text-xs font-semibold ${
                                marcada ? "text-teal-700 dark:text-teal-300" : "text-slate-800 dark:text-slate-100"
                              } ${riscada ? "line-through decoration-2 opacity-60" : ""}`}
                              title={riscada ? "A produção riscou esta etapa na tela da máquina (produzi). Ela sai daqui quando o PCP concluir (✓) ou na próxima importação da programação." : undefined}
                            >
                              {o.op}
                              <span className="ml-1 text-xs opacity-70">/{o.seq}</span>
                            </span>
                            <NumeroDaOp op={o.op} abrir={setOpAberta} className="ml-1 text-[0.65rem] text-slate-400">
                              ver
                            </NumeroDaOp>
                            {riscada && (
                              <span className="ml-1 rounded bg-slate-200 px-1 text-[0.65rem] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200" title="A produção marcou como produzida na tela da máquina.">
                                riscada
                              </span>
                            )}

                            {concluir && podeEditar && !o.id.startsWith("nova:") && (
                              <button
                                type="button"
                                disabled={ocupado}
                                onClick={() => concluir(o)}
                                title="Concluída: a etapa sai da programação (Sequenciar, Visualizar e as datas) até a próxima importação da programação, que decide de novo."
                                className={`ml-1 rounded border px-1 text-[0.65rem] font-semibold transition ${
                                  riscada
                                    ? "border-teal-600 bg-teal-600 text-white hover:bg-teal-700"
                                    : "border-slate-300 text-slate-500 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-400"
                                }`}
                              >
                                ✓ concluída
                              </button>
                            )}
                            {furo && (
                              <span
                                className="ml-1 text-[0.65rem] font-semibold text-red-600 dark:text-red-400"
                                title="Alguma etapa desta OP está programada antes de a etapa anterior terminar. Veja 'vem de' e 'vai para'."
                              >
                                furo
                              </span>
                            )}
                            {acoesDoFuro &&
                              (() => {

                                const ant = vizinhas.anterior;
                                const fimAnt = ant?.impossivel ? ant.operacao.fim : null;
                                if (!fimAnt && !o.naoAntesDe) return null;

                                let candidata: { id: string; op: string; inicio: Date } | null = null;
                                if (fimAnt) {
                                  for (const x of col.operacoes) {
                                    if (x.id === o.id) continue;
                                    const ex = plano.estimativaDe(x);
                                    if (ex && ex.inicioEm.getTime() >= fimAnt.getTime()) {
                                      candidata = { id: x.id, op: x.op, inicio: ex.inicioEm };
                                      break;
                                    }
                                  }
                                }
                                return (
                                  <SugestaoDoFuro
                                    o={o}
                                    fimDaAnterior={fimAnt}
                                    maquinaAnterior={ant?.operacao.maquina ?? null}
                                    candidata={candidata}
                                    acoes={acoesDoFuro}
                                    podeEditar={podeEditar}
                                    ocupado={ocupado}
                                  />
                                );
                              })()}
                            {novas?.has(o.id) && (
                              <a
                                href="#novas-sem-posicao"
                                className="ml-1 rounded bg-sky-100 px-1 text-[0.65rem] font-semibold text-sky-800 dark:bg-sky-500/15 dark:text-sky-300"
                                title="Entrou pela importação e ninguém posicionou ainda: a sugestão de onde encaixar está no quadro das OPs novas, acima da fila."
                              >
                                nova
                              </a>
                            )}
                          </td>

                          <td
                            className={`py-0.5 tabular-nums whitespace-nowrap ${PRAZO[situacao].classe} ${
                              situacao === "vai-atrasar" || situacao === "possivel-atraso" ? "font-semibold" : ""
                            }`}
                            title={`${PRAZO[situacao].rotulo}${folga === null ? "" : `: ${folgaEmPalavras(folga)}`}. ${PRAZO[situacao].explica} O prazo é do ROTEIRO: a OP espera a etapa anterior terminar e passa pela revisão final, por isso pode ficar pronta depois do fim nesta máquina${prontaBr ? ` (pela conta, pronta em ${prontaBr})` : ""}.`}
                          >

                            {o.dtTermino || "—"}
                            {folga !== null && (
                              <span className="ml-1 text-[0.7rem] font-normal">{folgaCurta(folga)}</span>
                            )}
                          </td>

                          <td className="py-0.5 text-xs whitespace-nowrap text-slate-600 dark:text-slate-400">
                            <button
                              type="button"
                              disabled={!podeEditar}
                              onClick={() => onLeva(col.centro, "item", o.item)}
                              title="marcar todas deste item nesta máquina"
                              className="text-left hover:underline"
                            >
                              {o.item || "—"}
                            </button>
                          </td>

                          <td className="py-0.5 text-xs whitespace-nowrap">
                            {o.ferramenta ? (
                              <button
                                type="button"
                                disabled={!podeEditar}
                                onClick={() => onLeva(col.centro, "ferramenta", o.ferramenta)}
                                title="marcar todas que usam esta ferramenta — é o agrupamento que economiza setup"
                                className="font-medium text-sky-700 hover:underline dark:text-sky-400"
                              >
                                {o.ferramenta}
                              </button>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>

                          <td className="py-0.5 text-right tabular-nums text-slate-600 dark:text-slate-400">
                            {o.qtd.toLocaleString("pt-BR")}
                          </td>

                          <td className="py-0.5 whitespace-nowrap tabular-nums">
                            {est ? (
                              <>

                                <span className="font-medium text-slate-800 dark:text-slate-100">
                                  {formatarHora(est.inicioEm)}
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-0.5 whitespace-nowrap tabular-nums">
                            {est ? (
                              <>
                                <span className="font-medium text-slate-800 dark:text-slate-100">
                                  {formatarHora(est.fimEm)}
                                </span>

                                {est.fimEm.toDateString() !== est.inicioEm.toDateString() && (
                                  <span className="ml-1 text-[0.7rem] text-slate-400">
                                    {formatarDiaSemana(est.fimEm)}
                                  </span>
                                )}

                                <span
                                  className={`ml-1 text-[0.7rem] ${
                                    est.trocouFerramenta ? "font-medium text-amber-700 dark:text-amber-400" : "text-slate-500 dark:text-slate-400"
                                  }`}
                                  title={
                                    est.trocouFerramenta
                                      ? `Duração ${formatarDuracao(est.duracaoMin)}, com troca de ferramenta: ${Math.round(est.ajusteMin)} min de parada dentro dela.`
                                      : `Duração ${formatarDuracao(est.duracaoMin)}. Mesma ferramenta da anterior: ${Math.round(est.ajusteMin)} min de setup.`
                                  }
                                >
                                  {formatarDuracao(est.duracaoMin)}

                                  {est.diaSemCorte !== undefined && est.diaSemCorte !== est.dia && (
                                    <span
                                      className="ml-1 text-slate-400"
                                      title={`Sem as marcas de fim de dia, esta OP cairia no dia ${est.diaSemCorte}.`}
                                    >
                                      (cálculo: dia {est.diaSemCorte})
                                    </span>
                                  )}

                                  {est.antecipada && est.duracaoCalculadaMin !== undefined && (
                                    <span
                                      className="ml-1 text-amber-700 dark:text-amber-400"
                                      title={`Antecipada para caber no dia marcado. O cálculo dava ${formatarDuracao(est.duracaoCalculadaMin)}.`}
                                    >
                                      (cálculo: {formatarDuracao(est.duracaoCalculadaMin)})
                                    </span>
                                  )}
                                  {est.faltamMin !== undefined && est.faltamMin > 0.5 && (
                                    <span
                                      className="ml-1 font-medium text-amber-700 dark:text-amber-400"
                                      title="O turno não comporta o que foi marcado. A fila mostra o que você disse; este é o tamanho da diferença."
                                    >
                                      faltam {formatarDuracao(est.faltamMin)}
                                    </span>
                                  )}
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>

                          <CelulaVizinha lado="anterior" vizinhas={vizinhas} />
                          <CelulaVizinha lado="seguinte" vizinhas={vizinhas} />

                          <td className="py-0.5 whitespace-nowrap">
                            {fimDeDia.disponivel ? (
                              <ControleCorte
                                op={o.op}
                                qtd={o.qtd}
                                corte={corte ? { pecasParaAmanha: corte.pecasParaAmanha } : null}
                                calculado={est ? { dia: est.dia, fim: est.fim } : null}
                                disabled={ocupado || !podeEditar}
                                onMarcar={(op, pecas, calculado) => fimDeDia.marcar(col.centro, op, o.seq, pecas, calculado)}
                                onDesmarcar={(op) => fimDeDia.desmarcar(col.centro, op, o.seq)}
                              />
                            ) : corte ? (
                              <SeloFimDeDia pecasParaAmanha={corte.pecasParaAmanha} />
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      </FragmentoDaLinha>
                    );
                  })}

                  {alvo?.centro === col.centro && alvo.antesDe === null && (
                    <tr>
                      <td colSpan={COLUNAS} className="p-0">
                        <div className="h-0.5 bg-sky-500" />
                      </td>
                    </tr>
                  )}
                  {col.operacoes.length === 0 && (
                    <tr>
                      <td colSpan={COLUNAS} className="py-6 text-center text-xs text-slate-400">
                        Fila vazia
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      {opAberta && <JanelaDaOp key={opAberta} op={opAberta} aoFechar={() => setOpAberta(null)} />}
    </div>
  );
}

function FragmentoDaLinha({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

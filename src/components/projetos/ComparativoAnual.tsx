"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BOTAO_SECUNDARIO, Carregando, Cartao, Chip, INPUT, Secao, ThOrdenavel, Vazio, botaoMiudo } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import ComboBox from "@/components/ui/ComboBox";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { hojeLocal } from "@/lib/projetos/fila";
import { baixarPlanilha, type Celula } from "@/lib/pcp/exportarPlanilha";
import {
  AGRUPAMENTOS,
  PRESETS_DO_COMPARATIVO,
  linhasDoComparativo,
  mesAMes,
  mesFechado,
  numerosDoPeriodo,
  periodosComparados,
  porAgrupamento,
  rotuloDoIntervalo,
  temMaisDeUmMes,
  type Agrupamento,
  type Diferenca,
  type EscolhaDoPeriodo,
  type FormatoDoIndicador,
  type LinhaDoComparativo,
  type LinhaDoGrupo,
  type PresetDoComparativo,
  type Tom,
} from "@/lib/projetos/comparativoAnual";
import { useComparativoAnual } from "@/lib/projetos/useComparativoAnual";

const SEM = "-";
const inteiro = (v: number) => v.toLocaleString("pt-BR");
const decimal = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (v: number | null) => (v === null ? SEM : `${decimal(v * 100)}%`);

function valor(v: number | null, f: FormatoDoIndicador): string {
  if (v === null) return SEM;
  if (f === "inteiro") return inteiro(v);
  if (f === "decimal") return decimal(v);
  if (f === "percentual") return pct(v);
  return `${decimal(v)} d`;
}

function absoluta(d: Diferenca, f: FormatoDoIndicador): string {
  if (d.absoluta === null) return SEM;
  const sinal = d.absoluta > 0 ? "+" : "";
  if (f === "percentual") return `${sinal}${decimal(d.absoluta * 100)} p.p.`;
  if (f === "inteiro") return `${sinal}${inteiro(d.absoluta)}`;
  return `${sinal}${decimal(d.absoluta)}${f === "dias" ? " d" : ""}`;
}

const seta = (d: Diferenca) => (d.absoluta === null ? "" : d.absoluta > 0 ? "▲" : d.absoluta < 0 ? "▼" : "=");
const corDoTom: Record<Tom, string> = {
  bom: "text-emerald-700 dark:text-emerald-400",
  ruim: "text-rose-700 dark:text-rose-400",
  neutro: "text-slate-600 dark:text-slate-300",
};

function Variacao({ d, f, tom }: { d: Diferenca; f: FormatoDoIndicador; tom: Tom }) {
  return (
    <span className={`tabular-nums ${corDoTom[tom]}`}>
      <span className="mr-1 text-[10px]">{seta(d)}</span>
      {absoluta(d, f)}
    </span>
  );
}

const pctDaDiferenca = (d: Diferenca, f: FormatoDoIndicador) =>
  f === "percentual" || d.percentual === null ? SEM : `${d.percentual > 0 ? "+" : ""}${decimal(d.percentual * 100)}%`;

const ANOS = (hoje: string) => {
  const atual = Number(hoje.slice(0, 4));
  return Array.from({ length: atual - 2017 }, (_, i) => atual - i);
};

type Filtro = "todos" | "novo" | "sumiu";
const NO_TOPO = 20;

export default function ComparativoAnual() {
  const hoje = hojeLocal();
  const [escolha, setEscolha] = useState<EscolhaDoPeriodo>({ preset: "mes", mes: hoje.slice(0, 7) });
  const periodos = useMemo(() => periodosComparados(escolha, hoje), [escolha, hoje]);
  const { leitura, feriados, lendo, truncou, erro } = useComparativoAnual(periodos?.atual ?? null, periodos?.anterior ?? null);

  const [agrupamento, setAgrupamento] = useState<Agrupamento>("cliente");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [verTodos, setVerTodos] = useState(false);
  const [serie, setSerie] = useState<"solicitacoes" | "entregues">("solicitacoes");

  const numeros = useMemo(() => {
    if (!leitura || !periodos) return null;
    const a = numerosDoPeriodo(leitura.atual, periodos.atual, feriados ?? undefined);
    const b = numerosDoPeriodo(leitura.anterior, periodos.anterior, feriados ?? undefined);
    return { a, b, linhas: linhasDoComparativo(a, b) };
  }, [leitura, periodos, feriados]);
  const grupos = useMemo(
    () => (leitura && periodos ? porAgrupamento(leitura.atual, leitura.anterior, periodos.atual, periodos.anterior, agrupamento) : []),
    [leitura, periodos, agrupamento]
  );
  const meses = useMemo(
    () =>
      leitura && periodos && temMaisDeUmMes(periodos.atual)
        ? mesAMes(leitura.atual, leitura.anterior, periodos.atual, periodos.anterior)
        : null,
    [leitura, periodos]
  );

  const anoA = periodos?.atual.ate.slice(0, 4) ?? "";
  const anoB = periodos?.anterior.ate.slice(0, 4) ?? "";
  const mesmoAno = periodos ? periodos.atual.de.slice(0, 4) === periodos.atual.ate.slice(0, 4) : true;
  const tituloA = mesmoAno ? anoA : "Atual";
  const tituloB = mesmoAno ? anoB : "Ano anterior";

  const novos = grupos.filter((g) => g.situacao === "novo").length;
  const sumiram = grupos.filter((g) => g.situacao === "sumiu").length;
  const filtrados = filtro === "todos" ? grupos : grupos.filter((g) => g.situacao === filtro);
  const mostrados = verTodos ? filtrados : filtrados.slice(0, NO_TOPO);
  const agrup = AGRUPAMENTOS.find((a) => a.id === agrupamento)!;

  const nomeDoArquivo = periodos ? `comparativo-engenharia-${periodos.atual.de}-a-${periodos.atual.ate}` : "comparativo";

  function exportarComparativo() {
    if (!numeros || !periodos) return;
    const comoNumero = (v: number | null, f: FormatoDoIndicador): Celula =>
      v === null ? null : f === "percentual" ? Math.round(v * 1000) / 10 : Math.round(v * 10) / 10;
    void baixarPlanilha(
      nomeDoArquivo,
      [
        "Indicador",
        `Atual (${rotuloDoIntervalo(periodos.atual)})`,
        `Ano anterior (${rotuloDoIntervalo(periodos.anterior)})`,
        "Diferença",
        "Diferença %",
        "Unidade",
        "Regra",
      ],
      numeros.linhas.map((l) => [
        l.rotulo,
        comoNumero(l.atual, l.formato),
        comoNumero(l.anterior, l.formato),
        l.diferenca.absoluta === null ? null : comoNumero(l.diferenca.absoluta, l.formato),
        l.formato === "percentual" || l.diferenca.percentual === null ? null : Math.round(l.diferenca.percentual * 1000) / 10,
        l.formato === "percentual" ? "% (diferença em p.p.)" : l.formato === "dias" ? "dias" : "quantidade",
        l.regra,
      ]),
      "Comparativo"
    );
  }

  function exportarGrupos() {
    if (!periodos) return;
    const p = (v: number | null): Celula => (v === null ? null : Math.round(v * 1000) / 10);
    void baixarPlanilha(
      `${nomeDoArquivo}-por-${agrupamento}`,
      [
        agrup.rotulo,
        `Solicitações ${tituloA}`,
        `Solicitações ${tituloB}`,
        "Diferença",
        "Diferença %",
        `Entregues ${tituloA}`,
        `Entregues ${tituloB}`,
        `% respondidas ${tituloA}`,
        `% respondidas ${tituloB}`,
        `% sem resposta ${tituloA}`,
        `% sem resposta ${tituloB}`,
        `Aprovação das respondidas ${tituloA} (%)`,
        `Aprovação das respondidas ${tituloB} (%)`,
        "Situação",
      ],
      filtrados.map((g) => [
        g.nome,
        g.atual.solicitacoes,
        g.anterior.solicitacoes,
        g.diferenca.absoluta,
        p(g.diferenca.percentual),
        g.atual.entregues,
        g.anterior.entregues,
        p(g.atual.taxaDeResposta),
        p(g.anterior.taxaDeResposta),
        p(g.atual.taxaSemResposta),
        p(g.anterior.taxaSemResposta),
        p(g.atual.aprovacaoDasRespondidas),
        p(g.anterior.aprovacaoDasRespondidas),
        g.situacao === "novo" ? "novo" : g.situacao === "sumiu" ? "sumiu" : "",
      ]),
      `Por ${agrup.rotulo.toLowerCase()}`
    );
  }

  const trocar = (preset: PresetDoComparativo) => {
    const ano = Number(hoje.slice(0, 4));
    if (preset === "mes") setEscolha({ preset, mes: hoje.slice(0, 7) });
    else if (preset === "trimestre") setEscolha({ preset, ano, trimestre: (Math.floor((Number(hoje.slice(5, 7)) - 1) / 3) + 1) as 1 | 2 | 3 | 4 });
    else if (preset === "ano") setEscolha({ preset, ano });
    else if (preset === "livre") setEscolha({ preset, de: periodos?.atual.de ?? "", ate: periodos?.atual.ate ?? "" });
    else setEscolha({ preset });
  };

  const cartoes = numeros
    ? (["solicitacoes", "entregues", "taxaDeResposta", "aprovacaoDasRespondidas"] as const).map(
        (k) => numeros.linhas.find((l) => l.chave === k)!
      )
    : [];

  return (
    <div className="space-y-4">

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS_DO_COMPARATIVO.map((p) => (
            <button key={p.id} type="button" onClick={() => trocar(p.id)} className={botaoMiudo(escolha.preset === p.id)}>
              {p.rotulo}
            </button>
          ))}
          {escolha.preset === "mes" && (
            <span className="flex items-center gap-1">
              <input
                type="month"
                value={escolha.mes ?? ""}
                max={hoje.slice(0, 7)}
                onChange={(e) => setEscolha({ preset: "mes", mes: e.target.value })}
                className={`${INPUT} w-auto py-1`}
                aria-label="Mês"
              />
              <button
                type="button"
                onClick={() => setEscolha({ preset: "mes", mes: hoje.slice(0, 7) })}
                className={botaoMiudo(escolha.mes === hoje.slice(0, 7))}
              >
                Mês atual
              </button>
              <button
                type="button"
                onClick={() => setEscolha({ preset: "mes", mes: mesFechado(hoje) })}
                className={botaoMiudo(escolha.mes === mesFechado(hoje))}
              >
                Mês fechado
              </button>
            </span>
          )}
          {escolha.preset === "trimestre" && (
            <span className="flex items-center gap-1">
              <span className="inline-block w-28" aria-label="Ano">
                <ComboBox
                  opcoes={ANOS(hoje).map((a) => ({ value: String(a), label: String(a) }))}
                  valor={String(escolha.ano)}
                  onChange={(v) => setEscolha({ ...escolha, ano: Number(v) })}
                />
              </span>
              {([1, 2, 3, 4] as const).map((t) => (
                <button key={t} type="button" onClick={() => setEscolha({ ...escolha, trimestre: t })} className={botaoMiudo(escolha.trimestre === t)}>
                  {t}º tri
                </button>
              ))}
            </span>
          )}
          {escolha.preset === "ano" && (
            <span className="inline-block w-28" aria-label="Ano">
              <ComboBox
                opcoes={ANOS(hoje).map((a) => ({ value: String(a), label: String(a) }))}
                valor={String(escolha.ano)}
                onChange={(v) => setEscolha({ preset: "ano", ano: Number(v) })}
              />
            </span>
          )}
          {escolha.preset === "livre" && (
            <span className="flex items-center gap-1">
              <input
                type="date"
                value={escolha.de ?? ""}
                max={escolha.ate || hoje}
                onChange={(e) => setEscolha({ ...escolha, de: e.target.value })}
                className={`${INPUT} w-auto py-1`}
                aria-label="De"
              />
              <span className="text-xs text-slate-400">até</span>
              <input
                type="date"
                value={escolha.ate ?? ""}
                min={escolha.de || undefined}
                onChange={(e) => setEscolha({ ...escolha, ate: e.target.value })}
                className={`${INPUT} w-auto py-1`}
                aria-label="Até"
              />
            </span>
          )}
        </div>
        <p className="text-sm text-slate-700 dark:text-slate-200">
          {periodos ? (
            <>
              <strong className="tabular-nums">{rotuloDoIntervalo(periodos.atual)}</strong>
              <span className="mx-1.5 text-slate-400">×</span>
              <strong className="tabular-nums">{rotuloDoIntervalo(periodos.anterior)}</strong>
              {periodos.parcial && (
                <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                  período em curso: vai até hoje, e o ano anterior compara os mesmos dias
                </span>
              )}
            </>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              escolha a data inicial (a final, se vazia, é hoje); período no futuro não tem o que comparar
            </span>
          )}
        </p>
        {leitura && (
          <p className="text-xs text-slate-400">
            {leitura.fonte === "copia"
              ? "lido da cópia do histórico guardada neste computador, sem ir ao banco"
              : `lido do banco em ${decimal((leitura.ms ?? 0) / 1000)} s`}{" "}
            · {inteiro(leitura.atual.length)} + {inteiro(leitura.anterior.length)} fichas
            {lendo ? " · lendo…" : ""}
          </p>
        )}
      </div>

      {erro && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">{erro}</p>}
      {truncou && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          O período tem mais fichas do que a leitura alcança, e os números abaixo estão incompletos. Escolha um período menor.
        </p>
      )}

      {!periodos ? null : !numeros ? (
        erro ? null : <Carregando oQue="o comparativo" />
      ) : (
        <>

          <Secao
            titulo="Comparativo ano a ano"
            explica={
              <>
                Cada número do período atual ao lado do mesmo período um ano antes. A resposta do cliente é contada sobre as
                peças piloto <strong>enviadas</strong> no período, pela situação de hoje.
              </>
            }
            acoes={
              <button type="button" onClick={exportarComparativo} className={BOTAO_SECUNDARIO}>
                Exportar Excel
              </button>
            }
          >
            <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {cartoes.map((l) => (
                <Cartao
                  key={l.chave}
                  titulo={l.rotulo}
                  valor={valor(l.atual, l.formato)}
                  sufixo={`${tituloB}: ${valor(l.anterior, l.formato)} · ${seta(l.diferenca)} ${absoluta(l.diferenca, l.formato)}${
                    l.formato !== "percentual" && l.diferenca.percentual !== null ? ` (${pctDaDiferenca(l.diferenca, l.formato)})` : ""
                  }`}
                />
              ))}
            </div>

            <Ordenavel
              linhas={numeros.linhas}
              ordemNatural="dos indicadores"
              valorDe={(l: LinhaDoComparativo, k) =>
                k === "dif" ? l.diferenca.absoluta : k === "pct" ? l.diferenca.percentual : (l as unknown as Record<string, unknown>)[k]
              }
            >
              {(o) => (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <ThOrdenavel {...o.cabecalho("rotulo", true)} className="py-1.5 pr-3">Indicador</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("atual")} alinhamento="direita" className="py-1.5 pr-3" title={rotuloDoIntervalo(periodos.atual)}>
                          {tituloA}
                        </ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("anterior")} alinhamento="direita" className="py-1.5 pr-3" title={rotuloDoIntervalo(periodos.anterior)}>
                          {tituloB}
                        </ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("dif")} alinhamento="direita" className="py-1.5 pr-3">Diferença</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("pct")} alinhamento="direita" className="py-1.5">%</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((l) => (
                        <tr key={l.chave} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                          <td className="py-1.5 pr-3">
                            <div className="text-slate-800 dark:text-slate-100">{l.rotulo}</div>
                            <div className="text-[0.7rem] text-slate-400">{l.regra}</div>
                          </td>
                          <td className="py-1.5 pr-3 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">{valor(l.atual, l.formato)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{valor(l.anterior, l.formato)}</td>
                          <td className="py-1.5 pr-3 text-right">
                            <Variacao d={l.diferenca} f={l.formato} tom={l.tom} />
                          </td>
                          <td className={`py-1.5 text-right tabular-nums ${corDoTom[l.tom]}`}>{pctDaDiferenca(l.diferenca, l.formato)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Ordenavel>

            <div className="mt-2 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <p>
                <strong>Respondida</strong> é a peça piloto aprovada ou reprovada pelo cliente (o Reprovado, encerrar conta como
                reprovada). <strong>Sem resposta</strong> é a que ainda está com o cliente ({inteiro(numeros.a.esperando)} em{" "}
                {tituloA}, {inteiro(numeros.b.esperando)} em {tituloB}) e a cancelada por falta de retorno (
                {inteiro(numeros.a.canceladasSemRetorno)} e {inteiro(numeros.b.canceladasSemRetorno)}). A cancelada por outro
                motivo (o projeto foi cancelado, o produto mudou) não é resposta nem silêncio, e fica à parte. Os percentuais
                são sobre todas as peças piloto enviadas; a taxa de aprovação é das respondidas.
              </p>
              {periodos.parcial && (
                <p>
                  Peças piloto enviadas há poucos dias ainda não tiveram tempo de resposta: no período em curso, parte do sem
                  resposta é só espera.
                </p>
              )}
              <p>
                <strong>Tempo da entrada ao envio</strong>: das {inteiro(numeros.a.comTempo)} e {inteiro(numeros.b.comTempo)}{" "}
                variantes entregues com as duas datas certas. Dias úteis são de segunda a sexta, descontados os feriados da engenharia (os mesmos das Análises e dos Indicadores).{" "}
                <strong>Dias com atividade</strong>: {numeros.a.diasComAtividade} e {numeros.b.diasComAtividade}, os dias em que
                alguma ficha entrou ou alguma peça piloto saiu.
              </p>
              {(numeros.a.finalizadasPeloEnvio > 0 || numeros.b.finalizadasPeloEnvio > 0) && (
                <p>
                  <strong>Variantes finalizadas</strong>: antes de 15/09/2026 a engenharia não registrava a Variante finalizada, e a
                  data é a do envio ({inteiro(numeros.a.finalizadasPeloEnvio)} em {tituloA}, {inteiro(numeros.b.finalizadasPeloEnvio)} em{" "}
                  {tituloB}).
                </p>
              )}
              {(numeros.a.urgentes === null || numeros.b.urgentes === null || numeros.a.urgenteIncompleto || numeros.b.urgenteIncompleto) && (
                <p>
                  <strong>Urgentes</strong>: a marca de urgente só existe nas fichas lançadas na plataforma. O
                  período antes disso aparece sem registro, e não como zero.
                </p>
              )}
              <p>
                Ficam de fora a demanda interna da engenharia (teste de formulação) e as repetições de peça piloto, que só passaram
                a ser registradas em setembro de 2026.
              </p>
            </div>
          </Secao>

          {meses && (
            <Secao
              titulo="Mês a mês"
              explica={`Cada mês do período ao lado do mesmo mês de ${tituloB === "Ano anterior" ? "um ano antes" : tituloB}.`}
              acoes={
                <span className="flex gap-1">
                  <button type="button" onClick={() => setSerie("solicitacoes")} className={botaoMiudo(serie === "solicitacoes")}>
                    Solicitações
                  </button>
                  <button type="button" onClick={() => setSerie("entregues")} className={botaoMiudo(serie === "entregues")}>
                    Variantes entregues
                  </button>
                </span>
              }
            >
              <div className="mt-3 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={meses} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} vertical={false} />
                    <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip {...TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey={serie === "solicitacoes" ? "solicitacoesAnterior" : "entreguesAnterior"}
                      name={tituloB}
                      fill="#94a3b8"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey={serie === "solicitacoes" ? "solicitacoesAtual" : "entreguesAtual"}
                      name={tituloA}
                      fill="#0d9488"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {periodos.parcial && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  O último mês vai até hoje, nos dois anos.
                </p>
              )}
            </Secao>
          )}

          <Secao
            titulo="Principais clientes"
            explica={
              <>
                Agrupado por <strong>{agrup.rotulo.toLowerCase()}</strong>: {agrup.explica}. Na ordem das solicitações do período
                atual. <strong>Novo</strong> não teve solicitação no mesmo período do ano anterior; <strong>sumiu</strong> teve e
                agora não tem.
              </>
            }
            acoes={
              <button type="button" onClick={exportarGrupos} className={BOTAO_SECUNDARIO} disabled={grupos.length === 0}>
                Exportar Excel
              </button>
            }
          >
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {AGRUPAMENTOS.map((a) => (
                <button key={a.id} type="button" onClick={() => setAgrupamento(a.id)} className={botaoMiudo(agrupamento === a.id)}>
                  {a.rotulo}
                </button>
              ))}
              <span className="mx-1 text-slate-300 dark:text-slate-700">|</span>
              <button type="button" onClick={() => setFiltro("todos")} className={botaoMiudo(filtro === "todos")}>
                Todos ({grupos.length})
              </button>
              <button type="button" onClick={() => setFiltro("novo")} className={botaoMiudo(filtro === "novo")}>
                Novos ({novos})
              </button>
              <button type="button" onClick={() => setFiltro("sumiu")} className={botaoMiudo(filtro === "sumiu")}>
                Sumiram ({sumiram})
              </button>
            </div>

            {filtrados.length === 0 ? (
              <div className="mt-3">
                <Vazio titulo="Nada neste recorte." />
              </div>
            ) : (
              <TabelaDeGrupos linhas={mostrados} rotulo={agrup.rotulo} tituloA={tituloA} tituloB={tituloB} />
            )}
            {filtrados.length > NO_TOPO && (
              <button type="button" onClick={() => setVerTodos((v) => !v)} className={`${botaoMiudo(false)} mt-2`}>
                {verTodos ? `Ver só os ${NO_TOPO} primeiros` : `Ver todos (${filtrados.length})`}
              </button>
            )}
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Solicitações pela entrada da ficha; entregues, respondidas e aprovação pelas peças piloto enviadas no período. Nomes
              que só diferem em maiúscula são juntados.
            </p>
          </Secao>
        </>
      )}
    </div>
  );
}

function TabelaDeGrupos({ linhas, rotulo, tituloA, tituloB }: { linhas: LinhaDoGrupo[]; rotulo: string; tituloA: string; tituloB: string }) {
  const valorDe = (g: LinhaDoGrupo, k: string): unknown => {
    switch (k) {
      case "nome":
        return g.nome;
      case "sa":
        return g.atual.solicitacoes;
      case "sb":
        return g.anterior.solicitacoes;
      case "dif":
        return g.diferenca.absoluta;
      case "pct":
        return g.diferenca.percentual;
      case "ea":
        return g.atual.entregues;
      case "eb":
        return g.anterior.entregues;
      case "ra":
        return g.atual.taxaDeResposta;
      case "rb":
        return g.anterior.taxaDeResposta;
      case "sr":
        return g.atual.taxaSemResposta;
      case "aa":
        return g.atual.aprovacaoDasRespondidas;
      case "ab":
        return g.anterior.aprovacaoDasRespondidas;
      default:
        return g.situacao;
    }
  };
  return (
    <Ordenavel linhas={linhas} ordemNatural="das solicitações do período atual" valorDe={valorDe}>
      {(o) => (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <ThOrdenavel {...o.cabecalho("nome", true)} className="py-1.5 pr-3">{rotulo}</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("sa")} alinhamento="direita" className="py-1.5 pr-3" title="Solicitações no período atual">
                  Solic. {tituloA}
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("sb")} alinhamento="direita" className="py-1.5 pr-3" title="Solicitações no mesmo período do ano anterior">
                  Solic. {tituloB}
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("dif")} alinhamento="direita" className="py-1.5 pr-3">Dif.</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("pct")} alinhamento="direita" className="py-1.5 pr-3">%</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("ea")} alinhamento="direita" className="py-1.5 pr-3" title="Peças piloto enviadas no período atual">
                  Entregues {tituloA}
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("eb")} alinhamento="direita" className="py-1.5 pr-3">
                  Entregues {tituloB}
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("ra")} alinhamento="direita" className="py-1.5 pr-3" title="Respondidas sobre as entregues, no período atual">
                  % resp. {tituloA}
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("rb")} alinhamento="direita" className="py-1.5 pr-3">
                  % resp. {tituloB}
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("sr")} alinhamento="direita" className="py-1.5 pr-3" title="Sem resposta sobre as entregues, no período atual">
                  % sem resp. {tituloA}
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("aa")} alinhamento="direita" className="py-1.5 pr-3" title="Aprovadas sobre as respondidas, no período atual">
                  Aprov. das resp. {tituloA}
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("ab")} alinhamento="direita" className="py-1.5 pr-3">
                  Aprov. das resp. {tituloB}
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("situacao", true)} className="py-1.5"> </ThOrdenavel>
              </tr>
            </thead>
            <tbody>
              {o.linhas.map((g) => (
                <tr key={g.nome} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                  <td className="py-1.5 pr-3 text-slate-800 dark:text-slate-100">{g.nome}</td>
                  <td className="py-1.5 pr-3 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">{inteiro(g.atual.solicitacoes)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{inteiro(g.anterior.solicitacoes)}</td>
                  <td className="py-1.5 pr-3 text-right">
                    <Variacao d={g.diferenca} f="inteiro" tom="neutro" />
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{pctDaDiferenca(g.diferenca, "inteiro")}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{inteiro(g.atual.entregues)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{inteiro(g.anterior.entregues)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{pct(g.atual.taxaDeResposta)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{pct(g.anterior.taxaDeResposta)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{pct(g.atual.taxaSemResposta)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{pct(g.atual.aprovacaoDasRespondidas)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{pct(g.anterior.aprovacaoDasRespondidas)}</td>
                  <td className="py-1.5">
                    {g.situacao === "novo" && <Chip rotulo="novo" tom="trabalho" title="Sem solicitação no mesmo período do ano anterior" />}
                    {g.situacao === "sumiu" && <Chip rotulo="sumiu" tom="espera" title="Teve solicitação no ano anterior e nenhuma agora" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Ordenavel>
  );
}

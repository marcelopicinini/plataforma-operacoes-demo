"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { Aviso, Cartao, Carregando, Chip, Secao, SemAcesso, ThOrdenavel, Vazio, botaoMiudo } from "@/components/ui/base";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import ComboBox from "@/components/ui/ComboBox";
import { GRADE } from "@/components/layout/Pagina";
import { useOrdemDaTabela } from "@/lib/tabela/useOrdemDaTabela";
import { dataBr, decimal, inteiro, porcento } from "@/lib/formato";
import { linhaDoRecurso, rotuloCompetencia } from "@/lib/eficiencia/tipos";
import { hojeNaFabricaISO } from "@/lib/dw/hoje";
import { chaveEquipamento } from "@/lib/manutencao/equipamentos";
import { INICIO_DO_REGISTRO_NA_PLATAFORMA } from "@/lib/manutencao/preventivaPresumida";
import {
  ANTES_MAX_H,
  CORTE_DO_PARETO,
  DEPOIS_MAX_H,
  ROTULO_LIGACAO,
  criticidadeDaMaquina,
  painelDaConfiabilidade,
  type IndicadorDaMaquina,
  type LinhaDaFalha,
  type ParadaDeManutencao,
  type PeriodoDaConfiabilidade,
  type PontoDaTendencia,
  type RespostaDaConfiabilidade,
} from "@/lib/manutencao/confiabilidade";

type Periodo = PeriodoDaConfiabilidade;
type FiltroDaLista = "todos" | "mes" | "ligados" | "sem";

function diaEHora(d: Date | string | null): string {
  if (!d) return "";
  const x = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(x.getTime())) return "";
  return x.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

function duracao(h: number | null): string {
  if (h === null || !Number.isFinite(h)) return "";
  if (h < 1) return `${inteiro(h * 60, { zeroVisivel: true })} min`;
  if (h < 48) return `${decimal(h, 1)} h`;
  return `${decimal(h / 24, 1)} dias`;
}

function horasDeProducao(h: number | null): string {
  if (h === null || !Number.isFinite(h)) return "";
  return `${decimal(h, h < 10 ? 1 : 0)} h`;
}

function nomeDaLinha(recurso: string): string {
  const t = linhaDoRecurso(recurso);
  return t.charAt(0) + t.slice(1).toLowerCase();
}

const FALHAS_PARA_APARECER_NO_PARETO = 2;

export default function ConfiabilidadeManutencao() {
  const acesso = useAcessoDaTela("manutencao.confiabilidade", []);
  const [dados, setDados] = useState<RespostaDaConfiabilidade | null>(null);
  const [falhaDeRede, setFalhaDeRede] = useState<string | null>(null);

  const [agora] = useState(() => new Date());

  const carregar = useCallback(async () => {
    setFalhaDeRede(null);
    try {
      const r = await fetch("/api/manutencao/confiabilidade", { cache: "no-store" });
      const corpo = (await r.json()) as RespostaDaConfiabilidade | { erro?: string };
      if (!r.ok || !("ok" in corpo)) {
        setFalhaDeRede(`A leitura foi recusada (${r.status}). ${"erro" in corpo && corpo.erro ? corpo.erro : ""}`.trim());
        return;
      }
      setDados(corpo);
    } catch {
      setFalhaDeRede("Sem resposta da plataforma. Confira a rede e tente de novo.");
    }
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (acesso.carregado && acesso.podeVer) void carregar();
  }, [acesso.carregado, acesso.podeVer, carregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  if (!acesso.carregado) return <Carregando oQue="a confiabilidade" />;
  if (!acesso.podeVer) return <SemAcesso deQuem="restrita ao administrador por enquanto" />;
  if (falhaDeRede) return <Aviso texto={falhaDeRede} tom="ruim" />;
  if (!dados) return <Carregando oQue="os chamados e as paradas do MES" />;
  if (!dados.ok) return <Aviso texto={`${dados.mensagem} ${dados.oQueFazer ?? ""}`.trim()} tom="ruim" />;
  return <PainelDaConfiabilidade dados={dados} agora={agora} />;
}

export function PainelDaConfiabilidade({
  dados,
  agora,
}: {
  dados: Extract<RespostaDaConfiabilidade, { ok: true }>;
  agora: Date;
}) {
  const [periodo, setPeriodo] = useState<Periodo>("tudo");
  const [foco, setFoco] = useState<string>("");
  const [filtro, setFiltro] = useState<FiltroDaLista>("mes");

  const calculo = useMemo(() => painelDaConfiabilidade(dados, periodo, agora), [dados, periodo, agora]);

  const ordem = useOrdemDaTabela<IndicadorDaMaquina>(calculo?.indicadores ?? [], { ordemNatural: "de quem mais falha" });

  if (!calculo) return <Vazio titulo="Nenhum chamado registrado ainda." comoResolver="Os indicadores aparecem com o primeiro chamado de máquina." />;

  const { janela, indicadores, pareto, resumo, perda, paradasSemChamado, criticidades, noCadastro, tendencias, totalFalhas } = calculo;
  const maquinaEmFoco = indicadores.some((i) => i.maquina === foco) ? foco : (indicadores[0]?.maquina ?? "");
  const serie = (tendencias.get(maquinaEmFoco) ?? []).map((p) => ({
    rotulo: `${rotuloCompetencia(p.mes)}${p.parcial ? "*" : ""}`,
    falhas: p.falhas,
    mtbf: p.mtbfCalendarioDias === null ? null : Math.round(p.mtbfCalendarioDias * 10) / 10,
    ponto: p,
  }));
  const mes = dados.mes;

  const listaFiltrada = calculo.linhas.filter((l) =>
    filtro === "todos" ? true : filtro === "mes" ? l.recurso !== null : filtro === "ligados" ? l.ligacao !== null : l.semLigacao === "nenhuma parada MANUTENÇÃO na janela"
  );

  return (
    <div className="space-y-5">

      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>Período:</span>
        {(
          [
            ["tudo", "Desde o primeiro chamado"],
            ["6", "Últimos 6 meses"],
            ["3", "Últimos 3 meses"],
          ] as [Periodo, string][]
        ).map(([id, rotulo]) => (
          <button key={id} type="button" onClick={() => setPeriodo(id)} className={botaoMiudo(periodo === id)}>
            {rotulo}
          </button>
        ))}
        <span className="ml-1">
          de {dataBr(hojeNaFabricaISO(janela.inicio))} até hoje
          {mes && (
            <>
              {" "}
              · MES até {diaEHora(mes.ate)}
              {mes.ultimaColeta && <> (última coleta {diaEHora(mes.ultimaColeta)})</>}
            </>
          )}
        </span>
      </div>

      {dados.mesErro && <Aviso texto={`${dados.mesErro} Os números pelo chamado continuam valendo; os do MES ficam vazios.`} tom="atencao" />}
      {mes?.truncado && <Aviso texto="A leitura do MES chegou ao teto de páginas e veio incompleta: os números do MES estão abaixo do real." tom="atencao" />}

      <section className={GRADE.cartoes}>
        <Cartao titulo="Falhas de máquina" valor={inteiro(totalFalhas, { zeroVisivel: true })} sufixo={`${inteiro(calculo.linhas.length, { zeroVisivel: true })} chamados corretivos de máquina`} />
        <Cartao
          titulo="Chamados ligados a uma parada do MES"
          valor={`${resumo.ligados} de ${resumo.ligaveis}`}
          tom={resumo.ligaveis > 0 && resumo.ligados / resumo.ligaveis < 0.5 ? "atencao" : "neutro"}
          sufixo={`só nas linhas com MES e com hora de abertura (${resumo.emMaquinaComMes} chamados nelas)`}
        />
        {perda.map((p) => (
          <Cartao
            key={p.recurso}
            titulo={`${nomeDaLinha(p.recurso)}: turno perdido para a manutenção`}
            valor={porcento(p.disponibilidadePerdida, 1, "sem turno")}
            sufixo={`${duracao(p.minutosManutencao / 60)} paradas por MANUTENÇÃO no MES`}
          />
        ))}
        {mes && (
          <Cartao
            titulo="Paradas MANUTENÇÃO sem chamado"
            valor={inteiro(paradasSemChamado.length, { zeroVisivel: true })}
            tom={paradasSemChamado.length > 0 ? "atencao" : "bom"}
            sufixo={`${duracao(paradasSemChamado.reduce((s, p) => s + p.minutos, 0) / 60)} de linha parada que nenhum chamado explica`}
          />
        )}
      </section>

      <Secao
        titulo="MTBF e MTTR por máquina"
        explica={
          <>
            MTBF: tempo entre falhas, pelo calendário (todas as máquinas) e pelas horas produzindo no MES (Linha Alfa e
            Linha Beta). MTTR pelo chamado: da abertura à conclusão, só chamados abertos desde{" "}
            {dataBr(INICIO_DO_REGISTRO_NA_PLATAFORMA)}. Máquina parada: a duração da parada MANUTENÇÃO do MES ligada ao
            chamado. Clique numa linha para ver a tendência.
          </>
        }
      >
        {indicadores.length === 0 ? (
          <Vazio titulo="Nenhuma falha de máquina neste período." comoResolver="Escolha um período maior." />
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                  <ThOrdenavel {...ordem.cabecalho("maquina", true)} className="py-2 pr-3">Máquina</ThOrdenavel>
                  <th className="py-2 pr-3" title="A do cadastro; sem ela, a sugerida (máquina da programação é A; 2 falhas ou mais no período, B; o resto, C).">
                    Crit.
                  </th>
                  <ThOrdenavel {...ordem.cabecalho("falhas")} alinhamento="direita" className="py-2 pr-3" title="Chamados da mesma máquina no mesmo dia contam como uma falha.">
                    Falhas
                  </ThOrdenavel>
                  <th className="py-2 pr-3 text-right" title="Falhas em cada mês do período, do mais antigo ao mais novo.">Por mês</th>
                  <ThOrdenavel {...ordem.cabecalho("mtbfCalendarioDias")} alinhamento="direita" className="py-2 pr-3" title="Dias do período divididos pelas falhas.">
                    MTBF calendário
                  </ThOrdenavel>
                  <ThOrdenavel {...ordem.cabecalho("mtbfProduzindoH")} alinhamento="direita" className="py-2 pr-3" title="Horas produzindo no MES divididas pelas falhas.">
                    MTBF produzindo
                  </ThOrdenavel>
                  <ThOrdenavel {...ordem.cabecalho("mttrH")} alinhamento="direita" className="py-2 pr-3" title="Média da abertura à conclusão, nos chamados com as duas horas.">
                    MTTR chamado
                  </ThOrdenavel>
                  <ThOrdenavel {...ordem.cabecalho("esperaMediaH")} alinhamento="direita" className="py-2 pr-3" title="Média da abertura até alguém assumir.">
                    Espera
                  </ThOrdenavel>
                  <ThOrdenavel {...ordem.cabecalho("mttrMesMin")} alinhamento="direita" className="py-2 pr-3" title="Média da parada MANUTENÇÃO do MES ligada ao chamado.">
                    Máquina parada
                  </ThOrdenavel>
                  <ThOrdenavel {...ordem.cabecalho("disponibilidadePerdida")} alinhamento="direita" className="py-2" title="Minutos de parada MANUTENÇÃO divididos pelo tempo em turno (produzindo mais paradas de produção).">
                    Turno perdido
                  </ThOrdenavel>
                </tr>
              </thead>
              <tbody>
                {ordem.linhas.map((i) => {
                  const crit = criticidadeDaMaquina(i.maquina, i.falhas, criticidades);
                  const meses = tendencias.get(i.maquina) ?? [];
                  const ativa = i.maquina === maquinaEmFoco;
                  return (
                    <tr
                      key={i.maquina}
                      onClick={() => setFoco(i.maquina)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setFoco(i.maquina);
                        }
                      }}
                      tabIndex={0}
                      title="Ver a tendência desta máquina"
                      className={`cursor-pointer border-b border-slate-100 align-top transition hover:bg-slate-50 focus:outline-none dark:border-slate-800/60 dark:hover:bg-slate-900 ${ativa ? "bg-teal-50/60 dark:bg-teal-500/5" : ""}`}
                    >
                      <td className="py-2 pr-3">
                        <span className="font-medium text-slate-800 dark:text-slate-100">{i.maquina}</span>{" "}
                        {i.recurso && <Chip rotulo="MES" tom="trabalho" title={`Recurso ${i.recurso} no MES`} />}{" "}
                        {!noCadastro.has(chaveEquipamento(i.maquina)) && (
                          <Chip rotulo="fora do cadastro" tom="neutro" title="O local escrito no chamado não casa com nenhum equipamento cadastrado." />
                        )}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap" title={crit.sugerida ? "Sugerida: o cadastro ainda não tem a criticidade desta máquina." : "Do cadastro."}>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{crit.valor}</span>
                        {crit.sugerida && <span className="text-xs text-slate-400"> sug.</span>}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        <span className="font-semibold">{i.falhas}</span>
                        {i.chamados !== i.falhas && <span className="text-xs text-slate-400"> ({i.chamados} ch.)</span>}
                      </td>
                      <td className="py-2 pr-3 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400" title={meses.map((m) => `${rotuloCompetencia(m.mes)}: ${m.falhas}`).join(" · ")}>
                        {meses.map((m) => m.falhas).join(" · ")}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">{i.mtbfCalendarioDias === null ? "" : `${decimal(i.mtbfCalendarioDias, 1)} dias`}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {i.recurso ? horasDeProducao(i.mtbfProduzindoH) : <span className="text-xs text-slate-400">sem MES</span>}
                      </td>
                      <td
                        className="py-2 pr-3 text-right tabular-nums"
                        title={
                          i.amostraMttr
                            ? `Média de ${i.amostraMttr} chamado(s); mediana ${duracao(i.mttrMedianaH)}. ${i.antesDoRegistro ? `${i.antesDoRegistro} chamado(s) de antes de ${dataBr(INICIO_DO_REGISTRO_NA_PLATAFORMA)} ficam fora.` : ""}`
                            : "Nenhum chamado com abertura e conclusão registradas na plataforma neste período."
                        }
                      >
                        {duracao(i.mttrH)}
                        {i.amostraMttr > 0 && <span className="text-xs text-slate-400"> n={i.amostraMttr}</span>}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums" title={i.amostraEspera ? `Média de ${i.amostraEspera} chamado(s).` : ""}>
                        {duracao(i.esperaMediaH)}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums" title={i.recurso ? `${i.ligados} de ${i.ligaveis} chamado(s) ligados a uma parada MANUTENÇÃO.` : ""}>
                        {i.recurso ? (
                          <>
                            {duracao(i.mttrMesMin === null ? null : i.mttrMesMin / 60)}
                            <span className="text-xs text-slate-400"> {i.ligados}/{i.ligaveis}</span>
                          </>
                        ) : (
                          ""
                        )}
                      </td>
                      <td className="py-2 text-right tabular-nums">{porcento(i.disponibilidadePerdida, 2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Secao>

      {maquinaEmFoco && (
        <Secao
          titulo={`Tendência mês a mês: ${maquinaEmFoco}`}
          explica="Falhas por mês e o MTBF de calendário de cada mês. O mês marcado com * está incompleto. MTBF vazio é mês sem falha."
          acoes={
            <div className="w-64">
              <ComboBox opcoes={indicadores.map((i) => ({ value: i.maquina, label: i.maquina }))} valor={maquinaEmFoco} onChange={setFoco} />
            </div>
          }
        >
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-xs text-slate-500 dark:text-slate-400">Falhas por mês</p>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={serie} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} vertical={false} />
                    <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip {...TOOLTIP} formatter={(v) => [String(v), "Falhas"]} />
                    <Bar dataKey="falhas" name="Falhas" fill="#0d9488" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs text-slate-500 dark:text-slate-400">MTBF de calendário (dias entre falhas)</p>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={serie} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} vertical={false} />
                    <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip {...TOOLTIP} formatter={(v) => [v === null || v === undefined ? "sem falha" : `${String(v).replace(".", ",")} dias`, "MTBF"]} />
                    <Line type="monotone" dataKey="mtbf" name="MTBF" stroke="#0d9488" strokeWidth={2} dot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
          <TabelaDosMeses serie={serie} />
        </Secao>
      )}

      <Secao
        titulo="Pareto das falhas por máquina"
        explica={`As máquinas em destaque somam os primeiros ${CORTE_DO_PARETO}% das falhas do período: são as poucas que pesam muito. A causa da falha ainda não é um campo do chamado; por isso o Pareto é por máquina.`}
      >
        <div className="mt-2 space-y-1">
          {pareto.filter((p) => p.falhas >= FALHAS_PARA_APARECER_NO_PARETO).map((p) => (
            <div key={p.maquina} className="grid grid-cols-[minmax(8rem,14rem)_1fr_auto] items-center gap-3 text-sm" title={`${p.falhas} falha(s), ${decimal(p.fatia, 1)}% do total, ${decimal(p.acumulado, 0)}% acumulado`}>
              <span className={`truncate ${p.dosOitenta ? "font-medium text-slate-800 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}`}>{p.maquina}</span>
              <span className="h-3 rounded bg-slate-100 dark:bg-slate-800">
                <span
                  className={`block h-3 rounded ${p.dosOitenta ? "bg-teal-600" : "bg-slate-400 dark:bg-slate-500"}`}
                  style={{ width: `${Math.max(2, (p.falhas / Math.max(1, pareto[0]?.falhas ?? 1)) * 100)}%` }}
                />
              </span>
              <span className="w-28 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {p.falhas} · {decimal(p.acumulado, 0)}% acum.
              </span>
            </div>
          ))}
          {(() => {
            const cauda = pareto.filter((p) => p.falhas < FALHAS_PARA_APARECER_NO_PARETO);
            if (!cauda.length) return null;
            const fatia = cauda.reduce((s, p) => s + p.fatia, 0);
            return (
              <p className="pt-1 text-xs text-slate-500 dark:text-slate-400" title={cauda.map((p) => p.maquina).join(", ")}>
                E mais {cauda.length} máquinas com 1 falha cada ({decimal(fatia, 0)}% das falhas), nenhuma repetida no
                período. Passe o mouse para ver quais.
              </p>
            );
          })()}
        </div>
      </Secao>

      <Secao
        titulo="Cada chamado e a parada do MES ligada a ele"
        explica={`Só a parada MANUTENÇÃO do MES liga: a que está em curso na abertura, a que acabou até ${ANTES_MAX_H} h antes, ou a que começou até ${DEPOIS_MAX_H} h depois e antes da conclusão. Confira se a parada é mesmo daquele chamado.`}
        acoes={
          <span className="flex flex-wrap gap-1">
            {(
              [
                ["mes", "Linhas com MES"],
                ["ligados", "Ligados"],
                ["sem", "Sem parada na janela"],
                ["todos", "Todos"],
              ] as [FiltroDaLista, string][]
            ).map(([id, rotulo]) => (
              <button key={id} type="button" onClick={() => setFiltro(id)} className={botaoMiudo(filtro === id)}>
                {rotulo}
              </button>
            ))}
          </span>
        }
      >
        {listaFiltrada.length === 0 ? (
          <Vazio titulo="Nenhum chamado com esse recorte." comoResolver="Escolha outro filtro ou um período maior." />
        ) : (
          <TabelaDosChamados linhas={listaFiltrada} />
        )}
      </Secao>

      {mes && paradasSemChamado.length > 0 && (
        <Secao
          titulo="Paradas MANUTENÇÃO sem chamado"
          explica="A linha parou por manutenção no MES e nenhum chamado ficou ligado a essa parada: ou o chamado não foi aberto, ou foi aberto fora da janela. É tempo perdido que a fila da manutenção não mostra."
        >
          <TabelaDasParadas paradas={paradasSemChamado} />
        </Secao>
      )}

      <Secao titulo="Limites desta tela" explica="O que os números não dizem, para não ler mais do que eles sustentam.">
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-400">
          <li>
            Falha é chamado corretivo de máquina (sem preventiva, predial e melhoria). Chamados da mesma máquina no mesmo
            dia contam como uma falha.
          </li>
          <li>
            O MTTR pelo chamado usa só os chamados abertos desde {dataBr(INICIO_DO_REGISTRO_NA_PLATAFORMA)}: antes disso
            as horas de atendimento e de conclusão foram lançadas depois, em lote. Ele inclui fila e espera de peça; o
            tempo de máquina parada de verdade é o da coluna do MES.
          </li>
          <li>
            Só a Linha Alfa e a Linha Beta têm MES. Nas outras máquinas o MTBF é de calendário e não existe tempo de máquina
            parada.
          </li>
          <li>
            O período nunca começa antes do primeiro chamado registrado: mês sem registro não é mês sem quebra.
          </li>
          <li>
            A criticidade marcada como sugerida é uma conta, não uma decisão: ela não sabe o que alimenta as linhas
            (fluido térmico, ar comprimido, energia).
            {!dados.criticidadeNoCadastro && " O cadastro ainda não tem o campo de criticidade."}
          </li>
        </ul>
      </Secao>
    </div>
  );
}

const CABECALHO = "border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800";

type PontoDaSerie = { rotulo: string; ponto: PontoDaTendencia };

function TabelaDosMeses({ serie }: { serie: PontoDaSerie[] }) {
  const o = useOrdemDaTabela(serie, {
    ordemNatural: "do mês mais antigo",
    valorDe: (l, c) => (c === "mes" ? l.ponto.mes : (l.ponto as unknown as Record<string, unknown>)[c]),
  });
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className={CABECALHO}>
            <ThOrdenavel {...o.cabecalho("mes", true)} className="py-1.5 pr-3">Mês</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("falhas")} alinhamento="direita" className="py-1.5 pr-3">Falhas</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("mtbfCalendarioDias")} alinhamento="direita" className="py-1.5 pr-3">MTBF calendário</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("mtbfProduzindoH")} alinhamento="direita" className="py-1.5 pr-3">MTBF produzindo</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("mttrH")} alinhamento="direita" className="py-1.5">MTTR chamado</ThOrdenavel>
          </tr>
        </thead>
        <tbody>
          {o.linhas.map(({ rotulo, ponto }) => (
            <tr key={ponto.mes} className="border-b border-slate-100 dark:border-slate-800/60">
              <td className="py-1.5 pr-3">{rotulo}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{inteiro(ponto.falhas, { zeroVisivel: true })}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {ponto.mtbfCalendarioDias === null ? "sem falha" : `${decimal(ponto.mtbfCalendarioDias, 1)} dias`}
              </td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{horasDeProducao(ponto.mtbfProduzindoH)}</td>
              <td className="py-1.5 text-right tabular-nums">{duracao(ponto.mttrH)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabelaDosChamados({ linhas }: { linhas: LinhaDaFalha[] }) {
  const o = useOrdemDaTabela(linhas, {
    ordemNatural: "do mais recente",
    valorDe: (l, c) =>
      c === "abertura"
        ? l.tempos.abertura
        : c === "espera"
          ? l.tempos.esperaH
          : c === "total"
            ? l.tempos.totalH
            : c === "parada"
              ? (l.ligacao?.parada.minutos ?? null)
              : (l as unknown as Record<string, unknown>)[c],
  });
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className={CABECALHO}>
            <ThOrdenavel {...o.cabecalho("abertura")} className="py-2 pr-3">Aberto</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("maquina", true)} className="py-2 pr-3">Máquina</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("urgencia", true)} className="py-2 pr-3">Urgência</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("descricao", true)} className="py-2 pr-3">O que foi pedido</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("espera")} alinhamento="direita" className="py-2 pr-3">Espera</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("total")} alinhamento="direita" className="py-2 pr-3">Até concluir</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("parada")} className="py-2" title="Ordena pela duração da parada ligada.">
              Parada do MES
            </ThOrdenavel>
          </tr>
        </thead>
        <tbody>
          {o.linhas.map((l) => (
            <LinhaDoChamado key={l.id} l={l} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabelaDasParadas({ paradas }: { paradas: ParadaDeManutencao[] }) {
  const recentes = useMemo(() => [...paradas].sort((a, b) => b.inicio.localeCompare(a.inicio)), [paradas]);
  const o = useOrdemDaTabela(recentes, {
    ordemNatural: "da mais recente",
    valorDe: (p, c) => (c === "linha" ? nomeDaLinha(p.recurso) : (p as unknown as Record<string, unknown>)[c]),
  });
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className={CABECALHO}>
            <ThOrdenavel {...o.cabecalho("inicio")} className="py-2 pr-3">Início</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("linha", true)} className="py-2 pr-3">Linha</ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("minutos")} alinhamento="direita" className="py-2">Duração</ThOrdenavel>
          </tr>
        </thead>
        <tbody>
          {o.linhas.map((p) => (
            <tr key={`${p.recurso}|${p.inicio}`} className="border-b border-slate-100 dark:border-slate-800/60">
              <td className="py-1.5 pr-3 whitespace-nowrap">{diaEHora(p.inicio)}</td>
              <td className="py-1.5 pr-3">{nomeDaLinha(p.recurso)}</td>
              <td className="py-1.5 text-right tabular-nums">{duracao(p.minutos / 60)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LinhaDoChamado({ l }: { l: LinhaDaFalha }) {
  const t = l.tempos;
  return (
    <tr className="border-b border-slate-100 align-top dark:border-slate-800/60">
      <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{diaEHora(t.abertura)}</td>
      <td className="py-2 pr-3">
        <span className="text-slate-800 dark:text-slate-100">{l.maquina}</span>
        {l.parte && <span className="block text-xs text-slate-400">{l.parte}</span>}
      </td>
      <td className="py-2 pr-3 whitespace-nowrap text-xs">{l.urgencia}</td>
      <td className="max-w-sm py-2 pr-3 text-xs text-slate-600 dark:text-slate-400" title={l.descricao}>
        <span className="line-clamp-2">{l.descricao}</span>
      </td>
      <td className="py-2 pr-3 text-right tabular-nums">{duracao(t.esperaH)}</td>
      <td className="py-2 pr-3 text-right tabular-nums" title={l.contaNoMttr ? "" : "Aberto antes do registro na plataforma: fora do MTTR."}>
        {t.totalH !== null ? (
          <span className={l.contaNoMttr ? "" : "text-slate-400"}>{duracao(t.totalH)}</span>
        ) : (
          <span className="text-xs text-slate-400">{t.semHora ?? ""}</span>
        )}
      </td>
      <td className="py-2 text-xs">
        {l.ligacao ? (
          <span title={ROTULO_LIGACAO[l.ligacao.como]}>
            <span className="tabular-nums text-slate-800 dark:text-slate-100">
              {diaEHora(l.ligacao.parada.inicio)} · {duracao(l.ligacao.parada.minutos / 60)}
            </span>{" "}
            <Chip
              rotulo={l.ligacao.como === "depois" ? `${duracao(l.ligacao.distanciaMin / 60)} depois` : l.ligacao.como === "antes" ? "antes" : "em curso"}
              tom={l.ligacao.como === "depois" ? "espera" : "bom"}
              title={ROTULO_LIGACAO[l.ligacao.como]}
            />
            {l.compartilhada && <span className="block text-slate-400">a mesma parada ficou ligada a outro chamado</span>}
            {l.ligacao.outrasNaJanela > 0 && <span className="block text-slate-400">+{l.ligacao.outrasNaJanela} outra(s) parada(s) na janela</span>}
          </span>
        ) : (
          <span className="text-slate-400">{l.semLigacao}</span>
        )}
      </td>
    </tr>
  );
}

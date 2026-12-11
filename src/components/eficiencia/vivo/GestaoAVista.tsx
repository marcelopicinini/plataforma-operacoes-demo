"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { ordenarMaquinas, ORDEM_GESTAO_A_VISTA } from "@/lib/pcp/ordemDasMaquinas";
import { useParametros, horaParaMinutos } from "@/lib/pcp/useParametros";

import {
  FAIXA_PLAUSIVEL_M_MIN,
  porqueSemVelocidade,
  velocidadeDaOp,
} from "@/lib/mes/paradas";
import { metaDaMaquina, operacoesDoPlano } from "@/lib/pcp/metaDoDia";
import { planoDaMaquina } from "@/lib/pcp/plano";
import { velocidadeDoItem } from "@/lib/eficiencia/metaTeorica";
import { useMedidos } from "@/lib/mes/useMedidos";
import { useMetasGestao, cfgComMetas, temMeta, type MetaTempo } from "@/lib/eficiencia/metasGestao";
import { contraMeta, metaDeVelocidade, TOLERANCIA_DA_META } from "@/lib/mes/contraMeta";
import { horaDoMes } from "@/lib/mes/horaDoMes";
import type { DiaDaTv, DiaDoLog, IndicadorDoDia } from "@/lib/mes/hoje";
import { Botao, nf, pct } from "@/components/mes/AnaliseProducao";
import { buscarJson } from "@/lib/buscar";
import { centroDoDw, temMes } from "@/lib/dw/maquinas";
import { useApontamentoDw } from "@/lib/dw/useApontamento";
import DiaApontado from "./DiaApontado";
import { useSensoresDasMaquinas } from "@/lib/sensores/useSensoresDasMaquinas";
import AvisoSemParametro from "@/components/pcp/AvisoSemParametro";
import { usePadraoDaOp, type PadroesDaMaquina } from "@/lib/dw/usePadraoDaOp";
import EstadoDoErp from "@/components/ui/EstadoDoErp";
import { dataHoraBr } from "@/lib/formato";
import Ordenavel from "@/components/ui/Ordenavel";
import { Cartao, ThOrdenavel } from "@/components/ui/base";
import { montarCenario } from "@/lib/pcp/cenario";

type RespostaHoje = {
  ok: boolean;
  semMes?: boolean;

  fonte?: "mes" | "sensor";
  painel?: DiaDaTv;

  log?: DiaDoLog[];
  ultimaColeta?: { quando: string; ok: boolean } | null;
  mensagem?: string;
};

const TOM: Record<IndicadorDoDia["situacao"], { classe: string; seta: string; palavra: string }> = {
  melhor: { classe: "text-teal-700 dark:text-teal-400", seta: "▲", palavra: "acima" },
  no_ritmo: { classe: "text-slate-600 dark:text-slate-300", seta: "=", palavra: "no ritmo" },
  pior: { classe: "text-amber-700 dark:text-amber-400", seta: "▼", palavra: "abaixo" },
  sem_base: { classe: "text-slate-400", seta: "", palavra: "sem base" },
};

function IndicadorDia({
  titulo,
  ind,
  formatar,
  inverterPalavra = false,
  rodape,
  meta,
  contraAMeta,
}: {
  titulo: string;
  ind: IndicadorDoDia;
  formatar: (n: number) => string;
  inverterPalavra?: boolean;

  meta?: string;

  contraAMeta?: { situacao: "melhor" | "na_meta" | "pior"; frase: string } | null;

  rodape?: string;
}) {

  const t = contraAMeta
    ? TOM[contraAMeta.situacao === "na_meta" ? "no_ritmo" : contraAMeta.situacao]
    : TOM[ind.situacao];

  const palavra =
    inverterPalavra && ind.situacao === "melhor"
      ? "abaixo"
      : inverterPalavra && ind.situacao === "pior"
        ? "acima"
        : t.palavra;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
      <div className="text-sm text-slate-500 dark:text-slate-400">{titulo}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
        {ind.real === null ? "—" : formatar(ind.real)}
      </div>

      <div className={`text-sm font-medium ${t.classe}`}>
        {ind.real === null
          ? "ainda sem apontamento hoje"
          : contraAMeta
            ? `${t.seta} ${contraAMeta.frase}`
            : ind.referencia === null
              ? "sem régua"
              : `${t.seta} ${palavra} · régua ${formatar(ind.referencia)}`}
      </div>

      {meta && (
        <div className="text-sm font-semibold text-teal-700 dark:text-teal-400">
          META {meta}
        </div>
      )}

      {ind.referencia !== null && contraAMeta && (
        <div className="text-xs text-slate-400">
          histórico: {formatar(ind.referencia)}
          {ind.faixaNormal
            ? ` · normal ${formatar(ind.faixaNormal.de)} a ${formatar(ind.faixaNormal.ate)}`
            : ""}
        </div>
      )}
      {ind.faixaNormal && !contraAMeta && (
        <div className="text-xs text-slate-400">
          normal: {formatar(ind.faixaNormal.de)} a {formatar(ind.faixaNormal.ate)}
        </div>
      )}
      {rodape && <div className="text-xs text-slate-400">{rodape}</div>}
    </div>
  );
}

const MOTIVOS_NO_LOG = 5;

function rotuloDoDia(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  if (isNaN(+d)) return dia;
  return d.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });
}

function LogDoDia({
  titulo,
  dia,
  doErp,
}: {
  titulo: string;
  dia: DiaDoLog;

  doErp: PadroesDaMaquina;
}) {
  const totalParadas = dia.paradas.reduce((s, p) => s + p.minutos, 0);
  const visiveis = dia.paradas.slice(0, MOTIVOS_NO_LOG);
  const escondidas = dia.paradas.slice(MOTIVOS_NO_LOG);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{titulo}</h3>
        <span className="text-sm text-slate-500 dark:text-slate-400">{rotuloDoDia(dia.dia)}</span>
        <span className="ml-auto text-sm text-slate-400">
          {dia.ops.length} OPs · {nf(dia.minutosProduzindo)} min produzindo · {nf(dia.pecas)} pç
          lançados
        </span>
      </div>

      {dia.ops.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-400">

          {dia.minutosProduzindo > 0
            ? `Nenhuma OP começou neste dia: os ${nf(dia.minutosProduzindo)} min produzindo são da OP que atravessou a meia-noite (ela está no dia anterior).`
            : "Nenhuma OP apontada neste dia."}
        </p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <Ordenavel linhas={dia.ops} ordemNatural="do horário" valorDe={(o, c) => (c === "vel" ? velocidadeDaOp(o.pecas, o.minutosProduzindo).vel : c === "itemErp" ? doErp.padroes[o.ordem]?.itemNome ?? null : c === "velErp" ? doErp.padroes[o.ordem]?.velocidadeMMin ?? null : (o as unknown as Record<string, unknown>)[c])}>
            {(o) => (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <ThOrdenavel {...o.cabecalho("inicio")} maiusculas={false} className="pb-1 font-normal">início</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("fim")} maiusculas={false} className="pb-1 font-normal">fim</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("ordem")} maiusculas={false} className="pb-1 font-normal">OP</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("item", true)} maiusculas={false} className="pb-1 font-normal">item</ThOrdenavel>

                    <ThOrdenavel {...o.cabecalho("minutosProduzindo")} alinhamento="direita" maiusculas={false} className="pb-1 font-normal">produzindo</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("setupMin")} alinhamento="direita" maiusculas={false} className="pb-1 font-normal">setup</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("pecas")} alinhamento="direita" maiusculas={false} className="pb-1 font-normal">peças</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("vel")} alinhamento="direita" maiusculas={false} className="pb-1 font-normal">pç/min</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((o) => {
                    const v = velocidadeDaOp(o.pecas, o.minutosProduzindo);
                    return (
                      <tr key={o.ordem} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="py-1.5 tabular-nums text-slate-600 dark:text-slate-300">
                          {horaDoMes(o.inicio)}
                        </td>
                        <td className="py-1.5 tabular-nums text-slate-600 dark:text-slate-300">
                          {horaDoMes(o.fim)}
                        </td>
                        <td className="py-1.5 font-mono text-sm text-slate-500">{o.ordem}</td>
                        <td className="py-1.5 pr-2 text-slate-800 dark:text-slate-200">
                          {o.item || <span className="text-slate-400">sem item no evento</span>}
                        </td>
                        <td className="py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                          {nf(o.minutosProduzindo)} min
                        </td>
                        <td className="py-1.5 text-right tabular-nums text-slate-500">
                          {o.setupMin > 0 ? `${nf(o.setupMin)} min` : "–"}
                        </td>
                        <td className="py-1.5 text-right tabular-nums text-slate-800 dark:text-slate-200">
                          {o.pecas > 0 ? nf(o.pecas) : <span className="text-slate-400">0</span>}
                        </td>

                        <td className="py-1.5 text-right tabular-nums">
                          {v.vel !== null && v.vel > 0 ? (
                            <span className="text-slate-600 dark:text-slate-300">{nf(v.vel, 1)}</span>
                          ) : (
                            <span className="text-slate-400">–</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      )}

      {dia.paradas.length > 0 && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium">Paradas ({nf(totalParadas)} min): </span>
          {visiveis
            .map((p) => `${p.motivo} ${nf(p.minutos)} min${p.ocorrencias > 1 ? ` (${p.ocorrencias}×)` : ""}`)
            .join(" · ")}
          {escondidas.length > 0 &&
            ` · +${escondidas.length} motivo${escondidas.length > 1 ? "s" : ""}, ${nf(
              escondidas.reduce((s, p) => s + p.minutos, 0)
            )} min`}
        </p>
      )}
    </div>
  );
}

function DiaMedido({ maquina, metas }: { maquina: string; metas: MetaTempo }) {

  const [r, setR] = useState<{ dados: RespostaHoje; minutosDaColeta: number | null } | null>(null);

  useEffect(() => {
    let vivo = true;
    const guardar = (dados: RespostaHoje) => {
      if (!vivo) return;
      setR({
        dados,
        minutosDaColeta: dados.ultimaColeta
          ? Math.floor((Date.now() - new Date(dados.ultimaColeta.quando).getTime()) / 60_000)
          : null,
      });
    };
    buscarJson<RespostaHoje>(
      `/api/mes/hoje?maquina=${encodeURIComponent(maquina)}`
    ).then((r) => guardar(r.ok ? r.dados : { ok: false, mensagem: r.mensagem }));
    return () => {
      vivo = false;
    };
  }, [maquina]);

  const doErp = usePadraoDaOp(maquina);

  if (r === null) {
    return <p className="py-4 text-sm text-slate-400">Lendo o apontamento de hoje…</p>;
  }
  const { dados, minutosDaColeta } = r;
  if (dados.semMes) {
    return (
      <p className="rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
        Esta máquina não tem apontamento automático do MES: o dia medido existe só na Linha Alfa e
        na Linha Beta. A meta acima vem do sequenciamento.
      </p>
    );
  }
  if (!dados.ok || !dados.painel) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        Sem leitura do apontamento: {dados.mensagem ?? "a coleta não respondeu"}
      </p>
    );
  }

  const p = dados.painel;

  if (dados.fonte === "sensor") return <DiaDoSensor p={p} minutosDaColeta={minutosDaColeta} />;

  const metaVelocidade = metaDeVelocidade(p.padraoDoMix, metas.velocidadeMMin);

  return (
    <div className="space-y-2">
      {(minutosDaColeta === null || minutosDaColeta > 60) && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {minutosDaColeta === null
            ? "Apontamento nunca coletado. Os números podem estar velhos."
            : `Apontamento de ${minutosDaColeta} minutos atrás. A coleta pode ter parado.`}
        </p>
      )}

      {p.agora && (
        <p
          className={`rounded-md px-3 py-2 text-sm ${
            p.agora.situacao === "parada"
              ? "bg-amber-50 font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
              : "bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          {p.agora.situacao === "parada" ? "PARADA" : "Rodando"}
          {p.agora.item ? ` · ${p.agora.item}` : ""}
          {p.agora.ordem ? ` · OP ${p.agora.ordem}` : ""}
          {p.agora.motivo ? ` · ${p.agora.motivo}` : ""}
          {" · desde "}

          {horaDoMes(p.agora.desde)}

        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

        <IndicadorDia
          titulo="Velocidade de hoje"
          meta={
            metaVelocidade !== null
              ? `${nf(metaVelocidade, 1)} pç/min${p.padraoDoMix !== null ? " (cadastro)" : ""}`
              : undefined
          }
          contraAMeta={
            p.velocidade.real === null
              ? null
              : contraMeta(p.velocidade.real, metaVelocidade, false, (n) => `${nf(n, 1)} pç/min`)
          }
          ind={p.velocidade}
          formatar={(n) => `${nf(n, 1)} pç/min`}
        />
        <IndicadorDia
          titulo="Setup por OP hoje"
          meta={metas.setupOpMin !== null ? `${nf(metas.setupOpMin, 1)} min/OP` : undefined}
          contraAMeta={
            p.setupPorOp.real === null
              ? null
              : contraMeta(p.setupPorOp.real, metas.setupOpMin, true, (n) => `${nf(n)} min`)
          }
          ind={p.setupPorOp}
          formatar={(n) => `${nf(n)} min`}
          inverterPalavra
          rodape={`${nf(p.setupMinHoje)} min apontados em ${p.ops} OPs`}
        />
        <IndicadorDia titulo="Tempo produzindo" ind={p.ocupacao} formatar={(n) => pct(n)} />

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
          <div className="text-sm text-slate-500 dark:text-slate-400">Peças hoje</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {nf(p.pecas)} pç
          </div>
          <div className="text-xs text-slate-400">
            {p.pecasTipicoDoMes !== null
              ? `dia típico de ${p.rotuloReferencia}: ${nf(p.pecasTipicoDoMes)} pç`
              : "sem histórico para comparar"}
            {p.ops > 0 ? ` · ${p.ops} OPs` : ""}
          </div>
        </div>
      </div>
      <p className="text-xs text-slate-400">
        A META manda no veredito, com {Math.round(TOLERANCIA_DA_META * 100)}% de tolerância: a de
        velocidade é o cadastro do item que rodou (regra dele para as máquinas com MES), a de
        setup vem da aba Metas de tempo. A régua MEDIDA de{" "}
        {p.rotuloReferencia ?? "o mês anterior"} continua ao lado como contexto, e é ela que
        manda nos cartões sem meta cadastrada.
      </p>

      {dados.log && dados.log.length > 0 && (
        <div className="space-y-2">
          {dados.log.map((d, i) => (
            <LogDoDia
              key={d.dia}
              titulo={i === 0 ? "Log de hoje" : "Log do dia anterior"}
              dia={d}
              doErp={doErp}
            />
          ))}


          <EstadoDoErp corpo={{ cache: doErp.cache }} className="text-xs" />
          <p className="text-xs text-slate-400">
            Como o MES apontou, OP por OP. Peças são os limpos (mesmas regras da Visão geral);
            OP que atravessa a meia-noite fica no dia em que começou a produzir; o fim de OP
            ainda rodando é provisório. O dia anterior é o último dia COM apontamento: numa
            segunda ele é o sábado, não o domingo vazio.
          </p>
        </div>
      )}
    </div>
  );
}

function DiaDoSensor({ p, minutosDaColeta }: { p: DiaDaTv; minutosDaColeta: number | null }) {
  const semSinal = p.agora?.situacao === "outro";
  return (
    <div className="space-y-2">
      <p className="rounded-md border border-teal-300 bg-teal-50 px-3 py-2 text-xs text-teal-900 dark:border-teal-800 dark:bg-teal-500/10 dark:text-teal-200">
        <span className="font-semibold">Sensor da plataforma</span>: o estado da máquina lido pelo painel dela a cada
        2 minutos, com as mesmas contas do MES. Máquina parada conta como setup até o operador informar o motivo no
        terminal; sem sinal do sensor não conta como parada.
      </p>
      {(minutosDaColeta === null || minutosDaColeta > 10) && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {minutosDaColeta === null
            ? "O sensor desta máquina ainda não respondeu nenhuma vez."
            : `Último contato do sensor há ${minutosDaColeta} minutos: o aparelho ou o computador da coleta pode estar desligado.`}
        </p>
      )}
      {p.agora && (
        <p
          className={`rounded-md px-3 py-2 text-sm ${
            semSinal
              ? "bg-rose-50 font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-300"
              : p.agora.situacao === "parada"
                ? "bg-amber-50 font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                : "bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          {semSinal ? "SEM SINAL DO SENSOR" : p.agora.situacao === "parada" ? "PARADA" : "Produzindo"}
          {!semSinal && p.agora.motivo ? ` · ${p.agora.motivo}` : ""}
          {" · desde "}

          {horaDoMes(p.agora.desde)}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <IndicadorDia
          titulo="Tempo produzindo"
          ind={p.ocupacao}
          formatar={(n) => pct(n)}
          rodape={
            p.minutosLigadoHoje > 0
              ? `produziu ${nf(p.minutosProduzindoHoje)} dos ${nf(p.minutosLigadoHoje)} min ligada`
              : "a máquina não ligou hoje"
          }
        />
        <Cartao titulo="Setup e paradas hoje" valor={`${nf(p.paradaMinHoje)} min`} sufixo="ligada, sem dublar" />
        <Cartao titulo="Dos quais SETUP" valor={`${nf(p.setupMinHoje)} min`} sufixo="o padrão e a limpeza, como no MES" />
        <Cartao titulo="Produzindo hoje" valor={`${nf(p.minutosProduzindoHoje)} min`} sufixo="máquina em operação" />
      </div>
    </div>
  );
}

export default function GestaoAVista() {
  const { maquinas, carregado, fonte, importadoEm } = useProgramacaoAtiva();
  const { configDe, carregado: paramsCarregados, erroLeitura } = useParametros();
  const { metaDe, carregado: metasCarregadas } = useMetasGestao();

  const medidos = useMedidos();

  const apontado = useApontamentoDw();

  const sensores = useSensoresDasMaquinas();
  const [escolhida, setEscolhida] = useState<string>("");

  const linhas = useMemo(() => {
    if (!carregado || !paramsCarregados || !metasCarregadas || maquinas.length === 0) return [];
    const agora = new Date();
    const base = new Date(agora);
    base.setHours(0, 0, 0, 0);
    const { roteiros } = montarCenario({ maquinas, configDe, base });

    const desafioDe = (m: (typeof maquinas)[number]) => {
      const cfg = configDe(m.centro, m.descricao);
      if (cfg === null) return [];
      const meta = metaDe(m.descricao);
      const cfgMeta = cfgComMetas(cfg, meta);
      const reais = medidos.familias?.[m.centro] ?? [];
      const padroes = medidos.padroes?.[m.centro] ?? [];
      const ests = planoDaMaquina(m, cfgMeta, {
        base,
        velDoItem:
          meta.modoVelocidade === "maquina"
            ? undefined
            : (item) => velocidadeDoItem(item, meta.modoVelocidade, cfgMeta.vel, reais, padroes).vel,
      });
      return operacoesDoPlano(m, ests);
    };

    return ordenarMaquinas(maquinas, ORDEM_GESTAO_A_VISTA).flatMap((m) => {
      const cfg = configDe(m.centro, m.descricao);

      if (cfg === null) return [];
      const jornada = {
        inicioMin: horaParaMinutos(cfg.horaInicio),
        duracaoMin: Math.round(cfg.jornadaHoras * 60),
      };
      const meta = metaDaMaquina(roteiros, m.descricao, agora, jornada);
      const metasDaMaquina = metaDe(m.descricao);
      const desafio = temMeta(metasDaMaquina)
        ? metaDaMaquina(desafioDe(m), m.descricao, agora, jornada)
        : null;

      return [{ centro: m.centro, descricao: m.descricao, meta, desafio, metas: metasDaMaquina }];
    });
  }, [
    maquinas,
    configDe,
    metaDe,
    medidos.familias,
    medidos.padroes,
    carregado,
    paramsCarregados,
    metasCarregadas,
  ]);

  if (!carregado || !paramsCarregados || !metasCarregadas) {
    return <p className="py-12 text-center text-sm text-slate-400">Calculando o dia…</p>;
  }
  if (linhas.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-slate-400">
        Nenhuma programação importada. Sem ela não há meta do dia para mostrar.
      </p>
    );
  }

  const semParametro = maquinas
    .filter((m) => !linhas.some((l) => l.centro === m.centro))
    .map((m) => m.centro);

  const atual = linhas.find((l) => l.descricao === escolhida) ?? linhas[0];

  return (
    <div className="space-y-4">

      <div className="flex flex-wrap gap-1.5">
        {linhas.map((l) => (
          <Botao
            key={l.descricao}
            ativo={atual.descricao === l.descricao}
            onClick={() => setEscolhida(l.descricao)}
          >
            {l.descricao}
          </Botao>
        ))}
      </div>

      <AvisoSemParametro centros={semParametro} maquinas={maquinas} erroLeitura={erroLeitura} />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {atual.descricao}
          </h2>
          <Link
            href={`/tv/${encodeURIComponent(atual.descricao)}`}
            target="_blank"
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Abrir o painel desta máquina
          </Link>
          <p className="w-full text-xs text-slate-500 dark:text-slate-400">
            O painel é a tela que fica no monitor ao lado da máquina: lê a máquina a cada 2 minutos e mostra para a equipe
            a meta do dia, o que já foi produzido e se o ritmo está acima ou abaixo do necessário.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

          <div className="rounded-lg border border-teal-300 bg-white px-4 py-3 dark:border-teal-800 dark:bg-slate-950">
            <div className="text-sm font-medium text-teal-700 dark:text-teal-400">
              Desafio de hoje
            </div>
            {atual.desafio ? (
              <div className="mt-1 text-2xl font-bold text-teal-700 dark:text-teal-400">
                {nf(atual.desafio.metaDoDia)} pç
              </div>
            ) : (
              <div className="mt-1 text-sm text-slate-400">
                sem metas de tempo:{" "}
                <Link href="/eficiencia/metas" className="underline decoration-dotted">
                  cadastre aqui
                </Link>
              </div>
            )}
            <div className="mt-1 border-t border-slate-100 pt-1 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
              plano do PCP:{" "}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {nf(atual.meta.metaDoDia)} pç
              </span>
              {atual.desafio && atual.desafio.metaDoDia > atual.meta.metaDoDia && (
                <span> · o desafio pede {nf(atual.desafio.metaDoDia - atual.meta.metaDoDia)} pç a mais</span>
              )}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-sm text-slate-500 dark:text-slate-400">OPs do dia</div>
            <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {nf(atual.meta.opsDoDia)}
            </div>
            <div className="text-xs text-slate-400">{nf(atual.meta.opsAteAgora)} já deveriam ter fechado</div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-sm text-slate-500 dark:text-slate-400">Deveria estar em</div>
            <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {nf(atual.meta.esperadoAgora)} pç
            </div>
            <div className="text-xs text-slate-400">pelo relógio do turno</div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-sm text-slate-500 dark:text-slate-400">Turno</div>
            <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {atual.meta.inicioTurno.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              –
              {atual.meta.fimTurno.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </div>
            <div className="text-xs text-slate-400">jornada cadastrada da máquina</div>
          </div>
        </div>

        {temMes(atual.centro) ? (
          <DiaMedido key={atual.descricao} maquina={atual.descricao} metas={atual.metas} />
        ) : sensores.temSensor(atual) ? (

          <div key={atual.descricao} className="space-y-3">
            <DiaMedido maquina={atual.descricao} metas={atual.metas} />
            <DiaApontado
              centroDw={centroDoDw(atual.centro)}
              linhas={apontado.linhas}
              carregando={apontado.carregando}
              erro={apontado.erro}
              lidoEm={apontado.lidoEm}
              comSensor
            />
          </div>
        ) : (
          <DiaApontado
            key={atual.descricao}
            centroDw={centroDoDw(atual.centro)}
            linhas={apontado.linhas}
            carregando={apontado.carregando}
            erro={apontado.erro}
            lidoEm={apontado.lidoEm}
          />
        )}
      </section>

      <p className="text-xs text-slate-400">
        Programação: {fonte === "erp" ? `importada do ERP${importadoEm ? ` em ${importadoEm}` : ""}` : fonte}.
        Esta aba é o AGORA; as análises históricas moram nas outras abas.
      </p>
    </div>
  );
}

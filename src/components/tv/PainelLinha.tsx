"use client";

import { identidadeDaOp } from "@/lib/pcp/identidade";
import { useEffect, useMemo, useRef, useState } from "react";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { useParametros, horaParaMinutos } from "@/lib/pcp/useParametros";
import { metaDaMaquina, compararComMeta, operacoesDoPlano } from "@/lib/pcp/metaDoDia";
import { planoDaMaquina } from "@/lib/pcp/plano";
import { velocidadeDoItem } from "@/lib/eficiencia/metaTeorica";
import { useMedidos } from "@/lib/mes/useMedidos";
import { idadeDoDado } from "@/lib/pcp/idade";
import ComoODiaEstaIndo from "./ComoODiaEstaIndo";
import { useMetasGestao, temMeta, cfgComMetas } from "@/lib/eficiencia/metasGestao";
import { horaDoMes, minutosDesdeOEvento } from "@/lib/mes/horaDoMes";
import { useDiaDoMes } from "@/lib/mes/useDiaDoMes";
import { useApontamentosDeHoje } from "@/lib/apontamento/useApontamentosDeHoje";
import { useStatusDaLinha } from "@/lib/mes/useStatusDaLinha";
import type { Situacao } from "@/lib/pcp/metaDoDia";
import { montarCenario } from "@/lib/pcp/cenario";

import { useTodosOsCortes } from "@/lib/pcp/useCortesDoDia";
import { useMarcasDeProduzido } from "@/lib/producao/useMarcasDeProduzido";
import {
  diaDoInicio,
  horaDoInicio,
  origemDaFila,
  proximasDaMaquina,
  quandoComeca,
  type ProximaOp,
} from "@/lib/pcp/proximasDaMaquina";
import type { SituacaoPrazo } from "@/lib/pcp/prazo";
import { useNomesDeUsuarios } from "@/lib/perfil/useNomesDeUsuarios";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";

const TOM: Record<Situacao, { barra: string; numero: string; etiqueta: string; seta: string }> = {
  adiantado: {
    barra: "bg-teal-400",
    numero: "text-teal-300",
    etiqueta: "bg-teal-400/15 text-teal-300",
    seta: "▲",
  },
  no_ritmo: {
    barra: "bg-teal-600",
    numero: "text-teal-400",
    etiqueta: "bg-teal-600/15 text-teal-400",
    seta: "=",
  },
  atrasado: {
    barra: "bg-rose-500",
    numero: "text-rose-400",
    etiqueta: "bg-rose-500/15 text-rose-300",
    seta: "▼",
  },
  sem_referencia: {
    barra: "bg-slate-600",
    numero: "text-slate-300",
    etiqueta: "bg-slate-700/60 text-slate-300",
    seta: "",
  },
};

const FUSO_DA_FABRICA = "America/Sao_Paulo";

const hhmm = (d: Date | null) =>
  d ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—";

const hhmmDoMes = (d: Date | null) => (d ? horaDoMes(d.toISOString()) : "—");

const pecas = (n: number) => n.toLocaleString("pt-BR");

const soDigitos = (s: string) => s.replace(/\D/g, "");

function minutosFalaveis(min: number): string {
  if (min < 1) return "agora";
  if (min < 90) return `há ${min} min`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return `há ${h}h${String(resto).padStart(2, "0")}`;
}

function Cartao({
  children,
  className = "",
  caber = false,
}: {
  children: React.ReactNode;
  className?: string;

  caber?: boolean;
}) {
  return (
    <section
      className={`rounded-2xl border border-slate-800 bg-slate-900/70 ${className}`}
      data-caber={caber || undefined}
    >
      {children}
    </section>
  );
}

function Rotulo({ children }: { children: React.ReactNode }) {
  return <p className="text-xl font-bold tracking-widest text-white uppercase">{children}</p>;
}

const PRAZO_NA_TV: Record<SituacaoPrazo, { classe: string; palavra: string }> = {
  "sem-data": { classe: "text-slate-500", palavra: "" },
  "no-prazo": { classe: "text-emerald-300", palavra: "" },
  atencao: { classe: "text-sky-300", palavra: "atenção" },
  "possivel-atraso": { classe: "text-amber-300", palavra: "possível atraso" },
  "vai-atrasar": { classe: "text-red-400", palavra: "vai atrasar" },
};

const MAX_PROXIMAS = 7;

function useProximasQueCabem(dados: unknown) {
  const caixa = useRef<HTMLDivElement>(null);
  const [cabem, setCabem] = useState(4);
  useEffect(() => {
    const el = caixa.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let maiorLinha = 0;
    const medir = () => {
      for (const l of el.querySelectorAll<HTMLElement>("[data-linha-proxima]")) {
        maiorLinha = Math.max(maiorLinha, l.offsetHeight);
      }
      if (!maiorLinha) return;
      const n = Math.max(1, Math.min(MAX_PROXIMAS, Math.floor(el.clientHeight / maiorLinha)));
      setCabem((c) => (c === n ? c : n));
    };
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    for (const filho of el.children) ro.observe(filho);
    return () => ro.disconnect();
  }, [dados]);
  return { caixa, cabem };
}

function LinhaProxima({ p, agora, aSeguir }: { p: ProximaOp; agora: Date; aSeguir: boolean }) {
  const prazo = PRAZO_NA_TV[p.prazo];
  return (
    <div
      data-linha-proxima
      className={`flex items-center gap-4 border-b border-slate-800/70 py-2 last:border-0 ${
        aSeguir ? "rounded-lg bg-slate-800/40" : ""
      }`}
    >

      <span className="w-14 shrink-0 text-center font-mono text-3xl font-black tabular-nums text-slate-500">
        {p.posicao}
      </span>
      <div className="w-32 shrink-0">
        <p className="text-lg leading-tight font-semibold text-slate-400">
          {p.inicioEm ? diaDoInicio(p.inicioEm, agora) : "sem"}
        </p>
        <p className="font-mono text-3xl leading-tight font-bold tabular-nums text-slate-100">
          {p.inicioEm ? horaDoInicio(p.inicioEm) : "horário"}
        </p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-3xl leading-tight font-bold text-slate-100">{p.item}</p>
        <p className="flex min-w-0 items-baseline gap-3 text-xl text-slate-400">
          {p.trocaFerramenta && (

            <span className="shrink-0 rounded-md bg-blue-500/15 px-2 font-bold text-blue-300">
              troca de ferramenta → {p.ferramenta}
            </span>
          )}
          <span className="truncate font-mono">
            OP {p.op}
            {p.base ? ` · base ${p.base}` : ""}
          </span>
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-mono text-3xl leading-tight font-bold tabular-nums text-slate-200">
          {p.pecas !== null ? `${pecas(p.pecas)} pç` : "—"}
        </p>
        <p className={`text-xl font-semibold ${prazo.classe}`}>
          {p.entrega ? `entrega ${p.entrega}` : "sem data"}
          {prazo.palavra ? ` · ${prazo.palavra}` : ""}
        </p>
      </div>
    </div>
  );
}

const RELER_FILA_MS = 5 * 60_000;

export default function PainelLinha({ maquina }: { maquina: string }) {

  const { metaDe } = useMetasGestao();
  const metasDoDia = metaDe(maquina);
  const temMetaCadastrada = temMeta(metasDoDia);

  const leituraDoMes = useDiaDoMes(maquina);
  const apontado = useApontamentosDeHoje(maquina);

  const { status, fonte: fonteDoStatus } = useStatusDaLinha(maquina);
  const agoraNaLinha = status ?? leituraDoMes?.dados.painel?.agora ?? null;

  const doSensor = leituraDoMes?.dados.fonte === "sensor" || fonteDoStatus === "sensor";
  const semSinalDoSensor = doSensor && agoraNaLinha?.situacao === "outro";

  const agoraMedido = doSensor ? null : agoraNaLinha;
  const prog = useProgramacaoAtiva();
  const { maquinas, importadoEmIso, carregado } = prog;
  const { configDe, carregado: paramsCarregados } = useParametros();

  const medidos = useMedidos();

  const [relogio, setRelogio] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setRelogio(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const horaSimulada = useMemo(() => {
    if (typeof window === "undefined") return null;
    const bruto = new URLSearchParams(window.location.search).get("hora");
    const m = /^(\d{1,2}):(\d{2})$/.exec(bruto ?? "");
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    return h < 24 && min < 60 ? { h, min } : null;
  }, []);

  const agora = useMemo(() => {
    if (!horaSimulada) return relogio;
    const d = new Date(relogio);
    d.setHours(horaSimulada.h, horaSimulada.min, 0, 0);
    return d;
  }, [relogio, horaSimulada]);

  const base = useMemo(() => {
    const d = new Date(agora);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [agora]);

  const fusoDoAparelho = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return null;
    }
  }, []);
  const fusoErrado = fusoDoAparelho !== null && fusoDoAparelho !== FUSO_DA_FABRICA;

  const meta = useMemo(() => {
    if (!carregado || !paramsCarregados || maquinas.length === 0) return null;
    const { roteiros } = montarCenario({ maquinas, configDe, base });

    const centro = maquinas.find((m) => m.descricao === maquina)?.centro ?? maquina;
    const cfg = configDe(centro, maquina);

    if (cfg === null) return null;
    const jornada = {
      inicioMin: horaParaMinutos(cfg.horaInicio),
      duracaoMin: Math.round(cfg.jornadaHoras * 60),
    };
    return {
      ...metaDaMaquina(roteiros, maquina, agora, jornada),
      cfg,
    };
  }, [maquinas, configDe, base, maquina, agora, carregado, paramsCarregados]);

  const desafio = useMemo(() => {
    if (!carregado || !paramsCarregados || maquinas.length === 0) return null;
    if (!temMetaCadastrada) return null;
    const m = maquinas.find((x) => x.descricao === maquina);
    if (!m) return null;
    const cfg = configDe(m.centro, maquina);
    if (cfg === null) return null;

    const meta = metaDe(maquina);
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
    return metaDaMaquina(operacoesDoPlano(m, ests), maquina, agora, {
      inicioMin: horaParaMinutos(cfg.horaInicio),
      duracaoMin: Math.round(cfg.jornadaHoras * 60),
    });
  }, [
    maquinas,
    configDe,
    metaDe,
    medidos.familias,
    medidos.padroes,
    temMetaCadastrada,
    base,
    maquina,
    agora,
    carregado,
    paramsCarregados,
  ]);

  const daMaquina = useMemo(() => maquinas.find((m) => m.descricao === maquina) ?? null, [maquinas, maquina]);
  const { porCentro: cortesPorCentro, recarregar: recarregarCortes } = useTodosOsCortes();
  const marcas = useMarcasDeProduzido(daMaquina?.centro ?? null);

  const veMarcas = useAcessoDaTela("producao.programacao", []);
  const baseMs = base.getTime();

  const estimativasDaFila = useMemo(() => {
    if (!daMaquina || !paramsCarregados) return [];
    return planoDaMaquina(daMaquina, configDe(daMaquina.centro, daMaquina.descricao), {
      base: new Date(baseMs),
      cortes: cortesPorCentro.get(daMaquina.centro),
    });
  }, [daMaquina, configDe, paramsCarregados, cortesPorCentro, baseMs]);

  const cenarioDoPrazo = useMemo(() => {
    if (!carregado || !paramsCarregados || maquinas.length === 0) return null;
    return montarCenario({ maquinas, configDe, base: new Date(baseMs), cortes: cortesPorCentro });
  }, [carregado, paramsCarregados, maquinas, configDe, baseMs, cortesPorCentro]);

  const opNaMaquina =
    agoraMedido !== null
      ? agoraMedido.ordem
      : meta
        ? ((meta.turno === "dentro" ? meta.opAtual : meta.turno === "antes" ? meta.proximaOp : meta.ultimaOp)?.op ??
          null)
        : null;

  const proximas = useMemo(() => {
    if (!daMaquina) return [];
    const lista = proximasDaMaquina({
      itens: daMaquina.itens,
      estimativas: estimativasDaFila,
      produzido: marcas.produzido,
      opAtual: opNaMaquina,
      folgaDe: (op) => cenarioDoPrazo?.porOp.get(op)?.folgaDias ?? null,
    });
    // A fila atrasou em relação ao plano: as próximas OPs andam junto com o atraso da OP que está rodando,
    // para nenhuma aparecer começando no passado.
    const alvo = opNaMaquina ? identidadeDaOp(opNaMaquina) : null;
    const kAtual = alvo === null ? -1 : daMaquina.itens.findIndex((it) => identidadeDaOp(it.op) === alvo);
    const inicioPlanoAtual = kAtual >= 0 ? estimativasDaFila[kAtual]?.inicioEm?.getTime() : undefined;
    const primeira = lista[0]?.inicioEm?.getTime();
    const atraso =
      inicioPlanoAtual !== undefined
        ? agora.getTime() - inicioPlanoAtual
        : primeira !== undefined
          ? agora.getTime() - primeira
          : 0;
    if (atraso <= 0) return lista;
    return lista.map((p) => (p.inicioEm ? { ...p, inicioEm: new Date(p.inicioEm.getTime() + atraso) } : p));
  }, [daMaquina, estimativasDaFila, marcas.produzido, opNaMaquina, cenarioDoPrazo, agora]);

  const publicadoPor = daMaquina ? (prog.publicacao.porCentro[daMaquina.centro]?.por ?? null) : null;
  const nomes = useNomesDeUsuarios([publicadoPor]);
  const origem = daMaquina
    ? origemDaFila(prog.publicacao, daMaquina.centro, importadoEmIso, publicadoPor ? nomes[publicadoPor] : null)
    : null;
  const { caixa: caixaDasProximas, cabem: proximasQueCabem } = useProximasQueCabem(proximas);

  const releitura = useRef<() => void>(() => {});
  useEffect(() => {
    releitura.current = () => {
      void prog.recarregar();
      void recarregarCortes();
      void marcas.recarregar();
    };
  });
  useEffect(() => {
    const t = setInterval(() => releitura.current(), RELER_FILA_MS);
    return () => clearInterval(t);
  }, []);

  const semParametro =
    carregado && paramsCarregados && meta === null && maquinas.length > 0;
  if (semParametro) {
    return (
      <div className="flex h-full flex-1 flex-col items-center justify-center gap-4 bg-slate-950 px-8 text-center">
        <p className="text-5xl font-semibold text-amber-300">{maquina}</p>
        <p className="max-w-3xl text-3xl leading-snug text-slate-300">
          Esta máquina ainda não tem <strong>parâmetros cadastrados</strong>, então a
          plataforma não calcula a meta do dia dela.
        </p>
        <p className="text-2xl text-slate-500">
          Cadastrar velocidade, setup e jornada no PCP resolve. Até lá, o painel prefere não
          mostrar número a mostrar número chutado.
        </p>
      </div>
    );
  }
  if (!carregado || !paramsCarregados || !meta) {
    return (
      <div className="flex h-full flex-1 items-center justify-center bg-slate-950 text-4xl text-slate-500">
        Carregando…
      </div>
    );
  }

  const pecasMedidos = doSensor ? null : (leituraDoMes?.dados.painel?.pecas ?? null);
  const realizado: number | null = pecasMedidos ?? (apontado.pecas !== null && apontado.registros > 0 ? apontado.pecas : null);

  const comp = compararComMeta(desafio ? desafio.esperadoAgora : meta.esperadoAgora, realizado);
  const tom = TOM[comp.situacao];

  const idade = idadeDoDado(importadoEmIso, relogio);
  const foraDoTurno = meta.turno !== "dentro";

  const itemNaMaquina = (() => {
    if (agoraMedido === null) return null;
    const ordem = agoraMedido.ordem;
    if (ordem) {
      const digitos = soDigitos(ordem);
      const naFila = meta.fila.find((o) => soDigitos(o.op) === digitos);
      if (naFila) return naFila.item;
    }
    return agoraMedido.item;
  })();

  const minutosDesde =
    agoraNaLinha === null
      ? 0
      : Math.max(0, minutosDesdeOEvento(agoraNaLinha.desde, agora.getTime()) ?? 0);

  const baseDoDia = desafio ? desafio : meta;
  const progresso =
    baseDoDia.metaDoDia > 0
      ? Math.min(
          100,
          Math.round(((realizado ?? baseDoDia.esperadoAgora) / baseDoDia.metaDoDia) * 100)
        )
      : 0;

  const semProgramacao = meta.metaDoDia <= 0;

  const metaEmPecas = desafio ? desafio.metaDoDia : meta.metaDoDia;
  const previstoAgora = desafio ? desafio.esperadoAgora : meta.esperadoAgora;

  const destaque =
    meta.turno === "dentro"
      ? meta.opAtual
      : meta.turno === "antes"
        ? meta.proximaOp
        : meta.ultimaOp;
  const rotuloDestaque =
    meta.turno === "dentro"
      ? "Rodando agora"
      : meta.turno === "antes"
        ? "Abre o dia"
        : "Fechou o turno";

  const seguinte = proximas[0] ?? null;
  const filaDaMaquina = daMaquina?.itens.length ?? 0;
  const proximasNaTela = proximas.slice(0, proximasQueCabem);
  const proximasFora = proximas.slice(proximasQueCabem);

  return (

    <div className="flex h-full flex-1 flex-col gap-4 bg-slate-950 p-6 text-slate-100">

      {horaSimulada && (
        <p className="rounded-lg bg-amber-500 px-4 py-2 text-center text-2xl font-bold text-amber-950">
          SIMULAÇÃO: fingindo que agora é {hhmm(agora)}. Não é a hora real.
        </p>
      )}

      {fusoErrado && (
        <p className="rounded-lg bg-red-600 px-4 py-2 text-center text-2xl font-bold text-white">
          Este aparelho está no fuso {fusoDoAparelho}. Horários e meta desta tela
          estão errados. Ajustar o relógio do aparelho.
        </p>
      )}

      <header className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex min-w-0 items-center gap-4">

          <span className={`h-10 w-2 shrink-0 rounded-full ${tom.barra}`} />
          <h1 className="shrink-0 text-5xl font-bold tracking-tight">{maquina}</h1>

          {agoraNaLinha && (
            <div
              className={`flex min-w-0 items-baseline gap-3 rounded-xl px-4 py-1.5 ${
                agoraNaLinha.situacao === "produzindo"
                  ? "bg-teal-500/15"
                  : agoraNaLinha.situacao === "parada"
                    ? "bg-amber-500/20"
                    : semSinalDoSensor
                      ? "bg-rose-500/20"
                      : "bg-slate-700/40"
              }`}
            >
              <span
                className={`shrink-0 text-4xl font-bold tracking-tight ${
                  agoraNaLinha.situacao === "produzindo"
                    ? "text-teal-300"
                    : agoraNaLinha.situacao === "parada"
                      ? "text-amber-300"
                      : "text-slate-300"
                }`}
              >
                {agoraNaLinha.situacao === "produzindo"
                  ? "PRODUZINDO"
                  : agoraNaLinha.situacao === "parada"
                    ? `PARADA${agoraNaLinha.motivo ? ` · ${agoraNaLinha.motivo}` : ""}`
                    : semSinalDoSensor
                      ? "SEM SINAL DO SENSOR"
                      : "SEM PRODUZIR"}
              </span>
              <span className="shrink-0 font-mono text-2xl text-slate-400 tabular-nums">
                {hhmmDoMes(new Date(agoraNaLinha.desde))} · {minutosFalaveis(minutosDesde)}
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-6">
          {idade && idade.nivel !== "recente" && (
            <span
              className={`rounded-lg px-3 py-1 text-xl font-semibold ${
                idade.nivel === "velho"
                  ? "bg-rose-500/15 text-rose-300"
                  : "bg-slate-700/60 text-slate-300"
              }`}
            >
              {idade.rotulo}
            </span>
          )}

        </div>
      </header>

      {semProgramacao ? (

        <Cartao className="flex items-center overflow-hidden">
          <div className="w-3 shrink-0 self-stretch bg-slate-700" />
          <div className="flex flex-1 flex-wrap items-baseline justify-between gap-x-8 gap-y-1 px-8 py-4">
            <p className="text-4xl font-bold text-slate-300">Sem OP programada hoje</p>
            <p className="text-2xl text-slate-500">
              turno{" "}
              <span className="font-mono font-semibold text-slate-300">
                {hhmm(meta.inicioTurno)}–{hhmm(meta.fimTurno)}
              </span>
            </p>
          </div>
        </Cartao>
      ) : foraDoTurno ? (
        <Cartao className="flex items-center overflow-hidden">
          <div className="w-3 shrink-0 self-stretch bg-slate-600" />
          <div className="flex flex-1 flex-wrap items-baseline justify-between gap-x-8 gap-y-1 px-8 py-4">
            <p className="text-3xl text-slate-400">
              {meta.turno === "antes" ? "Turno começa às" : "Turno encerrado às"}{" "}
              <span className="font-mono text-4xl font-bold tabular-nums text-slate-200">
                {hhmm(meta.turno === "antes" ? meta.inicioTurno : meta.fimTurno)}
              </span>
            </p>
            <p className="text-3xl text-slate-400">
              {meta.turno === "antes" ? "meta de hoje" : "a meta do turno era"}{" "}
              <span className="font-mono text-4xl font-bold tabular-nums text-teal-400">
                {pecas(metaEmPecas)} pç
              </span>{" "}
              em {meta.opsDoDia} OP{meta.opsDoDia === 1 ? "" : "s"}
              {desafio && desafio.metaDoDia > meta.metaDoDia && (
                <span className="text-slate-500"> · plano do PCP {pecas(meta.metaDoDia)} pç</span>
              )}
            </p>
          </div>
        </Cartao>
      ) : (
        <Cartao className="flex overflow-hidden">
          <div className={`w-3 shrink-0 self-stretch ${tom.barra}`} />
          <div className="flex-1 px-8 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">

              <p className="text-3xl text-slate-400">
                Meta de hoje{" "}
                <span className="font-mono text-4xl font-bold tabular-nums text-teal-400">
                  {pecas(metaEmPecas)} pç
                </span>{" "}
                em {meta.opsDoDia} OP{meta.opsDoDia === 1 ? "" : "s"}
              </p>
              <p className="text-3xl text-slate-400">
                pelo relógio, deveria estar em{" "}
                <span className={`font-mono text-4xl font-bold tabular-nums ${tom.numero}`}>
                  {pecas(previstoAgora)} pç
                </span>
              </p>

              <p className="text-3xl text-slate-400">
                <span className="font-mono text-4xl font-bold tabular-nums text-slate-200">
                  {meta.opsAteAgora}
                </span>{" "}
                de {meta.opsDoDia} OP{meta.opsDoDia === 1 ? "" : "s"} fechadas
              </p>
            </div>

            <div className="mt-3">
              <div className="h-3 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full ${tom.barra} transition-all`}
                  style={{ width: `${progresso}%` }}
                />
              </div>
              <p className="mt-1.5 text-lg text-slate-500">
                {progresso}% do dia (pelo previsto da programação)
              </p>
            </div>
          </div>
        </Cartao>
      )}

      <ComoODiaEstaIndo
        leitura={leituraDoMes}
        metas={{
          setupOp: metasDoDia.setupOpMin,
          paradaTotalOp: metasDoDia.paradaTotalOpMin,
          velocidadeCadastrada: metasDoDia.velocidadeMMin,
          opsDoDia: semProgramacao ? null : meta.opsDoDia,

          pecasDoDia: semProgramacao ? null : metaEmPecas,
          pecasPrevistosAgora: semProgramacao ? null : previstoAgora,
        }}
      />

      <div className="grid min-h-0 flex-1 grid-cols-[1.1fr_1.9fr] gap-4">

        <Cartao className="overflow-hidden p-6" caber>
          <Rotulo>
            {agoraMedido === null
              ? doSensor && agoraNaLinha !== null && meta.turno === "dentro"
                ? semSinalDoSensor
                  ? "Sem sinal do sensor"
                  : agoraNaLinha.situacao === "parada"
                    ? "Parada agora"
                    : "Rodando agora"
                : rotuloDestaque
              : agoraMedido.situacao === "parada"
                ? "Parada agora"
                : "Rodando agora"}
          </Rotulo>
          {agoraMedido !== null ? (
            <>

              <p className="mt-2 truncate text-4xl font-bold">
                {itemNaMaquina ??
                  (agoraMedido.ordem ? `OP ${agoraMedido.ordem}` : "sem OP no apontamento")}
              </p>
              <p className="mt-1 font-mono text-2xl text-slate-400">
                {itemNaMaquina && agoraMedido.ordem ? `OP ${agoraMedido.ordem} · ` : ""}
                desde {hhmmDoMes(new Date(agoraMedido.desde))} ({minutosFalaveis(minutosDesde)})
              </p>
              {agoraMedido.situacao === "parada" && (

                <p className="mt-3 inline-block rounded-lg bg-amber-500/15 px-3 py-1 text-3xl font-bold text-amber-300">
                  {agoraMedido.motivo ?? "parada sem motivo apontado"}
                </p>
              )}
            </>
          ) : destaque ? (
            <>

              <p className="mt-2 truncate text-4xl font-bold">{destaque.item}</p>
              <p className="mt-1 font-mono text-2xl text-slate-400">
                OP {destaque.op} · {pecas(destaque.qtd)} pç
              </p>
              <p className="mt-1 text-xl text-slate-600">
                {doSensor
                  ? "OP pela programação; o estado vem do sensor da plataforma"
                  : "pela programação, sem apontamento"}
              </p>
              {doSensor && agoraNaLinha?.situacao === "parada" && (
                <p className="mt-3 inline-block rounded-lg bg-amber-500/15 px-3 py-1 text-3xl font-bold text-amber-300">
                  {agoraNaLinha.motivo ?? "SETUP OPERACIONAL"}
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-3xl font-semibold text-slate-500">
              nenhuma OP programada para esta máquina
            </p>
          )}

          <div className="mt-5 border-t border-slate-800 pt-4">
            {seguinte ? (
              <>
                <p className="text-2xl text-slate-400">
                  Depois,{" "}
                  {seguinte.inicioEm && diaDoInicio(seguinte.inicioEm, agora) === "hoje" ? "às " : ""}
                  <span className="font-mono font-semibold text-slate-100">
                    {quandoComeca(seguinte.inicioEm, agora)}
                  </span>
                </p>
                <p className="mt-1 truncate text-3xl font-semibold text-slate-200">
                  {seguinte.item}
                </p>
                {seguinte.trocaFerramenta && (

                  <p className="mt-2 inline-block rounded-lg bg-blue-500/15 px-3 py-1 text-2xl font-bold text-blue-300">
                    troca de ferramenta → {seguinte.ferramenta}
                  </p>
                )}
              </>
            ) : (
              <p className="text-3xl font-semibold text-slate-500">

                {filaDaMaquina === 0
                  ? "nada programado para esta máquina"
                  : "última OP da fila: não há troca prevista"}
              </p>
            )}
          </div>
        </Cartao>

        <Cartao className="flex min-h-0 flex-col overflow-hidden p-6">
          <div className="flex items-baseline justify-between gap-6">
            <Rotulo>Próximas OPs</Rotulo>

            {origem && (
              <span
                className={`min-w-0 truncate text-xl font-semibold ${
                  origem.daPlataforma ? "text-teal-300" : "text-amber-300"
                }`}
              >
                {origem.texto}
              </span>
            )}
          </div>

          <div ref={caixaDasProximas} className="mt-3 min-h-0 flex-1 overflow-hidden">
            {proximasNaTela.length === 0 ? (
              <p className="text-3xl font-semibold text-slate-500">
                {filaDaMaquina === 0
                  ? "nenhuma OP na fila desta máquina"
                  : "não há mais OP na fila depois desta"}
              </p>
            ) : (
              proximasNaTela.map((p, i) => (
                <LinhaProxima key={`${p.op}-${p.seq}-${p.posicao}`} p={p} agora={agora} aSeguir={i === 0} />
              ))
            )}
          </div>
          {(proximasFora.length > 0 || (veMarcas.carregado && !veMarcas.podeVer)) && (
            <p className="shrink-0 truncate pt-2 text-xl text-slate-500">
              {proximasFora.length > 0 &&
                `e mais ${proximasFora.length} OP${proximasFora.length === 1 ? "" : "s"} na fila · ${pecas(
                  proximasFora.reduce((t, p) => t + (p.pecas ?? 0), 0)
                )} pç`}
              {proximasFora.length > 0 && veMarcas.carregado && !veMarcas.podeVer ? " · " : ""}

              {veMarcas.carregado && !veMarcas.podeVer && "esta conta não lê as marcas de Produzi"}
            </p>
          )}
        </Cartao>
      </div>

      <p className="shrink-0 border-t border-slate-800 pt-2 text-center text-lg text-slate-500">
        turno {hhmm(meta.inicioTurno)}–{hhmm(meta.fimTurno)} · plano do PCP ·
        {doSensor ? " medido pelo sensor da plataforma" : " medido pelo MES"}
        {temMetaCadastrada ? " · metas da Gestão à vista" : " · sem tempo-meta cadastrado"}
      </p>
    </div>
  );
}

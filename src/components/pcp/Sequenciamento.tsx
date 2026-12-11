"use client";

import { baseDoPlano } from "@/lib/pcp/plano";
import { useMemo, useState } from "react";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { AvisoFonte } from "./AvisoFonte";
import { ajudaDe } from "./Glossario";
import { useParametros } from "@/lib/pcp/useParametros";
import {
  RoteiroOp,
  formatarData,
} from "@/lib/pcp/roteiro";
import { formatarDuracao } from "@/lib/pcp/estimativa";
import { vizinhasNoRoteiro, folgaEmTexto } from "@/lib/pcp/vizinhas";

import { type Filtro } from "@/lib/pcp/filtros";
import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";
import { montarCenario } from "@/lib/pcp/cenario";
import { situacaoDoPrazo } from "@/lib/pcp/prazo";
import { useTodosOsCortes } from "@/lib/pcp/useCortesDoDia";
import { planoDaFabrica } from "@/lib/pcp/plano";
import { prazoPeloPlano, type EtapaDoPrazo } from "@/lib/pcp/prazoDoPlano";
export { FILTROS_VALIDOS, type Filtro } from "@/lib/pcp/filtros";

const FILTROS: { id: Filtro; rotulo: string }[] = [
  { id: "problemas", rotulo: "Com problema" },
  { id: "conflito", rotulo: "Datas impossíveis entre máquinas" },
  { id: "atrasada", rotulo: "Data de entrega impossível" },
  { id: "reordenar", rotulo: "Fila fora de ordem" },
  { id: "todas", rotulo: "Todas" },
];

function Kpi({
  valor,
  rotulo,
  cor,
  ativo,
  onClick,
  ajuda,
}: {
  valor: number;
  rotulo: string;
  cor?: string;
  ativo?: boolean;
  onClick?: () => void;
  ajuda?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      title={ajuda}
      className={`rounded-lg border p-3 text-center transition ${
        ativo
          ? "border-teal-500 bg-teal-50 dark:bg-teal-500/10"
          : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
      } ${onClick ? "cursor-pointer" : "cursor-default"}`}
    >
      <p className={`text-2xl font-semibold ${cor ?? "text-slate-900 dark:text-slate-100"}`}>
        {valor}
      </p>
      <p
        className={`mt-0.5 text-xs text-slate-400 ${
          ajuda ? "underline decoration-dotted underline-offset-2" : ""
        }`}
      >
        {rotulo}
      </p>
    </button>
  );
}

function Vizinha({
  lado,
  viz,
  anteriorFeita = false,
}: {
  lado: "anterior" | "seguinte";
  viz: ReturnType<typeof vizinhasNoRoteiro>["anterior"];

  anteriorFeita?: boolean;
}) {
  if (!viz && lado === "anterior" && anteriorFeita) {
    return (
      <td
        className="py-1.5 pr-2 text-xs text-emerald-700 dark:text-emerald-400"
        title="A etapa anterior desta OP já foi apontada no ERP e saiu da programação: o material está pronto para esta máquina."
      >
        anterior feita
      </td>
    );
  }
  if (!viz) {
    return (
      <td className="py-1.5 pr-2 text-xs text-slate-300 dark:text-slate-600">
        {lado === "anterior" ? "primeira etapa" : "última etapa"}
      </td>
    );
  }
  const sobrepoe = viz.impossivel;
  return (
    <td
      className={`py-1.5 pr-2 text-xs ${
        sobrepoe ? "text-red-700 dark:text-red-400" : "text-slate-500 dark:text-slate-400"
      }`}
      title={
        sobrepoe
          ? lado === "anterior"
            ? `A Seq ${viz.operacao.seq} (${viz.operacao.maquina}) termina DEPOIS de esta começar. Para caber, esta operação precisa começar ${folgaEmTexto(Math.abs(viz.horas ?? 0))} mais tarde, ou a anterior precisa subir na fila da máquina dela.`
            : `A Seq ${viz.operacao.seq} (${viz.operacao.maquina}) começa ANTES de esta terminar. Para caber, ela precisa descer ${folgaEmTexto(Math.abs(viz.horas ?? 0))} na fila da máquina dela.`
          : `Seq ${viz.operacao.seq} · ${viz.operacao.maquina}`
      }
    >
      <span className="block">
        {sobrepoe && "⚠ "}
        Seq {viz.operacao.seq} · {viz.operacao.maquina}
      </span>
      <span className={sobrepoe ? "font-semibold" : ""}>
        {viz.horas === null
          ? "sem data"
          : viz.horas < 0
            ? `sobrepõe ${folgaEmTexto(Math.abs(viz.horas))}`
            : `folga ${folgaEmTexto(viz.horas)}`}
      </span>
    </td>
  );
}

function CorFolga({ dias }: { dias: number | null }) {
  if (dias === null)
    return <span className="text-xs text-slate-400">sem data</span>;
  const cor =
    dias < 0
      ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400"
      : dias <= 1
        ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
        : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400";
  const txt = dias < 0 ? `${Math.abs(dias)}d atrasada` : `${dias}d de folga`;
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cor}`}>
      {txt}
    </span>
  );
}

function QuemSegura({ segura, folga }: { segura: EtapaDoPrazo | null | undefined; folga: number | null }) {
  if (!segura || folga === null || folga >= 0) return null;
  return (
    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
      <span className="font-medium text-rose-700 dark:text-rose-400">Quem segura:</span> {segura.maquina}, {segura.posicao}ª da fila
      {segura.esperaDias > 0 && ` (espera ${segura.esperaDias.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} d a etapa anterior)`}
      . Para adiantar a entrega, é essa fila que precisa mudar.
    </p>
  );
}

function QuandoDeVerdade({ fila, real, campo }: { fila: Date | null; real: Date | null | undefined; campo: "inicio" | "fim" }) {
  if (!real || !fila || Math.abs(real.getTime() - fila.getTime()) < 60_000) return <>{formatarData(fila)}</>;
  return (
    <>
      <span className="font-medium text-amber-700 dark:text-amber-400" title={campo === "inicio" ? "Quando acontece: a etapa espera a anterior terminar." : "Quando termina, esperando a anterior."}>
        {formatarData(real)}
      </span>
      <span className="block text-[11px] text-slate-400 line-through" title="O lugar na fila da máquina (antes de a anterior terminar).">
        {formatarData(fila)}
      </span>
    </>
  );
}

function CartaoOp({ r, segura, etapas }: { r: RoteiroOp; segura?: EtapaDoPrazo | null; etapas?: EtapaDoPrazo[] | null }) {
  const [aberto, setAberto] = useState(false);
  return (
    <li className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <button
        onClick={() => setAberto((v) => !v)}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-100">
            <span className="font-mono">{r.op}</span>
            <span className="truncate">{r.item}</span>
            {r.conflitos.length > 0 && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-400" title="O ERP programou uma etapa antes de a anterior terminar.">
                datas impossíveis entre máquinas
              </span>
            )}
            {r.furouFila && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                fila fora de ordem
              </span>
            )}
            {situacaoDoPrazo(r.folgaDias) === "vai-atrasar" && (
              <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white" title="Pela fila sequenciada, a OP termina mais de 1 dia depois da entrega prometida.">
                data de entrega impossível
              </span>
            )}
            {r.emCiclo && (
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                impossível escalonar
              </span>
            )}
          </p>
          <p className="mt-1 truncate text-xs text-slate-400">
            {r.operacoes.map((o) => `${o.seq}:${o.maquina}`).join("  →  ")}
          </p>
          <QuemSegura segura={segura} folga={r.folgaDias} />
        </div>
        <div className="flex shrink-0 items-center gap-3 text-right">
          <div>
            <p className="text-xs text-slate-400">
              entrega {r.dtTermino || "—"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              fim real {formatarData(r.fimComRevisao)}
            </p>
          </div>
          <CorFolga dias={r.folgaDias} />
          <span className="text-slate-400">{aberto ? "▾" : "▸"}</span>
        </div>
      </button>

      {aberto && (
        <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
          {r.conflitos.length > 0 && (
            <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 dark:border-red-900 dark:bg-red-500/10">
              <p className="mb-1 text-xs font-semibold text-red-700 dark:text-red-400">
                O ERP programou de forma impossível:
              </p>
              <ul className="space-y-0.5">
                {r.conflitos.map((c, i) => (
                  <li key={i} className="text-xs text-red-700 dark:text-red-400">
                    Seq {c.seqSeguinte} ({c.maquinaSeguinte}) começaria{" "}
                    <strong>{c.inicioSeguinte}</strong>, {c.diasDeAtraso} dia(s)
                    antes da Seq {c.seqAnterior} ({c.maquinaAnterior}) terminar
                    em <strong>{c.fimAnterior}</strong>.
                  </li>
                ))}
              </ul>
            </div>
          )}

          <Ordenavel linhas={r.operacoes} ordemNatural="do roteiro">
            {(o) => (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("seq")} className="py-1.5 pr-2">Seq</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("maquina", true)} className="py-1.5 pr-2">Máquina</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("qtd")} className="py-1.5 pr-2">Peças</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("duracaoMin")} className="py-1.5 pr-2">Duração</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("inicio")} className="py-1.5 pr-2">Início</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("fim")} className="py-1.5 pr-2">Fim</ThOrdenavel>

                    <th className="py-1.5 pr-2" title="A operação anterior no roteiro e a folga até esta começar. Negativo = elas se sobrepõem, o que a fábrica não faz.">
                      Vem de
                    </th>
                    <th className="py-1.5" title="A próxima operação no roteiro e a folga depois desta terminar.">
                      Vai para
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((o, i) => (
                    <tr
                      key={i}
                      className={`border-b border-slate-100 dark:border-slate-800/60 ${
                        o.furouFila ? "bg-amber-50 dark:bg-amber-500/10" : ""
                      }`}
                    >
                      <td className="py-1.5 pr-2 font-mono text-xs">{o.seq}</td>
                      <td className="py-1.5 pr-2 text-slate-700 dark:text-slate-200">
                        {o.maquina}
                        {o.furouFila && (
                          <span
                            className="ml-1 text-amber-600 dark:text-amber-400"
                            title="Estava na fila antes de a operação anterior terminar. A fila desta máquina precisa ser reordenada."
                          >
                            ⚠
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 pr-2 text-slate-500 dark:text-slate-400">
                        {o.qtd.toLocaleString("pt-BR")}
                      </td>
                      <td className="py-1.5 pr-2 text-slate-500 dark:text-slate-400">
                        {formatarDuracao(o.duracaoMin)}
                      </td>
                      <td className="py-1.5 pr-2 text-slate-600 dark:text-slate-300">
                        <QuandoDeVerdade fila={o.inicio} real={etapas?.find((e) => e.seq === o.seq)?.inicio} campo="inicio" />
                      </td>
                      <td className="py-1.5 pr-2 text-slate-600 dark:text-slate-300">
                        <QuandoDeVerdade fila={o.fim} real={etapas?.find((e) => e.seq === o.seq)?.fim} campo="fim" />
                      </td>
                      <Vizinha
                        lado="anterior"
                        viz={vizinhasNoRoteiro(r.operacoes, o.seq).anterior}
                        anteriorFeita={vizinhasNoRoteiro(r.operacoes, o.seq).anteriorFeita}
                      />
                      <Vizinha lado="seguinte" viz={vizinhasNoRoteiro(r.operacoes, o.seq).seguinte} />
                    </tr>
                  ))}
                  <tr className="text-slate-500 dark:text-slate-400">
                    <td className="py-1.5 pr-2 text-xs">—</td>
                    <td className="py-1.5 pr-2 text-xs italic">
                      Revisão final (não programada)
                    </td>
                    <td className="py-1.5 pr-2 text-xs">—</td>
                    <td className="py-1.5 pr-2 text-xs">
                      {formatarDuracao(r.revisaoFinalMin)}
                    </td>
                    <td className="py-1.5 pr-2 text-xs">
                      {formatarData(r.fimRoteiro)}
                    </td>
                    <td className="py-1.5 pr-2 text-xs font-medium">
                      {formatarData(r.fimComRevisao)}
                    </td>

                    <td className="py-1.5 pr-2" />
                    <td className="py-1.5" />
                  </tr>
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      )}
    </li>
  );
}

export default function Sequenciamento({ filtroInicial }: { filtroInicial?: Filtro } = {}) {
  const prog = useProgramacaoAtiva();
  const { maquinas, carregado } = prog;
  const { configDe, carregado: paramsOk } = useParametros();

  const [filtro, setFiltro] = useState<Filtro>(filtroInicial ?? "problemas");
  const [busca, setBusca] = useState("");

  const base = useMemo(() => baseDoPlano(new Date(), prog.importadoEmIso), [prog.importadoEmIso]);

  const { porCentro: cortes } = useTodosOsCortes();
  const resultado = useMemo(() => {
    if (maquinas.length === 0) return null;
    return montarCenario({ maquinas, configDe, base, cortes });
  }, [maquinas, configDe, base, cortes]);

  const plano = useMemo(() => (maquinas.length ? planoDaFabrica(maquinas, configDe, { base, cortesPorCentro: cortes }) : null), [maquinas, configDe, base, cortes]);

  const lista = useMemo(() => {
    if (!resultado) return [];
    let r = resultado.roteiros;
    if (filtro === "problemas")
      r = r.filter(
        (x) =>
          x.conflitos.length > 0 ||
          x.furouFila ||
          x.emCiclo ||
          (x.folgaDias !== null && x.folgaDias < 0)
      );
    else if (filtro === "conflito") r = r.filter((x) => x.conflitos.length > 0);

    else if (filtro === "atrasada")
      r = r.filter((x) => situacaoDoPrazo(x.folgaDias) === "vai-atrasar");
    else if (filtro === "reordenar") r = r.filter((x) => x.furouFila);

    else if (filtro === "vencido") r = r.filter((x) => x.prazoVencido);

    const termo = busca.trim().toLowerCase();
    if (termo)
      r = r.filter(
        (x) =>
          x.op.toLowerCase().includes(termo) ||
          x.item.toLowerCase().includes(termo) ||
          x.operacoes.some((o) => o.maquina.toLowerCase().includes(termo))
      );
    return r;
  }, [resultado, filtro, busca]);

  if (carregado && maquinas.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        Nenhuma programação importada ainda.
      </p>
    );
  }
  if (!resultado || !paramsOk) {
    return <p className="py-8 text-center text-sm text-slate-400">Calculando…</p>;
  }

  return (
    <div className="space-y-4">
      <AvisoFonte prog={prog} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        <Kpi valor={resultado.totalOps} rotulo="OPs na programação" />
        <Kpi valor={resultado.multiMaquina} rotulo="passam por +1 máquina"
          ajuda={ajudaDe("Passa por +1 máquina")} />
        <Kpi
          valor={resultado.prazoVencido}
          rotulo="prazo já vencido"
          ajuda={ajudaDe("Prazo já vencido")}
          cor="text-red-600 dark:text-red-400"
          ativo={filtro === "vencido"}
          onClick={() => setFiltro("vencido")}
        />
        <Kpi
          valor={resultado.comConflito}
          rotulo="datas impossíveis entre máquinas"
          ajuda={ajudaDe("Datas impossíveis entre máquinas")}
          cor="text-red-600 dark:text-red-400"
          ativo={filtro === "conflito"}
          onClick={() => setFiltro("conflito")}
        />
        <Kpi
          valor={resultado.furouFila}
          rotulo="fila fora de ordem"
          ajuda={ajudaDe("Fila fora de ordem")}
          cor="text-amber-600 dark:text-amber-400"
          ativo={filtro === "reordenar"}
          onClick={() => setFiltro("reordenar")}
        />
        <Kpi
          valor={resultado.vaoAtrasar}
          rotulo="data de entrega impossível"
          ajuda={ajudaDe("Data de entrega impossível")}
          cor="text-red-600 dark:text-red-400"
          ativo={filtro === "atrasada"}
          onClick={() => setFiltro("atrasada")}
        />
      </div>

      <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
        Cada operação fica onde a fila sequenciada da máquina dela a põe, e as
        operações são remontadas por OP (pela coluna <strong>Seq</strong>). Quando a
        fila põe uma etapa antes de a anterior da mesma OP terminar, a linha aparece
        como <strong>fila fora de ordem</strong>: a OP espera a anterior, as outras
        seguem no lugar delas. A <strong>revisão final</strong> (~10 pç/min, não
        programada) é somada ao fim de cada roteiro.
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFiltro(f.id)}
              className={`rounded-md border px-2.5 py-1 text-xs transition ${
                filtro === f.id
                  ? "border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                  : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {f.rotulo}
            </button>
          ))}
        </div>
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar OP, produto ou máquina…"
          className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      <p className="text-xs text-slate-400">
        {lista.length} OP(s) · clique para ver o roteiro completo
      </p>

      <ul className="space-y-2">
        {lista.map((r) => (
          (() => {
            const prazo = plano ? prazoPeloPlano(plano, r.op, configDe, base) : null;
            return <CartaoOp key={r.op} r={r} segura={prazo?.quemSegura ?? null} etapas={prazo?.etapas ?? null} />;
          })()
        ))}
        {lista.length === 0 && (
          <li className="rounded-lg border border-slate-200 bg-white py-8 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-950">
            Nenhuma OP neste filtro.
          </li>
        )}
      </ul>
    </div>
  );
}

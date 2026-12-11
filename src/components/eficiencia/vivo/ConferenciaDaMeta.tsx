"use client";

import { useMemo, useState } from "react";
import { Carregando } from "@/components/ui/base";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { useParametros } from "@/lib/pcp/useParametros";
import { useTodosOsCortes, cortesDaMaquina } from "@/lib/pcp/useCortesDoDia";
import { useMetasGestao, cfgComMetas } from "@/lib/eficiencia/metasGestao";
import { useMedidos } from "@/lib/mes/useMedidos";
import { temMes } from "@/lib/dw/maquinas";
import { formatarData } from "@/lib/pcp/roteiro";
import { formatarDuracao } from "@/lib/pcp/estimativa";
import {
  conferirMaquina,
  ROTULO_DO_MODO,
  type ConferenciaDaMaquina,
  type LinhaDaConferencia,
  type ModoVelocidade,
} from "@/lib/eficiencia/metaTeorica";
import { nf } from "@/components/mes/AnaliseProducao";

const MODOS: ModoVelocidade[] = ["maquina", "real", "padrao"];

export default function ConferenciaDaMeta() {
  const { maquinas, carregado: progCarregada } = useProgramacaoAtiva();
  const { configDe, carregado: paramsCarregados } = useParametros();
  const { metaDe, carregado: metasCarregadas } = useMetasGestao();
  const cortes = useTodosOsCortes();
  const medidos = useMedidos();

  const [modoForcado, setModoForcado] = useState<ModoVelocidade | null>(null);

  const base = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const comMes = useMemo(() => maquinas.filter((m) => temMes(m.centro)), [maquinas]);

  const conferencias = useMemo(() => {
    if (!progCarregada || !paramsCarregados || !metasCarregadas) return null;
    return comMes.flatMap((m) => {
      const cfg = configDe(m.centro, m.descricao);

      if (cfg === null) return [];
      const meta = metaDe(m.descricao);
      const cfgMeta = cfgComMetas(cfg, meta);
      const modo = modoForcado ?? meta.modoVelocidade;
      return conferirMaquina(m, cfgMeta, {
        base,
        modo,
        reais: medidos.familias?.[m.centro] ?? [],
        padroes: medidos.padroes?.[m.centro] ?? [],
        cortes: cortesDaMaquina(cortes.porCentro, m.centro),
      });
    });
  }, [
    comMes,
    configDe,
    metaDe,
    modoForcado,
    base,
    medidos.familias,
    medidos.padroes,
    cortes.porCentro,
    progCarregada,
    paramsCarregados,
    metasCarregadas,
  ]);

  if (!conferencias) {
    return <Carregando />;
  }
  if (conferencias.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        Nenhuma máquina com MES na programação importada.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
        <strong>Esta é a conta que o painel da planta e a Gestão à vista usam</strong>, aberta linha a
        linha. A sequência é a do PCP; os tempos são as METAS cadastradas (onde há meta) ou o
        medido (onde não há). A meta do dia é a soma das peças que caem{" "}
        <strong>dentro do turno de hoje</strong> (a OP que atravessa o fim do turno entra só
        com a parte de hoje). A velocidade de cada linha diz de onde veio; passe o mouse
        para o motivo quando ela caiu para a única da máquina.
        {!medidos.carregado && (
          <span className="block pt-1 text-xs text-slate-400">
            Lendo as velocidades medidas no MES…
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-500 dark:text-slate-400">Velocidade nesta conferência:</span>
        <button
          type="button"
          onClick={() => setModoForcado(null)}
          className={`rounded-md border px-2 py-1 transition ${
            modoForcado === null
              ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
              : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          a cadastrada em cada máquina
        </button>
        {MODOS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setModoForcado(m)}
            className={`rounded-md border px-2 py-1 transition ${
              modoForcado === m
                ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {ROTULO_DO_MODO[m]}
          </button>
        ))}

        {modoForcado !== null && (
          <span className="text-amber-700 dark:text-amber-400">
            só nesta tela: o painel da planta segue o modo salvo no cadastro de cada máquina
          </span>
        )}
      </div>

      {conferencias.map((c) => (
        <Maquina key={c.centro} c={c} />
      ))}
    </div>
  );
}

function Maquina({ c }: { c: ConferenciaDaMaquina }) {
  const cfg = c.config;

  const doDia1 = c.linhas.filter((l) => l.pecasNoTurno > 0);
  const depois = c.linhas.length - doDia1.length;

  return (
    <section className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{c.maquina}</h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          velocidade: <strong>{ROTULO_DO_MODO[c.modo]}</strong>
        </span>
        <span className="ml-auto text-2xl font-semibold tabular-nums text-teal-700 dark:text-teal-400">
          {nf(c.dia1.pecas)} pç
          <span className="ml-1 text-xs font-normal text-slate-400">meta do dia 1</span>
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-slate-100 px-5 py-3 text-xs sm:grid-cols-4 lg:grid-cols-8 dark:border-slate-800">
        <Campo rotulo="velocidade única" valor={`${nf(cfg.vel, 1)} pç/min`} dica="Usada onde a linha não tem velocidade própria." />
        <Campo rotulo="setup por OP" valor={`${nf(cfg.setupMin, 1)} min`} dica="Setup operacional + ajuste de prensa + quebra de ferramenta + outras, por OP de MESMA ferramenta." />
        <Campo rotulo="troca de ferramenta" valor={`${nf(cfg.paradaMin, 1)} min`} dica="Por OCORRÊNCIA: aplicada onde a fila muda de ferramenta (a ferramenta das linhas)." />
        <Campo rotulo="turno" valor={`${cfg.horaInicio} · ${nf(cfg.jornadaHoras, 1)} h`} />
        <Campo rotulo="início de turno" valor={`${nf(cfg.inicioDeDiaMin)} min`} dica="Preparo entre o turno abrir e a produção começar." />
        <Campo rotulo="fim de turno" valor={`${nf(cfg.fimDeDiaMin)} min`} dica="Limpeza entre a produção terminar e o turno fechar." />
        <Campo rotulo="almoço" valor={cfg.intercalaIntervalo ? "não para" : `${nf(cfg.intervaloMin)} min`} />
        <Campo rotulo="jornada útil" valor={formatarDuracao(c.dia1.jornadaUtilMin)} dica="Turno menos as bordas (e menos o almoço, se a máquina para). É o que cabe no dia." />
      </dl>

      {c.quedas.length > 0 && (
        <p className="border-b border-slate-100 px-5 py-2 text-xs text-amber-700 dark:border-slate-800 dark:text-amber-400">
          ⚠️ {c.quedas.reduce((s, q) => s + q.linhas, 0)} linha(s) caíram para a velocidade
          única:{" "}
          {c.quedas.map((q) => `${q.linhas} por "${q.porque}"`).join(" · ")}. Nessas, o modo
          escolhido não teve dado confiável.
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-left uppercase text-slate-400 dark:border-slate-800">
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">OP</th>
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2">Ferramenta</th>
              <th className="px-3 py-2 text-right">Peças da OP</th>
              <th className="px-3 py-2 text-right" title="As peças desta OP que caem DENTRO do turno de hoje. É esta coluna que soma a meta.">
                No turno
              </th>
              <th className="px-3 py-2 text-right">pç/min</th>
              <th className="px-3 py-2">Origem da velocidade</th>
              <th className="px-3 py-2 text-right">Produção</th>
              <th className="px-3 py-2 text-right">Parada</th>
              <th className="px-3 py-2">Início</th>
              <th className="px-3 py-2">Fim</th>
              <th className="px-3 py-2 text-right">Acumulado</th>
            </tr>
          </thead>
          <tbody>
            {doDia1.map((l) => (
              <Linha key={`${l.op}|${l.seq}|${l.posicao}`} l={l} />
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-300 font-medium text-slate-800 dark:border-slate-700 dark:text-slate-100">
              <td className="px-3 py-2" colSpan={4}>
                dia 1 · {c.dia1.ops} OPs · {c.dia1.trocasDeMatriz} troca
                {c.dia1.trocasDeMatriz === 1 ? "" : "s"} de ferramenta
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                {nf(doDia1.reduce((s, l) => s + l.qtd, 0))}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-teal-700 dark:text-teal-400">
                {nf(c.dia1.pecas)}
              </td>
              <td className="px-3 py-2" colSpan={2} />
              <td className="px-3 py-2 text-right tabular-nums">{formatarDuracao(c.dia1.producaoMin)}</td>
              <td className="px-3 py-2 text-right tabular-nums">
                {formatarDuracao(c.dia1.setupsMin + c.dia1.trocasMin)}
              </td>
              <td className="px-3 py-2 text-slate-500" colSpan={3}>
                ocupado {formatarDuracao(c.dia1.ocupadoMin)} de{" "}
                {formatarDuracao(c.dia1.jornadaUtilMin)} · livre{" "}
                <strong>{formatarDuracao(c.dia1.livreMin)}</strong>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-400 dark:border-slate-800">
        A conta de cada linha: produção = peças da OP ÷ pç/min; parada = troca de ferramenta quando o
        ferramenta muda em relação à linha anterior (a 1ª do dia sempre troca), senão setup por OP. A
        meta do dia é a soma da coluna <strong>no turno</strong>: a OP que atravessa o fim do
        turno entra só com a parte de hoje (rateio pelo tempo de trabalho, a mesma regra do painel da planta),
        e as {depois} linhas seguintes ficam para os dias 2 em diante. O total é calculado pela
        própria função do painel da planta, então pode diferir da soma das linhas em poucas peças de
        arredondamento.
        {c.dia1.setupsMin + c.dia1.trocasMin > 0 &&
          ` Paradas do dia 1: ${c.dia1.trocasDeMatriz} × ${nf(cfg.paradaMin, 1)} min de troca + ${
            doDia1.filter((l) => !l.trocouMatriz).length
          } × ${nf(cfg.setupMin, 1)} min de setup.`}
      </p>
    </section>
  );
}

function Linha({ l }: { l: LinhaDaConferencia }) {
  const origem =
    l.origem.tipo === "maquina"
      ? { texto: "única da máquina", dica: l.origem.porque, classe: "text-slate-400" }
      : l.origem.tipo === "real"
        ? {
            texto: `real · ${l.origem.familia}`,
            dica: `medida no MES em ${l.origem.ops} OPs da família`,
            classe: "text-teal-700 dark:text-teal-400",
          }
        : {
            texto: `padrão · ${l.origem.familia}`,
            dica: `declarada no cadastro, mediana de ${l.origem.ops} OPs`,
            classe: "text-sky-700 dark:text-sky-400",
          };
  return (
    <tr className="border-b border-slate-100 dark:border-slate-800/60">
      <td className="px-3 py-1.5 tabular-nums text-slate-400">{l.posicao}</td>
      <td className="px-3 py-1.5 font-mono text-slate-700 dark:text-slate-200">
        {l.op}
        {l.cortadaManualmente && (
          <span className="ml-1 text-[0.65rem] text-amber-600 dark:text-amber-400" title="O analista marcou esta OP como a última do dia.">
            fecha o dia
          </span>
        )}
      </td>
      <td className="px-3 py-1.5 text-slate-800 dark:text-slate-100">{l.item}</td>
      <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400">{l.ferramenta || "—"}</td>
      <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{nf(l.qtd)}</td>
      <td
        className={`px-3 py-1.5 text-right tabular-nums font-medium ${
          l.pecasNoTurno < l.qtd ? "text-amber-700 dark:text-amber-400" : ""
        }`}
        title={
          l.pecasNoTurno < l.qtd
            ? "Esta OP atravessa o fim do turno: só a parte de hoje entra na meta (rateio pelo tempo de trabalho, a mesma regra do painel da planta)."
            : undefined
        }
      >
        {nf(l.pecasNoTurno)}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums">{nf(l.vel, 1)}</td>
      <td className={`px-3 py-1.5 ${origem.classe}`} title={origem.dica}>
        {origem.texto}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums">{formatarDuracao(l.producaoMin)}</td>
      <td
        className={`px-3 py-1.5 text-right tabular-nums ${
          l.trocouMatriz ? "text-amber-700 dark:text-amber-400" : "text-slate-500"
        }`}
        title={l.trocouMatriz ? "troca de ferramenta (a ferramenta mudou)" : "setup: mesma ferramenta da anterior"}
      >
        {formatarDuracao(l.ajusteMin)}
        <span className="ml-1 text-[0.65rem]">{l.trocouMatriz ? "troca" : "setup"}</span>
      </td>
      <td className="px-3 py-1.5 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">
        {formatarData(l.inicio)}
      </td>
      <td className="px-3 py-1.5 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">
        {formatarData(l.fim)}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums font-medium text-slate-800 dark:text-slate-100">
        {nf(l.acumuladoDia1)}
      </td>
    </tr>
  );
}

function Campo({ rotulo, valor, dica }: { rotulo: string; valor: string; dica?: string }) {
  return (
    <div title={dica}>
      <dt className="uppercase tracking-wide text-slate-400">{rotulo}</dt>
      <dd className="mt-0.5 font-medium tabular-nums text-slate-800 dark:text-slate-100">{valor}</dd>
    </div>
  );
}

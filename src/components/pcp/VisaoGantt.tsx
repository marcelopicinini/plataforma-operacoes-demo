"use client";

import { baseDoPlano } from "@/lib/pcp/plano";
import { useMemo, useState } from "react";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { AvisoFonte } from "./AvisoFonte";
import { useParametros } from "@/lib/pcp/useParametros";
import { useTodosOsCortes } from "@/lib/pcp/useCortesDoDia";
import {
  RegraDespacho,
  formatarData,
} from "@/lib/pcp/roteiro";
import { posicoesAoSoltar } from "@/lib/pcp/ordenar";
import GanttFabrica from "./GanttFabrica";
import ComboBox from "@/components/ui/ComboBox";
import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";
import { montarCenario } from "@/lib/pcp/cenario";

const VISOES: { id: RegraDespacho; rotulo: string }[] = [
  { id: "fila", rotulo: "Programação atual" },
  { id: "produtividade", rotulo: "Reordenada: produtividade" },
  { id: "equilibrado", rotulo: "Reordenada: equilibrado" },
  { id: "entrega", rotulo: "Reordenada: entrega" },
];

export default function VisaoGantt() {
  const prog = useProgramacaoAtiva();
  const { maquinas, carregado } = prog;
  const { configDe, carregado: paramsOk } = useParametros();

  const { porCentro: cortes } = useTodosOsCortes();
  const [visao, setVisao] = useState<RegraDespacho>("fila");
  const [opSel, setOpSel] = useState("");

  const [dias, setDias] = useState<number | null>(null);

  const base = useMemo(() => baseDoPlano(new Date(), prog.importadoEmIso), [prog.importadoEmIso]);

  const [ajustes, setAjustes] = useState<Record<string, number>>({});
  const temAjuste = Object.keys(ajustes).length > 0;

  const resultado = useMemo(
    () =>
      maquinas.length
        ? montarCenario({ maquinas, configDe, base, regra: visao, posicoes: ajustes, cortes })
        : null,
    [maquinas, configDe, base, visao, ajustes, cortes]
  );

  const original = useMemo(
    () =>
      maquinas.length
        ? montarCenario({ maquinas, configDe, base, regra: visao, cortes })
        : null,
    [maquinas, configDe, base, visao, cortes]
  );

  function soltarOp(centro: string, arrastada: string, alvo: string | null) {
    const maq = maquinas.find((m) => m.centro === centro);
    if (!maq) return;

    const fila = maq.itens.map((it, i) => ({
      id: it.op,
      posicao: ajustes[`${it.op}|${centro}`] ?? i,
    }));
    fila.sort((a, b) => a.posicao - b.posicao);

    const indiceAlvo = alvo
      ? fila.findIndex((f) => f.id === alvo)
      : fila.length;
    if (indiceAlvo === -1) return;

    const novas = posicoesAoSoltar(fila, new Set([arrastada]), indiceAlvo);
    if (novas.size === 0) return;
    setAjustes((a) => {
      const n = { ...a };
      novas.forEach((pos, op) => {
        n[`${op}|${centro}`] = pos;
      });
      return n;
    });
  }

  const impacto = useMemo(() => {
    if (!resultado || !original || !temAjuste) return null;
    const mudou: {
      op: string;
      item: string;
      antes: Date | null;
      depois: Date | null;
      dias: number;
      quebrou: boolean;
      salvou: boolean;
    }[] = [];
    for (const [op, novo] of resultado.porOp) {
      const velho = original.porOp.get(op);
      if (!velho) continue;
      const a = velho.fimComRevisao?.getTime() ?? null;
      const d = novo.fimComRevisao?.getTime() ?? null;
      if (a === null || d === null || Math.abs(d - a) < 30 * 60000) continue;
      const dias = Math.round(((d - a) / 86400000) * 10) / 10;
      mudou.push({
        op,
        item: novo.item,
        antes: velho.fimComRevisao,
        depois: novo.fimComRevisao,
        dias,
        quebrou:
          (velho.folgaDias ?? 0) >= 0 && (novo.folgaDias ?? 0) < 0,
        salvou: (velho.folgaDias ?? 0) < 0 && (novo.folgaDias ?? -1) >= 0,
      });
    }

    mudou.sort((x, y) => {
      if (x.quebrou !== y.quebrou) return x.quebrou ? -1 : 1;
      if (x.salvou !== y.salvou) return x.salvou ? -1 : 1;
      return Math.abs(y.dias) - Math.abs(x.dias);
    });
    return {
      mudou,
      atrasadas: resultado.atrasadas - original.atrasadas,
      paradas: resultado.paradasTotal - original.paradasTotal,
      dias: resultado.somaAtrasoDias - original.somaAtrasoDias,
    };
  }, [resultado, original, temAjuste]);

  const opcoesOp = useMemo(() => {
    if (!resultado) return [];
    return [...resultado.roteiros]
      .sort((a, b) => a.op.localeCompare(b.op))
      .map((r) => ({ value: r.op, label: `${r.op}, ${r.item}` }));
  }, [resultado]);

  const roteiroSel = opSel && resultado ? resultado.porOp.get(opSel) : null;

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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { v: resultado.totalOps, r: "OPs" },
          { v: resultado.maquinas.length, r: "máquinas" },
          { v: resultado.atrasadas, r: "vão atrasar" },
          { v: resultado.somaAtrasoDias, r: "dias de atraso" },
          { v: resultado.paradasTotal, r: "paradas" },
        ].map((k) => (
          <div
            key={k.r}
            className="rounded-lg border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-950"
          >
            <p className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {k.v}
            </p>
            <p className="text-xs text-slate-400">{k.r}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5">
          {VISOES.map((v) => (
            <button
              key={v.id}
              onClick={() => setVisao(v.id)}
              className={`rounded-md border px-2.5 py-1 text-xs transition ${
                visao === v.id
                  ? "border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                  : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {v.rotulo}
            </button>
          ))}
        </div>
        <div className="flex-1 sm:max-w-sm">
          <ComboBox
            opcoes={[{ value: "", label: "Destacar uma OP…" }, ...opcoesOp]}
            valor={opSel}
            onChange={setOpSel}
            placeholder="Buscar OP ou produto…"
          />
        </div>
      </div>

      {roteiroSel && (
        <div className="rounded-md border border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-500/10 dark:text-sky-300">
          <strong>{roteiroSel.op}</strong>, {roteiroSel.item} ·{" "}
          {roteiroSel.operacoes.map((o) => `${o.seq}:${o.maquina}`).join(" → ")} ·
          termina {formatarData(roteiroSel.fimComRevisao)}
          {roteiroSel.dtTermino ? ` (prometida ${roteiroSel.dtTermino})` : ""}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded border border-emerald-500 bg-emerald-300" />
          no prazo
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded border border-amber-500 bg-amber-300" />
          apertada (≤1 dia)
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded border border-red-600 bg-red-400" />
          vai atrasar
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-emerald-300 ring-2 ring-sky-500" />
          OP selecionada (a cor de dentro continua sendo a situação dela)
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-slate-400">Mostrar:</span>
        {[1, 2, 3, 4, 5, 6, 7, null].map((d) => (
          <button
            key={d ?? "tudo"}
            onClick={() => setDias(d)}
            className={`rounded-md border px-2.5 py-1 text-xs transition ${
              dias === d
                ? "border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {d === null ? "Tudo" : d === 1 ? "1 dia" : `${d} dias`}
          </button>
        ))}
      </div>

      <GanttFabrica
        resultado={resultado}
        opDestacada={opSel || null}
        onSelecionarOp={setOpSel}
        altura="h-[38rem]"
        diasVisiveis={dias}
        onSoltarOp={soltarOp}
      />

      <p className="text-xs text-slate-400">
        Clique numa barra para destacar a OP · <strong>arraste</strong> para
        simular outra ordem e ver o efeito na fábrica inteira, inclusive nas
        outras máquinas do roteiro · passe o mouse para ver duração, ferramenta
        e parada. Arrastar aqui <strong>não altera a programação</strong>: é
        simulação. Os <strong>tempos</strong> de cada máquina e as marcas de{" "}
        <strong>fecha o dia</strong> vêm da aba Sequenciar: onde o analista marcou, a
        máquina só volta no dia seguinte.
      </p>

      {impacto && (
        <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-4 dark:border-sky-900 dark:bg-sky-500/5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              O que muda com esse arrasto
            </h2>
            <button
              onClick={() => setAjustes({})}
              className="rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-600 transition hover:bg-white dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Desfazer tudo
            </button>
          </div>

          <div className="mb-3 flex flex-wrap gap-4 text-xs">
            {[
              { r: "OPs atrasadas", v: impacto.atrasadas, bomSeMenor: true },
              { r: "dias de atraso", v: impacto.dias, bomSeMenor: true },
              { r: "paradas", v: impacto.paradas, bomSeMenor: true },
            ].map((k) => (
              <span key={k.r} className="text-slate-500 dark:text-slate-400">
                {k.r}:{" "}
                <strong
                  className={
                    k.v === 0
                      ? "text-slate-400"
                      : k.v < 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                  }
                >
                  {k.v > 0 ? "+" : ""}
                  {Math.round(k.v * 10) / 10}
                </strong>
              </span>
            ))}
          </div>

          {impacto.mudou.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nenhuma OP mudou de data de forma relevante. Mexer aqui não custou
              nem rendeu nada: o gargalo está em outro lugar.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <Ordenavel linhas={impacto.mudou} ordemNatural="do impacto">
                {(o) => (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-sky-200/60 text-left uppercase text-slate-400 dark:border-sky-900/60">
                        <ThOrdenavel {...o.cabecalho("op")} className="py-1.5 pr-2">OP</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("item", true)} className="py-1.5 pr-2">Produto</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("antes")} className="py-1.5 pr-2">Terminava</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("depois")} className="py-1.5 pr-2">Passa a terminar</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("dias")} className="py-1.5">Efeito</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((m) => (
                        <tr
                          key={m.op}
                          className="border-b border-sky-100/60 dark:border-sky-900/30"
                        >
                          <td className="py-1 pr-2 font-mono text-slate-700 dark:text-slate-200">
                            {m.op}
                          </td>
                          <td className="py-1 pr-2 text-slate-600 dark:text-slate-300">
                            <span className="block max-w-[16rem] truncate">
                              {m.item}
                            </span>
                          </td>
                          <td className="py-1 pr-2 text-slate-400">
                            {formatarData(m.antes)}
                          </td>
                          <td className="py-1 pr-2 text-slate-600 dark:text-slate-300">
                            {formatarData(m.depois)}
                          </td>
                          <td className="py-1">
                            <span
                              className={
                                m.dias < 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-red-600 dark:text-red-400"
                              }
                            >
                              {m.dias > 0 ? "+" : ""}
                              {m.dias} d
                            </span>
                            {m.quebrou && (
                              <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-400">
                                passou a atrasar
                              </span>
                            )}
                            {m.salvou && (
                              <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                                deixou de atrasar
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

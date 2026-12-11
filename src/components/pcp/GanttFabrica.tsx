"use client";

import { useMemo, useState } from "react";
import JanelaDaOp from "@/components/comercial/JanelaDaOp";
import { situacaoDoPrazo, type SituacaoPrazo } from "@/lib/pcp/prazo";
import {
  OperacaoRoteiro,
  ResultadoRoteiro,
  formatarData,
} from "@/lib/pcp/roteiro";
import { formatarDuracao } from "@/lib/pcp/estimativa";

const LARGURA_MAQUINA = 168;
const ALTURA_LINHA = 34;

function pxPorDia(dias: number | null): number {
  if (!dias || dias <= 0) return 380;
  return Math.max(380, 1300 - dias * 120);
}

interface Props {
  resultado: ResultadoRoteiro;

  opDestacada?: string | null;
  onSelecionarOp?: (op: string) => void;
  altura?: string;

  diasVisiveis?: number | null;

  onSoltarOp?: (centro: string, arrastada: string, alvo: string | null) => void;
}

const PREENCHIMENTO: Record<SituacaoPrazo, string> = {
  "sem-data": "bg-slate-300 border-slate-400 dark:bg-slate-600 dark:border-slate-500",
  "no-prazo": "bg-emerald-300 border-emerald-500",
  atencao: "bg-sky-300 border-sky-500",
  "possivel-atraso": "bg-amber-300 border-amber-500",
  "vai-atrasar": "bg-red-400 border-red-600",
};

function acabamentoDaOp(folgaDias: number | null | undefined): string {
  return PREENCHIMENTO[situacaoDoPrazo(folgaDias)];
}

export default function GanttFabrica({
  resultado,
  opDestacada,
  onSelecionarOp,
  altura = "h-[30rem]",
  diasVisiveis = null,
  onSoltarOp,
}: Props) {

  const [arrastando, setArrastando] = useState<{ op: string; centro: string } | null>(null);

  const [opAberta, setOpAberta] = useState<string | null>(null);
  const { inicioJanela, fimJanela } = resultado;

  const { linhas, larguraTotal, marcasDia } = useMemo(() => {
    if (!inicioJanela || !fimJanela)
      return { linhas: [], larguraTotal: 0, marcasDia: [] };

    const t0 = inicioJanela.getTime();

    const limite =
      diasVisiveis && diasVisiveis > 0
        ? Math.min(fimJanela.getTime(), t0 + diasVisiveis * 24 * 60 * 60000)
        : fimJanela.getTime();
    const fimVisivel = new Date(limite);
    const totalMin = (fimVisivel.getTime() - t0) / 60000;

    const diasNaJanela = totalMin / (24 * 60);
    const minPorPx = 1440 / pxPorDia(diasVisiveis ?? Math.ceil(diasNaJanela));
    const larguraTotal = Math.max(600, Math.ceil(totalMin / minPorPx));
    const px = (d: Date) => (d.getTime() - t0) / 60000 / minPorPx;

    const porCentro = new Map<string, OperacaoRoteiro[]>();
    for (const o of resultado.operacoes) {
      if (!o.inicio || !o.fim) continue;
      if (!porCentro.has(o.centro)) porCentro.set(o.centro, []);
      porCentro.get(o.centro)!.push(o);
    }
    const linhas = resultado.maquinas
      .map((m) => ({
        centro: m.centro,
        descricao: m.descricao,
        barras: (porCentro.get(m.centro) ?? [])
          .slice()

          .filter((o) => o.inicio!.getTime() < fimVisivel.getTime())
          .sort((a, b) => a.inicio!.getTime() - b.inicio!.getTime())
          .map((o) => {
            const x = px(o.inicio!);
            const fim = Math.min(px(o.fim!), px(fimVisivel));
            return { o, x, w: Math.max(3, fim - x) };
          }),
      }))
      .filter((l) => l.barras.length > 0);

    const marcas: { x: number; rotulo: string }[] = [];
    const cursor = new Date(inicioJanela);
    cursor.setHours(0, 0, 0, 0);
    while (cursor.getTime() <= fimVisivel.getTime()) {
      const x = px(cursor);
      if (x >= 0)
        marcas.push({
          x,
          rotulo: `${String(cursor.getDate()).padStart(2, "0")}/${String(
            cursor.getMonth() + 1
          ).padStart(2, "0")}`,
        });
      cursor.setDate(cursor.getDate() + 1);
    }

    return { linhas, larguraTotal, marcasDia: marcas };
  }, [resultado, inicioJanela, fimJanela, diasVisiveis]);

  if (linhas.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        Sem operações escalonadas para desenhar.
      </p>
    );
  }

  const folgaPorOp = (op: string) => resultado.porOp.get(op)?.folgaDias ?? null;

  return (
    <div
      className={`w-full overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 ${altura}`}
    >
      <div
        className="relative"
        style={{ width: LARGURA_MAQUINA + larguraTotal + 24 }}
      >

        <div
          className="sticky top-0 z-20 flex h-7 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
          style={{ width: LARGURA_MAQUINA + larguraTotal + 24 }}
        >
          <div
            className="sticky left-0 z-30 shrink-0 border-r border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-400 dark:border-slate-800 dark:bg-slate-950"
            style={{ width: LARGURA_MAQUINA }}
          >
            Máquina
          </div>
          <div className="relative flex-1">
            {marcasDia.map((m, i) => (
              <span
                key={i}
                className="absolute top-1 text-[10px] text-slate-400"
                style={{ left: m.x + 2 }}
              >
                {m.rotulo}
              </span>
            ))}
          </div>
        </div>

        {linhas.map((l) => (
          <div
            key={l.centro}
            className="flex border-b border-slate-100 dark:border-slate-800/60"
            style={{ height: ALTURA_LINHA }}
          >
            <div
              className="sticky left-0 z-10 flex shrink-0 items-center border-r border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
              style={{ width: LARGURA_MAQUINA }}
            >
              <span className="truncate">{l.descricao}</span>
              <span className="ml-1 shrink-0 text-slate-400">
                ({l.barras.length})
              </span>
            </div>

            <div
              className="relative flex-1"
              onDragOver={(e) => {
                if (onSoltarOp && arrastando?.centro === l.centro)
                  e.preventDefault();
              }}
              onDrop={() => {
                if (onSoltarOp && arrastando?.centro === l.centro)
                  onSoltarOp(l.centro, arrastando.op, null);
                setArrastando(null);
              }}
            >

              {marcasDia.map((m, i) => (
                <div
                  key={i}
                  className="absolute top-0 h-full border-l border-slate-100 dark:border-slate-800/50"
                  style={{ left: m.x }}
                />
              ))}

              {l.barras.map(({ o, x, w }, i) => {
                const destacada = opDestacada === o.op;
                return (
                  <button
                    key={i}
                    draggable={!!onSoltarOp}
                    onDragStart={() =>
                      setArrastando({ op: o.op, centro: o.centro })
                    }
                    onDragEnd={() => setArrastando(null)}
                    onDragOver={(e) => {
                      if (onSoltarOp && arrastando?.centro === o.centro)
                        e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.stopPropagation();
                      if (
                        onSoltarOp &&
                        arrastando &&
                        arrastando.centro === o.centro &&
                        arrastando.op !== o.op
                      )
                        onSoltarOp(o.centro, arrastando.op, o.op);
                      setArrastando(null);
                    }}
                    onClick={() => onSelecionarOp?.(o.op)}
                    onDoubleClick={() => setOpAberta(o.op)}
                    title={`OP ${o.op}, ${o.item}\nSeq ${o.seq} · ${o.maquina}\n${formatarData(
                      o.inicio
                    )} → ${formatarData(o.fim)}\n${formatarDuracao(
                      o.duracaoMin
                    )} (${o.trocouFerramenta ? "parada" : "setup"} ${Math.round(
                      o.ajusteMin
                    )} min)\nFerramenta: ${o.ferramenta || "—"}\nDois cliques abrem a previsão da OP`}
                    className={`absolute top-1.5 h-[22px] overflow-hidden rounded border text-left text-[10px] leading-[20px] text-slate-900 transition hover:brightness-95 ${acabamentoDaOp(
                      folgaPorOp(o.op)
                    )} ${destacada ? "z-10 ring-2 ring-sky-500 ring-offset-1 ring-offset-white dark:ring-offset-slate-950" : ""} ${arrastando?.op === o.op ? "opacity-40" : ""} ${onSoltarOp ? "cursor-grab" : ""}`}
                    style={{ left: x, width: w }}
                  >
                    {w > 42 && (
                      <span className="px-1 font-medium">
                        {destacada ? `${o.seq}· ` : ""}
                        {o.op}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {opAberta && <JanelaDaOp key={opAberta} op={opAberta} aoFechar={() => setOpAberta(null)} />}
    </div>
  );
}

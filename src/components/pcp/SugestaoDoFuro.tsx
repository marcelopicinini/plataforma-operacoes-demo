"use client";

import { useState } from "react";
import type { OperacaoSequencia } from "@/lib/pcp/useSequencia";

const quando = (d: Date) =>
  `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;

const paraCampo = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const arredondar = (d: Date) => new Date(Math.ceil(d.getTime() / 600_000) * 600_000);

export interface AcoesDoFuro {

  marcar: (o: OperacaoSequencia, iso: string | null) => void;

  moverAntesDe: (o: OperacaoSequencia, antesDe: string) => void;
}

export default function SugestaoDoFuro({
  o,
  fimDaAnterior,
  maquinaAnterior,
  candidata,
  acoes,
  podeEditar,
  ocupado,
}: {
  o: OperacaoSequencia;

  fimDaAnterior: Date | null;
  maquinaAnterior: string | null;

  candidata: { id: string; op: string; inicio: Date } | null;
  acoes: AcoesDoFuro;
  podeEditar: boolean;
  ocupado: boolean;
}) {
  const [outraHora, setOutraHora] = useState<string | null>(null);
  const marcada = o.naoAntesDe ? new Date(o.naoAntesDe) : null;

  if (marcada && Number.isFinite(marcada.getTime())) {
    return (
      <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[0.65rem] font-semibold text-violet-700 dark:text-violet-300" title="Marcado no Sequenciar: as outras OPs da fila seguem, e esta entra quando a máquina chega nesta hora.">
        passa a partir de {quando(marcada)}
        {podeEditar && (
          <button type="button" disabled={ocupado} onClick={() => acoes.marcar(o, null)} className="rounded px-1 text-slate-400 hover:text-rose-600" title="Tirar a marca">
            ✕
          </button>
        )}
      </span>
    );
  }
  if (!fimDaAnterior || !podeEditar) return null;

  const sugerida = arredondar(fimDaAnterior);
  return (
    <div className="mt-1 max-w-[22rem] space-y-1 rounded-md border border-violet-200 bg-violet-50/70 px-2 py-1.5 text-[0.7rem] text-slate-700 dark:border-violet-900 dark:bg-violet-500/10 dark:text-slate-200">
      <p>
        A etapa anterior{maquinaAnterior ? ` (${maquinaAnterior})` : ""} só termina <strong>{quando(fimDaAnterior)}</strong>.
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={ocupado}
          onClick={() => acoes.marcar(o, sugerida.toISOString())}
          className="rounded bg-violet-600 px-2 py-0.5 font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
          title="Grava e publica: as outras OPs da fila seguem, e esta entra quando a máquina chega nesta hora."
        >
          passar a partir de {quando(sugerida)}
        </button>
        {candidata && (
          <button
            type="button"
            disabled={ocupado}
            onClick={() => acoes.moverAntesDe(o, candidata.id)}
            className="rounded border border-violet-300 px-2 py-0.5 font-medium text-violet-800 hover:bg-violet-100 dark:border-violet-700 dark:text-violet-200 dark:hover:bg-violet-500/15"
            title="Muda a ordem no rascunho (depois, publicar)."
          >
            mover para antes da {/^\d+$/.test(candidata.op) ? Number(candidata.op).toLocaleString("pt-BR") : candidata.op} ({quando(candidata.inicio)})
          </button>
        )}
        {outraHora === null ? (
          <button type="button" disabled={ocupado} onClick={() => setOutraHora(paraCampo(sugerida))} className="text-violet-700 underline hover:no-underline dark:text-violet-300">
            outra hora
          </button>
        ) : (
          <span className="flex items-center gap-1">
            <input
              type="datetime-local"
              value={outraHora}
              onChange={(e) => setOutraHora(e.target.value)}
              className="rounded border border-violet-300 bg-white px-1 py-0.5 text-[0.7rem] dark:border-violet-700 dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={ocupado || !outraHora}
              onClick={() => outraHora && acoes.marcar(o, new Date(outraHora).toISOString())}
              className="rounded bg-violet-600 px-1.5 py-0.5 font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
            >
              marcar
            </button>
          </span>
        )}
      </div>
    </div>
  );
}

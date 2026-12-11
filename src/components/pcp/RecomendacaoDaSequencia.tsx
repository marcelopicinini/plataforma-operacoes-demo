"use client";

import type { Placar } from "@/lib/pcp/recomendar";
import { BOTAO, BOTAO_SECUNDARIO } from "@/components/ui/base";

export interface LinhaDaRecomendacao {
  chave: string;
  maquina: string;
  op: string;
  item: string;
  de: number;
  para: number;
  motivo: string;
}

function Delta({ antes, depois, rotulo, invertido = false }: { antes: number; depois: number; rotulo: string; invertido?: boolean }) {
  const d = depois - antes;
  const bom = invertido ? d > 0 : d < 0;
  const cor = Math.abs(d) < 0.05 ? "text-slate-400" : bom ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400";
  return (
    <span className="text-xs text-slate-500 dark:text-slate-400">
      {rotulo}: <strong className="text-slate-800 dark:text-slate-100">{antes.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</strong> →{" "}
      <strong className={cor}>{depois.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</strong>
    </span>
  );
}

export default function RecomendacaoDaSequencia({
  titulo,
  explica,
  antes,
  depois,
  melhora,
  linhas,
  onAplicar,
  onFechar,
  podeAplicar,
}: {
  titulo: string;
  explica: string;
  antes: Placar;
  depois: Placar;
  melhora: boolean;
  linhas: LinhaDaRecomendacao[];
  onAplicar: () => void;
  onFechar: () => void;
  podeAplicar: boolean;
}) {
  return (
    <section className="rounded-lg border border-teal-300 bg-teal-50/40 p-4 dark:border-teal-700 dark:bg-teal-500/5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo}</h2>
          <p className="mt-0.5 max-w-2xl text-xs text-slate-500 dark:text-slate-400">{explica}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onFechar} className={BOTAO_SECUNDARIO}>
            Fechar
          </button>
          <button type="button" onClick={onAplicar} disabled={!melhora || !podeAplicar} className={BOTAO} title={melhora ? "Muda o rascunho; publique depois pelo botão de sempre." : "Nada a aplicar: a fila de hoje já é a melhor que a regra acha."}>
            Aplicar ao rascunho
          </button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        <Delta rotulo="vão atrasar" antes={antes.atrasadas} depois={depois.atrasadas} />
        <Delta rotulo="dias de atraso" antes={antes.somaAtrasoDias} depois={depois.somaAtrasoDias} />
        <Delta rotulo="trocas de ferramenta" antes={antes.paradas} depois={depois.paradas} />
        <Delta rotulo="furos" antes={antes.furos} depois={depois.furos} />
      </div>
      {linhas.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Nada a mudar: nenhum movimento melhora o placar da fábrica.</p>
      ) : !melhora ? (
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          A regra mexeria em {linhas.length} operação(ões), mas o placar da fábrica não melhora. Fica como está.
        </p>
      ) : (
        <ul className="mt-3 max-h-80 space-y-1 overflow-auto text-sm">
          {linhas.map((l) => (
            <li key={l.chave} className="flex flex-wrap items-baseline gap-x-2 rounded bg-white/70 px-2 py-1 dark:bg-slate-950/40">
              <span className="text-xs text-slate-500 dark:text-slate-400">{l.maquina}</span>
              <span className="font-mono text-xs text-slate-700 dark:text-slate-200">{l.op}</span>
              <span className="truncate text-slate-800 dark:text-slate-100">{l.item}</span>
              <span className="text-xs tabular-nums text-slate-500">
                {l.de}ª → <strong className="text-slate-800 dark:text-slate-100">{l.para}ª</strong>
              </span>
              <span className="w-full text-xs text-slate-600 dark:text-slate-300 sm:w-auto">{l.motivo}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

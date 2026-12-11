"use client";

import { useState } from "react";
import { usePergunta } from "@/components/ui/Pergunta";
import type { DiaDaFila } from "@/lib/projetos/diasDaFila";
import type { ExcecaoDoDia } from "@/lib/projetos/useCapacidade";

const DIA_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function diaPorExtenso(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${DIA_SEMANA[d.getDay()]}, ${String(d.getDate()).padStart(2, "0")}/${String(
    d.getMonth() + 1
  ).padStart(2, "0")}`;
}

export function CabecalhoDoDia({
  dia,
  colunas,
  hoje,
}: {
  dia: DiaDaFila;
  colunas: number;
  hoje: string;
}) {
  const ehHoje = dia.data === hoje;
  const cheio = dia.fichas.length >= dia.capacidade && dia.capacidade > 0;
  return (
    <tr className={ehHoje ? "bg-teal-50/70 dark:bg-teal-500/10" : "bg-slate-50 dark:bg-slate-900"}>
      <td colSpan={colunas} className="px-2 py-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          Dia {dia.dia} · {diaPorExtenso(dia.data)}
          {ehHoje && " · hoje"}
        </span>
        <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
          {dia.fichas.length} de {dia.capacidade} variantes
        </span>

        {(dia.jaEntregues ?? 0) > 0 && (
          <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[0.7rem] font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" title="Finalizadas hoje depois das 8h30: são a entrega de amanhã e ocupam a vaga de hoje.">
            + {dia.jaEntregues} já finalizada{dia.jaEntregues === 1 ? "" : "s"} hoje
          </span>
        )}
        {dia.capacidade === 0 && (
          <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[0.7rem] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            dia parado
          </span>
        )}
        {dia.fechadoPor === "marca" && (
          <span className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-[0.7rem] font-medium text-amber-900 dark:bg-amber-500/25 dark:text-amber-200">
            fechado à mão
          </span>
        )}
        {dia.fechadoPor === "capacidade" && cheio && (
          <span className="ml-2 text-[0.7rem] text-slate-400">cheio</span>
        )}
      </td>
    </tr>
  );
}

export function PainelDeCapacidade({
  padrao,
  excecoes,
  podeEditar,
  onSalvar,
  onApagar,
}: {
  padrao: number;
  excecoes: ExcecaoDoDia[];
  podeEditar: boolean;
  onSalvar: (dia: string | null, projetos: number, nota: string | null) => Promise<string | null>;
  onApagar: (dia: string) => Promise<string | null>;
}) {
  const [aberto, setAberto] = useState(false);
  const [novoPadrao, setNovoPadrao] = useState(String(padrao));
  const [dia, setDia] = useState("");
  const [projetos, setProjetos] = useState("");
  const [nota, setNota] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const pergunta = usePergunta();

  async function guardar(qualDia: string | null, quantas: number, aNota: string | null) {
    setSalvando(true);
    setErro(await onSalvar(qualDia, quantas, aNota));
    setSalvando(false);
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      {pergunta.janela}
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left"
      >
        <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
          Capacidade da engenharia
          <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
            {padrao} variantes por dia
            {excecoes.length > 0 && ` · ${excecoes.length} dia(s) diferente(s)`}
          </span>
        </span>
        <span className="text-xs text-slate-400">{aberto ? "fechar" : "abrir"}</span>
      </button>

      {aberto && (
        <div className="space-y-4 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
          {erro && (
            <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-500/10 dark:text-red-300">
              {erro}
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Normalmente, por dia útil
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={99}
                value={novoPadrao}
                onChange={(e) => setNovoPadrao(e.target.value)}
                disabled={!podeEditar || salvando}
                className="w-24 rounded-md border border-slate-300 px-2 py-1 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900"
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">variantes</span>
              {podeEditar && (
                <button
                  type="button"
                  disabled={salvando || novoPadrao.trim() === ""}
                  onClick={() => guardar(null, Number(novoPadrao) || 0, null)}
                  className="rounded-md border border-teal-500 px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 disabled:opacity-50 dark:text-teal-300 dark:hover:bg-teal-500/10"
                >
                  salvar
                </button>
              )}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Dias diferentes
              <span className="ml-1 font-normal text-slate-400">
                férias, feriado emendado, mutirão
              </span>
            </p>
            {excecoes.length > 0 && (
              <ul className="mt-1 space-y-1">
                {excecoes.map((e) => (
                  <li
                    key={e.dia}
                    className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                  >
                    <span className="font-medium tabular-nums">{diaPorExtenso(e.dia)}</span>
                    <span className="tabular-nums">{e.projetos} variantes</span>
                    {e.nota && <span className="text-slate-400">{e.nota}</span>}
                    {podeEditar && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!(await pergunta.confirmar({ titulo: "Voltar ao padrão", texto: `Apagar a exceção de ${diaPorExtenso(e.dia)} (${e.projetos} variantes)? O dia volta a valer ${padrao} variantes.`, sim: "Apagar a exceção", perigo: true }))) return;
                          setErro(await onApagar(e.dia));
                        }}
                        className="text-slate-400 underline decoration-dotted hover:text-rose-600"
                      >
                        voltar ao padrão
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {podeEditar && (
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <input
                  type="date"
                  value={dia}
                  onChange={(e) => setDia(e.target.value)}
                  className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={projetos}
                  onChange={(e) => setProjetos(e.target.value)}
                  placeholder="variantes"
                  className="w-20 rounded-md border border-slate-300 px-2 py-1 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  value={nota}
                  onChange={(e) => setNota(e.target.value)}
                  placeholder="por quê (aparece na fila)"
                  className="min-w-48 flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  disabled={salvando || dia === "" || projetos.trim() === ""}
                  onClick={async () => {
                    await guardar(dia, Number(projetos) || 0, nota.trim() || null);
                    setDia("");
                    setProjetos("");
                    setNota("");
                  }}
                  className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-400 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
                >
                  acrescentar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

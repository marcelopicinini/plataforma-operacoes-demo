"use client";

import { useMemo, useState } from "react";
import type { ChamadoVivo } from "@/lib/manutencao/chamadoVivo";
import ComboBox from "@/components/ui/ComboBox";
import { usePergunta } from "@/components/ui/Pergunta";
import { Aviso, Vazio } from "@/components/ui/base";

export function orfaosDaTriagem(vivos: ChamadoVivo[]): ChamadoVivo[] {
  return vivos
    .filter((c) => !c.tecnico || !c.dataProgramada)
    .sort((a, b) => (a.abertoEm?.getTime() ?? 0) - (b.abertoEm?.getTime() ?? 0));
}

const diasDesde = (d: Date | null, hoje: Date) =>
  d ? Math.floor((hoje.getTime() - d.getTime()) / 86_400_000) : null;

export default function Triagem({
  vivos,
  nomes,
  gravar,
  hoje,
}: {
  vivos: ChamadoVivo[];
  nomes: string[];
  gravar: (id: string, mudanca: Record<string, unknown>) => Promise<string | null>;
  hoje: Date;
}) {
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const orfaos = useMemo(() => orfaosDaTriagem(vivos), [vivos]);
  const pergunta = usePergunta();
  const opcoesDeNome = useMemo(() => nomes.map((n) => ({ value: n, label: n })), [nomes]);

  const agir = async (id: string, mudanca: Record<string, unknown>) => {
    setSalvando(true);
    setAviso(await gravar(id, mudanca));
    setSalvando(false);
  };

  const cancelar = async (c: ChamadoVivo) => {

    const motivo = await pergunta.pedirTexto({
      titulo: "Cancelar chamado",
      texto: `Cancelar "${c.descricao.slice(0, 60)}"?`,
      rotulo: "Por quê?",
      obrigatorio: true,
      sim: "Cancelar chamado",
      nao: "Voltar",
      perigo: true,
    });
    if (!motivo) return;
    await agir(c.id, {
      estado: "cancelado",
      servico_realizado: `Cancelado na triagem: ${motivo.trim()}`,
      realizado_em: hoje.toISOString().slice(0, 10),
      fechado_em: new Date().toISOString(),
    });
  };

  if (orfaos.length === 0) {
    return (
      <Vazio
        titulo="Fila triada: todo chamado vivo tem dono e data."
        comoResolver="É este o estado que a triagem existe para manter."
      />
    );
  }

  return (
    <div className="space-y-3">
      {pergunta.janela}
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {orfaos.length} chamado(s) sem dono ou sem data, mais velhos primeiro. Cada decisão grava
        na hora e tira a linha da lista.
      </p>
      <Aviso texto={aviso} tom="ruim" />

      <ul className="space-y-2">
        {orfaos.map((c) => {
          const dias = diasDesde(c.abertoEm, hoje);
          return (
            <li
              key={c.id}
              className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {dias !== null && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                          dias > 30
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {dias} d
                      </span>
                    )}
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {c.local || "sem equipamento"}
                    </span>
                    {c.urgencia && <span className="text-xs text-slate-400">{c.urgencia}</span>}
                    {c.tecnico && (
                      <span className="text-xs text-slate-400">com {c.tecnico}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                    {c.descricao || "sem descrição"}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">

                  {!c.tecnico && (
                    <div className="w-48">

                      <ComboBox
                        opcoes={opcoesDeNome}
                        valor=""
                        disabled={salvando}
                        placeholder="atribuir a…"
                        onChange={(v) => {
                          if (v) agir(c.id, { tecnico: v });
                        }}
                      />
                    </div>
                  )}
                  {!c.dataProgramada && (
                    <input
                      type="date"
                      disabled={salvando}
                      onChange={(e) => {
                        if (e.target.value) agir(c.id, { data_programada: e.target.value });
                      }}
                      title="Programar para o dia"
                      className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  )}
                  <button
                    type="button"
                    disabled={salvando}
                    onClick={() => cancelar(c)}
                    className="rounded-md px-2 py-1.5 text-xs text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                  >
                    Cancelar…
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

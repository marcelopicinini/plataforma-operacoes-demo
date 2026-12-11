"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  analiseGuardada,
  buscarAnalise,
  type ParteAnalise,
  type RespostaAnalise,
} from "@/lib/mes/cacheAnalise";
import {
  Botao,
  MAQUINAS_CONFIAVEIS,
  PRESETS,
  hojeLocal,
  nomeDe,
  rotuloDia,
  somarDias,
} from "@/components/mes/AnaliseProducao";
import type { DiaMaquina, SetupLongo } from "@/lib/mes/eficiencia";
import Frescor from "@/components/mes/Frescor";

export function ComAnalise({
  children,

  partes = ["dias", "fatias", "ops"],
}: {
  children: (r: RespostaAnalise) => React.ReactNode;
  partes?: readonly ParteAnalise[];
}) {
  const [resposta, setResposta] = useState<RespostaAnalise | null>(() =>
    analiseGuardada(partes)
  );

  useEffect(() => {
    let vivo = true;
    buscarAnalise(false, partes).then((d) => {
      if (!vivo) return;

      setResposta((antes) => (d.ok || antes === null ? d : antes));
    });
    return () => {
      vivo = false;
    };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (resposta === null) {
    return <p className="py-12 text-center text-sm text-slate-400">Lendo o apontamento…</p>;
  }

  const faltando = partes.filter((p) => resposta[p] === undefined);
  if (!resposta.ok || faltando.length > 0) {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <p className="font-semibold">{resposta.mensagem ?? "sem resposta"}</p>
        {resposta.oQueFazer && <p className="mt-1">{resposta.oQueFazer}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Frescor coleta={resposta.ultimaColeta ?? null} />
      {children(resposta)}
    </div>
  );
}

export const TODAS_AS_MAQUINAS = "TODAS";

export const maquinaParaFiltro = (m: string): string | null =>
  m === TODAS_AS_MAQUINAS ? null : m;

export const nomeDoRecorte = (m: string): string =>
  m === TODAS_AS_MAQUINAS ? "As duas máquinas" : nomeDe(m);

type Recorte = {
  maquina: string;
  de: string;
  ate: string;
  preset: number | "livre";

  permiteTodas: boolean;
  setMaquina: (m: string) => void;
  setDe: (d: string) => void;
  setAte: (d: string) => void;
  aplicarPreset: (dias: number) => void;
  setLivre: () => void;
};

const CHAVE_RECORTE = "eficiencia.recorte.v1";

function recorteGuardado(permitirTodas: boolean): {
  maquina: string;
  de: string;
  ate: string;
  preset: number | "livre";
} {
  const padrao = {
    maquina: MAQUINAS_CONFIAVEIS[0],
    de: somarDias(hojeLocal(), -29),
    ate: hojeLocal(),
    preset: 30 as number | "livre",
  };
  try {
    const cru = window.sessionStorage.getItem(CHAVE_RECORTE);
    if (!cru) return padrao;
    const r = JSON.parse(cru);
    const aceitas = permitirTodas
      ? [...MAQUINAS_CONFIAVEIS, TODAS_AS_MAQUINAS]
      : MAQUINAS_CONFIAVEIS;

    if (!aceitas.includes(r.maquina)) return { ...padrao, ...r, maquina: padrao.maquina };
    return { ...padrao, ...r };
  } catch {
    return padrao;
  }
}

export function useRecorte(opcoes?: { permitirTodas?: boolean }): Recorte {
  const permitirTodas = opcoes?.permitirTodas === true;
  const [estado, setEstado] = useState(() => recorteGuardado(permitirTodas));

  useEffect(() => {
    try {
      window.sessionStorage.setItem(CHAVE_RECORTE, JSON.stringify(estado));
    } catch {

    }
  }, [estado]);

  return useMemo(
    () => ({
      ...estado,
      permiteTodas: permitirTodas,
      setMaquina: (maquina: string) => setEstado((e) => ({ ...e, maquina })),
      setDe: (de: string) => setEstado((e) => ({ ...e, de })),
      setAte: (ate: string) => setEstado((e) => ({ ...e, ate })),
      aplicarPreset: (dias: number) =>
        setEstado((e) => ({
          ...e,
          preset: dias,
          ate: hojeLocal(),
          de: somarDias(hojeLocal(), -(dias - 1)),
        })),
      setLivre: () => setEstado((e) => ({ ...e, preset: "livre" })),
    }),
    [estado, permitirTodas]
  );
}

export function FiltroRecorte({ r }: { r: Recorte }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
      <div className="flex gap-1.5">
        {MAQUINAS_CONFIAVEIS.map((m) => (
          <Botao key={m} ativo={r.maquina === m} onClick={() => r.setMaquina(m)}>
            {nomeDe(m)}
          </Botao>
        ))}
        {r.permiteTodas && (
          <Botao
            ativo={r.maquina === TODAS_AS_MAQUINAS}
            onClick={() => r.setMaquina(TODAS_AS_MAQUINAS)}
          >
            As duas
          </Botao>
        )}
      </div>
      <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-800" />
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <Botao key={p.dias} ativo={r.preset === p.dias} onClick={() => r.aplicarPreset(p.dias)}>
            {p.rotulo}
          </Botao>
        ))}
        <Botao ativo={r.preset === "livre"} onClick={r.setLivre}>
          Livre
        </Botao>
      </div>
      {r.preset === "livre" && (
        <div className="flex items-center gap-2 text-sm">
          <input
            type="date"
            value={r.de}
            onChange={(e) => r.setDe(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <span className="text-slate-400">a</span>
          <input
            type="date"
            value={r.ate}
            onChange={(e) => r.setAte(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      )}
      <span className="ml-auto text-xs text-slate-400">
        {nomeDoRecorte(r.maquina)} · {rotuloDia(r.de)} a {rotuloDia(r.ate)}
      </span>
    </div>
  );
}

export function resumoDeSetups(diasF: DiaMaquina[]) {
  const todos: number[] = [];
  for (const d of diasF) todos.push(...d.setupsMin);
  const reais = todos.filter((m) => m >= 2);
  const cliques = todos.filter((m) => m < 2);
  return {
    todos,
    eventosReais: reais.length,
    cliques: cliques.length,
    minCliques: cliques.reduce((s, v) => s + v, 0),
    totalMin: todos.reduce((s, v) => s + v, 0),
  };
}

export function setupsLongosDoRecorte(diasF: DiaMaquina[]) {
  const l: (SetupLongo & { maquina: string; dia: string })[] = [];
  for (const d of diasF) for (const s of d.setupsLongos) l.push({ ...s, maquina: d.maquina, dia: d.dia });
  return l.sort((a, b) => b.min - a.min).slice(0, 10);
}

export const ContextoAnalise = createContext<RespostaAnalise | null>(null);
export const useAnalise = () => useContext(ContextoAnalise);

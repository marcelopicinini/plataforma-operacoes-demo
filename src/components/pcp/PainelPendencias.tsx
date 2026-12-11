"use client";

import { baseDoPlano } from "@/lib/pcp/plano";
import Link from "next/link";
import { useMemo } from "react";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { useSequencia } from "@/lib/pcp/useSequencia";
import { useParametros } from "@/lib/pcp/useParametros";

import { calcularPendencias, temPendencia, type Pendencia } from "@/lib/pcp/pendencias";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { filtrarPorAcesso } from "@/lib/perfil/visibilidade";
import { recursoIdPorCaminho } from "@/lib/perfil/catalogo";
import { montarCenario } from "@/lib/pcp/cenario";
import { useTodosOsCortes } from "@/lib/pcp/useCortesDoDia";
import { conciliar } from "@/lib/pcp/conciliar";
import { ehRevisaoFinal } from "@/lib/pcp/roteiro";
import { ehNovaSemPosicao, resumoDasNovas } from "@/lib/pcp/sugestaoDePosicao";

const TOM = {
  vermelho: "text-red-700 dark:text-red-400",
  ambar: "text-amber-700 dark:text-amber-400",
  neutro: "text-slate-400 dark:text-slate-500",
} as const;

const BORDA = {

  vermelho: "border-red-200 bg-red-50 hover:border-red-400 dark:border-red-900/50 dark:bg-red-500/10 dark:hover:border-red-700",
  ambar: "border-amber-200 bg-amber-50 hover:border-amber-400 dark:border-amber-900/50 dark:bg-amber-500/10 dark:hover:border-amber-700",
  neutro: "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700",
} as const;

function Cartao({ p }: { p: Pendencia }) {

  const tom = p.valor > 0 ? p.tom : "neutro";
  const suspeito = p.valor === 0 && !p.zeroConfiavel;

  return (

    <Link
      href={p.caminho}
      title={p.ajuda}
      className={`inline-flex items-baseline gap-1.5 rounded-md border px-2.5 py-1 transition ${BORDA[tom]}`}
    >
      <span className={`text-base font-semibold tabular-nums ${TOM[tom]}`}>{suspeito ? "—" : p.valor}</span>
      <span className="text-xs text-slate-500 dark:text-slate-400">{suspeito ? "sem dado" : p.rotulo}</span>
    </Link>
  );
}

export function PainelPendencias() {
  const { maquinas, carregado , importadoEmIso } = useProgramacaoAtiva();
  const { sequenciadas, carregado: seqOk } = useSequencia();
  const { configDe, carregado: paramsOk } = useParametros();
  const { carregado: acessoOk, podeVer } = usePermissoes();

  const base = useMemo(() => baseDoPlano(new Date(), importadoEmIso), [importadoEmIso]);

  const { porCentro: cortes } = useTodosOsCortes();
  const roteiro = useMemo(() => {
    if (maquinas.length === 0 || !paramsOk) return null;
    return montarCenario({ maquinas, configDe, base, cortes });
  }, [maquinas, configDe, base, paramsOk, cortes]);

  const novas = useMemo(() => {
    if (!seqOk || !paramsOk) return null;
    const etapas = conciliar(maquinas, sequenciadas).operacoes.filter(
      (o) => ehNovaSemPosicao(o, importadoEmIso) && !ehRevisaoFinal(o.centro) && !ehRevisaoFinal(o.descricao)
    );
    return resumoDasNovas(etapas, configDe);
  }, [maquinas, sequenciadas, seqOk, paramsOk, configDe, importadoEmIso]);

  const pendencias = useMemo(() => calcularPendencias({ roteiro, novas }), [roteiro, novas]);

  const pronto = carregado && seqOk && paramsOk;

  if (!pronto) {
    return (
      <p className="mb-4 text-xs text-slate-400">Verificando pendências do PCP…</p>
    );
  }
  if (maquinas.length === 0) return null;

  const visiveis = filtrarPorAcesso(pendencias, {
    carregado: acessoOk,
    podeVer,
    recursoDe: (p) => recursoIdPorCaminho(p.caminho.split("?")[0]),
  });
  if (visiveis.length === 0) return null;

  const alerta = temPendencia(visiveis);

  return (
    <section className="mb-4 flex flex-wrap items-center gap-2">
      <h2 className="mr-1 text-sm font-medium text-slate-700 dark:text-slate-200">Precisa de você hoje</h2>
      {visiveis.map((p) => (
        <Cartao key={p.chave} p={p} />
      ))}
      {!alerta && (
        <span className="text-xs text-emerald-600 dark:text-emerald-400">
          Nada pendente. Programação sem atraso nem conflito.
        </span>
      )}
    </section>
  );
}

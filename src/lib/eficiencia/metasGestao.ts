"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import type { ConfigMaquina } from "@/lib/pcp/useParametros";

export type OutraParada = { nome: string; minutos: number };

export type ModoVelocidade = "maquina" | "real" | "padrao";

export type MetaTempo = {
  maquina: string;

  velocidadeMMin: number | null;
  inicioTurnoMin: number | null;

  fimTurnoMin: number | null;
  setupOpMin: number | null;
  trocaMatrizMin: number | null;

  paradaTotalOpMin: number | null;

  ajusteAcabamentoOpMin: number | null;
  falhaAlimentacaoOpMin: number | null;

  modoVelocidade: ModoVelocidade;

  outras: OutraParada[];
};

export const META_VAZIA = (maquina: string): MetaTempo => ({
  maquina,
  velocidadeMMin: null,
  inicioTurnoMin: null,
  fimTurnoMin: null,
  setupOpMin: null,
  trocaMatrizMin: null,
  paradaTotalOpMin: null,
  ajusteAcabamentoOpMin: null,
  falhaAlimentacaoOpMin: null,
  modoVelocidade: "maquina",
  outras: [],
});

const SEM_TABELA = "42P01";

type LinhaBanco = {
  maquina: string;
  velocidade_m_min: number | string | null;
  inicio_turno_min: number | string | null;
  fim_turno_min?: number | string | null;
  setup_op_min: number | string | null;
  troca_matriz_min: number | string | null;
  parada_total_op_min: number | string | null;
  ajuste_acabamento_op_min?: number | string | null;
  falha_alimentacao_op_min?: number | string | null;
  modo_velocidade?: string | null;
  outras: unknown;
};

const num = (v: number | string | null): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function daLinha(r: LinhaBanco): MetaTempo {
  const outras = Array.isArray(r.outras)
    ? (r.outras as { nome?: unknown; minutos?: unknown }[])
        .map((o) => ({ nome: String(o.nome ?? "").trim(), minutos: Number(o.minutos) || 0 }))
        .filter((o) => o.nome && o.minutos > 0)
    : [];
  return {
    maquina: r.maquina,
    velocidadeMMin: num(r.velocidade_m_min),
    inicioTurnoMin: num(r.inicio_turno_min),
    fimTurnoMin: num(r.fim_turno_min ?? null),
    setupOpMin: num(r.setup_op_min),
    trocaMatrizMin: num(r.troca_matriz_min),
    paradaTotalOpMin: num(r.parada_total_op_min),
    ajusteAcabamentoOpMin: num(r.ajuste_acabamento_op_min ?? null),
    falhaAlimentacaoOpMin: num(r.falha_alimentacao_op_min ?? null),
    modoVelocidade:
      r.modo_velocidade === "real" || r.modo_velocidade === "padrao" ? r.modo_velocidade : "maquina",
    outras,
  };
}

export function useMetasGestao() {
  const [metas, setMetas] = useState<Record<string, MetaTempo>>({});
  const [carregado, setCarregado] = useState(false);
  const [tabelaExiste, setTabelaExiste] = useState(true);

  const [colunas112, setColunas112] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();

    const BASE =
      "maquina, velocidade_m_min, inicio_turno_min, setup_op_min, troca_matriz_min, parada_total_op_min, outras";
    let { data, error } = await supabase
      .from("gestao_meta_tempo")
      .select(BASE + ", fim_turno_min, ajuste_acabamento_op_min, falha_alimentacao_op_min, modo_velocidade");
    if (error?.code === "42703") {
      setColunas112(false);
      ({ data, error } = await supabase.from("gestao_meta_tempo").select(BASE + ", fim_turno_min"));
    } else if (!error) {
      setColunas112(true);
    }
    if (error?.code === "42703") {
      ({ data, error } = await supabase.from("gestao_meta_tempo").select(BASE));
    }
    if (error) {
      if (error.code === SEM_TABELA) setTabelaExiste(false);
      else setErro(mensagemErroBanco(error, "Falha ao carregar as metas"));
      setCarregado(true);
      return;
    }
    const mapa: Record<string, MetaTempo> = {};
    for (const r of (data ?? []) as unknown as LinhaBanco[]) {
      const m = daLinha(r);
      mapa[m.maquina.trim().toUpperCase()] = m;
    }
    setMetas(mapa);
    setTabelaExiste(true);
    setErro(null);
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const salvar = useCallback(
    async (m: MetaTempo): Promise<string | null> => {
      setMetas((atual) => ({ ...atual, [m.maquina.trim().toUpperCase()]: m }));
      const supabase = criarClienteNavegador();
      const base = {
        maquina: m.maquina.trim(),
        velocidade_m_min: m.velocidadeMMin,
        inicio_turno_min: m.inicioTurnoMin,
        fim_turno_min: m.fimTurnoMin,
        setup_op_min: m.setupOpMin,
        troca_matriz_min: m.trocaMatrizMin,
        parada_total_op_min: m.paradaTotalOpMin,
        outras: m.outras,
        atualizado_em: new Date().toISOString(),
      };
      let { error } = await supabase.from("gestao_meta_tempo").upsert(
        {
          ...base,
          ajuste_acabamento_op_min: m.ajusteAcabamentoOpMin,
          falha_alimentacao_op_min: m.falhaAlimentacaoOpMin,
          modo_velocidade: m.modoVelocidade,
        },
        { onConflict: "empresa_id,maquina" }
      );

      if (error?.code === "PGRST204") {
        ({ error } = await supabase
          .from("gestao_meta_tempo")
          .upsert(base, { onConflict: "empresa_id,maquina" }));
      }
      if (error) {
        await recarregar();
        return mensagemErroBanco(error, "Não foi possível salvar a meta");
      }
      return null;
    },
    [recarregar]
  );

  const metaDe = useCallback(
    (maquina: string): MetaTempo => metas[maquina.trim().toUpperCase()] ?? META_VAZIA(maquina),
    [metas]
  );

  return { metas, metaDe, carregado, tabelaExiste, colunas112, erro, salvar, recarregar };
}

export function cfgComMetas(cfg: ConfigMaquina, meta: MetaTempo): ConfigMaquina {

  const extraPorOp =
    meta.outras.reduce((s, o) => s + o.minutos, 0) +
    (meta.ajusteAcabamentoOpMin ?? 0) +
    (meta.falhaAlimentacaoOpMin ?? 0);
  const setupDesafio =
    meta.paradaTotalOpMin !== null
      ? meta.paradaTotalOpMin
      : meta.setupOpMin !== null || extraPorOp > 0
        ? (meta.setupOpMin ?? cfg.setupMin) + extraPorOp
        : cfg.setupMin;

  return {
    ...cfg,
    vel: meta.velocidadeMMin ?? cfg.vel,
    setupMin: setupDesafio,
    paradaMin: meta.trocaMatrizMin ?? cfg.paradaMin,
    inicioDeDiaMin: meta.inicioTurnoMin ?? cfg.inicioDeDiaMin,
    fimDeDiaMin: meta.fimTurnoMin ?? cfg.fimDeDiaMin,
  };
}

export function temMeta(m: MetaTempo): boolean {
  return (
    m.velocidadeMMin !== null ||
    m.inicioTurnoMin !== null ||
    m.fimTurnoMin !== null ||
    m.setupOpMin !== null ||
    m.trocaMatrizMin !== null ||
    m.ajusteAcabamentoOpMin !== null ||
    m.falhaAlimentacaoOpMin !== null ||
    m.modoVelocidade !== "maquina" ||
    m.paradaTotalOpMin !== null ||
    m.outras.length > 0
  );
}

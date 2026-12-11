"use client";

import type { CalendarioDaMaquina } from "./calendario";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";
import { useAoVoltar } from "@/lib/app/useAoVoltar";
import { ParamsLinha, paramsDaMaquina } from "./estimativa";
import { useParadaDeFabrica } from "./useParadaDeFabrica";

import { DIA_PADRAO, JORNADA_PADRAO, horaParaMinutos } from "./jornada";

export { DIA_PADRAO, JORNADA_PADRAO, horaParaMinutos };

export interface ConfigMaquina extends ParamsLinha {
  horaInicio: string;
  jornadaHoras: number;

  inicioDeDiaMin: number;

  fimDeDiaMin: number;

  intercalaIntervalo: boolean;

  intervaloMin: number;

  calendario?: CalendarioDaMaquina;
}

export type OrigemDaMudanca = "tela" | "calibracao";

async function completarOrigem(supabase: ReturnType<typeof criarClienteNavegador>, centro: string, origem: OrigemDaMudanca): Promise<void> {
  const ultima = await supabase
    .from("parametros_maquina_historico")
    .select("id")
    .eq("centro", centro)
    .is("origem", null)
    .order("mudado_em", { ascending: false })
    .limit(1);
  if (ultima.error || !ultima.data?.length) return;
  const r = await supabase.from("parametros_maquina_historico").update({ origem }).eq("id", ultima.data[0].id).select("id");
  const problema = conferirEscrita(r, "registrar a origem da mudança no histórico dos parâmetros");
  if (problema) console.warn("[histórico dos parâmetros]", problema);
}

export function useParametros() {
  const [mapa, setMapa] = useState<Record<string, ConfigMaquina>>({});
  const [carregado, setCarregado] = useState(false);

  const [erroSalvar, setErroSalvar] = useState<string | null>(null);

  const [erroLeitura, setErroLeitura] = useState<string | null>(null);

  const parada = useParadaDeFabrica();
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();

    let linhas: Record<string, unknown>[] = [];
    const completo = await supabase
      .from("parametros_maquina")
      .select(
        "centro, velocidade, setup_min, parada_min, hora_inicio, jornada_horas, intercala_intervalo, intervalo_min, inicio_de_dia_min, fim_de_dia_min, sabado_inicio, sabado_fim, domingo_inicio, domingo_fim"
      );
    if (completo.error?.code === "42703") {
      const antigo = await supabase
        .from("parametros_maquina")
        .select("centro, velocidade, setup_min, parada_min, hora_inicio, jornada_horas");

      if (antigo.error) {
        setErroLeitura(antigo.error.message);
        setCarregado(true);
        return;
      }
      linhas = (antigo.data ?? []) as Record<string, unknown>[];
    } else if (completo.error) {
      setErroLeitura(completo.error.message);
      setCarregado(true);
      return;
    } else {
      linhas = (completo.data ?? []) as Record<string, unknown>[];
    }
    setErroLeitura(null);

    const m: Record<string, ConfigMaquina> = {};
    linhas.forEach((r) => {
      m[r.centro as string] = {
        vel: Number(r.velocidade),
        setupMin: Number(r.setup_min),
        paradaMin: Number(r.parada_min),
        horaInicio: (r.hora_inicio as string) ?? JORNADA_PADRAO.horaInicio,
        jornadaHoras: Number(r.jornada_horas ?? JORNADA_PADRAO.jornadaHoras),
        inicioDeDiaMin: Number(r.inicio_de_dia_min ?? DIA_PADRAO.inicioDeDiaMin),
        fimDeDiaMin: Number(r.fim_de_dia_min ?? DIA_PADRAO.fimDeDiaMin),
        intercalaIntervalo: Boolean(
          r.intercala_intervalo ?? DIA_PADRAO.intercalaIntervalo
        ),
        intervaloMin: Number(r.intervalo_min ?? DIA_PADRAO.intervaloMin),

        calendario: {
          sabado:
            r.sabado_inicio && r.sabado_fim
              ? { inicio: String(r.sabado_inicio), fim: String(r.sabado_fim) }
              : null,
          domingo:
            r.domingo_inicio && r.domingo_fim
              ? { inicio: String(r.domingo_inicio), fim: String(r.domingo_fim) }
              : null,

          paradas: new Set<string>(),
        },
      };
    });
    setMapa(m);
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  useAoVoltar(recarregar);

  useEffect(() => {
    const ref = timers;
    return () => {
      Object.values(ref.current).forEach(clearTimeout);
    };
  }, []);

  const configDe = useCallback(
    (centro: string, descricao: string): ConfigMaquina | null => {
      void descricao;

      if (erroLeitura || parada.erro) return null;
      const salvo = mapa[centro];
      if (!salvo) return null;
      const dias = parada.porCentro.get(centro);
      if (!dias || dias.size === 0) return salvo;
      return {
        ...salvo,
        calendario: {
          sabado: salvo.calendario?.sabado ?? null,
          domingo: salvo.calendario?.domingo ?? null,
          paradas: dias,
        },
      };
    },
    [mapa, erroLeitura, parada.erro, parada.porCentro]
  );

  const fimDeSemana = useMemo(() => {
    if (erroLeitura) return { sabado: true, domingo: true };
    const lista = Object.values(mapa);
    return {
      sabado: lista.some((c) => !!c.calendario?.sabado),
      domingo: lista.some((c) => !!c.calendario?.domingo),
    };
  }, [mapa, erroLeitura]);

  const sementeDe = useCallback(
    (descricao: string): ConfigMaquina => ({
      ...paramsDaMaquina(descricao),
      ...JORNADA_PADRAO,
      ...DIA_PADRAO,
    }),
    []
  );

  const salvar = useCallback(
    async (centro: string, descricao: string, c: ConfigMaquina, origem: OrigemDaMudanca = "tela") => {
      setMapa((atual) => ({ ...atual, [centro]: c }));
      setErroSalvar(null);
      const supabase = criarClienteNavegador();
      const base = {
        centro,
        descricao,
        velocidade: c.vel,
        setup_min: c.setupMin,
        parada_min: c.paradaMin,
        hora_inicio: c.horaInicio,
        jornada_horas: c.jornadaHoras,
        sabado_inicio: c.calendario?.sabado?.inicio ?? null,
        sabado_fim: c.calendario?.sabado?.fim ?? null,
        domingo_inicio: c.calendario?.domingo?.inicio ?? null,
        domingo_fim: c.calendario?.domingo?.fim ?? null,
        atualizado_em: new Date().toISOString(),
      };

      const gravou = await supabase
        .from("parametros_maquina")
        .upsert(
          {
            ...base,
            inicio_de_dia_min: c.inicioDeDiaMin,
            fim_de_dia_min: c.fimDeDiaMin,
            intercala_intervalo: c.intercalaIntervalo,
            intervalo_min: c.intervaloMin,
          },
          { onConflict: "empresa_id,centro" }
        )
        .select("id");
      const { error } = gravou;

      if (error?.code === "PGRST204") {
        const denovo = await supabase
          .from("parametros_maquina")
          .upsert(base, { onConflict: "empresa_id,centro" })
          .select("id");
        const problemaDeNovo = conferirEscrita(denovo, `salvar os parâmetros de ${descricao}`);
        if (problemaDeNovo) {
          setErroSalvar(problemaDeNovo);
          await recarregar();
          return problemaDeNovo;
        }

        const aviso =
          "Os campos do dia (bordas/intervalo) ainda não existem no banco (migrações 43 e 46). O resto foi salvo.";
        setErroSalvar(aviso);
        await completarOrigem(supabase, centro, origem);
        return aviso;
      }
      const problema = conferirEscrita(gravou, `salvar os parâmetros de ${descricao}`);
      if (problema) {
        setErroSalvar(problema);
        await recarregar();
        return problema;
      }
      await completarOrigem(supabase, centro, origem);
      return null;
    },
    [recarregar]
  );

  const salvarComAtraso = useCallback(
    (centro: string, descricao: string, c: ConfigMaquina, ms = 700) => {
      clearTimeout(timers.current[centro]);
      timers.current[centro] = setTimeout(() => {
        salvar(centro, descricao, c);
      }, ms);
    },
    [salvar]
  );

  return {
    configDe,
    sementeDe,
    salvar,
    salvarComAtraso,
    carregado,
    recarregar,
    erroSalvar,
    erroLeitura,

    parada,

    fimDeSemana,
  };
}

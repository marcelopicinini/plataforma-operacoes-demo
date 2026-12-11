"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { CorteDoDia } from "./estimativa";
import { chaveDoCorte, corteDaLinha, porCentro } from "./identidade";
import { marcaValeNoDia } from "./marcaDoDia";

const TABELA_AUSENTE = "PGRST205";

export type CorteGravado = CorteDoDia & {
  diaCalculado: number | null;
  fimCalculado: string | null;
  criadoEm: string | null;
};

export type CortesPorCentro = Map<string, Map<string, CorteGravado>>;

export function cortesDaMaquina(
  mapa: ReadonlyMap<string, Map<string, CorteGravado>>,
  centro: string | null | undefined
): Map<string, CorteGravado> {
  return porCentro(mapa, centro) ?? new Map();
}

export function corteDaOp(
  mapa: ReadonlyMap<string, Map<string, CorteGravado>>,
  centro: string,
  op: string,
  seq?: string | number | null,
  base?: Date
): CorteGravado | null {
  const c = corteDaLinha(cortesDaMaquina(mapa, centro), op, seq) ?? null;
  return c && base && !marcaValeNoDia(c, base) ? null : c;
}

export function useTodosOsCortes() {
  const [porCentro, setPorCentro] = useState<CortesPorCentro>(new Map());
  const [existeTabela, setExisteTabela] = useState(true);

  const [temSeq, setTemSeq] = useState(true);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const ler = useCallback(async () => {
    const supabase = criarClienteNavegador();
    let { data, error } = await supabase
      .from("pcp_corte_do_dia")
      .select("centro, op, seq, pecas_para_amanha, dia_calculado, fim_calculado, criado_em, atualizado_em");
    if (error?.code === "42703") {
      setTemSeq(false);
      ({ data, error } = await supabase
        .from("pcp_corte_do_dia")
        .select("centro, op, pecas_para_amanha, dia_calculado, fim_calculado, criado_em, atualizado_em"));
    } else if (!error) setTemSeq(true);

    if (error) {

      if (error.code === TABELA_AUSENTE) setExisteTabela(false);
      else setErro(error.message);
      setPorCentro(new Map());
      setCarregado(true);
      return;
    }

    const fora: CortesPorCentro = new Map();
    for (const l of data ?? []) {
      const linha = l as {
        centro: string;
        op: string;
        seq?: string | null;
        pecas_para_amanha: number | null;
        dia_calculado: number | null;
        fim_calculado: string | null;
        criado_em: string | null;
        atualizado_em?: string | null;
      };
      const doCentro = fora.get(linha.centro) ?? new Map<string, CorteGravado>();
      doCentro.set(chaveDoCorte(linha.op, linha.seq), {
        op: linha.op,
        seq: linha.seq ?? "",
        pecasParaAmanha: linha.pecas_para_amanha ?? 0,
        diaCalculado: linha.dia_calculado,
        fimCalculado: linha.fim_calculado,
        criadoEm: linha.criado_em,

        marcadoEm: linha.atualizado_em ?? linha.criado_em,
      });
      fora.set(linha.centro, doCentro);
    }
    setPorCentro(fora);
    setErro(null);
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    ler();
  }, [ler]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const marcar = useCallback(
    async (
      centro: string,
      op: string,
      seq: string | number | null,
      pecasParaAmanha: number,
      calculado: { dia: number; fim: string }
    ): Promise<string | null> => {
      setErro(null);
      const supabase = criarClienteNavegador();
      const s = temSeq && seq !== null && seq !== undefined && String(seq).trim() ? String(seq).trim() : "";
      const jaExiste = cortesDaMaquina(porCentro, centro).has(chaveDoCorte(op, s));

      if (s) {
        const antiga = await supabase.from("pcp_corte_do_dia").delete().eq("centro", centro).eq("op", op).eq("seq", "").select("id");
        if (antiga.error) {
          setErro(antiga.error.message);
          return antiga.error.message;
        }
      }
      const { error } = await supabase.from("pcp_corte_do_dia").upsert(
        {
          centro,
          op,
          ...(temSeq ? { seq: s } : {}),
          pecas_para_amanha: Math.max(0, Math.round(pecasParaAmanha)),

          ...(jaExiste ? {} : { dia_calculado: calculado.dia, fim_calculado: calculado.fim }),
        },
        { onConflict: temSeq ? "empresa_id,centro,op,seq" : "empresa_id,centro,op" }
      );
      if (error) {
        setErro(error.message);
        return error.message;
      }
      await ler();
      return null;
    },
    [porCentro, ler, temSeq]
  );

  const desmarcar = useCallback(
    async (centro: string, op: string, seq: string | number | null): Promise<string | null> => {
      setErro(null);
      const supabase = criarClienteNavegador();
      const s = seq !== null && seq !== undefined ? String(seq).trim() : "";
      let pedido = supabase.from("pcp_corte_do_dia").delete().eq("centro", centro).eq("op", op);
      if (temSeq && s) pedido = pedido.in("seq", [s, ""]);
      const { error } = await pedido;
      if (error) {
        setErro(error.message);
        return error.message;
      }
      await ler();
      return null;
    },
    [ler, temSeq]
  );

  const quantas = useMemo(
    () => [...porCentro.values()].reduce((s, m) => s + m.size, 0),
    [porCentro]
  );

  return { porCentro, quantas, existeTabela, carregado, erro, recarregar: ler, marcar, desmarcar };
}

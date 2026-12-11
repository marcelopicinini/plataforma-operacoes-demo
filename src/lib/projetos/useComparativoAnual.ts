"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { lerPaginado } from "@/lib/supabase/paginar";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import { useCopiaDoHistorico } from "./useCopiaDoHistorico";
import { feriadosDoEngenharia } from "./feriados";
import {
  COLUNAS_DO_COMPARATIVO,
  fichasDoIntervalo,
  filtroDoComparativo,
  type FichaDoComparativo,
  type Intervalo,
} from "./comparativoAnual";

type Resposta<T> = PromiseLike<{
  data: T[] | null;
  error: { code?: string; message: string } | null;
  count: number | null;
}>;

export interface LeituraDoComparativo {
  atual: FichaDoComparativo[];
  anterior: FichaDoComparativo[];
  fonte: "copia" | "banco";

  ms: number | null;
}

export function useComparativoAnual(atual: Intervalo | null, anterior: Intervalo | null, ligado = true) {
  const copia = useCopiaDoHistorico({ automatico: false });
  const copiaPronta = copia.fase === "pronta" && !!copia.fichas;

  const decidido = copia.fase !== "abrindo";

  const [doBanco, setDoBanco] = useState<(LeituraDoComparativo & { chave: string }) | null>(null);
  const [lendo, setLendo] = useState(false);
  const [truncou, setTruncou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pedido = useRef(0);

  const a1 = atual?.de ?? null;
  const a2 = atual?.ate ?? null;
  const b1 = anterior?.de ?? null;
  const b2 = anterior?.ate ?? null;

  const chave = `${a1}|${a2}|${b1}|${b2}`;

  const [vereditos, setVereditos] = useState<Map<string, FichaDoComparativo["eng_veredito"]> | null>(null);
  const lerVereditos = useCallback(async () => {
    const sb = criarClienteNavegador();
    const r = await lerPaginado<{ id: string; eng_veredito: FichaDoComparativo["eng_veredito"] }>((de, ate, contar) =>
      sb
        .from("projetos_ficha")
        .select("id,eng_veredito", contar ? { count: "exact" } : undefined)
        .not("eng_fim", "is", null)
        .order("id")
        .range(de, ate) as unknown as Resposta<{ id: string; eng_veredito: FichaDoComparativo["eng_veredito"] }>
    );
    if (!r.ok) return setErro(mensagemErroBanco(r.erro, "Falha ao ler o veredito da engenharia"));
    setVereditos(new Map(r.linhas.map((l) => [l.id, l.eng_veredito])));
  }, []);

  const daCopia = useMemo((): LeituraDoComparativo | null => {
    if (!copiaPronta || !vereditos || !a1 || !a2 || !b1 || !b2) return null;
    const todas = (copia.fichas as unknown as FichaDoComparativo[]).map((f) =>
      f.eng_fim ? { ...f, eng_veredito: vereditos.get(f.id) ?? null } : f
    );
    const r = {
      atual: fichasDoIntervalo(todas, { de: a1, ate: a2 }),
      anterior: fichasDoIntervalo(todas, { de: b1, ate: b2 }),
    };
    return { ...r, fonte: "copia", ms: null };
  }, [copiaPronta, vereditos, copia.fichas, a1, a2, b1, b2]);

  const carregar = useCallback(async () => {
    if (!a1 || !a2 || !b1 || !b2) return;
    const meu = ++pedido.current;
    setLendo(true);
    setErro(null);
    const inicio = performance.now();
    const sb = criarClienteNavegador();
    const ler = (i: Intervalo) =>
      lerPaginado<FichaDoComparativo>((de, ate, contar) =>
        sb
          .from("projetos_ficha")
          .select(COLUNAS_DO_COMPARATIVO, contar ? { count: "exact" } : undefined)
          .or(filtroDoComparativo(i))
          .order("id")
          .range(de, ate) as unknown as Resposta<FichaDoComparativo>
      );
    const [ra, rb] = await Promise.all([ler({ de: a1, ate: a2 }), ler({ de: b1, ate: b2 })]);
    if (meu !== pedido.current) return;
    setLendo(false);
    if (!ra.ok) return setErro(mensagemErroBanco(ra.erro, "Falha ao ler as fichas do período atual"));
    if (!rb.ok) return setErro(mensagemErroBanco(rb.erro, "Falha ao ler as fichas do ano anterior"));
    setTruncou(ra.truncou || rb.truncou);
    setDoBanco({ atual: ra.linhas, anterior: rb.linhas, fonte: "banco", ms: performance.now() - inicio, chave: `${a1}|${a2}|${b1}|${b2}` });
  }, [a1, a2, b1, b2]);

  const precisaDoBanco = ligado && decidido && !copiaPronta;

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (precisaDoBanco) void carregar();
  }, [precisaDoBanco, carregar]);
  const precisaDosVereditos = ligado && copiaPronta && vereditos === null;
  useEffect(() => {
    if (precisaDosVereditos) void lerVereditos();
  }, [precisaDosVereditos, lerVereditos]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const [feriados, setFeriados] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (!ligado || feriados) return;
    let vivo = true;
    void (async () => {
      const r = await criarClienteNavegador().from("projetos_feriado").select("dia");
      if (vivo && !r.error) setFeriados(new Set(feriadosDoEngenharia((r.data ?? []) as { dia: string }[])));
    })();
    return () => {
      vivo = false;
    };
  }, [ligado, feriados]);

  const leitura = copiaPronta ? daCopia : doBanco?.chave === chave ? doBanco : null;
  return {
    leitura,
    feriados,
    lendo: copiaPronta ? vereditos === null : lendo || !decidido,
    truncou: !copiaPronta && truncou,
    erro,
  };
}

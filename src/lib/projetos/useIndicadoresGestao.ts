"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { lerPaginado } from "@/lib/supabase/paginar";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import { NA_PROGRAMACAO } from "./fila";
import { feriadosDoEngenharia } from "./feriados";
import {
  chaveDaMae,
  filtroDasEntregues,
  type FichaDoIndicador,
  type Intervalo,
  type RepeticaoDoIndicador,
} from "./indicadoresGestao";

const COLUNAS = "id,ficha,versao,seq,estado,cliente,entrada_em,eng_fim,eng_veredito,enviada_em,eng_responsavel" as const;

type Resposta<T> = PromiseLike<{
  data: T[] | null;
  error: { code?: string; message: string } | null;
  count: number | null;
}>;

export interface FotoDeAgora {
  abertas: FichaDoIndicador[];
  repeticoes: RepeticaoDoIndicador[];

  clienteDaMae: Map<string, string | null>;
  feriados: Set<string>;
}

export function useIndicadoresGestao(intervalo: Intervalo | null, ligado = true) {
  const [foto, setFoto] = useState<FotoDeAgora | null>(null);
  const [entregues, setEntregues] = useState<FichaDoIndicador[] | null>(null);
  const [lendoEntregues, setLendoEntregues] = useState(false);
  const [truncou, setTruncou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pedido = useRef(0);

  const carregarFoto = useCallback(async () => {
    const sb = criarClienteNavegador();
    const [abertas, reps, fer] = await Promise.all([
      lerPaginado<FichaDoIndicador>((de, ate, contar) =>
        sb
          .from("projetos_ficha")
          .select(COLUNAS, contar ? { count: "exact" } : undefined)
          .in("estado", NA_PROGRAMACAO)
          .order("ficha")
          .order("id")
          .range(de, ate) as unknown as Resposta<FichaDoIndicador>
      ),

      lerPaginado<RepeticaoDoIndicador>((de, ate, contar) =>
        sb
          .from("projetos_repeticao")
          .select("*", contar ? { count: "exact" } : undefined)
          .order("entrada_em")
          .order("id")
          .range(de, ate) as unknown as Resposta<RepeticaoDoIndicador>
      ),
      sb.from("projetos_feriado").select("dia"),
    ]);
    if (!abertas.ok) return setErro(mensagemErroBanco(abertas.erro, "Falha ao ler a carteira da engenharia"));
    if (!reps.ok) return setErro(mensagemErroBanco(reps.erro, "Falha ao ler as repetições"));
    if (fer.error) return setErro(mensagemErroBanco(fer.error, "Falha ao ler os feriados"));

    const clienteDaMae = new Map<string, string | null>();
    const numeros = [...new Set(reps.linhas.map((r) => r.ficha))];
    if (numeros.length > 0) {
      const maes = await sb.from("projetos_ficha").select("ficha,versao,seq,cliente").in("ficha", numeros);
      if (maes.error) return setErro(mensagemErroBanco(maes.error, "Falha ao ler as fichas das repetições"));
      for (const m of maes.data ?? []) clienteDaMae.set(chaveDaMae(m), m.cliente);
    }
    setFoto({
      abertas: abertas.linhas,
      repeticoes: reps.linhas,
      clienteDaMae,

      feriados: new Set(feriadosDoEngenharia(fer.data ?? [])),
    });
  }, []);

  const de = intervalo?.de ?? null;
  const ate = intervalo?.ate ?? null;
  const carregarEntregues = useCallback(async () => {
    if (!de || !ate) return;
    const meu = ++pedido.current;
    setLendoEntregues(true);
    const sb = criarClienteNavegador();
    const r = await lerPaginado<FichaDoIndicador>((a, b, contar) =>
      sb
        .from("projetos_ficha")
        .select(COLUNAS, contar ? { count: "exact" } : undefined)
        .or(filtroDasEntregues({ de, ate }))
        .order("ficha")
        .order("id")
        .range(a, b) as unknown as Resposta<FichaDoIndicador>
    );
    if (meu !== pedido.current) return;
    setLendoEntregues(false);
    if (!r.ok) return setErro(mensagemErroBanco(r.erro, "Falha ao ler as variantes entregues"));
    setTruncou(r.truncou);
    setEntregues(r.linhas);
  }, [de, ate]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (ligado) void carregarFoto();
  }, [ligado, carregarFoto]);
  useEffect(() => {
    if (ligado) void carregarEntregues();
  }, [ligado, carregarEntregues]);

  /* eslint-enable react-hooks/set-state-in-effect */
  return { foto, entregues, lendoEntregues, truncou, erro };
}

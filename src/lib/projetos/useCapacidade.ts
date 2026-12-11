"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { chaveDaFicha, type Capacidade, type FichaNaFila } from "./diasDaFila";

import { conferirEscrita, faltaTabela, faltaColuna } from "@/lib/supabase/erros";

export const CAPACIDADE_PADRAO = 12;

export interface ExcecaoDoDia {
  dia: string;
  projetos: number;
  nota: string | null;
}

export function useCapacidade() {
  const [padrao, setPadrao] = useState(CAPACIDADE_PADRAO);
  const [excecoes, setExcecoes] = useState<ExcecaoDoDia[]>([]);
  const [cortes, setCortes] = useState<Set<string>>(new Set());
  const [carregado, setCarregado] = useState(false);
  const [faltaMigracao, setFaltaMigracao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const sb = criarClienteNavegador();
    const [cap, cor] = await Promise.all([
      sb.from("projetos_capacidade").select("dia, projetos, nota"),

      sb.from("projetos_corte_do_dia").select("ficha, versao, seq, repeticao"),
    ]);

    const cortesLidos =
      cor.error && faltaColuna(cor.error.code)
        ? await sb.from("projetos_corte_do_dia").select("ficha, versao, seq")
        : cor;

    if (
      (cap.error && faltaTabela(cap.error.code)) ||
      (cortesLidos.error && faltaTabela(cortesLidos.error.code))
    ) {
      setFaltaMigracao(true);
      setCarregado(true);
      return;
    }

    if (cap.error || cortesLidos.error) {
      setErro(cap.error?.message ?? cortesLidos.error?.message ?? "erro ao ler a capacidade");
      setCarregado(true);
      return;
    }

    const linhas = (cap.data ?? []) as { dia: string | null; projetos: number; nota: string | null }[];
    const oPadrao = linhas.find((l) => l.dia === null);
    setPadrao(oPadrao ? Number(oPadrao.projetos) : CAPACIDADE_PADRAO);
    setExcecoes(
      linhas
        .filter((l) => l.dia !== null)
        .map((l) => ({ dia: String(l.dia), projetos: Number(l.projetos), nota: l.nota }))
        .sort((a, b) => a.dia.localeCompare(b.dia))
    );
    setCortes(
      new Set(
        ((cortesLidos.data ?? []) as FichaNaFila[]).map((c) =>
          chaveDaFicha({ ficha: c.ficha, versao: c.versao, seq: c.seq, repeticao: c.repeticao })
        )
      )
    );
    setErro(null);
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const capacidade: Capacidade = useMemo(
    () => ({ padrao, excecoes: new Map(excecoes.map((e) => [e.dia, e.projetos])) }),
    [padrao, excecoes]
  );

  const salvarCapacidade = useCallback(
    async (dia: string | null, projetos: number, nota?: string | null): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const { error } = await sb
        .from("projetos_capacidade")
        .upsert({ dia, projetos, nota: nota ?? null, atualizado_em: new Date().toISOString() }, {
          onConflict: "empresa_id,dia",
        });
      if (error) return error.message;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const apagarExcecao = useCallback(
    async (dia: string): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const r = await sb.from("projetos_capacidade").delete().eq("dia", dia).select("id");
      const problema = conferirEscrita(r, "voltar o dia ao padrão");
      if (problema) return problema;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const alternarCorte = useCallback(
    async (f: FichaNaFila, diaCalculado: string | null): Promise<string | null> => {
      const chave = chaveDaFicha(f);
      const tinha = cortes.has(chave);
      setCortes((atual) => {
        const novo = new Set(atual);
        if (tinha) novo.delete(chave);
        else novo.add(chave);
        return novo;
      });
      const sb = criarClienteNavegador();

      const rep = f.repeticao ?? null;
      const chaveDaLinha = () =>
        sb.from("projetos_corte_do_dia").delete().eq("ficha", f.ficha).eq("versao", f.versao).eq("seq", f.seq);

      let r = tinha
        ? await (rep === null ? chaveDaLinha().is("repeticao", null) : chaveDaLinha().eq("repeticao", rep))
        : await sb.from("projetos_corte_do_dia").insert({
            ficha: f.ficha,
            versao: f.versao,
            seq: f.seq,
            repeticao: rep,
            dia_calculado: diaCalculado,
          });

      if (r.error && faltaColuna(r.error.code)) {
        if (rep !== null) {
          await recarregar();
          return "Marcar o dia numa repetição precisa da migração 160 (supabase/160-corte-do-dia-na-repeticao.sql).";
        }
        r = tinha
          ? await chaveDaLinha()
          : await sb.from("projetos_corte_do_dia").insert({
              ficha: f.ficha,
              versao: f.versao,
              seq: f.seq,
              dia_calculado: diaCalculado,
            });
      }
      if (r.error) {
        await recarregar();
        return r.error.message;
      }
      return null;
    },
    [cortes, recarregar]
  );

  return {
    padrao,
    excecoes,
    cortes,
    capacidade,
    carregado,
    faltaMigracao,
    erro,
    recarregar,
    salvarCapacidade,
    apagarExcecao,
    alternarCorte,
  };
}

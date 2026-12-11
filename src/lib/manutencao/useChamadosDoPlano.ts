"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import type { ChamadoDoPlano } from "./planoDoMes";

const PAGINA = 1000;

export function useChamadosDoPlano() {
  const [chamados, setChamados] = useState<ChamadoDoPlano[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const sb = criarClienteNavegador();
      const linhas: ChamadoDoPlano[] = [];
      for (let de = 0; ; de += PAGINA) {
        const { data, error } = await sb
          .from("manutencao_chamados")
          .select("id, estado, aberto_em, tecnico, plano_id, plano_ano, plano_mes")
          .not("plano_mes", "is", null)
          .order("id", { ascending: true })
          .range(de, de + PAGINA - 1);
        if (!vivo) return;
        if (error) {
          setErro(mensagemErroBanco(error, "Falha ao ler as preventivas já geradas"));
          setCarregado(true);
          return;
        }
        for (const l of (data ?? []) as Omit<ChamadoDoPlano, "plano_ids">[]) linhas.push({ ...l, plano_ids: null });
        if (!data || data.length < PAGINA) break;
      }

      const agrupados = await sb.from("manutencao_chamados").select("id, plano_ids").not("plano_ids", "is", null).range(0, 4999);
      if (!vivo) return;
      if (!agrupados.error) {
        const porId = new Map(((agrupados.data ?? []) as { id: string; plano_ids: string[] | null }[]).map((l) => [l.id, l.plano_ids]));
        for (const l of linhas) l.plano_ids = porId.get(l.id) ?? null;
      }
      setChamados(linhas);
      setErro(null);
      setCarregado(true);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  return { chamados, carregado, erro };
}

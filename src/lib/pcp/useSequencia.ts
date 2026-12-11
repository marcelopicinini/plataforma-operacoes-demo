"use client";

import type { ConcluidaPeloPcp } from "./concluidaPeloPcp";
import { ordenarPelaSequencia } from "./ordemPublicada";
import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";
import type { ItemProgramacao, MaquinaProgramacao } from "./parse";
import { paraOperacao } from "./linhaDaSequencia";

export interface OperacaoSequencia {
  id: string;
  op: string;
  seq: number;
  centro: string;
  descricao: string;
  item: string;
  cliente: string;
  ferramenta: string;
  qtd: number;
  dtTermino: string;
  posicao: number;

  estado: "nova" | "sequenciada" | "concluida";
  fixada: boolean;
  origem: "erp" | "sugerida" | "manual";

  roteiroMudouEm?: string | null;

  criadoEm?: string | null;

  naoAntesDe?: string | null;
}

export async function lerMarcasDaFila(supabase: ReturnType<typeof criarClienteNavegador>): Promise<Map<string, string>> {
  const r = await supabase.from("sequencia_pcp").select("id, nao_antes_de").not("nao_antes_de", "is", null).neq("estado", "concluida").limit(5000);
  if (r.error) return new Map();
  return new Map(((r.data ?? []) as { id: string; nao_antes_de: string }[]).map((x) => [String(x.id), x.nao_antes_de]));
}

export interface OperacaoParaGravar {
  op: string;
  seq: number;
  centro: string;
  descricao: string;
  item?: string;
  cliente?: string;
  ferramenta?: string;
  qtd?: number;
  dtTermino?: string;
  posicao?: number;
  estado?: "nova" | "sequenciada";
  fixada?: boolean;
  origem?: "erp" | "sugerida" | "manual";
}

type LinhaSequencia = Record<string, unknown>;

export { paraOperacao };

function paraLinha(o: OperacaoParaGravar) {
  return {
    op: o.op,
    seq: o.seq,
    centro: o.centro,
    descricao: o.descricao,
    item: o.item ?? null,
    cliente: o.cliente ?? null,
    ferramenta: o.ferramenta ?? null,
    qtd: o.qtd ?? null,
    dt_termino: o.dtTermino ?? null,
    posicao: o.posicao ?? 0,
    estado: o.estado ?? "nova",
    fixada: o.fixada ?? false,
    origem: o.origem ?? "erp",
  };
}

export function useSequencia() {
  const [operacoes, setOperacoes] = useState<OperacaoSequencia[]>([]);

  const [concluidasPeloPcp, setConcluidasPeloPcp] = useState<ConcluidaPeloPcp[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();

    const linhas: LinhaSequencia[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await supabase
        .from("sequencia_pcp")
        .select(
          "id, op, seq, centro, descricao, item, cliente, ferramenta, qtd, dt_termino, posicao, estado, fixada, origem, roteiro_mudou_em, criado_em"
        )

        .neq("estado", "concluida")
        .order("centro", { ascending: true })
        .order("posicao", { ascending: true })
        .range(de, de + 999);
      if (error) {
        setErro(error.message);
        setCarregado(true);
        return;
      }
      linhas.push(...((data ?? []) as LinhaSequencia[]));
      if ((data ?? []).length < 1000) break;
    }
    const marcas = await lerMarcasDaFila(supabase);
    setOperacoes(linhas.map(paraOperacao).map((o) => (marcas.has(o.id) ? { ...o, naoAntesDe: marcas.get(o.id)! } : o)));

    const desde = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const c = await supabase
      .from("sequencia_pcp")
      .select("id, op, seq, centro, concluida_em")
      .eq("estado", "concluida")
      .eq("concluida_por", "pcp")
      .gte("concluida_em", desde)
      .limit(2000);
    setConcluidasPeloPcp(
      c.error
        ? []
        : ((c.data ?? []) as { id: string; op: string; seq: number; centro: string; concluida_em: string }[]).map((x) => ({
            id: x.id,
            op: x.op,
            seq: x.seq,
            centro: x.centro,
            concluidaEm: x.concluida_em,
          }))
    );
    setErro(null);
    setCarregado(true);
  }, []);

  const concluirPeloPcp = useCallback(
    async (ids: string[]): Promise<string | null> => {
      if (!ids.length) return null;
      const r = await criarClienteNavegador()
        .from("sequencia_pcp")
        .update({ estado: "concluida", concluida_em: new Date().toISOString(), concluida_por: "pcp" })
        .in("id", ids)
        .select("id");
      if (r.error) {
        return r.error.code === "23514"
          ? "O banco ainda não aceita a conclusão pelo PCP: rode a migração 242."
          : `Não concluí: ${r.error.message}`;
      }
      if (!(r.data ?? []).length) return "Não concluí: o banco não achou a etapa (a sessão pode ter vencido; recarregue a página).";
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const reabrirConcluida = useCallback(
    async (id: string): Promise<string | null> => {
      const r = await criarClienteNavegador()
        .from("sequencia_pcp")
        .update({ estado: "sequenciada", concluida_em: null, concluida_por: null })
        .eq("id", id)
        .eq("concluida_por", "pcp")
        .select("id");
      if (r.error) return `Não reabri: ${r.error.message}`;
      if (!(r.data ?? []).length) return "Não reabri: a etapa já não estava concluída pelo PCP.";
      await recarregar();
      return null;
    },
    [recarregar]
  );

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const sequenciadas = useMemo(
    () => operacoes.filter((o) => o.estado === "sequenciada"),
    [operacoes]
  );

  const novas = useMemo(
    () => operacoes.filter((o) => o.estado === "nova"),
    [operacoes]
  );

  const maquinas = useMemo<MaquinaProgramacao[]>(() => {
    const porCentro = new Map<string, OperacaoSequencia[]>();
    for (const o of sequenciadas) {
      if (!porCentro.has(o.centro)) porCentro.set(o.centro, []);
      porCentro.get(o.centro)!.push(o);
    }
    return [...porCentro.entries()]
      .map(([centro, lista]) => {
        lista.sort((a, b) => a.posicao - b.posicao);
        const itens: ItemProgramacao[] = lista.map((o) => ({
          cliente: o.cliente,
          op: o.op,
          seq: String(o.seq),
          dtTermino: o.dtTermino,
          item: o.item,
          ferramenta: o.ferramenta,

          referencia: "",
          qtdPrev: o.qtd,
          erpInicio: "",
          erpFim: "",
          ...(o.naoAntesDe ? { naoAntesDe: o.naoAntesDe } : {}),
        }));
        return { centro, descricao: lista[0].descricao, itens };
      })
      .sort((a, b) => a.descricao.localeCompare(b.descricao));
  }, [sequenciadas]);

  const gravar = useCallback(
    async (lista: OperacaoParaGravar[]) => {
      if (lista.length === 0) return null;
      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("sequencia_pcp")
        .upsert(lista.map(paraLinha), { onConflict: "empresa_id,op,seq" });
      if (error) return error.message;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const atualizar = useCallback(
    async (
      mudancas: { id: string; posicao?: number; estado?: string; fixada?: boolean; origem?: string }[]
    ) => {
      if (mudancas.length === 0) return null;
      const porId = new Map(operacoes.map((o) => [o.id, o]));
      const linhas = [];
      for (const m of mudancas) {
        const base = porId.get(m.id);
        if (!base) continue;
        linhas.push({
          id: base.id,
          op: base.op,
          seq: base.seq,
          centro: base.centro,
          descricao: base.descricao,
          item: base.item || null,
          cliente: base.cliente || null,
          ferramenta: base.ferramenta || null,
          qtd: base.qtd,
          dt_termino: base.dtTermino || null,
          posicao: m.posicao ?? base.posicao,
          estado: m.estado ?? base.estado,
          fixada: m.fixada ?? base.fixada,
          origem: m.origem ?? base.origem,
        });
      }
      if (linhas.length === 0) return null;
      const supabase = criarClienteNavegador();

      const r = await supabase
        .from("sequencia_pcp")
        .upsert(linhas, { onConflict: "id" })
        .select("id");
      const problema = conferirEscrita(r, "gravar a ordem da fila");
      if (problema) return problema;
      await recarregar();
      return null;
    },
    [operacoes, recarregar]
  );

  const inserirNovas = useCallback(
    async (novas: OperacaoSequencia[]) => {
      if (novas.length === 0) return null;
      const supabase = criarClienteNavegador();

      const { error } = await supabase.from("sequencia_pcp").upsert(
        novas.map((o) => ({
          op: o.op,
          seq: o.seq,
          centro: o.centro,
          descricao: o.descricao,
          item: o.item || null,
          cliente: o.cliente || null,
          ferramenta: o.ferramenta || null,
          qtd: o.qtd,
          dt_termino: o.dtTermino || null,
          posicao: o.posicao,
          estado: "sequenciada",
          fixada: o.fixada,
          origem: o.origem,
        })),
        { onConflict: "empresa_id,op,seq" }
      );
      if (error) return error.message;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const remover = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return null;
      const supabase = criarClienteNavegador();
      const { error } = await supabase.from("sequencia_pcp").delete().in("id", ids);
      if (error) return error.message;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const fimDaFila = useCallback(
    (centro: string) => {
      const doCentro = sequenciadas.filter((o) => o.centro === centro);
      return doCentro.length
        ? Math.max(...doCentro.map((o) => o.posicao)) + 1
        : 0;
    },
    [sequenciadas]
  );

  const publicarNaProgramacao = useCallback(
    async (centrosAlvo?: string[]): Promise<string | null> => {

      const alvo = centrosAlvo?.length
        ? new Set(centrosAlvo.map((c) => c.trim().toUpperCase()))
        : null;
      const supabase = criarClienteNavegador();

      const quemSou = (await supabase.auth.getUser()).data.user?.id ?? null;
      const { data, error } = await supabase
        .from("programacao_pcp")
        .select("id, centro, descricao, itens");
      if (error) return error.message;

      const atuais = ((data ?? []) as {
        id: string;
        centro: string;
        descricao: string;
        itens: ItemProgramacao[];
      }[]).filter((m) => (alvo ? alvo.has(m.centro.trim().toUpperCase()) : true));

      const sequenciaFresca: OperacaoSequencia[] = [];
      for (let de = 0; ; de += 1000) {
        const { data: pagina, error: erroSeq } = await supabase
          .from("sequencia_pcp")
          .select(
            "id, op, seq, centro, descricao, item, cliente, ferramenta, qtd, dt_termino, posicao, estado, fixada, origem, roteiro_mudou_em, criado_em"
          )
          .neq("estado", "concluida")
          .order("centro", { ascending: true })
          .order("posicao", { ascending: true })
          .range(de, de + 999);
        if (erroSeq) return erroSeq.message;
        for (const l of (pagina ?? []) as LinhaSequencia[]) sequenciaFresca.push(paraOperacao(l));
        if ((pagina ?? []).length < 1000) break;
      }

      const marcasFrescas = await lerMarcasDaFila(supabase);
      for (const o of sequenciaFresca) if (marcasFrescas.has(o.id)) o.naoAntesDe = marcasFrescas.get(o.id)!;

      const reordenadas = ordenarPelaSequencia(
        atuais.map((m) => ({
          centro: m.centro,
          descricao: m.descricao,
          itens: Array.isArray(m.itens) ? m.itens : [],
        })),
        sequenciaFresca
      );

      for (let i = 0; i < atuais.length; i++) {
        const nova = reordenadas[i];
        const antiga = atuais[i];
        const mudou =
          nova.itens.length !== antiga.itens.length ||
          nova.itens.some(
            (it, k) => it.op !== antiga.itens[k]?.op || it.seq !== antiga.itens[k]?.seq || (it.naoAntesDe ?? null) !== (antiga.itens[k]?.naoAntesDe ?? null)
          );
        if (!mudou) continue;

        const carimbo = {
          itens: nova.itens,
          publicado_em: new Date().toISOString(),
          publicado_por: quemSou,
        };

        let gravou = await supabase
          .from("programacao_pcp")
          .update(carimbo)
          .eq("id", antiga.id)
          .select("id");

        if (gravou.error?.code === "PGRST204") {
          gravou = await supabase
            .from("programacao_pcp")
            .update({ itens: nova.itens })
            .eq("id", antiga.id)
            .select("id");
        }

        const problema = conferirEscrita(gravou, `publicar a ordem da máquina ${antiga.centro}`);
        if (problema) return problema;
      }
      return null;
    },
    []
  );

  const marcarPassaAPartirDe = useCallback(
    async (id: string, quando: string | null): Promise<string | null> => {
      const alvo = operacoes.find((o) => o.id === id);
      if (!alvo) return "A etapa sumiu da fila. Recarregue a tela.";
      const supabase = criarClienteNavegador();
      const r = await supabase.from("sequencia_pcp").update({ nao_antes_de: quando }).eq("id", id).select("id");
      if (r.error && (r.error.code === "42703" || r.error.code === "PGRST204"))
        return "Falta rodar a migração 262 (supabase/262-sequencia-passa-a-partir-de.sql) para gravar a data marcada.";
      const problema = conferirEscrita(r, "marcar a data da etapa");
      if (problema) return problema;
      await recarregar();
      return publicarNaProgramacao([alvo.centro]);
    },
    [operacoes, recarregar, publicarNaProgramacao]
  );

  return {
    operacoes,
    marcarPassaAPartirDe,
    concluidasPeloPcp,
    concluirPeloPcp,
    reabrirConcluida,
    sequenciadas,
    novas,
    maquinas,
    carregado,
    erro,
    recarregar,
    gravar,
    atualizar,
    inserirNovas,
    remover,
    fimDaFila,
    publicarNaProgramacao,
  };
}

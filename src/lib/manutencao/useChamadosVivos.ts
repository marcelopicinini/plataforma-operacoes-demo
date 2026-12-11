"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import type { ChamadoVivo, EstadoChamado } from "./chamadoVivo";

interface LinhaCrua {
  id: string;
  origem: string;
  origem_id: string | null;
  aberto_em: string | null;
  solicitante: string | null;
  setor: string | null;
  local: string | null;
  descricao: string | null;
  urgencia: string | null;
  tipo: string | null;
  data_programada: string | null;
  estado: EstadoChamado;
  iniciado_em: string | null;
  aguardando_o_que: string | null;
  aguardando_desde: string | null;
  realizado_em: string | null;
  servico_realizado: string | null;
  custo_estimado: number | string | null;
  tecnico: string | null;
  fechado_em: string | null;
  criado_em: string | null;

  horas_trabalhadas?: number | string | null;

  tecnico_em?: string | null;

  tecnicos_apoio?: string[] | null;
}

const data = (s: string | null) => (s ? new Date(s) : null);

export function converter(l: LinhaCrua): ChamadoVivo {
  return {
    id: l.id,
    origem: l.origem,
    origemId: l.origem_id,
    abertoEm: data(l.aberto_em),
    solicitante: l.solicitante ?? "",
    setor: l.setor ?? "",
    local: l.local ?? "",
    descricao: l.descricao ?? "",
    urgencia: l.urgencia ?? "",
    tipo: l.tipo ?? "",
    dataProgramada: data(l.data_programada),
    estado: l.estado,
    iniciadoEm: data(l.iniciado_em),
    aguardandoOQue: l.aguardando_o_que,
    aguardandoDesde: data(l.aguardando_desde),
    realizadoEm: data(l.realizado_em),
    servicoRealizado: l.servico_realizado,

    custoEstimado: l.custo_estimado === null ? null : Number(l.custo_estimado),
    tecnico: l.tecnico,
    tecnicosApoio: Array.isArray(l.tecnicos_apoio) ? l.tecnicos_apoio : [],
    fechadoEm: data(l.fechado_em),
    criadoEm: data(l.criado_em),
    horasTrabalhadas:
      l.horas_trabalhadas === null || l.horas_trabalhadas === undefined
        ? null
        : Number(l.horas_trabalhadas),
    tecnicoEm: data(l.tecnico_em ?? null),
  };
}

const COLUNAS_BASE =
  "id, origem, origem_id, aberto_em, solicitante, setor, local, descricao, " +
  "urgencia, tipo, data_programada, estado, iniciado_em, aguardando_o_que, " +
  "aguardando_desde, realizado_em, servico_realizado, custo_estimado, " +
  "tecnico, fechado_em, criado_em";

const COLUNAS_NOVAS = ["horas_trabalhadas", "tecnico_em", "tecnicos_apoio"];
export const COLUNAS_COMPLETAS = `${COLUNAS_BASE}, ${COLUNAS_NOVAS.join(", ")}`;

const CODIGOS_COLUNA_AUSENTE = ["42703", "PGRST204"];

const colunaAusente = (e: { code?: string } | null) =>
  e?.code !== undefined && CODIGOS_COLUNA_AUSENTE.includes(e.code);

export async function gravarMudanca(id: string, mudanca: Record<string, unknown>): Promise<string | null> {
  const supabase = criarClienteNavegador();
  const escrever = (m: Record<string, unknown>) =>
    supabase
      .from("manutencao_chamados")
      .update({ ...m, atualizado_em: new Date().toISOString() })
      .eq("id", id);

  let { error } = await escrever(mudanca);

  if (colunaAusente(error) && COLUNAS_NOVAS.some((c) => c in mudanca)) {
    const semNovas = Object.fromEntries(
      Object.entries(mudanca).filter(([chave]) => !COLUNAS_NOVAS.includes(chave))
    );
    ({ error } = await escrever(semNovas));
  }

  if (error) return mensagemErroBanco(error, "Não consegui gravar");
  return null;
}

export function useChamadosVivos() {
  const [chamados, setChamados] = useState<ChamadoVivo[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();

    const PAGINA = 1000;
    const buscar = (colunas: string) => {
      const pedaco = (de: number) =>
        supabase
          .from("manutencao_chamados")
          .select(colunas)
          .order("aberto_em", { ascending: false, nullsFirst: false })

          .order("id", { ascending: true })
          .range(de, de + PAGINA - 1);

      return (async () => {
        const todas: unknown[] = [];
        for (let de = 0; ; de += PAGINA) {
          const { data: p, error: e } = await pedaco(de);
          if (e) return { data: null, error: e };
          todas.push(...(p ?? []));
          if (!p || p.length < PAGINA) break;
        }
        return { data: todas, error: null };
      })();
    };

    let { data: linhas, error } = await buscar(COLUNAS_COMPLETAS);

    if (colunaAusente(error)) {
      ({ data: linhas, error } = await buscar(COLUNAS_BASE));
    }

    if (error) setErro(mensagemErroBanco(error, "Falha ao carregar os chamados"));
    else {
      setErro(null);
      setChamados((linhas as unknown as LinhaCrua[]).map(converter));
    }
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const gravar = useCallback(
    async (id: string, mudanca: Record<string, unknown>): Promise<string | null> => {
      const erro = await gravarMudanca(id, mudanca);
      if (erro) return erro;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  return useMemo(
    () => ({ chamados, carregado, erro, recarregar, gravar }),
    [chamados, carregado, erro, recarregar, gravar]
  );
}

const CHAVE = "manutencao.tecnico";

export function useTecnicoAtual() {
  const [tecnico, setTecnico] = useState<string | null>(null);
  const [carregado, setCarregado] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTecnico(window.localStorage.getItem(CHAVE));
    } catch {

    }
    setCarregado(true);
  }, []);

  const escolher = useCallback((nome: string | null) => {
    setTecnico(nome);
    try {
      if (nome) window.localStorage.setItem(CHAVE, nome);
      else window.localStorage.removeItem(CHAVE);
    } catch {

    }
  }, []);

  return { tecnico, escolher, carregado };
}

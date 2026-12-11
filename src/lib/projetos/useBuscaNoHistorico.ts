"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { registrarNaTela, registrarSeLento } from "@/lib/telemetria/registrarNaTela";
import { combinaBusca, filtrosDaBusca, SEM_COLUNA_DE_BUSCA, termosDaBusca } from "./historicoProjetos";
import type { Estado, Ficha } from "./tipos";

export const MINIMO_DE_LETRAS = 3;

export const ESPERA_DA_DIGITACAO_MS = 600;

export const FICHAS_POR_VEZ = 200;

export interface OpcoesDaBuscaNoHistorico {

  de?: string;
  ate?: string;

  estados?: readonly Estado[];

  porVez?: number;

  colunas?: string;

  ligado?: boolean;

  tela?: string;
}

export interface ResultadoDaBusca {
  fichas: Ficha[];

  total: number;
}

export function useBuscaNoHistorico(busca: string, opcoes: OpcoesDaBuscaNoHistorico = {}) {
  const { de = "", ate = "", estados, porVez = FICHAS_POR_VEZ, colunas = "*", ligado = true, tela = "projetos.historico" } = opcoes;
  const ativa = ligado && (busca.trim().length >= MINIMO_DE_LETRAS || de !== "" || ate !== "");
  const chaveEstados = estados ? estados.join(",") : "";
  const chave = ativa ? `${busca.trim()}|${de}|${ate}|${chaveEstados}|${colunas}` : "";

  const [resultado, setResultado] = useState<(ResultadoDaBusca & { chave: string; parcial?: boolean }) | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [faltaMigracao, setFaltaMigracao] = useState(false);
  const [carregandoMais, setCarregandoMais] = useState(false);

  const [pedidoDeMais, setPedidoDeMais] = useState<{ chave: string; limite: number } | null>(null);
  const limite = pedidoDeMais && pedidoDeMais.chave === chave ? pedidoDeMais.limite : porVez;
  const pedido = useRef(0);
  const controle = useRef<AbortController | null>(null);

  const buscar = useCallback(
    async (quantas: number) => {
      if (!chave) return;
      const meu = ++pedido.current;

      controle.current?.abort();
      const ctrl = new AbortController();
      controle.current = ctrl;
      const sb = criarClienteNavegador();
      const lista = chaveEstados ? (chaveEstados.split(",") as Estado[]) : null;
      const inicio = Date.now();
      const procurar = async (colunaUnica: boolean) => {
        let q = sb.from("projetos_ficha").select(colunas);
        for (const f of filtrosDaBusca(busca, colunaUnica)) q = q.or(f);
        if (de) q = q.gte("entrada_em", de);
        if (ate) q = q.lte("entrada_em", ate);
        if (lista) q = q.in("estado", lista);

        return q
          .order("ficha", { ascending: false })
          .order("id", { ascending: true })
          .range(0, quantas)
          .abortSignal(ctrl.signal);
      };

      if (quantas === porVez) {
        const numero = busca.trim().split(/\s+/).find((t) => /^\d{4,6}$/.test(t));
        if (numero) {
          let q = sb.from("projetos_ficha").select(colunas).eq("ficha", Number(numero));
          if (de) q = q.gte("entrada_em", de);
          if (ate) q = q.lte("entrada_em", ate);
          if (lista) q = q.in("estado", lista);
          const exata = await q.order("id", { ascending: true }).abortSignal(ctrl.signal);
          if (meu !== pedido.current) return;
          if (!exata.error) {
            const achadas = ((exata.data ?? []) as unknown as Ficha[]).filter((f) => combinaBusca(f, busca));
            if (achadas.length) setResultado({ chave, fichas: achadas, total: achadas.length, parcial: true });
          }
        }
      }

      const pelaFuncao = await sb
        .rpc("buscar_fichas_do_eng", {
          p_termos: termosDaBusca(busca),
          p_de: de || null,
          p_ate: ate || null,
          p_estados: lista,
          p_limite: quantas + 1,
        })
        .select(colunas)
        .abortSignal(ctrl.signal);
      const semFuncao = !!pelaFuncao.error && (pelaFuncao.error.code === "PGRST202" || pelaFuncao.error.code === "42883");
      let r = semFuncao ? await procurar(true) : (pelaFuncao as unknown as Awaited<ReturnType<typeof procurar>>);
      const semColuna = !!r.error && r.error.code === SEM_COLUNA_DE_BUSCA;
      if (semColuna) r = await procurar(false);
      if (meu !== pedido.current) return;
      setCarregandoMais(false);
      setFaltaMigracao(semColuna);
      if (r.error) {

        setErro(semColuna ? null : r.error.message);

        setResultado((ant) => (ant && ant.chave === chave && ant.parcial ? { ...ant, parcial: false } : { chave, fichas: [], total: 0 }));
        if (!semColuna) void registrarNaTela({ tela, tipo: "erro", mensagem: r.error.message, ms: Date.now() - inicio, detalhe: { acao: "busca", busca: busca.trim().slice(0, 60), de, ate, quantas } });
        return;
      }
      const linhas = (r.data ?? []) as unknown as Ficha[];
      const temMais = linhas.length > quantas;
      setErro(null);
      setResultado({ chave, fichas: temMais ? linhas.slice(0, quantas) : linhas, total: temMais ? Number.POSITIVE_INFINITY : linhas.length });

      registrarSeLento(tela, inicio, { acao: "busca", busca: busca.trim().slice(0, 60), de, ate, quantas, linhas: linhas.length, pelaFuncao: !semFuncao });
    },
    [chave, busca, de, ate, chaveEstados, colunas, tela, porVez]
  );

  useEffect(() => {

    const t = setTimeout(() => void buscar(porVez), ESPERA_DA_DIGITACAO_MS);
    return () => clearTimeout(t);
  }, [buscar, porVez]);

  useEffect(() => () => controle.current?.abort(), []);

  const atual = resultado && resultado.chave === chave ? resultado : null;

  const carregarMais = useCallback(() => {
    if (!chave) return;
    const n = limite + porVez;
    setPedidoDeMais({ chave, limite: n });
    setCarregandoMais(true);
    void buscar(n);
  }, [chave, limite, porVez, buscar]);

  return {

    ativa,

    resultado: ativa ? atual : null,

    procurando: ativa && !atual,

    refinando: ativa && !!atual?.parcial,

    carregandoMais: ativa && carregandoMais,
    erro: ativa ? erro : null,
    faltaMigracao,

    carregarMais,

    porVez,

    recarregar: () => buscar(limite),
  };
}

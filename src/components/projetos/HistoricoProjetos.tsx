"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { lerPaginado } from "@/lib/supabase/paginar";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { baixarPlanilha } from "@/lib/pcp/exportarPlanilha";
import {
  DESFECHOS,
  ESTADOS,
  nomeCompletoDoItem,
  nomeDaFicha,
  type Desfecho,
  type Estado,
  type Ficha,
} from "@/lib/projetos/tipos";
import { aplicarVeredito } from "@/lib/projetos/veredito";
import FichaNaJanela, { rotuloDoDesfecho, type AbaDaFicha } from "./FichaNaJanela";
import FiltroDoEndereco from "./FiltroDoEndereco";
import ComboBox from "@/components/ui/ComboBox";
import { Carregando } from "@/components/ui/base";
import { ROTULO_DO_MATERIAL, baseDoMaterial } from "@/lib/projetos/material";
import {
  DATAS_DA_FICHA,
  FILTRO_VAZIO,
  corteDeDias,
  DIAS_DE_ABERTURA,
  filtrarHistorico,
  filtroDoEndereco,
  ordenarHistorico,
  resumoDoHistorico,
  situacaoDaFicha,
  SELECT_DA_LISTA,
  type ColunaHistorico,
  type FiltroHistorico,
} from "@/lib/projetos/historicoProjetos";
import { useOrdemDasColunas } from "@/lib/ui/ordemDasColunas";
import { MINIMO_DE_LETRAS, useBuscaNoHistorico } from "@/lib/projetos/useBuscaNoHistorico";
import { useCopiaDoHistorico } from "@/lib/projetos/useCopiaDoHistorico";
import { useTelaEstreita } from "@/lib/app/useTelaEstreita";
import { registrarNaTela, registrarSeLento } from "@/lib/telemetria/registrarNaTela";
import { dataBr } from "./comuns";
import {
  CAMPOS_EDITAVEIS,
  resumoDasMudancas,
  salvarEdicao,
  type CampoEditavel,
} from "@/lib/projetos/editarFicha";

async function lerFichaInteira(id: string): Promise<{ ok: true; ficha: Ficha } | { ok: false; erro: string }> {
  const inicio = Date.now();
  const { data, error } = await criarClienteNavegador().from("projetos_ficha").select("*").eq("id", id).maybeSingle();
  if (error || !data) {
    const erro = error?.message ?? "a ficha não voltou do banco";
    void registrarNaTela({ tela: "projetos.historico", tipo: "erro", mensagem: erro, ms: Date.now() - inicio, detalhe: { acao: "abrir ficha", id } });
    return { ok: false, erro };
  }
  return { ok: true, ficha: data as Ficha };
}

const COLUNAS: { id: ColunaHistorico; rotulo: string }[] = [
  { id: "ficha", rotulo: "Ficha" },
  { id: "cliente", rotulo: ROTULO_DO_MATERIAL.cliente },
  { id: "produto", rotulo: ROTULO_DO_MATERIAL.produto },
  { id: "geometria", rotulo: ROTULO_DO_MATERIAL.geometria },
  { id: "familia_base", rotulo: ROTULO_DO_MATERIAL.familia_base },
  { id: "variante_comercial", rotulo: ROTULO_DO_MATERIAL.variante_comercial },

  { id: "estado", rotulo: "Situação" },
  { id: "entrada_em", rotulo: "Entrada" },

  { id: "entrega_prevista", rotulo: "Pedida" },

  { id: "status_alterado_em", rotulo: "Alterado" },
];

const CELULA: Record<ColunaHistorico, (f: Ficha) => { classe: string; titulo?: string; dentro: ReactNode }> = {
  ficha: (f) => ({
    classe: "px-2 py-1 font-mono tabular-nums whitespace-nowrap text-slate-800 dark:text-slate-200",
    dentro: nomeDaFicha(f),
  }),
  cliente: (f) => ({ classe: "px-2 py-1 text-slate-700 dark:text-slate-300", dentro: f.cliente }),
  produto: (f) => ({ classe: "px-2 py-1 text-slate-600 dark:text-slate-400", dentro: f.produto }),
  geometria: (f) => ({ classe: "px-2 py-1 text-slate-600 dark:text-slate-400", dentro: f.geometria ?? "—" }),

  familia_base: (f) => ({
    classe: "px-2 py-1 text-slate-600 dark:text-slate-400",
    dentro: baseDoMaterial(f) || "—",
  }),
  variante_comercial: (f) => ({
    classe: "px-2 py-1 font-medium text-slate-800 dark:text-slate-200",
    dentro: f.variante_comercial,
  }),
  estado: (f) => ({ classe: "px-2 py-1 text-slate-600 dark:text-slate-400", dentro: situacaoDaFicha(f) }),
  entrada_em: (f) => ({
    classe: "px-2 py-1 tabular-nums whitespace-nowrap text-slate-500",
    dentro: dataBr(f.entrada_em),
  }),
  entrega_prevista: (f) => ({
    classe: "px-2 py-1 tabular-nums whitespace-nowrap text-slate-500",
    dentro: dataBr(f.data_solicitada ?? f.entrega_prevista),
  }),
  status_alterado_em: (f) => ({
    classe: "px-2 py-1 tabular-nums whitespace-nowrap text-slate-500",
    titulo: f.status_alterado_em ? "O desfecho desta ficha foi corrigido depois do retorno do cliente." : undefined,
    dentro: f.status_alterado_em ? dataBr(f.status_alterado_em.slice(0, 10)) : "—",
  }),
};

export default function HistoricoProjetos() {
  const acesso = useAcessoDaTela("projetos.historico", []);
  const [fichas, setFichas] = useState<Ficha[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [truncou, setTruncou] = useState(false);

  const params = useSearchParams();
  const doEndereco = params.toString();
  const [filtro, setFiltro] = useState<FiltroHistorico>(() => filtroDoEndereco(params));
  const [enderecoVisto, setEnderecoVisto] = useState(doEndereco);
  if (enderecoVisto !== doEndereco) {
    setEnderecoVisto(doEndereco);
    setFiltro(filtroDoEndereco(params));
  }
  const [coluna, setColuna] = useState<ColunaHistorico>("ficha");
  const [crescente, setCrescente] = useState(false);

  const [teto, setTeto] = useState(500);

  const colunas = useOrdemDasColunas("projetos.historico", COLUNAS.map((c) => c.id));
  const [arrumando, setArrumando] = useState(false);
  const naOrdem = useMemo(
    () => colunas.ordem.map((id) => COLUNAS.find((c) => c.id === id)!).filter(Boolean),
    [colunas.ordem]
  );

  const corte = useMemo(() => corteDeDias(DIAS_DE_ABERTURA), []);

  const carregar = useCallback(async () => {
    const sb = criarClienteNavegador();
    const inicio = Date.now();
    const r = await lerPaginado<Ficha>(
      (de, ate, contar) =>
        sb
          .from("projetos_ficha")
          .select(SELECT_DA_LISTA, contar ? { count: "exact" } : undefined)
          .gte("entrada_em", corte)
          .order("ficha", { ascending: false })
          .order("id", { ascending: true })
          .range(de, ate) as unknown as PromiseLike<{ data: Ficha[] | null; count?: number | null; error: { code?: string; message: string } | null }>,
      { maximoPaginas: 40 }
    );
    if (!r.ok) {
      setErro(r.erro.message);
      setCarregado(true);
      void registrarNaTela({ tela: "projetos.historico", tipo: "erro", mensagem: r.erro.message, ms: Date.now() - inicio, detalhe: { acao: "abrir", dias: DIAS_DE_ABERTURA } });
      return;
    }
    registrarSeLento("projetos.historico", inicio, { acao: "abrir", dias: DIAS_DE_ABERTURA, linhas: r.linhas.length });
    setTruncou(r.truncou);
    setFichas(r.linhas);
    setCarregado(true);
  }, [corte]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    carregar();
  }, [carregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const [completas, setCompletas] = useState<Map<string, Ficha>>(() => new Map());
  const [abrindo, setAbrindo] = useState<string | null>(null);
  async function abrirCompleta(id: string): Promise<Ficha | null> {
    const ja = completas.get(id);
    if (ja) return ja;
    setAbrindo(id);
    const r = await lerFichaInteira(id);
    setAbrindo(null);
    if (!r.ok) {
      setAvisoEdicao(`Não consegui abrir a ficha inteira: ${r.erro}. Tente de novo.`);
      return null;
    }
    const f = r.ficha;
    setCompletas((m) => new Map(m).set(id, f));
    return f;
  }
  function esquecerCompleta(id: string) {
    setCompletas((m) => {
      if (!m.has(id)) return m;
      const n = new Map(m);
      n.delete(id);
      return n;
    });
  }

  const estreita = useTelaEstreita();
  const copia = useCopiaDoHistorico({ automatico: !estreita });
  const copiaPronta = copia.fase === "pronta" && !!copia.fichas;
  const [verTudo, setVerTudo] = useState(false);

  const enviadaAtiva = !!(filtro.enviadaDe || filtro.enviadaAte);
  const [doEnvio, setDoEnvio] = useState<{ chave: string; fichas: Ficha[]; erro: string | null } | null>(null);
  const chaveDoEnvio = `${filtro.enviadaDe ?? ""}|${filtro.enviadaAte ?? ""}`;
  useEffect(() => {
    if (!enviadaAtiva || copiaPronta) return;
    let vivo = true;
    void (async () => {
      const sb = criarClienteNavegador();
      const r = await lerPaginado<Ficha>((de, ate, contar) => {
        let q = sb.from("projetos_ficha").select(SELECT_DA_LISTA, contar ? { count: "exact" } : undefined);
        if (filtro.enviadaDe) q = q.gte("enviada_em", filtro.enviadaDe);
        if (filtro.enviadaAte) q = q.lte("enviada_em", `${filtro.enviadaAte}T23:59:59`);
        return q.order("ficha", { ascending: false }).order("id", { ascending: true }).range(de, ate) as unknown as PromiseLike<{ data: Ficha[] | null; count?: number | null; error: { code?: string; message: string } | null }>;
      });
      if (!vivo) return;
      setDoEnvio({ chave: chaveDoEnvio, fichas: r.ok ? r.linhas : [], erro: r.ok ? null : r.erro.message });
    })();
    return () => {
      vivo = false;
    };
  }, [enviadaAtiva, copiaPronta, chaveDoEnvio, filtro.enviadaDe, filtro.enviadaAte]);
  const envioPronto = doEnvio && doEnvio.chave === chaveDoEnvio ? doEnvio : null;

  const buscaNoBanco = useBuscaNoHistorico(filtro.busca, { de: filtro.de, ate: filtro.ate, colunas: SELECT_DA_LISTA, tela: "projetos.historico", ligado: !copiaPronta && !enviadaAtiva });
  const doBanco = buscaNoBanco.resultado;
  const buscando = buscaNoBanco.procurando || (enviadaAtiva && !copiaPronta && !envioPronto);
  const faltaMigracao = buscaNoBanco.faltaMigracao;

  const buscaAtiva = buscaNoBanco.ativa;

  const buscaNaCopia = filtro.busca.trim().length >= MINIMO_DE_LETRAS || filtro.de !== "" || filtro.ate !== "" || enviadaAtiva;
  const fonte = useMemo(() => {
    if (copiaPronta) {
      const todas = copia.fichas ?? [];
      return verTudo || buscaNaCopia ? todas : todas.filter((x) => (x.entrada_em ?? "") >= corte);
    }
    if (enviadaAtiva) return envioPronto ? envioPronto.fichas : [];
    return doBanco ? doBanco.fichas : buscaAtiva ? [] : fichas;
  }, [copiaPronta, copia.fichas, verTudo, buscaNaCopia, corte, enviadaAtiva, envioPronto, doBanco, buscaAtiva, fichas]);

  const filtroAdiado = useDeferredValue(filtro);
  const filtradas = useMemo(() => filtrarHistorico(fonte, filtroAdiado), [fonte, filtroAdiado]);
  const ordenadas = useMemo(
    () => ordenarHistorico(filtradas, coluna, crescente),
    [filtradas, coluna, crescente]
  );
  const resumo = useMemo(() => resumoDoHistorico(filtradas), [filtradas]);
  const visiveis = ordenadas.slice(0, teto);

  function ordenarPor(c: ColunaHistorico) {
    if (c === coluna) setCrescente((v) => !v);
    else {
      setColuna(c);
      setCrescente(c !== "ficha" && c !== "entrada_em");
    }
  }

  const [editando, setEditando] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<Partial<Record<CampoEditavel, string>>>({});
  const [salvando, setSalvando] = useState(false);
  const [avisoEdicao, setAvisoEdicao] = useState<string | null>(null);

  const [aberta, setAberta] = useState<{ id: string; aba: AbaDaFicha } | null>(null);

  function fecharJanela() {
    setAberta(null);
    setEditando(null);
  }

  async function abrirJanela(daLista: Ficha, aba: AbaDaFicha) {

    setAvisoEdicao(null);
    if (aba === "corrigir") return abrirEdicao(daLista);
    if (await abrirCompleta(daLista.id)) setAberta({ id: daLista.id, aba });
  }

  function trocarAba(aba: AbaDaFicha) {
    if (!aberta) return;
    const f = completas.get(aberta.id);
    if (aba === "corrigir" && editando !== aberta.id && f) return void abrirEdicao(f);
    setAberta({ id: aberta.id, aba });
  }

  async function aplicar(f: Ficha, estado: Estado, extra: Parameters<typeof aplicarVeredito>[2]) {
    setSalvando(true);
    const falha = await aplicarVeredito(f, estado, extra);
    setSalvando(false);
    if (falha) {
      setAvisoEdicao(falha);
      return;
    }
    fecharJanela();
    esquecerCompleta(f.id);
    setAvisoEdicao(`Ficha ${nomeDaFicha(f)}: situação gravada como ${ESTADOS[estado].rotulo}.`);
    await Promise.all([carregar(), buscaNoBanco.recarregar(), copia.sincronizar()]);
  }

  async function abrirEdicao(daLista: Ficha) {
    setAvisoEdicao(null);

    const f = await abrirCompleta(daLista.id);
    if (!f) return;
    setEditando(f.id);
    setAberta({ id: f.id, aba: "corrigir" });
    const atual: Partial<Record<CampoEditavel, string>> = {};
    for (const c of CAMPOS_EDITAVEIS) {
      const v = (f as unknown as Record<string, unknown>)[c.id];
      atual[c.id] = v === null || v === undefined ? "" : String(v);
    }
    setRascunho(atual);
  }

  async function salvar(f: Ficha) {
    setSalvando(true);
    const { erro: falha, mudancas, irmas } = await salvarEdicao(f, rascunho);
    setSalvando(false);
    if (falha) {
      setAvisoEdicao(falha);
      return;
    }

    if (mudancas.length === 0) {
      fecharJanela();
      return;
    }
    setAvisoEdicao(
      `Ficha ${nomeDaFicha(f)} corrigida: ${resumoDasMudancas(mudancas)}` +
        (irmas > 0 ? `. A correção foi também para ${irmas === 1 ? "a outra linha" : `outras ${irmas} linhas`} da ficha ${f.ficha} que tinham o mesmo valor (versões e famílias).` : "")
    );
    fecharJanela();
    esquecerCompleta(f.id);
    await Promise.all([carregar(), buscaNoBanco.recarregar(), copia.sincronizar()]);
  }

  if (!acesso.carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Esta tela é nova e ainda está restrita. Fale com o administrador para liberar o acesso.
      </p>
    );
  }

  return (
    <div className="space-y-4">

      {faltaMigracao && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
          <strong>A busca no histórico inteiro está lenta porque falta rodar uma migração.</strong>{" "}
          O arquivo é <code className="font-mono">supabase/154-variantes-historico-que-carrega.sql</code>: ele cria a
          coluna de busca com índice, que é o que peça esta tela do tempo esgotado. Enquanto isso, a busca funciona
          normalmente nos desenvolvimentos já carregados (o recorte abaixo), e só a procura no histórico inteiro fica
          sem resposta.
        </p>
      )}
      {(erro ?? buscaNoBanco.erro) && (
        <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-500/10 dark:text-red-300">
          Não consegui ler o histórico: {erro ?? buscaNoBanco.erro}
        </p>
      )}

      {avisoEdicao && (
        <p className="rounded-lg border border-teal-300 bg-teal-50 px-4 py-3 text-sm text-teal-900 dark:border-teal-800/60 dark:bg-teal-500/10 dark:text-teal-300">
          {avisoEdicao}
        </p>
      )}
      {truncou && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
          <strong>A leitura foi truncada</strong> e o histórico abaixo está incompleto. Não confie
          nas contagens desta tela até isto ser resolvido.
        </p>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        {copiaPronta ? (
          <>
            {verTudo || buscaNaCopia ? (
              <>
                <strong>Histórico inteiro</strong> ({(copia.fichas ?? []).length.toLocaleString("pt-BR")} fichas, guardadas neste computador):{" "}
                <strong>{filtradas.length.toLocaleString("pt-BR")}</strong> casam.
              </>
            ) : (
              <>
                Mostrando os desenvolvimentos com entrada desde <strong>{dataBr(corte)}</strong> (últimos {DIAS_DE_ABERTURA} dias,{" "}
                {fonte.length.toLocaleString("pt-BR")} fichas). A busca procura no histórico inteiro.
              </>
            )}{" "}
            <span className="text-slate-400" title="A cópia do histórico fica neste computador e pede ao banco só o que mudou: ao abrir, ao voltar para a aba e a cada 3 minutos.">
              · atualizado {copia.sincronizadaEm ? `às ${new Date(copia.sincronizadaEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "agora"}
            </span>
          </>
        ) : buscando ? (
          <strong className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-teal-500" aria-hidden />
            Procurando no histórico inteiro…
          </strong>
        ) : doBanco ? (
          <>

            {buscaNoBanco.refinando && (
              <span className="mr-2 inline-flex items-center gap-1.5 font-medium text-teal-700 dark:text-teal-400">
                <span className="h-2 w-2 animate-pulse rounded-full bg-teal-500" aria-hidden />
                achei pelo número da ficha; procurando também no resto do histórico…
              </span>
            )}
            Resultado da busca no <strong>histórico inteiro</strong> (todas as fichas desde 2017):{" "}
            {doBanco.total === Number.POSITIVE_INFINITY ? (
              <>
                <strong className="text-amber-700 dark:text-amber-400">
                  mais de {doBanco.fichas.length.toLocaleString("pt-BR")} fichas casam; mostrando as mais recentes.
                </strong>{" "}

                <button
                  type="button"
                  onClick={buscaNoBanco.carregarMais}
                  disabled={buscaNoBanco.carregandoMais}
                  className="rounded border border-teal-400 px-1.5 py-0.5 text-teal-700 transition hover:bg-teal-50 disabled:opacity-50 dark:text-teal-300 dark:hover:bg-teal-500/10"
                >
                  {buscaNoBanco.carregandoMais ? "carregando…" : `carregar mais ${buscaNoBanco.porVez}`}
                </button>{" "}
                ou refine a busca.
              </>
            ) : (
              <>
                <strong>{doBanco.fichas.length.toLocaleString("pt-BR")}</strong> fichas casam.
              </>
            )}
          </>
        ) : (
          <>
            Mostrando os desenvolvimentos com entrada desde <strong>{dataBr(corte)}</strong> (últimos{" "}
            {DIAS_DE_ABERTURA} dias{carregado ? `, ${fichas.length.toLocaleString("pt-BR")} fichas` : ""}). Para achar
            qualquer ficha desde 2017, digite na busca (a partir de {MINIMO_DE_LETRAS} letras) ou use &quot;Todo o histórico&quot;.
          </>
        )}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (verTudo) return setVerTudo(false);
            setVerTudo(true);
            if (!copiaPronta) void copia.baixar();
          }}
          className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${
            verTudo
              ? "border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
              : "border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          }`}
          title={verTudo ? "Voltar aos últimos 90 dias" : "Mostrar todas as fichas desde 2017"}
        >
          {verTudo ? `Últimos ${DIAS_DE_ABERTURA} dias` : "Todo o histórico"}
        </button>
        {copia.fase === "baixando" && copia.progresso && (
          <span className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="h-1.5 w-40 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <span
                className="block h-full rounded-full bg-teal-500 transition-all"
                style={{ width: `${copia.progresso.total ? Math.min(100, (copia.progresso.lidas / copia.progresso.total) * 100) : 0}%` }}
              />
            </span>
            guardando o histórico neste computador: {copia.progresso.lidas.toLocaleString("pt-BR")} de {copia.progresso.total.toLocaleString("pt-BR")} fichas
            {verTudo && " (a lista completa aparece quando terminar)"}
          </span>
        )}
        {copia.erro && <span className="text-xs text-amber-700 dark:text-amber-400">{copia.erro}</span>}
      </div>

      {(enviadaAtiva || filtro.semInternas) && (
        <FiltroDoEndereco
          texto={`${enviadaAtiva ? `as fichas enviadas ao cliente ${filtro.enviadaDe ? `de ${dataBr(filtro.enviadaDe)} ` : ""}${filtro.enviadaAte ? `até ${dataBr(filtro.enviadaAte)}` : ""}` : "as fichas"}${filtro.semInternas ? ", sem as demandas internas da engenharia" : ""}${envioPronto?.erro ? ` (não consegui ler: ${envioPronto.erro})` : ""}`}
          limpar="/desenvolvimento/historico"
        />
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Buscar
          </label>
          <input
            value={filtro.busca}
            onChange={(e) => setFiltro((f) => ({ ...f, busca: e.target.value }))}
            placeholder="cliente, variante, família, geometria, liga, OP, DP…"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Situação
          </label>
          <div className="mt-1 w-48">
            <ComboBox
              opcoes={[{ value: "todos", label: "todas" }, ...Object.entries(ESTADOS).map(([id, e]) => ({ value: id, label: e.rotulo }))]}
              valor={filtro.estado}
              onChange={(v) => setFiltro((f) => ({ ...f, estado: v as Estado | "todos" }))}
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Desfecho
          </label>
          <div className="mt-1 w-48">
            <ComboBox
              opcoes={[{ value: "todos", label: "todos" }, ...DESFECHOS.map((d) => ({ value: d.id, label: d.rotulo }))]}
              valor={filtro.desfecho}
              onChange={(v) => setFiltro((f) => ({ ...f, desfecho: v as Desfecho | "todos" }))}
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Entrada de
          </label>
          <input
            type="date"
            value={filtro.de}
            onChange={(e) => setFiltro((f) => ({ ...f, de: e.target.value }))}
            className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">até</label>
          <input
            type="date"
            value={filtro.ate}
            onChange={(e) => setFiltro((f) => ({ ...f, ate: e.target.value }))}
            className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <button
          type="button"
          onClick={() => setFiltro(FILTRO_VAZIO)}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
        >
          limpar
        </button>
        <button
          type="button"
          disabled={ordenadas.length === 0}
          onClick={() =>
            baixarPlanilha(
              "historico-de-projetos",
              [

                "Ficha", "Cliente", "Marca", "Representante", "Família", "Geometria",
                "Liga (tipo)", "Variante de base", "Liga (registro antigo)", "Cor",
                "Item", "Item ERP (cheia)", "Item ERP (parcial)",
                "Por que", "Situação", "Estado", "Desfecho", "Motivo do desfecho",
                "Projetista",

                ...DATAS_DA_FICHA.map((d) => d.rotulo),
              ],
              ordenadas.map((f) => [
                nomeDaFicha(f),
                f.cliente,
                f.marca ?? "",
                f.representante ?? "",
                f.produto,
                f.geometria ?? "",
                f.base_tipo ?? "",
                f.variante_base ?? "",
                f.base_tipo || f.variante_base ? "" : (f.familia_base ?? ""),
                f.variante_comercial,
                nomeCompletoDoItem(f),
                f.item ?? f.item_erp ?? "",
                f.item_meia ?? "",
                f.motivo,
                situacaoDaFicha(f),
                ESTADOS[f.estado].rotulo,
                rotuloDoDesfecho(f.desfecho),
                f.motivo_situacao ?? "",
                f.eng_responsavel ?? "",
                ...DATAS_DA_FICHA.map((d) => (f[d.id] as string | null | undefined) ?? ""),
              ])
            )
          }
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:border-teal-500 hover:text-teal-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
        >
          exportar para Excel
        </button>
        <button
          type="button"
          onClick={() => setArrumando((v) => !v)}
          title="Mudar a ordem das colunas desta tabela. A escolha é sua e fica neste navegador."
          className={`rounded-md border px-3 py-1.5 text-sm transition ${
            arrumando
              ? "border-teal-500 text-teal-700 dark:text-teal-400"
              : "border-slate-300 text-slate-600 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300"
          }`}
        >
          colunas{colunas.personalizada ? " ✓" : ""}
        </button>
      </div>

      {arrumando && (
        <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
            A ordem das colunas é <strong>sua</strong>: fica gravada neste
            navegador e não muda a tela de mais ninguém. As colunas Item ERP e
            os botões ficam sempre no fim.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {naOrdem.map((c, i) => (
              <span
                key={c.id}
                className="inline-flex items-center gap-1 rounded border border-slate-300 px-1.5 py-0.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                <button
                  type="button"
                  disabled={i === 0}
                  onClick={() => colunas.mudar(c.id, -1)}
                  title={`Mover "${c.rotulo}" para a esquerda`}
                  className="px-0.5 text-slate-400 transition hover:text-teal-700 disabled:opacity-30 dark:hover:text-teal-400"
                >
                  ←
                </button>
                {c.rotulo}
                <button
                  type="button"
                  disabled={i === naOrdem.length - 1}
                  onClick={() => colunas.mudar(c.id, 1)}
                  title={`Mover "${c.rotulo}" para a direita`}
                  className="px-0.5 text-slate-400 transition hover:text-teal-700 disabled:opacity-30 dark:hover:text-teal-400"
                >
                  →
                </button>
              </span>
            ))}
          </div>
          {colunas.personalizada && (
            <button
              type="button"
              onClick={colunas.reiniciar}
              className="mt-2 text-xs text-teal-700 underline decoration-dotted dark:text-teal-400"
            >
              voltar à ordem padrão
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Cartao titulo="Desenvolvimentos" valor={resumo.total} />
        <Cartao titulo="Clientes" valor={resumo.clientes} />
        <Cartao titulo="Famílias" valor={resumo.familias} />
        <Cartao titulo="Variantes distintas" valor={resumo.projetos} />
        <Cartao titulo="Aprovadas" valor={resumo.aprovadas} />
      </div>

      {!carregado ? (
        <p className="py-12 text-center text-sm text-slate-400">Lendo o histórico…</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">

          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800">
                {naOrdem.map((c) => (
                  <th key={c.id} className="px-2 py-1.5 font-medium whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => ordenarPor(c.id)}
                      className="hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {c.rotulo}
                      {coluna === c.id && (crescente ? " ↑" : " ↓")}
                    </button>
                  </th>
                ))}

                <th className="px-2 py-1.5 font-medium whitespace-nowrap" title="O código do item criado no ERP, informado na Finalização do desenvolvimento (migração 119).">
                  Item ERP
                </th>
                {acesso.podeEditar && <th className="px-2 py-1.5 font-medium"></th>}
              </tr>
            </thead>
            <tbody>
              {visiveis.map((f) => {

                const aquiAberta = aberta?.id === f.id;
                const tom = (aba: AbaDaFicha) =>
                  aquiAberta && aberta?.aba === aba
                    ? "border-teal-500 text-teal-700 dark:text-teal-400"
                    : "border-slate-300 text-slate-500 hover:border-teal-400 dark:border-slate-700 dark:text-slate-400";
                return (
                <tr
                  key={f.id}
                  className="border-b border-slate-100 last:border-0 dark:border-slate-900"
                >

                  {naOrdem.map((c) => {
                    const cel = CELULA[c.id](f);
                    return (
                      <td key={c.id} className={cel.classe} title={cel.titulo}>
                        {cel.dentro}
                      </td>
                    );
                  })}
                  <td className="px-2 py-1 font-mono whitespace-nowrap text-slate-500">
                    {f.item ?? f.item_erp ?? "—"}
                    {f.item_meia && (
                      <span className="ml-1 text-slate-400" title="item de lote parcial">
                        · lote parcial {f.item_meia}
                      </span>
                    )}
                  </td>
                  {acesso.podeEditar && (
                    <td className="px-2 py-1 whitespace-nowrap">

                      <button
                        type="button"
                        onClick={() => abrirJanela(f, "detalhes")}
                        disabled={abrindo === f.id}
                        title="Ver todos os campos e todas as datas desta ficha."
                        className={`mr-1 rounded border px-1.5 py-0.5 text-[0.7rem] transition ${tom("detalhes")}`}
                      >
                        detalhes
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirJanela(f, "corrigir")}
                        disabled={abrindo === f.id}
                        title="Corrigir os dados desta ficha. A mudança fica registrada no histórico da ficha."
                        className={`rounded border px-1.5 py-0.5 text-[0.7rem] transition ${tom("corrigir")}`}
                      >
                        editar
                      </button>

                      <button
                        type="button"
                        onClick={() => abrirJanela(f, "situacao")}
                        disabled={abrindo === f.id}
                        title={
                          ESTADOS[f.estado].aberto
                            ? "Registrar o que o cliente respondeu nesta ficha: aprovada, reprovada ou cancelada."
                            : "Corrigir o desfecho desta ficha já encerrada. Fica gravado quando e por quem."
                        }
                        className={`ml-1 rounded border px-1.5 py-0.5 text-[0.7rem] transition ${tom("situacao")}`}
                      >
                        {ESTADOS[f.estado].aberto ? "situação" : "corrigir situação"}
                      </button>
                    </td>
                  )}
                </tr>
                );
              })}
              {ordenadas.length === 0 && (
                <tr>
                  <td colSpan={COLUNAS.length + 2} className="px-4 py-8 text-center text-sm text-slate-400">
                    {buscando ? "Procurando no histórico inteiro…" : "Nenhum desenvolvimento com esses filtros."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {ordenadas.length > teto && (
            <div className="border-t border-slate-200 px-4 py-2 text-center dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTeto((t) => t + 1000)}
                className="text-sm text-teal-700 underline decoration-dotted dark:text-teal-400"
              >
                mostrar mais ({ordenadas.length - teto} restantes, {visiveis.length} na tela)
              </button>
            </div>
          )}
        </div>
      )}

      {aberta && acesso.podeEditar && completas.get(aberta.id) && (
        <FichaNaJanela
          ficha={completas.get(aberta.id)!}
          aba={aberta.aba}
          aoTrocarAba={trocarAba}
          rascunho={rascunho}
          setRascunho={setRascunho}
          salvando={salvando}
          aviso={avisoEdicao}
          aoAplicar={(estado, extra) => void aplicar(completas.get(aberta.id)!, estado, extra)}
          aoSalvar={() => void salvar(completas.get(aberta.id)!)}
          aoFechar={fecharJanela}
        />
      )}
    </div>
  );
}

function Cartao({ titulo, valor }: { titulo: string; valor: number }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
      <p className="text-xs text-slate-500 dark:text-slate-400">{titulo}</p>
      <p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {valor.toLocaleString("pt-BR")}
      </p>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EnsaioRealizado } from "@/lib/qualidade/types";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita, mensagemErroBanco } from "@/lib/supabase/erros";
import { lerPaginado } from "@/lib/supabase/paginar";
import { resultadoDoEnsaio } from "@/lib/qualidade/avaliar";

import { rotuloOrdem } from "@/lib/qualidade/ordem";
import { textoDasOps } from "@/lib/qualidade/laudoPorOp";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import ComboBox from "@/components/ui/ComboBox";
import Janela from "@/components/ui/Janela";
import { BotaoDosFiltros, classeDosFiltros } from "@/components/ui/FiltrosRecolhiveis";
import DetalheEnsaio from "./DetalheEnsaio";
import { useTiposTeste } from "@/lib/qualidade/useTiposTeste";
import { useOrdemDaTabela } from "@/lib/tabela/useOrdemDaTabela";
import { valorComparavel } from "@/lib/tabela/ordem";
import { ThOrdenavel, botaoMiudo } from "@/components/ui/base";
import NotaDaCopia from "./NotaDaCopia";
import { useTelaEstreita } from "@/lib/app/useTelaEstreita";
import { ensaioDaLinha } from "@/lib/qualidade/copiaDosEnsaios";
import { useCopiaDosEnsaios } from "@/lib/qualidade/useCopiaDosEnsaios";

const POR_PAGINA = 100;

function normalizar(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\./g, "");
}

function rotuloOp(e: EnsaioRealizado) {
  return rotuloOrdem(e.tipoMaterial, e.op);
}

function corResultado(r: string): string {
  if (r === "Reprovado")
    return "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400";
  if (r === "AR")
    return "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400";
  return "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-400";
}

export default function ControleEnsaios() {

  const { escalaDe } = useTiposTeste();

  const podeEditar = useAcessoDaTela("qualidade.ensaio", []).podeEditar;

  const [doBanco, setDoBanco] = useState<EnsaioRealizado[]>([]);
  const [carregandoBanco, setCarregandoBanco] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [familiaSel, setFamiliaSel] = useState("");
  const [filtroTeste, setFiltroTeste] = useState<"todos" | "testado" | "guardado">(
    "todos"
  );
  const [pagina, setPagina] = useState(1);

  const [caixaEdit, setCaixaEdit] = useState<Record<string, string>>({});
  const [salvandoCaixa, setSalvandoCaixa] = useState<string | null>(null);

  const [avisoCaixa, setAvisoCaixa] = useState<string | null>(null);

  const [ensaioAberto, setEnsaioAberto] = useState<EnsaioRealizado | null>(null);
  const listaRef = useRef<HTMLDivElement>(null);

  const estreita = useTelaEstreita();
  const copia = useCopiaDosEnsaios({ automatico: !estreita, soTestados: false });
  const daCopia = useMemo(() => copia.ensaios?.map((e) => ({ ...e, criadoEm: null })) ?? null, [copia.ensaios]);
  const ensaios = daCopia ?? doBanco;
  const carregando = daCopia ? false : carregandoBanco;
  const jaLeuDoBanco = useRef(false);

  useEffect(() => {
    if (!copia.usarBanco || jaLeuDoBanco.current) return;
    jaLeuDoBanco.current = true;
    const supabase = criarClienteNavegador();

    async function carregar() {

      const lido = await lerPaginado<Record<string, unknown>>((de, ate, contar) =>
        supabase
          .from("ensaios")
          .select(

            "id, numero, familia, produto, op, outras_ops, tipo_material, data_texto, testes, caixa, testado, resultado_geral, observacoes_qualidade, arquivo, fornecedor, cliente",
            contar ? { count: "exact" } : undefined
          )
          .order("numero", { ascending: false })
          .range(de, ate)
      );

      if (!lido.ok) {
        setErro(mensagemErroBanco(lido.erro, "Falha ao carregar o controle"));
        setCarregandoBanco(false);
        return;
      }

      setDoBanco(lido.linhas.map(ensaioDaLinha));
      setCarregandoBanco(false);
    }

    carregar();
  }, [copia.usarBanco]);

  const [filtrosAbertos, setFiltrosAbertos] = useState(false);

  const familias = useMemo(() => {
    const set = new Set<string>();
    ensaios.forEach((e) => e.familia && set.add(e.familia));
    return Array.from(set).sort();
  }, [ensaios]);

  const indice = useMemo(
    () =>
      ensaios.map((e) =>
        normalizar([e.numero, e.familia, e.produto, e.op, ...(e.outrasOps ?? []), e.cliente, e.fornecedor].filter(Boolean).join(" "))
      ),
    [ensaios]
  );

  const filtrados = useMemo(() => {
    const palavras = normalizar(busca.trim()).split(/\s+/).filter(Boolean);
    return ensaios.filter((e, i) => {
      if (familiaSel && e.familia !== familiaSel) return false;
      if (filtroTeste === "testado" && e.testado === false) return false;
      if (filtroTeste === "guardado" && e.testado !== false) return false;
      if (palavras.length === 0) return true;
      return palavras.every((p) => indice[i].includes(p));
    });
  }, [ensaios, busca, familiaSel, filtroTeste, indice]);

  const totais = useMemo(() => {
    const testados = ensaios.filter((e) => e.testado !== false).length;
    const guardados = ensaios.length - testados;
    return { total: ensaios.length, testados, guardados };
  }, [ensaios]);

  const recentes = useMemo(
    () =>
      [...filtrados].sort((a, b) => {
        const da = valorComparavel(a.data);
        const db = valorComparavel(b.data);
        const xa = typeof da === "number" ? da : -Infinity;
        const xb = typeof db === "number" ? db : -Infinity;
        if (xa !== xb) return xb - xa;
        return (b.numero ?? "").localeCompare(a.numero ?? "");
      }),
    [filtrados]
  );
  const valorDaColuna = useCallback(
    (e: EnsaioRealizado, c: string) =>
      c === "resultado"
        ? e.testado === false
          ? "Guardado"
          : resultadoDoEnsaio(e, escalaDe) || null
        : c === "produto"
          ? e.produto || e.familia || null
          : (e as unknown as Record<string, unknown>)[c],
    [escalaDe]
  );
  const ordem = useOrdemDaTabela(recentes, { valorDe: valorDaColuna, ordemNatural: "do mais recente" });
  const totalPaginas = Math.max(1, Math.ceil(ordem.linhas.length / POR_PAGINA));
  const pagAtual = Math.min(pagina, totalPaginas);
  const visiveis = useMemo(
    () => ordem.linhas.slice((pagAtual - 1) * POR_PAGINA, pagAtual * POR_PAGINA),
    [ordem.linhas, pagAtual]
  );

  const cabecalho = (coluna: string, texto = false) => ({
    ...ordem.cabecalho(coluna, texto),
    ordenar: (c: string, t?: boolean) => {
      ordem.ordenar(c, t);
      setPagina(1);
    },
  });
  const o = { cabecalho, linhas: visiveis };

  function irParaPagina(n: number) {
    setPagina(Math.min(Math.max(1, n), totalPaginas));
    if (listaRef.current) listaRef.current.scrollTop = 0;
  }

  function aoFiltrar(fn: () => void) {
    fn();
    setPagina(1);
  }

  function caixaPendente(e: EnsaioRealizado) {
    const id = e.id;
    if (!id || !(id in caixaEdit)) return false;
    return caixaEdit[id].trim() !== (e.caixa ?? "").trim();
  }

  async function salvarCaixa(id: string) {
    const valor = (caixaEdit[id] ?? "").trim();
    const numero = ensaios.find((e) => e.id === id)?.numero;
    setSalvandoCaixa(id);
    setAvisoCaixa(null);
    const supabase = criarClienteNavegador();

    const r = await supabase
      .from("ensaios")
      .update({ caixa: valor || null })
      .eq("id", id)
      .select("id");
    setSalvandoCaixa(null);

    const problema = conferirEscrita(
      r,
      numero ? `gravar o local de armazenamento do ensaio ${numero}` : "gravar o local de armazenamento do ensaio"
    );
    if (problema) {

      setAvisoCaixa(problema);
      return;
    }
    setDoBanco((atual) =>
      atual.map((e) => (e.id === id ? { ...e, caixa: valor || null } : e))
    );

    copia.aoMudarCaixa(id, valor || null);
    setCaixaEdit((atual) => {
      const copia = { ...atual };
      delete copia[id];
      return copia;
    });
  }

  if (carregando) {
    return (
      <p className="py-12 text-center text-sm text-slate-400">
        Carregando controle de ensaios…

        {copia.fase === "baixando" && copia.progresso && copia.progresso.total > 0 && (
          <span className="mt-1 block text-xs">
            guardando neste computador: {copia.progresso.lidas.toLocaleString("pt-BR")} de{" "}
            {copia.progresso.total.toLocaleString("pt-BR")} ensaios
          </span>
        )}
      </p>
    );
  }
  if (erro) {
    return <p className="py-12 text-center text-sm text-red-500">{erro}</p>;
  }

  return (
    <div className="space-y-4">

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-950">
          <p className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {totais.total}
          </p>
          <p className="text-xs text-slate-400">no total</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-950">
          <p className="text-2xl font-semibold text-teal-600 dark:text-teal-400">
            {totais.testados}
          </p>
          <p className="text-xs text-slate-400">testados</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-950">
          <p className="text-2xl font-semibold text-slate-600 dark:text-slate-300">
            {totais.guardados}
          </p>
          <p className="text-xs text-slate-400">guardados (sem teste)</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={busca}
          onChange={(e) => aoFiltrar(() => setBusca(e.target.value))}
          placeholder="Buscar por produto, OP, número ou família…"
          className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <BotaoDosFiltros
          ativos={(familiaSel ? 1 : 0) + (filtroTeste !== "todos" ? 1 : 0)}
          aberto={filtrosAbertos}
          alternar={() => setFiltrosAbertos((v) => !v)}
        />
        <div className={`sm:w-64 ${classeDosFiltros(filtrosAbertos)}`}>
          <ComboBox
            opcoes={[
              { value: "", label: `Todas as famílias (${familias.length})` },
              ...familias.map((f) => ({ value: f, label: f })),
            ]}
            valor={familiaSel}
            onChange={(v) => aoFiltrar(() => setFamiliaSel(v))}
            placeholder="Buscar família…"
          />
        </div>
        <div className={`flex flex-wrap items-center gap-1 ${classeDosFiltros(filtrosAbertos)}`}>
          {(
            [
              ["todos", "Todos"],
              ["testado", "Só testados"],
              ["guardado", "Só guardados"],
            ] as ["todos" | "testado" | "guardado", string][]
          ).map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                if (v !== filtroTeste) aoFiltrar(() => setFiltroTeste(v));
              }}
              className={botaoMiudo(filtroTeste === v)}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400">
          {filtrados.length} item(ns)
          {daCopia && <NotaDaCopia sincronizadaEm={copia.sincronizadaEm} erro={copia.erro} />}
        </p>
        <div className="flex gap-1">
          <button
            onClick={async () => {
              const { exportarControleExcel } = await import("@/lib/qualidade/exportar");
              exportarControleExcel(filtrados, undefined, escalaDe);
            }}
            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Excel
          </button>
          <button
            onClick={async () => {
              const { exportarControlePDF } = await import("@/lib/qualidade/exportar");
              exportarControlePDF(filtrados, undefined, escalaDe);
            }}
            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            PDF
          </button>
        </div>
      </div>

      {avisoCaixa && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
          {avisoCaixa} O que você digitou continua no campo, em âmbar, até gravar
          de verdade — anote antes de sair ou de recarregar a tela.
        </p>
      )}

      <div
        ref={listaRef}
        className="overflow-x-auto rounded-lg border border-slate-200 bg-white lg:max-h-[36rem] lg:overflow-auto dark:border-slate-800 dark:bg-slate-950"
      >
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white dark:bg-slate-950">
                <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                  <ThOrdenavel {...o.cabecalho("numero")} className="px-3 py-2">Nº</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("data")} className="px-3 py-2">Data</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("op")} className="px-3 py-2">OP / PO</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("produto", true)} className="px-3 py-2">Produto</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("resultado", true)} className="px-3 py-2">Resultado</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("observacoesQualidade", true)} className="px-3 py-2">Observações</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("caixa", true)} className="px-3 py-2">Local de armazenamento</ThOrdenavel>
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((e) => {
                  const resultado = resultadoDoEnsaio(e, escalaDe);
                  const emEdicao = e.id != null && e.id in caixaEdit;
                  return (
                    <tr
                      key={e.id ?? e.numero}
                      onClick={() => setEnsaioAberto(e)}
                      title="Clique para abrir os resultados"
                      className="cursor-pointer border-b border-slate-100 transition hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-900/60"
                    >
                      <td className="px-3 py-1.5 font-medium text-slate-800 dark:text-slate-100">
                        {e.numero || "—"}
                      </td>
                      <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400">
                        {e.data || "—"}
                      </td>
                      <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400">
                        {e.op ? `${rotuloOp(e)} ${textoDasOps(e.op, e.outrasOps)}` : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">
                        {e.produto || e.familia || "—"}
                      </td>
                      <td className="px-3 py-1.5">
                        {e.testado === false ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            Guardado
                          </span>
                        ) : resultado ? (
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${corResultado(resultado)}`}
                          >
                            {resultado}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td
                        className="max-w-[18rem] truncate px-3 py-1.5 text-slate-500 dark:text-slate-400"
                        title={e.observacoesQualidade ?? undefined}
                      >
                        {e.observacoesQualidade || "—"}
                      </td>

                      <td className="px-3 py-1.5" onClick={(ev) => ev.stopPropagation()}>
                        {podeEditar ? (
                          <div className="flex items-center gap-1">
                            <input
                              value={emEdicao ? caixaEdit[e.id!] : e.caixa ?? ""}
                              onChange={(ev) =>
                                setCaixaEdit((atual) => ({
                                  ...atual,
                                  [e.id!]: ev.target.value,
                                }))
                              }
                              onKeyDown={(ev) => {
                                if (ev.key === "Enter") salvarCaixa(e.id!);
                              }}
                              placeholder="—"
                              title={
                                caixaPendente(e)
                                  ? "Digitado e ainda NÃO gravado. Aperte Enter ou clique em OK."
                                  : "Onde a amostra está guardada. Enter grava."
                              }
                              className={`w-24 rounded border px-1.5 py-0.5 text-xs outline-none focus:border-teal-500 dark:bg-slate-900 ${
                                caixaPendente(e)
                                  ? "border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-500 dark:text-amber-200"
                                  : "border-slate-300 text-slate-900 dark:border-slate-700 dark:text-slate-100"
                              }`}
                            />
                            {emEdicao && (
                              <button
                                onClick={() => salvarCaixa(e.id!)}
                                disabled={salvandoCaixa === e.id}
                                className="rounded bg-teal-600 px-1.5 py-0.5 text-xs font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
                              >
                                {salvandoCaixa === e.id ? "…" : "OK"}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            {e.caixa || "—"}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtrados.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-sm text-slate-400"
                    >
                      Nenhum item encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
      </div>

      {totalPaginas > 1 && (
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <button
            onClick={() => irParaPagina(pagAtual - 1)}
            disabled={pagAtual <= 1}
            className="rounded-md border border-slate-300 px-2.5 py-1 font-medium transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-900"
          >
            ‹ Anterior
          </button>
          <span>
            Página <strong>{pagAtual}</strong> de {totalPaginas} ·{" "}
            {filtrados.length} itens
          </span>
          <button
            onClick={() => irParaPagina(pagAtual + 1)}
            disabled={pagAtual >= totalPaginas}
            className="rounded-md border border-slate-300 px-2.5 py-1 font-medium transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-900"
          >
            Próxima ›
          </button>
        </div>
      )}

      {ensaioAberto && (
        <Janela
          titulo={
            <>
              Ensaio {ensaioAberto.numero}
              <span className="ml-2 text-xs font-normal text-slate-400">
                {ensaioAberto.produto || ensaioAberto.familia || "—"}
                {ensaioAberto.op ? ` · ${rotuloOp(ensaioAberto)} ${textoDasOps(ensaioAberto.op, ensaioAberto.outrasOps)}` : ""}
              </span>
            </>
          }
          aoFechar={() => setEnsaioAberto(null)}
          largura="max-w-4xl"
        >
          <DetalheEnsaio
            key={ensaioAberto.id ?? ensaioAberto.numero}
            ensaio={ensaioAberto}
            onSalvo={(atualizado) => {
              setDoBanco((atual) => atual.map((e) => (e.id === atualizado.id ? atualizado : e)));
              copia.aoSalvar(atualizado);
              setEnsaioAberto(atualizado);
            }}
            onExcluido={(id) => {
              setDoBanco((atual) => atual.filter((e) => e.id !== id));
              copia.aoExcluir(id);
              setEnsaioAberto(null);
            }}
          />
        </Janela>
      )}
    </div>
  );
}

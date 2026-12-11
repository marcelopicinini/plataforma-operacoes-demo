"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EnsaioRealizado } from "@/lib/qualidade/types";
import { dataParaFiltrar, paraBr } from "@/lib/qualidade/datas";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import { lerPaginado } from "@/lib/supabase/paginar";
import {
  EnsaioComparacao,
  ResumoTexto,
  formatarNumero,
  resumirMedidas,
  resumoTextos,
} from "@/lib/qualidade/comparacao";
import { Situacao, resultadoDoEnsaio } from "@/lib/qualidade/avaliar";
import { rotuloOrdem } from "@/lib/qualidade/ordem";
import { textoDasOps } from "@/lib/qualidade/laudoPorOp";
import type { EscalaDe } from "@/lib/qualidade/reprovacoes";
import { useTiposTeste } from "@/lib/qualidade/useTiposTeste";
import DetalheEnsaio from "@/components/qualidade/DetalheEnsaio";
import NotaDaCopia from "@/components/qualidade/NotaDaCopia";
import ComboBox from "@/components/ui/ComboBox";
import Janela from "@/components/ui/Janela";
import { botaoMiudo } from "@/components/ui/base";
import { BotaoDosFiltros, classeDosFiltros } from "@/components/ui/FiltrosRecolhiveis";
import { useTelaEstreita } from "@/lib/app/useTelaEstreita";
import { ensaioDaLinha } from "@/lib/qualidade/copiaDosEnsaios";
import { useCopiaDosEnsaios } from "@/lib/qualidade/useCopiaDosEnsaios";

function idDe(e: EnsaioRealizado) {
  return e.numero + "|" + (e.arquivo ?? "");
}

function corDaSituacao(s: Situacao): string {
  if (s === "reprovado") return "text-red-600 dark:text-red-400";
  if (s === "ok") return "text-emerald-700 dark:text-emerald-400";
  return "";
}

interface SlotMedia {
  slot: string;
  media: number | null;
  n: number;
  textos: ResumoTexto[];
  situacao: Situacao;
}
interface MediaTeste {
  nome: string;
  especificacao: string | null;
  slots: SlotMedia[];
}

function calcularMedias(
  lista: EnsaioRealizado[],
  escalaDe?: EscalaDe
): MediaTeste[] {
  const resumos = resumirMedidas(lista as EnsaioComparacao[], escalaDe);
  const porTeste = new Map<string, MediaTeste>();
  for (const r of resumos) {
    const temAlgo = r.n > 0 || r.textos.length > 0;
    if (!temAlgo) continue;
    const chaveTeste = r.chave.split("|")[0];
    if (!porTeste.has(chaveTeste)) {
      porTeste.set(chaveTeste, { nome: r.nome, especificacao: r.especificacao, slots: [] });
    }
    const reg = porTeste.get(chaveTeste)!;
    if (!reg.especificacao && r.especificacao) reg.especificacao = r.especificacao;
    reg.slots.push({ slot: r.slot, media: r.media, n: r.n, textos: r.textos, situacao: r.situacao });
  }
  return [...porTeste.values()];
}

export default function ConsultaEnsaios() {

  const { escalaDe } = useTiposTeste();

  const [doBanco, setDoBanco] = useState<EnsaioRealizado[]>([]);
  const [carregandoBanco, setCarregandoBanco] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [familiaSel, setFamiliaSel] = useState("");

  const [filtroResultado, setFiltroResultado] = useState<"todos" | "Aprovado" | "Reprovado" | "AR">("todos");

  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");

  const [exportandoMedia, setExportandoMedia] = useState(false);
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [modoMediaGeral, setModoMediaGeral] = useState(false);
  const [pagina, setPagina] = useState(1);
  const listaRef = useRef<HTMLDivElement>(null);

  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const estreita = useTelaEstreita();

  const POR_PAGINA = 100;

  const copia = useCopiaDosEnsaios({ automatico: !estreita, soTestados: true });
  const ensaios = copia.ensaios ?? doBanco;
  const carregando = copia.ensaios ? false : carregandoBanco;
  const jaLeuDoBanco = useRef(false);

  function aoSalvarLaudo(atualizado: EnsaioRealizado) {
    setDoBanco((atual) => atual.map((e) => (e.id === atualizado.id ? atualizado : e)));
    copia.aoSalvar(atualizado);
  }
  function aoExcluirLaudo(id: string) {
    setDoBanco((atual) => atual.filter((e) => e.id !== id));
    copia.aoExcluir(id);
    limparSelecao();
  }

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!copia.usarBanco || jaLeuDoBanco.current) return;
    jaLeuDoBanco.current = true;
    const supabase = criarClienteNavegador();

    async function carregar() {

      const lido = await lerPaginado<Record<string, unknown>>((de, ate, contar) =>
        supabase
          .from("ensaios")
          .select(
            "id, numero, familia, produto, op, outras_ops, tipo_material, fornecedor, cliente, data_texto, criado_em, arquivo, testes, observacoes_qualidade, caixa, testado, resultado_geral",
            contar ? { count: "exact" } : undefined
          )

          .eq("testado", true)
          .order("numero", { ascending: false })
          .range(de, ate)
      );

      if (!lido.ok) {
        setErro(mensagemErroBanco(lido.erro, "Falha ao carregar a base de ensaios"));
        setCarregandoBanco(false);
        return;
      }

      setDoBanco(lido.linhas.map(ensaioDaLinha));
      setCarregandoBanco(false);
    }

    carregar();
  }, [copia.usarBanco]);

  useEffect(() => {
    if (ensaios.length === 0) return;
    const params = new URLSearchParams(window.location.search);

    const familia = params.get("familia");
    const resultado = params.get("resultado");
    if (familia) setFamiliaSel(familia);
    if (resultado === "Aprovado" || resultado === "Reprovado" || resultado === "AR") {
      setFiltroResultado(resultado);
    }
    if (familia || resultado) {
      setPagina(1);
      window.history.replaceState(null, "", window.location.pathname);
      return;
    }

    const alvo = params.get("ensaio");
    if (!alvo) return;
    const achado = ensaios.find((e) => e.id === alvo);

    if (!achado) return;
    setSelecionados([idDe(achado)]);
    setModoMediaGeral(false);

    const posicao = ensaios.findIndex((e) => e.id === alvo);
    if (posicao >= 0) setPagina(Math.floor(posicao / POR_PAGINA) + 1);

    window.history.replaceState(null, "", window.location.pathname);
  }, [ensaios]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const familias = useMemo(() => {
    const set = new Set<string>();
    ensaios.forEach((e) => e.familia && set.add(e.familia));
    return Array.from(set).sort();
  }, [ensaios]);

  const normalizar = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/\./g, "");

  const indice = useMemo(() => {
    return ensaios.map((e) =>
      normalizar([e.numero, e.familia, e.produto, e.op, ...(e.outrasOps ?? []), e.cliente, e.fornecedor].filter(Boolean).join(" "))
    );
  }, [ensaios]);

  const filtrados = useMemo(() => {
    const termo = normalizar(busca.trim());

    const palavras = termo.split(/\s+/).filter(Boolean);
    return ensaios.filter((e, i) => {
      if (familiaSel && e.familia !== familiaSel) return false;
      if (filtroResultado !== "todos") {

        if (resultadoDoEnsaio(e) !== filtroResultado) return false;
      }

      if (de || ate) {
        const d = dataParaFiltrar(e.data, e.criadoEm);
        if (!d) return false;
        if (de && d < de) return false;
        if (ate && d > ate) return false;
      }
      if (palavras.length === 0) return true;
      const alvo = indice[i];
      return palavras.every((p) => alvo.includes(p));
    });
  }, [ensaios, busca, familiaSel, filtroResultado, indice, de, ate]);

  const semDataLegivel = useMemo(
    () => (de || ate ? ensaios.filter((e) => !dataParaFiltrar(e.data, e.criadoEm)).length : 0),
    [ensaios, de, ate]
  );

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const pagAtual = Math.min(pagina, totalPaginas);
  const visiveis = useMemo(
    () => filtrados.slice((pagAtual - 1) * POR_PAGINA, pagAtual * POR_PAGINA),
    [filtrados, pagAtual]
  );

  function irParaPagina(n: number) {
    const alvo = Math.min(Math.max(1, n), totalPaginas);
    setPagina(alvo);

    if (listaRef.current) listaRef.current.scrollTop = 0;
  }

  function limparSelecao() {
    setSelecionados([]);
    setModoMediaGeral(false);
    setPagina(1);
  }

  const selecionadosSet = useMemo(() => new Set(selecionados), [selecionados]);

  const ensaiosSelecionados = useMemo(
    () => filtrados.filter((e) => selecionadosSet.has(idDe(e))),
    [filtrados, selecionadosSet]
  );

  const baseMedia = modoMediaGeral ? filtrados : ensaiosSelecionados;
  const mostrandoMedia = modoMediaGeral || ensaiosSelecionados.length >= 2;
  const medias = useMemo(
    () => (mostrandoMedia ? calcularMedias(baseMedia, escalaDe) : []),
    [mostrandoMedia, baseMedia, escalaDe]
  );
  const ensaioUnico =
    !mostrandoMedia && ensaiosSelecionados.length === 1
      ? ensaiosSelecionados[0]
      : null;

  function aoClicar(e: EnsaioRealizado, evento: React.MouseEvent) {
    setModoMediaGeral(false);
    const id = idDe(e);
    if (evento.ctrlKey || evento.metaKey) {

      setSelecionados((atual) =>
        atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]
      );
    } else {

      setSelecionados([id]);
    }
  }

  if (carregando) {
    return (
      <p className="py-12 text-center text-sm text-slate-400">
        Carregando base de ensaios…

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

  const filtrosAtivos = (familiaSel ? 1 : 0) + (filtroResultado !== "todos" ? 1 : 0) + (de || ate ? 1 : 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            limparSelecao();
          }}
          placeholder="Buscar por produto, OP ou PO, número ou família…"
          className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <BotaoDosFiltros ativos={filtrosAtivos} aberto={filtrosAbertos} alternar={() => setFiltrosAbertos((v) => !v)} />
        <div className={`sm:w-72 ${classeDosFiltros(filtrosAbertos)}`}>
          <ComboBox
            opcoes={[
              { value: "", label: `Todas as famílias (${familias.length})` },
              ...familias.map((f) => ({ value: f, label: f })),
            ]}
            valor={familiaSel}
            onChange={(v) => {
              setFamiliaSel(v);
              limparSelecao();
            }}
            placeholder="Buscar família…"
          />
        </div>
        <div className={`flex flex-wrap items-center gap-1 ${classeDosFiltros(filtrosAbertos)}`}>
          {(
            [
              ["todos", "Qualquer resultado"],
              ["Reprovado", "Só reprovados"],
              ["Aprovado", "Só aprovados"],
              ["AR", "Só AR"],
            ] as [typeof filtroResultado, string][]
          ).map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                if (v === filtroResultado) return;
                setFiltroResultado(v);
                limparSelecao();
              }}
              className={botaoMiudo(filtroResultado === v)}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`mb-2 flex flex-wrap items-end gap-3 ${classeDosFiltros(filtrosAbertos)}`}>

          <label className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
            Ensaios de
            <input
              type="date"
              value={de}
              onChange={(ev) => setDe(ev.target.value)}
              className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
            até
            <input
              type="date"
              value={ate}
              onChange={(ev) => setAte(ev.target.value)}
              className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          {(de || ate) && (
            <button
              type="button"
              onClick={() => {
                setDe("");
                setAte("");
              }}
              className="pb-1 text-xs text-slate-500 underline dark:text-slate-400"
            >
              limpar datas
            </button>
          )}
          {(de || ate) && semDataLegivel > 0 && (
            <span className="pb-1 text-xs text-amber-600 dark:text-amber-400">
              {semDataLegivel} laudo{semDataLegivel === 1 ? "" : "s"} fora do
              recorte por não ter data legível
            </span>
          )}
        </div>

        <p className="text-xs text-slate-400">
          {filtrados.length} ensaio(s)
          {copia.ensaios && <NotaDaCopia sincronizadaEm={copia.sincronizadaEm} erro={copia.erro} />}

          <span className="max-lg:hidden">
            {" "}· dica: clique para ver um, ou <strong>Ctrl+clique</strong> para selecionar vários e ver a média.
          </span>
        </p>
        <button
          onClick={() => {
            setModoMediaGeral(true);
            setSelecionados([]);
          }}
          disabled={filtrados.length === 0}
          className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
        >
          Ver média geral ({filtrados.length} ensaios filtrados)
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.3fr]">

        <div>
        <div
          ref={listaRef}
          className="rounded-lg border border-slate-200 bg-white lg:max-h-[32rem] lg:overflow-y-auto dark:border-slate-800 dark:bg-slate-950"
        >
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visiveis.map((e) => {
              const selecionado = selecionadosSet.has(idDe(e));
              return (
                <li key={idDe(e)}>
                  <button
                    onClick={(ev) => aoClicar(e, ev)}
                    className={`block w-full select-none px-4 py-3 text-left text-sm transition hover:bg-slate-50 active:bg-slate-100 lg:py-2 dark:hover:bg-slate-900 dark:active:bg-slate-800 ${
                      selecionado ? "bg-teal-50 dark:bg-teal-500/10" : ""
                    }`}
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {e.numero} · {e.produto || e.familia}
                    </span>
                    <span className="block text-xs text-slate-400">
                      {e.familia}{" "}
                      {e.op ? `· ${rotuloOrdem(e.tipoMaterial, e.op)} ${textoDasOps(e.op, e.outrasOps)}` : ""}
                    </span>
                  </button>
                </li>
              );
            })}
            {filtrados.length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-slate-400">
                Nenhum ensaio encontrado.
              </li>
            )}
          </ul>
        </div>

        {totalPaginas > 1 && (
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <button
              onClick={() => irParaPagina(pagAtual - 1)}
              disabled={pagAtual <= 1}
              className="rounded-md border border-slate-300 px-2.5 py-1 font-medium transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-900"
            >
              ‹ Anterior
            </button>
            <span>
              Página <strong>{pagAtual}</strong> de {totalPaginas} ·{" "}
              {filtrados.length} ensaios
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
        </div>

        <div className={`rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950 ${estreita && !mostrandoMedia ? "hidden" : ""}`}>
          {mostrandoMedia ? (
            <div>

              <div className="mb-1 flex items-start justify-between gap-2">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Média dos resultados
                </h2>
                <button
                  onClick={async () => {
                    setExportandoMedia(true);
                    const { exportarMediasPDF } = await import("@/lib/qualidade/exportar");
                    exportarMediasPDF(
                      medias,
                      {
                        titulo: modoMediaGeral
                          ? `Média geral de ${baseMedia.length} ensaios`
                          : `Média de ${baseMedia.length} ensaios selecionados`,
                        familia: familiaSel || null,
                        periodo:
                          de || ate
                            ? `${de ? paraBr(de) : "início"} até ${ate ? paraBr(ate) : "hoje"}`
                            : null,
                        ensaios: baseMedia,
                      },

                    );
                    setExportandoMedia(false);
                  }}
                  disabled={exportandoMedia || medias.length === 0}
                  className="shrink-0 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
                  title="Gerar um PDF desta consolidação. Não é um laudo: é a média de vários ensaios."
                >
                  {exportandoMedia ? "…" : "PDF"}
                </button>
              </div>
              <p className="mb-3 text-xs text-slate-400">
                {modoMediaGeral
                  ? `Média geral de ${baseMedia.length} ensaios${
                      familiaSel ? ` da família ${familiaSel}` : " filtrados"
                    }`
                  : `Média de ${baseMedia.length} ensaios selecionados`}
                {(de || ate) && (
                  <>
                    {" · "}
                    {de ? paraBr(de) : "início"} até {ate ? paraBr(ate) : "hoje"}
                  </>
                )}
              </p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                    <th className="py-2">Teste</th>
                    <th className="py-2">Especificação</th>
                    <th className="py-2">Média (nº de amostras)</th>
                  </tr>
                </thead>
                <tbody>
                  {medias.map((m, i) => (
                    <tr key={i} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-2 text-slate-700 dark:text-slate-200">{m.nome}</td>
                      <td className="py-2 text-slate-500 dark:text-slate-400">
                        {m.especificacao || "—"}
                      </td>
                      <td className="py-2 text-slate-800 dark:text-slate-100">
                        {m.slots.map((s, j) => (
                          <span key={j}>
                            {j > 0 && <span className="text-slate-300">{"  ·  "}</span>}
                            <span className={corDaSituacao(s.situacao)}>
                              {s.slot === "_" ? "" : `${s.slot}: `}

                              {s.n === 0 && s.textos.length > 0
                                ? resumoTextos(s.textos)
                                : `${formatarNumero(s.media)} (n=${s.n})`}
                            </span>
                          </span>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : ensaioUnico && !estreita ? (
            <DetalheEnsaio ensaio={ensaioUnico} onSalvo={aoSalvarLaudo} onExcluido={aoExcluirLaudo} />
          ) : (
            <p className="py-12 text-center text-sm text-slate-400">
              Selecione um ensaio para ver os resultados, ou use Ctrl+clique /
              &quot;Média geral&quot; para ver médias.
            </p>
          )}
        </div>
      </div>

      {estreita && ensaioUnico && (
        <Janela titulo={`Laudo ${ensaioUnico.numero}`} aoFechar={limparSelecao}>
          <DetalheEnsaio ensaio={ensaioUnico} onSalvo={aoSalvarLaudo} onExcluido={aoExcluirLaudo} />
        </Janela>
      )}
    </div>
  );
}

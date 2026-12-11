"use client";

import { useEffect, useMemo, useState } from "react";
import { EnsaioRealizado, ResultadoTeste, TesteModelo } from "@/lib/qualidade/types";
import { dataDoEnsaioISO, paraBr, veioDaImportacao } from "@/lib/qualidade/datas";
import { criarClienteNavegador } from "@/lib/supabase/client";
import {
  candidatosParaAcrescentar,
  nomeJaExiste,
  novoTesteVazio,
  testeVazio,
} from "@/lib/qualidade/acrescentar-teste";
import ComboBox from "@/components/ui/ComboBox";
import EditorEspecificacao from "@/components/qualidade/EditorEspecificacao";
import { usePergunta } from "@/components/ui/Pergunta";
import { BOTAO, botao, botaoMiudo } from "@/components/ui/base";

import { normalizarNomeTeste } from "@/lib/qualidade/graficos";
import { useTiposTeste } from "@/lib/qualidade/useTiposTeste";
import { ciclosDoTeste, especificacaoComCiclos, textoDeCiclos } from "@/lib/qualidade/ciclos";
import CampoCiclos from "./CampoCiclos";
import { rotuloOrdem } from "@/lib/qualidade/ordem";
import { lerOutrasOps, textoDasOps } from "@/lib/qualidade/laudoPorOp";
import {
  avaliarValor,
  padronizarSentidos,
  resultadoAutomatico,
  resultadoDoEnsaio,
  specDoSlot,
} from "@/lib/qualidade/avaliar";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { conferirMedicoes, lerValorMedido, perguntaDosResultados, type MedicaoDigitada } from "@/lib/qualidade/conferirLaudo";
import { conferirEscrita } from "@/lib/supabase/erros";

function formatarValor(v: string | number | null | undefined) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return v.toLocaleString("pt-BR");
  return String(v);
}

function corResultado(r: string): string {
  if (r === "Reprovado")
    return "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400";
  if (r === "AR")
    return "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400";
  return "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-400";
}

export default function DetalheEnsaio({
  ensaio,
  onSalvo,
  onExcluido,
}: {
  ensaio: EnsaioRealizado;
  onSalvo: (atualizado: EnsaioRealizado) => void;
  onExcluido: (id: string) => void;
}) {

  const { escalaDe, ativos: catalogo } = useTiposTeste();

  const acessoAoEnsaio = useAcessoDaTela("qualidade.ensaio", []);
  const podeEditar = acessoAoEnsaio.podeEditar;
  const podeApagar = acessoAoEnsaio.podeEditar;
  const [editando, setEditando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const pergunta = usePergunta();

  const [exportando, setExportando] = useState<"excel" | "pdf" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [produto, setProduto] = useState(ensaio.produto ?? "");
  const [op, setOp] = useState(ensaio.op ?? "");
  const [testes, setTestes] = useState<ResultadoTeste[]>(() =>
    JSON.parse(JSON.stringify(ensaio.testes))
  );
  const [fornecedor, setFornecedor] = useState(ensaio.fornecedor ?? "");
  const [cliente, setCliente] = useState(ensaio.cliente ?? "");

  const [outrasOps, setOutrasOps] = useState((ensaio.outrasOps ?? []).join(", "));
  const [observacoesQualidade, setObservacoesQualidade] = useState(
    ensaio.observacoesQualidade ?? ""
  );
  const [caixa, setCaixa] = useState(ensaio.caixa ?? "");

  const [resultadoGeral, setResultadoGeral] = useState(ensaio.resultadoGeral ?? "");

  const [testesDoModelo, setTestesDoModelo] = useState<TesteModelo[]>([]);
  const [aAcrescentar, setAAcrescentar] = useState("");
  const [nomeLivre, setNomeLivre] = useState("");
  const [specNova, setSpecNova] = useState("");

  useEffect(() => {
    if (!editando || !ensaio.familia) return;
    let cancelado = false;
    (async () => {
      const supabase = criarClienteNavegador();
      const { data } = await supabase
        .from("modelos")
        .select("familia, testes")
        .eq("familia", ensaio.familia)
        .limit(1);
      if (cancelado) return;
      const t = (data?.[0]?.testes as TesteModelo[] | undefined) ?? [];
      setTestesDoModelo(t);
    })();
    return () => {
      cancelado = true;
    };
  }, [editando, ensaio.familia]);

  const candidatos = useMemo(
    () => candidatosParaAcrescentar(testes, testesDoModelo, catalogo),
    [testes, testesDoModelo, catalogo]
  );

  const opcoesCandidato = useMemo(
    () => [
      { value: "", label: "Escolha um teste para acrescentar…" },

      ...candidatos.map((c) => ({
        value: `${c.origem}|${c.nome}`,
        label: c.jaNoLaudo
          ?

            `${c.nome} — já está no laudo (acrescenta 2ª medição)`
          : c.origem === "modelo"
            ? `${c.nome}: do modelo da família${c.especificacao ? ` (${c.especificacao})` : ""}`
            :

              c.repetido
              ? `${c.nome}: do catálogo atual${c.especificacao ? ` (${c.especificacao})` : ""}`
              : c.nome,
      })),
      { value: "__livre__", label: "Outro (digitar o nome)" },
    ],
    [candidatos]
  );

  function acrescentarTeste() {
    const livre = aAcrescentar === "__livre__";

    const barra = aAcrescentar.indexOf("|");
    const origemEscolhida = livre || barra < 0 ? null : aAcrescentar.slice(0, barra);
    const nome = livre ? nomeLivre.trim() : barra < 0 ? aAcrescentar : aAcrescentar.slice(barra + 1);
    if (!nome) return;

    const repetido = nomeJaExiste(testes, nome);
    const cand = candidatos.find(
      (c) => c.nome === nome && (origemEscolhida === null || c.origem === origemEscolhida)
    );

    const spec = padronizarSentidos(specNova.trim() || cand?.especificacao || "");
    setTestes((atual) => [
      ...atual,
      novoTesteVazio(nome, spec, cand?.subMedidas ?? []),
    ]);
    setAAcrescentar("");
    setNomeLivre("");
    setSpecNova("");
    if (repetido) {
      const quantas = testes.filter((t) => normalizarNomeTeste(t.nome) === normalizarNomeTeste(nome)).length + 1;
      setMsg(
        `"${nome}" agora tem ${quantas} linhas neste laudo. As duas contam como medições ` +
          "do mesmo ensaio nas médias e nos gráficos. Não esqueça de salvar."
      );
    } else {
      setMsg(null);
    }
  }

  async function removerTeste(idx: number) {
    const t = testes[idx];
    if (!testeVazio(t)) {
      const ok = await pergunta.confirmar({
        titulo: "Remover teste",
        texto: `"${t.nome}" já tem resultado registrado.\n\nRemover apaga esse resultado do laudo. Confirma?`,
        sim: "Remover",
        perigo: true,
      });
      if (!ok) return;
    }
    setTestes((atual) => atual.filter((_, i) => i !== idx));
  }

  function iniciarEdicao() {
    setAAcrescentar("");
    setNomeLivre("");
    setSpecNova("");
    setProduto(ensaio.produto ?? "");
    setOp(ensaio.op ?? "");

    setTestes(
      (JSON.parse(JSON.stringify(ensaio.testes)) as ResultadoTeste[]).map((t) => {
        if (!medeCiclos(t.nome)) return t;
        const c = ciclosDoTeste(t);
        return { ...t, ...c, ciclosRealizados: t.ciclosRealizados ?? c.ciclosPrevistos };
      })
    );
    setFornecedor(ensaio.fornecedor ?? "");
    setCliente(ensaio.cliente ?? "");
    setOutrasOps((ensaio.outrasOps ?? []).join(", "));
    setObservacoesQualidade(ensaio.observacoesQualidade ?? "");
    setCaixa(ensaio.caixa ?? "");
    setResultadoGeral(ensaio.resultadoGeral ?? "");
    setMsg(null);
    setEditando(true);
  }

  async function excluir() {
    if (!ensaio.id) return;
    const confirmado = await pergunta.confirmar({
      titulo: "Excluir ensaio",
      texto: `Tem certeza que quer excluir o ensaio ${ensaio.numero}?\n\nEsta ação não pode ser desfeita.`,
      sim: "Excluir",
      perigo: true,
    });
    if (!confirmado) return;

    setExcluindo(true);
    setMsg(null);
    const supabase = criarClienteNavegador();
    const { error } = await supabase.from("ensaios").delete().eq("id", ensaio.id);

    if (error) {
      setMsg("Erro ao excluir: " + error.message);
      setExcluindo(false);
      return;
    }
    onExcluido(ensaio.id);
  }

  function editarSpec(idx: number, especificacao: string) {
    setTestes((atual) =>
      atual.map((t, i) => (i === idx ? { ...t, especificacao: especificacao.trim() ? especificacao : null } : t))
    );
  }

  function editarResultado(idx: number, valor: string) {
    setTestes((atual) =>
      atual.map((t, i) => (i === idx ? { ...t, resultado: valor } : t))
    );
  }

  function medeCiclos(nome: string): boolean {
    return Boolean(escalaDe?.(nome ?? "")?.medeCiclos);
  }

  function editarCiclos(idx: number, valor: string) {
    const so = valor.replace(/\D/g, "");
    setTestes((atual) =>
      atual.map((t, i) =>
        i === idx ? { ...t, ciclosRealizados: so ? Number(so) : null } : t
      )
    );
  }

  function editarSub(idx: number, chave: string, valor: string) {
    setTestes((atual) =>
      atual.map((t, i) =>
        i === idx
          ? { ...t, subResultados: { ...(t.subResultados ?? {}), [chave]: valor } }
          : t
      )
    );
  }

  async function salvar() {
    if (!ensaio.id) {
      setMsg("Este ensaio não tem identificador: recarregue a página.");
      return;
    }

    const original = new Map(ensaio.testes.map((t) => [t.nome, t]));
    const medicoes: MedicaoDigitada[] = [];
    for (const t of testes) {
      const antes = original.get(t.nome);
      const escala = escalaDe(t.nome);
      if (t.subResultados) {
        for (const [k, v] of Object.entries(t.subResultados)) {
          if (typeof v !== "string" || String(antes?.subResultados?.[k] ?? "") === v) continue;
          medicoes.push({ nome: t.nome, slot: k, texto: v, spec: specDoSlot(t, k), escala });
        }
      } else if (typeof t.resultado === "string" && String(antes?.resultado ?? "") !== t.resultado) {
        medicoes.push({ nome: t.nome, texto: t.resultado, spec: t.especificacao, escala });
      }
    }
    const avisos = conferirMedicoes(medicoes);
    if (avisos.length > 0 && !(await pergunta.confirmar({ titulo: "Conferir os resultados", texto: perguntaDosResultados(avisos), sim: "Gravar assim" }))) return;

    const testesNormalizados: ResultadoTeste[] = testes.map((t) => {
      const antes = original.get(t.nome);
      const escala = escalaDe(t.nome);
      if (t.subResultados) {
        const sub: Record<string, string | number | null> = {};
        for (const [k, v] of Object.entries(t.subResultados)) {
          const intocado = antes?.subResultados?.[k] !== undefined && String(antes.subResultados[k] ?? "") === String(v ?? "");
          sub[k] = intocado ? (antes?.subResultados?.[k] ?? null) : typeof v === "string" ? lerValorMedido(v, specDoSlot(t, k), k, escala).valor : v ?? null;
        }
        return { ...t, subResultados: sub };
      }
      const intocado = antes !== undefined && antes.resultado !== undefined && String(antes.resultado ?? "") === String(t.resultado ?? "");
      return {
        ...t,
        resultado: intocado
          ? (antes?.resultado ?? null)
          : typeof t.resultado === "string"
            ? lerValorMedido(t.resultado, t.especificacao, undefined, escala).valor
            : t.resultado ?? null,
      };
    });

    if (
      resultadoGeral === "Aprovado" &&
      ensaio.resultadoGeral !== "Aprovado" &&
      resultadoAutomatico(testesNormalizados, escalaDe) === "Reprovado" &&
      !(await pergunta.confirmar({
        titulo: "Aprovar contra o automático",
        texto:
          "Pelos valores do laudo, ele reprova. Marcar Aprovado à mão tira a reprovação da vista do PCP e do comercial.\n\nSe o lote vale com restrição, o caminho é AR. Aprovar mesmo assim?",
        sim: "Aprovar assim",
      }))
    )
      return;

    setSalvando(true);
    setMsg(null);

    const supabase = criarClienteNavegador();

    const r = await supabase
      .from("ensaios")
      .update({
        produto: produto.trim() || null,
        op: op.trim() || null,
        testes: testesNormalizados,
        fornecedor: fornecedor.trim() || null,
        cliente: cliente.trim() || null,
        outras_ops: lerOutrasOps(outrasOps, op),
        observacoes_qualidade: observacoesQualidade.trim() || null,
        caixa: caixa.trim() || null,
        resultado_geral: resultadoGeral || null,
      })
      .eq("id", ensaio.id)
      .select("id");

    const problema = conferirEscrita(r, "salvar o ensaio");
    if (problema) {
      setMsg(problema);
      setSalvando(false);
      return;
    }

    onSalvo({
      ...ensaio,
      produto: produto.trim() || null,
      op: op.trim() || null,
      testes: testesNormalizados,
      fornecedor: fornecedor.trim() || null,
      cliente: cliente.trim() || null,
      outrasOps: lerOutrasOps(outrasOps, op),
      observacoesQualidade: observacoesQualidade.trim() || null,
      caixa: caixa.trim() || null,
      resultadoGeral: resultadoGeral || null,
    });
    setSalvando(false);
    setEditando(false);
    setMsg("Ensaio atualizado.");
  }

  const resultadoAutomaticoAtual = resultadoAutomatico(testes, escalaDe);

  const resultadoVisao = resultadoDoEnsaio(ensaio, escalaDe);

  if (editando) {
    return (
      <div>
        {pergunta.janela}
        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="text-xs text-slate-500 dark:text-slate-400">
            Produto
            <input
              value={produto}
              onChange={(e) => setProduto(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="text-xs text-slate-500 dark:text-slate-400">
            {rotuloOrdem(ensaio.tipoMaterial, ensaio.op)}
            <input
              value={op}
              onChange={(e) => setOp(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>

          <div className="text-xs text-slate-500 dark:text-slate-400">
            Resultado
            <div className="mt-1 flex flex-wrap gap-1">
              {[
                { value: "", label: `Automático${resultadoAutomaticoAtual ? ` (${resultadoAutomaticoAtual})` : ""}` },
                { value: "Aprovado", label: "Aprovado" },
                { value: "AR", label: "AR (Aprovado com Restrição)" },
                { value: "Reprovado", label: "Reprovado" },
              ].map((o) => (
                <button
                  key={o.value || "auto"}
                  type="button"
                  onClick={() => setResultadoGeral(o.value)}
                  className={botaoMiudo(resultadoGeral === o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <label className="text-xs text-slate-500 dark:text-slate-400">
            Fornecedor
            <input
              value={fornecedor}
              onChange={(e) => setFornecedor(e.target.value)}
              placeholder="De quem veio o material"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="text-xs text-slate-500 dark:text-slate-400">
            Cliente (trading)
            <input
              value={cliente}
              onChange={(e) => setCliente(e.target.value)}
              placeholder="Para quem vai o material"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="text-xs text-slate-500 dark:text-slate-400">
            Outras OPs produzidas junto (mesmo lote)
            <input
              value={outrasOps}
              onChange={(e) => setOutrasOps(e.target.value)}
              placeholder="Número da OP"
              title="O laudo vale também para estas OPs. Separe por vírgula."
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="text-xs text-slate-500 dark:text-slate-400">
            Local de armazenamento
            <input
              value={caixa}
              onChange={(e) => setCaixa(e.target.value)}
              placeholder="Ex: CQ 138, CX 532"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
              <th className="py-2">Teste</th>
              <th className="py-2">Especificação</th>
              <th className="py-2">Resultado</th>
              <th className="py-2 w-8" />
            </tr>
          </thead>
          <tbody>
            {testes.map((t, i) => (
              <tr key={i} className="border-b border-slate-100 dark:border-slate-800/60">
                <td className="py-2 pr-2 text-slate-700 dark:text-slate-200">{t.nome}</td>
                <td className="py-2 pr-2 text-slate-500 dark:text-slate-400">

                  {t.especificacoesPorSlot && Object.keys(t.especificacoesPorSlot).length > 0 ? (
                    Object.entries(t.especificacoesPorSlot).map(([k, v]) => `${k}: ${v}`).join(" · ")
                  ) : (
                    <EditorEspecificacao valor={t.especificacao ?? ""} onChange={(novo) => editarSpec(i, novo)} />
                  )}
                </td>
                <td className="py-2">

                  {medeCiclos(t.nome) && (
                    <CampoCiclos
                      previsto={t.ciclosPrevistos}
                      valor={t.ciclosRealizados != null ? String(t.ciclosRealizados) : ""}
                      onChange={(v) => editarCiclos(i, v)}
                    />
                  )}
                  {t.subResultados ? (
                    <div className="flex flex-wrap gap-1">
                      {Object.keys(t.subResultados).map((k) => (
                        <span key={k} className="flex items-center gap-1">
                          <span className="text-xs text-slate-400">{k}</span>
                          <input
                            value={
                              t.subResultados![k] === null ||
                              t.subResultados![k] === undefined
                                ? ""
                                : String(t.subResultados![k])
                            }
                            onChange={(e) => editarSub(i, k, e.target.value)}
                            className="w-20 rounded border border-slate-300 px-1 py-0.5 text-sm outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </span>
                      ))}
                    </div>
                  ) : (
                    <input
                      value={
                        t.resultado === null || t.resultado === undefined
                          ? ""
                          : String(t.resultado)
                      }
                      onChange={(e) => editarResultado(i, e.target.value)}
                      className="w-28 rounded border border-slate-300 px-1 py-0.5 text-sm outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  )}
                </td>
                <td className="py-2 text-right">
                  <button
                    onClick={() => void removerTeste(i)}
                    title={`Remover "${t.nome}" deste laudo`}
                    className="rounded px-1 text-slate-300 transition hover:text-red-600 dark:text-slate-600 dark:hover:text-red-400"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/40">
          <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            Acrescentar teste a este laudo
          </p>
          <div className="flex flex-wrap items-start gap-2">
            <div className="min-w-[16rem] flex-1">
              <ComboBox
                opcoes={opcoesCandidato}
                valor={aAcrescentar}
                onChange={(v) => {
                  setAAcrescentar(v);
                  const c = candidatos.find((x) => x.nome === v);
                  setSpecNova(c?.especificacao ?? "");
                }}
                placeholder="Buscar teste…"
              />
            </div>
            {aAcrescentar === "__livre__" && (
              <input
                value={nomeLivre}
                onChange={(e) => setNomeLivre(e.target.value)}
                placeholder="Nome do teste"
                className="w-48 rounded border border-slate-300 px-2 py-2 text-sm outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            )}
            {aAcrescentar && (
              <input
                value={specNova}
                onChange={(e) => setSpecNova(e.target.value)}
                placeholder="Especificação (ex.: Mín. 8,00)"
                className="w-56 rounded border border-slate-300 px-2 py-2 text-sm outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            )}
            <button
              onClick={acrescentarTeste}
              disabled={
                !aAcrescentar ||
                (aAcrescentar === "__livre__" && !nomeLivre.trim())
              }
              className={BOTAO}
            >
              Acrescentar
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            O teste entra sem resultado. Registre o valor e salve. Testes do
            modelo da família já vêm com a especificação certa.
          </p>
        </div>

        <label className="mt-4 block text-xs text-slate-500 dark:text-slate-400">
          Observações Qualidade:
          <textarea
            value={observacoesQualidade}
            onChange={(e) => setObservacoesQualidade(e.target.value)}
            rows={3}
            placeholder="Observações do CQ sobre este ensaio…"
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>

        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={salvar}
            disabled={salvando}
            className={botao("firme", "medio")}
          >
            {salvando ? "Salvando…" : "Salvar"}
          </button>
          <button
            onClick={() => setEditando(false)}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancelar
          </button>
          {podeApagar && (
            <button
              onClick={excluir}
              disabled={excluindo}
              className="ml-auto rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-500/10"
            >
              {excluindo ? "Excluindo…" : "Excluir ensaio"}
            </button>
          )}
          {msg && <span className="text-xs text-slate-500">{msg}</span>}
        </div>
      </div>
    );
  }

  return (
    <div>
      {pergunta.janela}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {ensaio.produto || ensaio.familia}
          </h2>
          <p className="text-xs text-slate-400">
            Ensaio {ensaio.numero} · {ensaio.familia}
            {ensaio.tipoMaterial ? ` · ${ensaio.tipoMaterial}` : ""}
            {ensaio.op ? ` · ${rotuloOrdem(ensaio.tipoMaterial, ensaio.op)} ${textoDasOps(ensaio.op, ensaio.outrasOps)}` : ""}
            {ensaio.fornecedor ? ` · Fornecedor: ${ensaio.fornecedor}` : ""}
            {ensaio.cliente ? ` · Cliente: ${ensaio.cliente}` : ""}
            {ensaio.caixa ? ` · Guardada em ${ensaio.caixa}` : ""}
          </p>

          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {dataDoEnsaioISO(ensaio.data) ? (
              <>
                Ensaio de{" "}
                <strong className="text-slate-700 dark:text-slate-200">
                  {paraBr(dataDoEnsaioISO(ensaio.data))}
                </strong>
              </>
            ) : ensaio.data ? (
              <span
                className="text-amber-600 dark:text-amber-400"
                title="A data está gravada como texto e não dá para ler. Ver a data original ao lado."
              >
                Data ilegível: “{ensaio.data}”
              </span>
            ) : (
              <span className="text-slate-400">Sem data de ensaio</span>
            )}
            {ensaio.criadoEm && (
              <span className="text-slate-400">
                {" · "}
                {veioDaImportacao(ensaio.criadoEm) ? "importado em " : "aberto em "}
                {paraBr(ensaio.criadoEm.slice(0, 10))}
              </span>
            )}
          </p>
          {resultadoVisao && (
            <span
              className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${corResultado(resultadoVisao)}`}
            >
              {resultadoVisao === "AR"
                ? "AR: Aprovado com Restrição"
                : resultadoVisao}
            </span>
          )}
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            onClick={async () => {
              setExportando("excel");
              const { exportarEnsaioExcel } = await import("@/lib/qualidade/exportar");
              exportarEnsaioExcel(ensaio, escalaDe);
              setExportando(null);
            }}
            disabled={exportando !== null}
            className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Exportar para Excel"
          >
            {exportando === "excel" ? "…" : "Excel"}
          </button>
          <button
            onClick={async () => {
              setExportando("pdf");
              const { exportarEnsaioPDF } = await import("@/lib/qualidade/exportar");
              exportarEnsaioPDF(ensaio, escalaDe);
              setExportando(null);
            }}
            disabled={exportando !== null}
            className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Exportar para PDF"
          >
            {exportando === "pdf" ? "…" : "PDF"}
          </button>
          {podeEditar && (
            <button
              onClick={iniciarEdicao}
              className="rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Editar
            </button>
          )}
        </div>
      </div>

      {msg && <p className="mb-2 text-xs text-teal-600 dark:text-teal-400">{msg}</p>}

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
            <th className="py-2">Teste</th>
            <th className="py-2">Especificação</th>
            <th className="py-2">Resultado</th>
          </tr>
        </thead>
        <tbody>
          {ensaio.testes.map((t, i) => (
            <tr key={i} className="border-b border-slate-100 dark:border-slate-800/60">
              <td className="py-2 text-slate-700 dark:text-slate-200">{t.nome}</td>
              <td className="py-2 text-slate-500 dark:text-slate-400">
                {especificacaoComCiclos(t.especificacao, t.ciclosPrevistos) || "—"}
              </td>
              <td className="py-2 text-slate-800 dark:text-slate-100">
                {t.ciclosRealizados != null && (
                  <span className="mr-2 text-slate-500 dark:text-slate-400">
                    {textoDeCiclos(t.ciclosRealizados)} ·
                  </span>
                )}
                {t.subResultados ? (
                  Object.entries(t.subResultados).map(([k, v], j) => {

                    const reprovado =
                      avaliarValor(specDoSlot(t, k), v, k, escalaDe?.(t.nome ?? ""), t.nome) ===
                      "reprovado";
                    return (
                      <span key={k}>
                        {j > 0 && "  ·  "}
                        <span className={reprovado ? "font-semibold text-red-600 dark:text-red-400" : ""}>
                          {k}: {formatarValor(v)}
                        </span>
                      </span>
                    );
                  })
                ) : (
                  <span
                    className={
                      avaliarValor(
                        t.especificacao,
                        t.resultado,
                        undefined,
                        escalaDe?.(t.nome ?? ""),
                        t.nome
                      ) === "reprovado"
                        ? "font-semibold text-red-600 dark:text-red-400"
                        : ""
                    }
                  >
                    {formatarValor(t.resultado)}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
        <h3 className="text-xs font-medium uppercase text-slate-400">
          Observações Qualidade:
        </h3>
        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
          {ensaio.observacoesQualidade || "—"}
        </p>
      </div>
    </div>
  );
}

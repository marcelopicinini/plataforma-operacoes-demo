"use client";

import { useMemo, useState } from "react";
import { useProjetos } from "@/lib/projetos/useProjetos";
import { useRegrasEtiqueta } from "@/lib/projetos/useRegrasEtiqueta";
import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";
import { usePergunta } from "@/components/ui/Pergunta";

export default function RegraEtiquetas({ podeEditar }: { podeEditar: boolean }) {
  const { regras, existeTabela, semColunaDaGeometria, carregado, erro, gravar, apagar } = useRegrasEtiqueta();

  const { clientes } = useProjetos("nenhuma");
  const pergunta = usePergunta();

  const [cliente, setCliente] = useState("");
  const [porPrancheta, setPorPrancheta] = useState(1);
  const [porProva, setPorProva] = useState(0);
  const [extras, setExtras] = useState(0);

  const [mostrarGeometria, setMostrarGeometria] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const padrao = useMemo(() => regras.find((r) => r.cliente === null), [regras]);
  const doCliente = useMemo(() => regras.filter((r) => r.cliente !== null), [regras]);

  const nomesDeCliente = useMemo(
    () => clientes.map((c) => c.nome).sort((a, b) => a.localeCompare(b, "pt-BR")),
    [clientes]
  );

  async function salvar(alvo: string | null) {
    setSalvando(true);
    setAviso(null);
    const ok = await gravar({ cliente: alvo, porPrancheta, porProva, extras, mostrarGeometria });
    setSalvando(false);
    if (ok) {
      setAviso(alvo ? `Regra de ${alvo} gravada.` : "Regra padrão gravada.");
      if (alvo) setCliente("");
    }
  }

  function carregarNoFormulario(r: { cliente: string | null; porPrancheta: number; porProva: number; extras: number; mostrarGeometria: boolean }) {
    setCliente(r.cliente ?? "");
    setPorPrancheta(r.porPrancheta);
    setPorProva(r.porProva);
    setExtras(r.extras);
    setMostrarGeometria(r.mostrarGeometria);
    setAviso(null);
  }

  if (!carregado) return null;

  if (!existeTabela) {
    return (
      <section className="rounded-lg border border-amber-300 bg-amber-50 p-5 dark:border-amber-800/60 dark:bg-amber-950/25">
        <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-300">
          Etiquetas: quantas imprimir
        </h2>
        <p className="mt-1 text-sm text-amber-800 dark:text-amber-200/90">
          Falta rodar <code>supabase/81-variantes-etiqueta.sql</code>. Até lá a
          impressão usa o padrão de <strong>uma etiqueta por prancheta pedida</strong>,
          e a quantidade continua editável linha por linha na aba Etiquetas.
        </p>
      </section>
    );
  }

  const exemplo = 3 * porPrancheta + porProva + extras;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      {pergunta.janela}
      <div className="mb-1 flex flex-wrap items-baseline gap-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Etiquetas: quantas imprimir
        </h2>
        <span className="rounded bg-slate-100 px-2 py-0.5 text-[0.7rem] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          decide a aba Etiquetas
        </span>
      </div>
      <p className="mb-4 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
        A conta é{" "}
        <strong>fichas × por prancheta + (com peças) + fixas</strong>. As peças
        de uma ficha vão juntas e levam a quantidade &ldquo;com peças&rdquo; uma vez
        só, tenha a ficha 1 ou 10 peças; sem peças, nenhuma. A regra padrão vale
        para todo cliente que não tiver a sua. O que estiver
        cadastrado aqui é o que aparece pré-preenchido na hora de imprimir, e lá
        ainda dá para corrigir linha por linha.
      </p>
      <p className="mb-4 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
        Aqui também se decide se a etiqueta do cliente <strong>mostra a geometria</strong>.
        Desligado, a linha inteira some da etiqueta impressa. É cadastro, e não só
        um botão na hora de imprimir, porque esquecer tem custo de um lado só: sem
        a geometria quando podia, a etiqueta fica mais pobre; com a geometria quando
        não podia, ela já saiu colada na prancheta.
      </p>

      {semColunaDaGeometria && (
        <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/25 dark:text-amber-300">
          Falta rodar <code>supabase/162-etiqueta-sem-geometria.sql</code>: até lá a
          etiqueta sai <strong>sempre com a geometria</strong>, como sempre saiu, e a
          escolha por cliente não é guardada. Na aba Etiquetas dá para desmarcar
          ficha a ficha na hora de imprimir.
        </p>
      )}
      {erro && (
        <p className="mb-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-500/10 dark:text-red-400">
          {erro}
        </p>
      )}
      {aviso && (
        <p className="mb-3 rounded-md border border-teal-300 bg-teal-50 px-3 py-2 text-xs text-teal-800 dark:border-teal-800 dark:bg-teal-950/30 dark:text-teal-300">
          {aviso}
        </p>
      )}

      <div className="mb-4 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Regra padrão
        </p>
        <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
          {padrao ? (
            <>
              <strong>{padrao.porPrancheta}</strong> por prancheta
              {padrao.porProva > 0 && (
                <>
                  , <strong>{padrao.porProva}</strong> quando tem peças
                </>
              )}
              {padrao.extras > 0 && (
                <>
                  , mais <strong>{padrao.extras}</strong> fixas
                </>
              )}
            </>
          ) : (
            "uma por prancheta (padrão de fábrica)"
          )}
          {padrao && !padrao.mostrarGeometria && (
            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
              sem geometria
            </span>
          )}
          {podeEditar && padrao && (
            <button
              onClick={() => carregarNoFormulario(padrao)}
              className="ml-3 text-xs text-teal-600 underline hover:text-teal-700 dark:text-teal-400"
            >
              editar
            </button>
          )}
        </p>
      </div>

      {doCliente.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <Ordenavel linhas={doCliente} ordemNatural="do cadastro">
            {(o) => (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("cliente", true)} className="px-2 py-1.5">Cliente</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("porPrancheta")} alinhamento="direita" className="px-2 py-1.5">Por prancheta</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("porProva")} alinhamento="direita" className="px-2 py-1.5">Com peças</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("extras")} alinhamento="direita" className="px-2 py-1.5">Fixas</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("mostrarGeometria")} className="px-2 py-1.5 text-center">Geometria</ThOrdenavel>
                    <th className="px-2 py-1.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="px-2 py-1.5 font-medium text-slate-800 dark:text-slate-100">
                        {r.cliente}
                      </td>
                      <td className="px-2 py-1.5 text-right">{r.porPrancheta}</td>
                      <td className="px-2 py-1.5 text-right">{r.porProva}</td>
                      <td className="px-2 py-1.5 text-right">{r.extras}</td>
                      <td className="px-2 py-1.5 text-center text-xs">
                        {r.mostrarGeometria ? (
                          <span className="text-slate-500 dark:text-slate-400">sai</span>
                        ) : (
                          <span className="font-medium text-amber-700 dark:text-amber-400">não sai</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {podeEditar && (
                          <>
                            <button
                              onClick={() => carregarNoFormulario(r)}
                              className="text-xs text-teal-600 underline hover:text-teal-700 dark:text-teal-400"
                            >
                              editar
                            </button>
                            <button
                              onClick={async () => {
                                if (!(await pergunta.confirmar({ texto: `Apagar a regra de ${r.cliente}? Ele volta a seguir o padrão.`, sim: "Apagar", perigo: true }))) return;
                                await apagar(r.id);
                              }}
                              className="ml-3 text-xs text-slate-400 underline hover:text-red-500"
                            >
                              apagar
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      )}

      {podeEditar && (
        <div className="rounded-md border border-slate-200 p-4 dark:border-slate-800">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Cadastrar ou alterar
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
              Cliente
              <input
                value={cliente}
                onChange={(e) => setCliente(e.target.value)}
                list="clientes-etiqueta"
                placeholder="vazio = regra padrão"
                className="w-64 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <datalist id="clientes-etiqueta">
                {nomesDeCliente.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </label>
            {(
              [
                ["Por prancheta", porPrancheta, setPorPrancheta],
                ["Com peças (qualquer qtd.)", porProva, setPorProva],
                ["Fixas", extras, setExtras],
              ] as const
            ).map(([rotulo, valor, setar]) => (
              <label key={rotulo} className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
                {rotulo}
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={valor}
                  onChange={(e) => setar(Math.max(0, Number(e.target.value) || 0))}
                  className="w-20 rounded-md border border-slate-300 px-2 py-1 text-right text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            ))}
            <label className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
              Geometria na etiqueta
              <span className="flex items-center gap-2 rounded-md border border-slate-300 px-2 py-1.5 dark:border-slate-700">
                <input
                  type="checkbox"
                  checked={mostrarGeometria}
                  onChange={(e) => setMostrarGeometria(e.target.checked)}
                  disabled={semColunaDaGeometria}
                  className="h-4 w-4 accent-teal-600"
                />
                <span className="text-sm text-slate-700 dark:text-slate-200">
                  {mostrarGeometria ? "sai na etiqueta" : "não sai"}
                </span>
              </span>
            </label>
            <button
              onClick={() => salvar(cliente.trim() || null)}
              disabled={salvando}
              className="rounded-md bg-teal-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
            >
              {salvando ? "Gravando…" : cliente.trim() ? "Gravar regra do cliente" : "Gravar regra padrão"}
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Exemplo: uma ficha pedindo <strong>3 fichas e 5 peças</strong> sai
            com <strong>{exemplo}</strong> etiqueta{exemplo === 1 ? "" : "s"} (
            {3 * porPrancheta} + {porProva} + {extras}), ou{" "}
            {Math.ceil(exemplo / 10)} folha{Math.ceil(exemplo / 10) === 1 ? "" : "s"}.
          </p>
        </div>
      )}
    </section>
  );
}

"use client";

import { useMemo, useState } from "react";
import { useDepara } from "@/lib/projetos/useDepara";
import { useCadastro } from "@/lib/projetos/useCadastro";
import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";
import { usePergunta } from "@/components/ui/Pergunta";

export default function DeParaCadastro({ podeEditar }: { podeEditar: boolean }) {
  const { regras, existeTabela, carregado, erro, gravar, apagar, geometriasDe, acrescentarGeometria, tirarGeometria, existeTabelaDeGeometrias } = useDepara();
  const cad = useCadastro();

  const [familia, setFamilia] = useState("");
  const [geometria, setGeometria] = useState("");
  const [base, setBase] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const pergunta = usePergunta();

  const familias = useMemo(() => cad.listas.get("familia") ?? [], [cad.listas]);
  const geometrias = useMemo(() => cad.listas.get("geometria") ?? [], [cad.listas]);
  const bases = useMemo(() => cad.listas.get("base") ?? [], [cad.listas]);

  if (!carregado) return null;

  if (!existeTabela) {
    return (
      <section className="rounded-lg border border-amber-300 bg-amber-50 p-5 dark:border-amber-800/60 dark:bg-amber-950/25">
        <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-300">
          De-para: família preenche geometria e liga
        </h2>
        <p className="mt-1 text-sm text-amber-800 dark:text-amber-200/90">
          Falta rodar <code>supabase/82-variantes-cadastro-e-retorno.sql</code>. Até
          lá, geometria e liga continuam sendo escolhidas à mão na Nova ficha.
        </p>
      </section>
    );
  }

  async function salvar() {
    setSalvando(true);
    setAviso(null);
    const err = await gravar({ familia, geometria, base });
    setSalvando(false);
    if (err) return setAviso(err);
    setFamilia("");
    setGeometria("");
    setBase("");
    setAviso("De-para gravado.");
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      {pergunta.janela}
      <div className="mb-1 flex flex-wrap items-baseline gap-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          De-para: a família preenche geometria e liga
        </h2>
        <span className="rounded bg-slate-100 px-2 py-0.5 text-[0.7rem] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          usado na Nova ficha
        </span>
      </div>
      <p className="mb-4 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
        Escolher a família na Nova ficha passa a preencher a geometria e a liga
        cadastradas aqui. <strong>Só preenche campo vazio:</strong> se o comercial
        já escreveu a geometria à mão, o de-para não sobrescreve. Família sem
        de-para continua sendo preenchida à mão, como hoje.
      </p>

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

      {regras.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <Ordenavel linhas={regras} ordemNatural="do cadastro">
            {(o) => (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("familia", true)} className="px-2 py-1.5">Família</ThOrdenavel>
                    <th className="px-2 py-1.5">Geometria</th>
                    <ThOrdenavel {...o.cabecalho("base", true)} className="px-2 py-1.5">Liga</ThOrdenavel>
                    <th className="px-2 py-1.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="px-2 py-1.5 font-medium text-slate-800 dark:text-slate-100">
                        {r.familia}
                      </td>

                      <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">
                        <div className="flex flex-wrap items-center gap-1">
                          {geometriasDe(r.id).map((e) => (
                            <span key={e.id} className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">
                              {e.geometria}
                              {podeEditar && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!(await pergunta.confirmar({ titulo: "Tirar geometria", texto: `Tirar a geometria ${e.geometria} da família ${r.familia}?`, sim: "Tirar", perigo: true }))) return;
                                    setAviso(await tirarGeometria(e.id));
                                  }}
                                  title={"Tirar " + e.geometria + " desta família"}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          ))}

                          {!geometriasDe(r.id).length && (r.geometria
                            ? <span className="text-xs">{r.geometria}</span>
                            : <span className="text-slate-400">à mão</span>)}
                          {podeEditar && existeTabelaDeGeometrias && (
                            <button
                              type="button"
                              onClick={async () => {
                                const nova = await pergunta.pedirTexto({ titulo: "Acrescentar geometria", texto: `Acrescentar geometria em ${r.familia}:`, rotulo: "Geometria", sim: "Acrescentar" });
                                if (nova === null) return;
                                setAviso(await acrescentarGeometria(r.id, nova));
                              }}
                              className="rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700"
                              title="A família pode ter mais de uma geometria."
                            >
                              +
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">
                        {r.base || <span className="text-slate-400">à mão</span>}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {podeEditar && (
                          <>
                            <button
                              onClick={() => {
                                setFamilia(r.familia);
                                setGeometria(r.geometrias[0] ?? r.geometria ?? "");
                                setBase(r.base ?? "");
                                setAviso(null);
                              }}
                              className="text-xs text-teal-600 underline hover:text-teal-700 dark:text-teal-400"
                            >
                              editar
                            </button>
                            <button
                              onClick={async () => {
                                if (!(await pergunta.confirmar({ texto: `Apagar o de-para de ${r.familia}?`, sim: "Apagar", perigo: true }))) return;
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
            {(
              [
                ["Família", familia, setFamilia, familias, "depara-familias", "obrigatória"],
                ["Geometria", geometria, setGeometria, geometrias, "depara-geometrias", "vazio = à mão"],
                ["Base", base, setBase, bases, "depara-bases", "vazio = à mão"],
              ] as const
            ).map(([rotulo, valor, setar, opcoes, listaId, dica]) => (
              <label
                key={rotulo}
                className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400"
              >
                {rotulo} <span className="text-slate-400">({dica})</span>
                <input
                  value={valor}
                  onChange={(e) => setar(e.target.value)}
                  list={listaId}
                  className="w-56 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
                <datalist id={listaId}>
                  {opcoes.map((o) => (
                    <option key={o} value={o} />
                  ))}
                </datalist>
              </label>
            ))}
            <button
              onClick={salvar}
              disabled={salvando || !familia.trim()}
              className="rounded-md bg-teal-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
            >
              {salvando ? "Gravando…" : "Gravar de-para"}
            </button>
          </div>
          {!geometria.trim() && !base.trim() && familia.trim() && (
            <p className="mt-3 text-xs text-amber-600 dark:text-amber-500">
              Sem geometria e sem base, o de-para não preenche nada. Escolha pelo
              menos um dos dois.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

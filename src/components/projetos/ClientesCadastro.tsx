"use client";

import { useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";
import { useProjetos } from "@/lib/projetos/useProjetos";
import { useCadastro } from "@/lib/projetos/useCadastro";
import { useClienteMarcas } from "@/lib/projetos/useClienteMarcas";
import Ordenavel from "@/components/ui/Ordenavel";
import ComboBox from "@/components/ui/ComboBox";
import { ThOrdenavel } from "@/components/ui/base";
import { usePergunta } from "@/components/ui/Pergunta";

export default function ClientesCadastro({ podeEditar }: { podeEditar: boolean }) {

  const { clientes, carregado, recarregar } = useProjetos("nenhuma");
  const cad = useCadastro();
  const marcas = useMemo(() => cad.listas.get("marca") ?? [], [cad.listas]);
  const representantes = useMemo(() => cad.listas.get("representante") ?? [], [cad.listas]);

  const vinculo = useClienteMarcas();
  const pergunta = usePergunta();
  const [marcaNova, setMarcaNova] = useState("");

  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<{ representante: string; dias: number }>({ representante: "", dias: 5 });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [verDesativados, setVerDesativados] = useState(false);

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return clientes
      .filter((c) => verDesativados || c.ativo !== false)
      .filter((c) => !t || c.nome.toLowerCase().includes(t) || (c.grupo ?? "").toLowerCase().includes(t))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [clientes, busca, verDesativados]);

  const desativados = useMemo(() => clientes.filter((c) => c.ativo === false).length, [clientes]);

  async function alternarAtivo(id: string, nome: string, ativo: boolean) {
    if (
      ativo &&
      !(await pergunta.confirmar({
        titulo: "Desativar cliente",
        texto: `Desativar ${nome}? Ele sai da lista da Nova ficha e da Solicitar ficha. As fichas dele continuam no histórico, e dá para reativar depois.`,
        sim: "Desativar",
        perigo: true,
      }))
    )
      return;
    setErro(null);
    const r = await criarClienteNavegador().from("projetos_cliente").update({ ativo: !ativo }).eq("id", id).select("id");
    const problema = conferirEscrita(r, ativo ? "desativar o cliente" : "reativar o cliente");
    if (problema) return setErro(problema);
    await recarregar();
  }

  const semMarca = useMemo(
    () => clientes.filter((c) => !(vinculo.porCliente.get(c.id)?.length)).length,
    [clientes, vinculo.porCliente]
  );

  const semRepresentante = useMemo(
    () => clientes.filter((c) => !c.representante?.trim()).length,
    [clientes]
  );

  async function salvar(id: string) {
    setSalvando(true);
    setErro(null);
    const sb = criarClienteNavegador();

    const r = await sb
      .from("projetos_cliente")
      .update({ representante: rascunho.representante.trim() || null, dias_uteis: rascunho.dias })
      .eq("id", id)
      .select("id");
    setSalvando(false);
    const problema = conferirEscrita(r, "salvar o cliente");
    if (problema) return setErro(problema);
    setEditando(null);
    await recarregar();
  }

  if (!carregado) return null;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      {pergunta.janela}
      <div className="mb-1 flex flex-wrap items-baseline gap-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Clientes</h2>
        <span className="rounded bg-slate-100 px-2 py-0.5 text-[0.7rem] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {clientes.length} cadastrados
        </span>
        {semMarca > 0 && (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-[0.7rem] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
            {semMarca} sem marca
          </span>
        )}
        {desativados > 0 && (
          <button
            type="button"
            onClick={() => setVerDesativados((v) => !v)}
            className="rounded bg-slate-100 px-2 py-0.5 text-[0.7rem] font-medium text-slate-600 underline decoration-dotted hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300"
            title="Clientes desativados não aparecem para escolher na Nova ficha nem na Solicitar ficha."
          >
            {desativados} desativado{desativados === 1 ? "" : "s"} · {verDesativados ? "esconder" : "mostrar"}
          </button>
        )}
        {semRepresentante > 0 && (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-[0.7rem] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
            {semRepresentante} sem representante
          </span>
        )}

        {!vinculo.tabelaExiste && (
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[0.7rem] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            as marcas por cliente só aparecem depois de rodar a migração 166
          </span>
        )}
      </div>
      <p className="mb-4 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
        O cliente nasce quando alguém digita o nome na Nova ficha. Aqui se
        corrige o <strong>prazo em dias úteis</strong>, o{" "}
        <strong>representante</strong> (um por cliente) e as{" "}
        <strong>marcas</strong> — que podem ser várias, e a mesma marca pode
        estar em mais de um cliente. Cliente sem marca cadastrada faz a Nova ficha
        sugerir <strong>o próprio nome do cliente</strong>, que é a regra dele.
        Cliente <strong>desativado</strong> sai da lista ao lançar um desenvolvimento.
      </p>

      {erro && (
        <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/25 dark:text-amber-300">
          {erro}
        </p>
      )}

      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="buscar por nome ou grupo"
        className="mb-3 w-72 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
      />

      <div className="max-h-96 overflow-y-auto overflow-x-auto">
        <Ordenavel linhas={visiveis} ordemNatural="do cadastro">
          {(o) => (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white dark:bg-slate-950">
                <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                  <ThOrdenavel {...o.cabecalho("nome", true)} className="px-2 py-1.5">Cliente</ThOrdenavel>
                  <th className="px-2 py-1.5">Marcas</th>
                  <ThOrdenavel {...o.cabecalho("representante", true)} className="px-2 py-1.5">Representante</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("dias_uteis")} alinhamento="direita" className="px-2 py-1.5">Dias úteis</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("grupo", true)} className="px-2 py-1.5">Grupo</ThOrdenavel>
                  <th className="px-2 py-1.5"></th>
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((c) => {
                  const emEdicao = editando === c.id;
                  return (
                    <tr key={c.id} className={`border-b border-slate-100 dark:border-slate-800/60 ${c.ativo === false ? "opacity-60" : ""}`}>
                      <td className="px-2 py-1.5 font-medium text-slate-800 dark:text-slate-100">
                        {c.nome}
                        {c.ativo === false && (
                          <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                            desativado
                          </span>
                        )}
                      </td>

                      <td className="px-2 py-1.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {(vinculo.porCliente.get(c.id) ?? []).map((v) => (
                            <span key={v.id} className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">
                              {v.marca}
                              {podeEditar && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!(await pergunta.confirmar({ titulo: "Tirar marca", texto: `Tirar a marca ${v.marca} do cliente ${c.nome}? A marca continua no cadastro.`, sim: "Tirar", perigo: true }))) return;
                                    setErro(await vinculo.desvincular(v.id));
                                  }}
                                  title={"Tirar " + v.marca + " deste cliente. A marca continua no cadastro."}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          ))}
                          {!(vinculo.porCliente.get(c.id) ?? []).length && (
                            <span className="text-xs text-slate-400" title="A Nova ficha vai sugerir o nome do cliente.">
                              usa o nome do cliente
                            </span>
                          )}
                          {podeEditar && emEdicao && (
                            <>
                              <input
                                value={marcaNova}
                                onChange={(e) => setMarcaNova(e.target.value)}
                                list="marcas-do-cadastro"
                                placeholder="acrescentar marca"
                                className="w-40 rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                              <datalist id="marcas-do-cadastro">
                                {marcas.map((m) => (
                                  <option key={m} value={m} />
                                ))}
                              </datalist>
                              <button
                                type="button"
                                onClick={async () => {
                                  const p = await vinculo.vincular(c.id, marcaNova);
                                  setErro(p);
                                  if (!p) setMarcaNova("");
                                }}
                                className="rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700"
                              >
                                +
                              </button>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="px-2 py-1.5">
                        {emEdicao ? (
                          <div className="w-44">

                            <ComboBox
                              opcoes={[
                                { value: "", label: "sem representante" },
                                ...representantes.map((r) => ({ value: r, label: r })),
                                ...(c.representante?.trim() && !representantes.includes(c.representante)
                                  ? [{ value: c.representante, label: `${c.representante} (fora do cadastro)` }]
                                  : []),
                              ]}
                              valor={rascunho.representante}
                              onChange={(v) => setRascunho((r) => ({ ...r, representante: v }))}
                            />
                          </div>
                        ) : c.representante?.trim() ? (
                          c.representante
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {emEdicao ? (
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={rascunho.dias}
                            onChange={(e) =>
                              setRascunho((r) => ({ ...r, dias: Number(e.target.value) || 0 }))
                            }
                            className="w-16 rounded border border-slate-300 px-1.5 py-0.5 text-right text-sm dark:border-slate-700 dark:bg-slate-900"
                          />
                        ) : (
                          c.dias_uteis
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {c.grupo ?? ""}
                      </td>
                      <td className="px-2 py-1.5 text-right whitespace-nowrap">
                        {podeEditar &&
                          (emEdicao ? (
                            <>
                              <button
                                onClick={() => salvar(c.id)}
                                disabled={salvando}
                                className="rounded bg-teal-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-teal-700 disabled:opacity-50"
                              >
                                salvar
                              </button>
                              <button
                                onClick={() => setEditando(null)}
                                className="ml-2 text-xs text-slate-400 underline"
                              >
                                cancelar
                              </button>
                            </>
                          ) : (
                            <>
                            <button
                              onClick={() => {
                                setEditando(c.id);
                                setRascunho({ representante: c.representante ?? "", dias: c.dias_uteis });
                                setMarcaNova("");
                                setErro(null);
                              }}
                              className="text-xs text-teal-600 underline hover:text-teal-700 dark:text-teal-400"
                            >
                              editar
                            </button>
                            <button
                              onClick={() => void alternarAtivo(c.id, c.nome, c.ativo !== false)}
                              className="ml-3 text-xs text-slate-500 underline hover:text-rose-600 dark:text-slate-400"
                            >
                              {c.ativo === false ? "reativar" : "desativar"}
                            </button>
                            </>
                          ))}
                      </td>
                    </tr>
                  );
                })}
                {visiveis.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-2 py-6 text-center text-sm text-slate-400">
                      Nenhum cliente encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Ordenavel>
      </div>
    </section>
  );
}

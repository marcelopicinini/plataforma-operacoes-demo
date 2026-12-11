"use client";

import { useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";
import { useProjetos } from "@/lib/projetos/useProjetos";
import { useCadastro } from "@/lib/projetos/useCadastro";
import { useClienteMarcas } from "@/lib/projetos/useClienteMarcas";
import { Secao, ThOrdenavel } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";

const chave = (v: string | null | undefined): string =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");

export default function RepresentantesCadastro({ podeEditar }: { podeEditar: boolean }) {

  const { clientes, carregado, recarregar } = useProjetos("nenhuma");
  const cad = useCadastro();
  const vinculo = useClienteMarcas();

  const [escolhido, setEscolhido] = useState("");
  const [busca, setBusca] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const representantes = useMemo(() => {
    const m = new Map<string, { nome: string; clientes: typeof clientes; noCadastro: boolean }>();
    for (const nome of cad.listas.get("representante") ?? []) {
      m.set(chave(nome), { nome, clientes: [], noCadastro: true });
    }
    for (const c of clientes) {
      const k = chave(c.representante);
      if (k === "") continue;
      const atual = m.get(k);
      if (atual) atual.clientes = [...atual.clientes, c];
      else m.set(k, { nome: (c.representante ?? "").trim(), clientes: [c], noCadastro: false });
    }
    return [...m.values()].sort(
      (a, b) => b.clientes.length - a.clientes.length || a.nome.localeCompare(b.nome, "pt-BR")
    );
  }, [clientes, cad.listas]);

  const atual = useMemo(
    () => representantes.find((r) => chave(r.nome) === chave(escolhido)) ?? null,
    [representantes, escolhido]
  );

  const semRepresentante = useMemo(
    () => clientes.filter((c) => !c.representante?.trim()),
    [clientes]
  );

  const paraAcrescentar = useMemo(() => {
    const t = busca.trim().toLowerCase();
    const semDono = (x: (typeof clientes)[number]) => !x.representante?.trim();
    return clientes
      .filter((c) => chave(c.representante) !== chave(escolhido))
      .filter((c) => !t || c.nome.toLowerCase().includes(t))

      .sort(
        (a, b) =>
          Number(semDono(b)) - Number(semDono(a)) || a.nome.localeCompare(b.nome, "pt-BR")
      )

      .slice(0, 40);
  }, [clientes, busca, escolhido]);

  async function passarPara(clienteId: string, nome: string | null) {
    setSalvando(true);
    setErro(null);
    const sb = criarClienteNavegador();
    const r = await sb
      .from("projetos_cliente")
      .update({ representante: nome })
      .eq("id", clienteId)
      .select("id");
    setSalvando(false);

    const problema = conferirEscrita(r, "mudar o representante do cliente");
    if (problema) return setErro(problema);
    await recarregar();
  }

  if (!carregado) return null;

  return (

    <Secao
      titulo="Representante × cliente × marcas"
      explica={
        <>
          A mesma informação da aba <strong>Clientes</strong>, lida pelo outro
          lado: um representante atende <strong>vários clientes</strong>, e cada
          cliente traz <strong>as marcas dele</strong>. As marcas se cadastram na
          aba Clientes, porque a marca é do cliente e não do representante — a
          mesma marca aparece em mais de um cliente.
        </>
      }
      acoes={
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[0.7rem] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {representantes.length} representantes
          </span>

          {semRepresentante.length > 0 && (
            <span className="rounded bg-amber-100 px-2 py-0.5 text-[0.7rem] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
              {semRepresentante.length} clientes sem representante
            </span>
          )}

          {!vinculo.tabelaExiste && (
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[0.7rem] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              as marcas só aparecem depois de rodar a migração 166
            </span>
          )}
        </div>
      }
    >
      <div className="mt-3 space-y-4">
      {erro && (
        <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {erro}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">

        <div className="max-h-[28rem] overflow-y-auto rounded-md border border-slate-200 dark:border-slate-800">
          {representantes.map((r) => (
            <button
              key={r.nome}
              type="button"
              onClick={() => setEscolhido(chave(r.nome) === chave(escolhido) ? "" : r.nome)}
              className={`flex w-full items-center justify-between border-b border-slate-100 px-3 py-1.5 text-left text-sm transition last:border-0 dark:border-slate-900 ${
                chave(r.nome) === chave(escolhido)
                  ? "bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                  : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-900"
              }`}
            >
              <span className="truncate">
                {r.nome}

                {!r.noCadastro && (
                  <span
                    className="ml-1 text-[0.65rem] text-amber-700 dark:text-amber-400"
                    title="Este nome está nos clientes mas não na lista de Representantes. Cadastre-o em Listas → Representantes."
                  >
                    fora da lista
                  </span>
                )}
              </span>
              <span className="ml-2 shrink-0 text-xs tabular-nums text-slate-400">
                {r.clientes.length}
              </span>
            </button>
          ))}
          {representantes.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-slate-400">
              Nenhum representante cadastrado ainda.
            </p>
          )}
        </div>

        <div>
          {atual === null ? (
            <p className="rounded-md border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-400 dark:border-slate-700">
              Escolha um representante ao lado para ver os clientes dele.
            </p>
          ) : (
            <div className="space-y-3">
              <Ordenavel linhas={atual.clientes} ordemNatural="do cadastro">
                {(o) => (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800">
                        <ThOrdenavel {...o.cabecalho("nome", true)} maiusculas={false} className="pb-1 font-medium">Cliente</ThOrdenavel>
                        <th className="pb-1 font-medium">Marcas</th>
                        <th className="pb-1 font-medium"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((c) => {
                        const marcas = vinculo.porCliente.get(c.id) ?? [];
                        return (
                          <tr key={c.id} className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                            <td className="py-1.5 pr-2 text-slate-800 dark:text-slate-200">
                              {c.nome}
                              {c.grupo && <span className="ml-1 text-xs text-slate-400">({c.grupo})</span>}
                            </td>
                            <td className="py-1.5 pr-2">
                              {marcas.length === 0 ? (
                                <span className="text-xs text-slate-400">
                                  sem marca — a Nova ficha sugere o nome do cliente
                                </span>
                              ) : (
                                <span className="flex flex-wrap gap-1">
                                  {marcas.map((m) => (
                                    <span
                                      key={m.id}
                                      className="rounded bg-slate-100 px-1.5 py-0.5 text-[0.7rem] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                    >
                                      {m.marca}
                                    </span>
                                  ))}
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 text-right">
                              {podeEditar && (
                                <button
                                  type="button"
                                  disabled={salvando}
                                  onClick={() => passarPara(c.id, null)}
                                  title="Tirar este cliente deste representante. O cliente fica sem representante até alguém escolher outro."
                                  className="rounded border border-slate-300 px-1.5 py-0.5 text-[0.7rem] text-slate-500 transition hover:border-rose-400 hover:text-rose-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
                                >
                                  tirar
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {atual.clientes.length === 0 && (
                        <tr>
                          <td colSpan={3} className="py-6 text-center text-sm text-slate-400">
                            Este representante ainda não tem cliente nenhum.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </Ordenavel>

              {podeEditar && (
                <div className="rounded-md border border-slate-200 p-3 dark:border-slate-800">
                  <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                    Acrescentar cliente a <strong>{atual.nome}</strong>. Os que
                    ainda não têm representante aparecem primeiro; escolher um que
                    já é de outro representante o transfere.
                  </p>
                  <input
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="procurar cliente"
                    className="mb-2 w-60 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {paraAcrescentar.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        disabled={salvando}
                        onClick={() => passarPara(c.id, atual.nome)}
                        title={
                          c.representante?.trim()
                            ? `Hoje é de ${c.representante}. Clicar transfere para ${atual.nome}.`
                            : "Sem representante hoje."
                        }
                        className={`rounded border px-2 py-0.5 text-xs transition disabled:opacity-40 ${
                          c.representante?.trim()
                            ? "border-amber-300 text-amber-800 hover:border-amber-500 dark:border-amber-700 dark:text-amber-300"
                            : "border-slate-300 text-slate-600 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {c.nome}
                      </button>
                    ))}
                    {paraAcrescentar.length === 0 && (
                      <span className="text-xs text-slate-400">Nenhum cliente com esse nome.</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      </div>
    </Secao>
  );
}

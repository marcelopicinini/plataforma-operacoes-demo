"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";

import { dataLocalISO } from "@/lib/pessoal/semana";

interface Ata {
  data: string;
  texto: string;
  atualizadoEm: string | null;
}

const ANTERIORES_A_MOSTRAR = 3;

const porExtenso = (iso: string) => {

  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
};

export default function AtaDaReuniao() {
  const hoje = useMemo(() => dataLocalISO(new Date()), []);
  const [atas, setAtas] = useState<Ata[] | null>(null);
  const [rascunho, setRascunho] = useState("");
  const [editando, setEditando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [semTabela, setSemTabela] = useState(false);

  const carregar = useCallback(async () => {
    const sb = criarClienteNavegador();
    const { data, error } = await sb
      .from("manutencao_reuniao_ata")
      .select("data, texto, atualizado_em")
      .order("data", { ascending: false })
      .limit(ANTERIORES_A_MOSTRAR + 1);
    if (error) {

      if (error.code === "42P01" || error.code === "PGRST205") {
        setSemTabela(true);
        setAtas([]);
        return;
      }
      setErro(mensagemErroBanco(error, "Não consegui ler as atas"));
      setAtas([]);
      return;
    }
    setErro(null);
    setAtas(
      (data ?? []).map((l) => ({
        data: String(l.data),
        texto: String(l.texto ?? ""),
        atualizadoEm: (l.atualizado_em as string | null) ?? null,
      }))
    );
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    carregar();
  }, [carregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const deHoje = atas?.find((a) => a.data === hoje) ?? null;
  const anteriores = (atas ?? []).filter((a) => a.data !== hoje).slice(0, ANTERIORES_A_MOSTRAR);

  async function salvar() {
    setSalvando(true);
    setErro(null);
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const { error } = await sb.from("manutencao_reuniao_ata").upsert(
      {
        data: hoje,
        texto: rascunho,
        atualizado_em: new Date().toISOString(),
        atualizado_por: sessao?.user?.id ?? null,
      },
      { onConflict: "empresa_id,data" }
    );
    setSalvando(false);

    if (error) {
      setErro(mensagemErroBanco(error, "Não consegui salvar a ata"));
      return;
    }
    setEditando(false);
    await carregar();
  }

  if (atas === null) {
    return <p className="text-sm text-slate-400">Lendo as atas…</p>;
  }

  return (
    <div className="space-y-4">
      {semTabela && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
          As anotações precisam da migração <strong>108</strong>, que ainda não rodou. A pauta
          acima funciona normalmente; só o campo de texto está esperando o SQL.
        </p>
      )}
      {erro && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-700/50 dark:bg-red-500/10 dark:text-red-300">
          {erro}
        </p>
      )}

      <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Anotações da reunião de {porExtenso(hoje)}
          </p>
          {!editando && !semTabela && (
            <button
              type="button"
              onClick={() => {
                setRascunho(deHoje?.texto ?? "");
                setEditando(true);
              }}
              className="text-xs text-teal-700 hover:underline dark:text-teal-400"
            >
              {deHoje?.texto ? "Editar" : "Escrever"}
            </button>
          )}
        </div>

        {editando ? (
          <div className="space-y-2">
            <textarea
              value={rascunho}
              onChange={(e) => setRascunho(e.target.value)}
              rows={8}
              autoFocus
              className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              placeholder={
                "O que foi combinado, quem ficou com o quê, o que depende de terceiro…\n\n" +
                "O que estiver aqui é o que a próxima reunião vai cobrar."
              }
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={salvando}
                onClick={salvar}
                className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
              >
                {salvando ? "Salvando…" : "Salvar"}
              </button>
              <button
                type="button"
                onClick={() => setEditando(false)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <p className="min-h-12 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
            {deHoje?.texto || (
              <span className="text-slate-400 dark:text-slate-600">
                Nada anotado ainda. O que for escrito aqui é o que a próxima reunião vai cobrar.
              </span>
            )}
          </p>
        )}
      </div>

      {anteriores.length > 0 && (
        <div>
          <p className="mb-2 text-xs text-slate-400">
            {anteriores.length === 1 ? "A reunião anterior" : "As reuniões anteriores"} — o que
            ficou combinado e ainda cabe cobrar:
          </p>
          <div className="space-y-2">
            {anteriores.map((a) => (
              <div
                key={a.data}
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
              >
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {porExtenso(a.data)}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-400">
                  {a.texto || <span className="text-slate-400">(sem anotação)</span>}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

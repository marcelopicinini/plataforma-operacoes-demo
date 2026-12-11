"use client";

import { useRouter } from "next/navigation";

import { useCallback, useEffect, useRef, useState, type MouseEvent as CliqueReact } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import Janela from "@/components/ui/Janela";
import ChamadoNaJanela from "@/components/manutencao/ChamadoNaJanela";
import { marcarAvisosLidos } from "@/lib/avisos/leitura";
import {
  idsNaoLidos,
  marcarComoLidos,
  montarAvisos,
  naoLidos,
  rotuloDoContador,
  rotuloDoModulo,
  type Aviso,
  type AvisoNaTela,
} from "@/lib/avisos/tipos";
import {
  desfechoDoPuxe,
  itemDoAviso,
  puxarParaMinhaSemana,
  type DesfechoDoPuxe,
} from "@/lib/pessoal/puxar";

const QUANTOS = 30;

const MESMA_LEITURA_MS = 10_000;
let leituraEmComum: { em: number; p: Promise<AvisoNaTela[] | null> } | null = null;

async function lerAvisos(): Promise<AvisoNaTela[] | null> {
  const sb = criarClienteNavegador();
  const { data: avisos, error } = await sb
    .from("aviso")
    .select("id, tipo, titulo, texto, caminho, criado_em, origem_tabela, origem_id")
    .order("criado_em", { ascending: false })
    .limit(QUANTOS);

  if (error || !avisos) return null;

  const { data: leituras } = await sb
    .from("aviso_leitura")
    .select("aviso_id")
    .in(
      "aviso_id",
      (avisos as Aviso[]).map((a) => a.id)
    );
  return montarAvisos(
    avisos as Aviso[],
    (leituras ?? []).map((l: { aviso_id: string }) => l.aviso_id)
  );
}

export default function Avisos({ noTopo = false }: { noTopo?: boolean } = {}) {
  const router = useRouter();
  const [lista, setLista] = useState<AvisoNaTela[] | null>(null);
  const [aberto, setAberto] = useState(false);

  const [erro, setErro] = useState<string | null>(null);

  const [puxes, setPuxes] = useState<Record<string, "puxando" | DesfechoDoPuxe>>({});
  const caixa = useRef<HTMLDivElement>(null);

  const [verLidos, setVerLidos] = useState(false);

  const carregar = useCallback((): Promise<AvisoNaTela[] | null> => {

    if (leituraEmComum && Date.now() - leituraEmComum.em < MESMA_LEITURA_MS) return leituraEmComum.p;
    const p = lerAvisos();
    leituraEmComum = { em: Date.now(), p };
    return p;
  }, []);

  useEffect(() => {
    carregar().then(setLista);
  }, [carregar]);

  useEffect(() => {
    if (!aberto) return;
    function fora(e: MouseEvent) {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    }
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  function abrir() {
    setAberto((a) => !a);
  }

  async function marcar(ids: string[]): Promise<boolean> {
    if (!ids.length) return true;
    const sb = criarClienteNavegador();
    const { data: u } = await sb.auth.getUser();
    const d = await marcarAvisosLidos(sb, ids, u.user?.id);
    if (!d.deuCerto) {
      setErro(d.frase);
      return false;
    }
    setErro(null);
    setLista((atual) => (atual ? marcarComoLidos(atual, ids) : atual));
    return true;
  }

  async function abrirAviso(e: { preventDefault(): void }, a: AvisoNaTela) {
    e.preventDefault();
    if (!a.lido) {
      const ok = await marcar([a.id]);
      if (!ok) return;
    }
    setAberto(false);

    setEmJanela(a);
  }

  const [emJanela, setEmJanela] = useState<AvisoNaTela | null>(null);
  function irParaAba(a: AvisoNaTela) {
    setEmJanela(null);
    if (a.caminho) router.push(a.caminho);
  }

  async function puxar(e: CliqueReact<HTMLButtonElement>, a: AvisoNaTela) {
    e.preventDefault();
    e.stopPropagation();
    if (puxes[a.id] === "puxando") return;
    setPuxes((p) => ({ ...p, [a.id]: "puxando" }));
    const r = await puxarParaMinhaSemana(criarClienteNavegador(), itemDoAviso(a));
    setPuxes((p) => ({ ...p, [a.id]: desfechoDoPuxe(r) }));
  }

  if (!lista) return null;
  const n = naoLidos(lista);

  return (
    <div ref={caixa} className="relative">
      <button
        onClick={abrir}
        aria-label="Avisos"
        title="Avisos"
        className={
          noTopo
            ? "flex h-8 items-center gap-1.5 rounded-md border border-slate-300 px-2 text-sm text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            : "flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        }
      >
        <span className="flex items-center gap-2">
          <span aria-hidden>🔔</span>
          {!noTopo && "Avisos"}
        </span>
        {n > 0 && (
          <span className="rounded-full bg-teal-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">
            {rotuloDoContador(n)}
          </span>
        )}
      </button>

      {aberto && (
        <div className={`absolute ${noTopo ? "right-0 top-full z-40 mt-1" : "bottom-full left-0 z-20 mb-1"} max-h-96 w-72 overflow-y-auto rounded-md border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900`}>
          {lista.filter((a) => verLidos || !a.lido).length === 0 ? (

            <p className="px-3 py-4 text-center text-xs text-slate-400">
              {lista.length === 0 ? "Nada por aqui. Os avisos aparecem quando algo que é seu muda." : "Nenhum aviso novo."}
            </p>
          ) : (
            lista.filter((a) => verLidos || !a.lido).map((a) => {
              const corpo = (
                <>
                  <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-400">
                    {!a.lido && (
                      <span aria-label="não lido" className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                    )}
                    {rotuloDoModulo(a.tipo)} · {a.quando}

                    {!a.lido && (
                      <button
                        title="marcar como lida"
                        aria-label="marcar como lida"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void marcar([a.id]);
                        }}
                        className="ml-auto rounded px-1 text-slate-400 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-700 dark:hover:text-teal-400"
                      >
                        ✓
                      </button>
                    )}
                  </p>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                    {a.titulo}
                  </p>
                  {a.texto && (
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{a.texto}</p>
                  )}
                  <Puxe estado={puxes[a.id]} aoPuxar={(e) => void puxar(e, a)} />
                </>
              );
              const classe = `block w-full cursor-pointer rounded px-3 py-2 text-left ${
                a.lido ? "opacity-60" : ""
              } hover:bg-slate-50 dark:hover:bg-slate-800`;
              return (
                <div
                  key={a.id}
                  role="button"
                  tabIndex={0}
                  className={classe}
                  onClick={(e) => void abrirAviso(e, a)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") void abrirAviso(e, a);
                  }}
                >
                  {corpo}
                </div>
              );
            })
          )}

          {erro && (
            <p className="mx-1 mt-1 rounded bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              {erro}
            </p>
          )}

          {lista.some((a) => a.lido) && (
            <button
              onClick={() => setVerLidos((v) => !v)}
              className="mt-1 w-full rounded px-3 py-1.5 text-[11px] text-slate-500 underline decoration-dotted underline-offset-2 hover:bg-slate-50 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400"
            >
              {verLidos ? "esconder os lidos" : `ver os lidos (${lista.filter((a) => a.lido).length})`}
            </button>
          )}
          {n > 0 && (
            <button
              onClick={() => void marcar(idsNaoLidos(lista))}
              className="mt-1 w-full rounded px-3 py-1.5 text-[11px] text-slate-500 underline decoration-dotted underline-offset-2 hover:bg-slate-50 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400"
            >
              marcar {n === 1 ? "como lida" : `as ${n} como lidas`}
            </button>
          )}
        </div>
      )}
      {emJanela && emJanela.origem_tabela === "manutencao_chamados" && emJanela.origem_id ? (
        <ChamadoNaJanela id={emJanela.origem_id} aoFechar={() => setEmJanela(null)} />
      ) : emJanela ? (
        <Janela
          titulo={emJanela.titulo}
          aoFechar={() => setEmJanela(null)}
          largura="max-w-lg"
          acoes={
            emJanela.caminho ? (
              <button
                type="button"
                onClick={() => irParaAba(emJanela)}
                className="rounded-md border border-teal-600 px-3 py-1.5 text-sm font-medium text-teal-700 transition hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10"
              >
                Abrir em {rotuloDoModulo(emJanela.tipo)}
              </button>
            ) : undefined
          }
        >
          <p className="text-xs uppercase tracking-wide text-slate-400">
            {rotuloDoModulo(emJanela.tipo)} · {emJanela.quando}
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
            {emJanela.texto || "Sem mais detalhes neste aviso."}
          </p>
          <div className="mt-3">
            <Puxe estado={puxes[emJanela.id]} aoPuxar={(e) => void puxar(e, emJanela)} />
          </div>
        </Janela>
      ) : null}
    </div>
  );
}

function Puxe({
  estado,
  aoPuxar,
}: {
  estado: "puxando" | DesfechoDoPuxe | undefined;
  aoPuxar: (e: CliqueReact<HTMLButtonElement>) => void;
}) {
  if (estado && estado !== "puxando" && estado.deuCerto) {
    return <p className="mt-0.5 text-[11px] text-teal-700 dark:text-teal-400">{estado.frase}</p>;
  }
  return (
    <p className="mt-0.5 text-[11px]">
      <button
        onClick={aoPuxar}
        disabled={estado === "puxando"}
        className="text-slate-400 underline decoration-dotted underline-offset-2 hover:text-teal-700 disabled:opacity-50 dark:text-slate-500 dark:hover:text-teal-400"
      >
        {estado === "puxando" ? "puxando…" : "puxar para minha semana"}
      </button>
      {estado && estado !== "puxando" && !estado.deuCerto && (
        <span className="ml-2 text-amber-700 dark:text-amber-400">{estado.frase}</span>
      )}
    </p>
  );
}

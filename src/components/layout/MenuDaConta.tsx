"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { useSessao } from "@/lib/perfil/useSessao";
import { useLargura } from "@/lib/perfil/useLargura";
import { useTema } from "@/lib/perfil/useTema";
import { useInstalarApp } from "@/lib/app/useInstalarApp";

const ESCOLHA = "flex-1 rounded-md border px-2 py-1 text-xs transition";
const ESCOLHIDO = "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400";
const NAO_ESCOLHIDO = "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";

export default function MenuDaConta() {
  const router = useRouter();
  const { sessao } = useSessao();
  const { largura, escolher: escolherLargura } = useLargura();
  const { tema, escolher: escolherTema } = useTema();
  const [aberto, setAberto] = useState(false);
  const app = useInstalarApp();
  const [verComo, setVerComo] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const email = sessao?.email ?? null;
  const inicial = (email ?? "?").trim().charAt(0).toUpperCase() || "?";

  useEffect(() => {
    if (!aberto) return;
    function fora(e: MouseEvent) {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    }
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  async function sair() {
    const supabase = criarClienteNavegador();

    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-label="A sua conta: tema, largura da tela, segurança e sair"
        title={email ?? "A sua conta"}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {inicial}
      </button>
      {aberto && (
        <div className="absolute right-0 top-full z-40 mt-1 w-64 space-y-3 rounded-md border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-slate-400">Sessão ativa</p>
            <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{email ?? "—"}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-slate-400">Tema</p>
            <div className="mt-1 flex gap-1">
              {(
                [
                  ["escuro", "Escuro", "como a plataforma sempre foi, e é o padrão"],
                  ["claro", "Claro", "fundo branco, para sala clara ou luz do dia"],
                  ["sistema", "Sistema", "segue o tema do Windows deste computador"],
                ] as const
              ).map(([valor, rotulo, dica]) => (
                <button key={valor} type="button" onClick={() => escolherTema(valor)} title={dica} aria-pressed={tema === valor} className={`${ESCOLHA} ${tema === valor ? ESCOLHIDO : NAO_ESCOLHIDO}`}>
                  {rotulo}
                </button>
              ))}
            </div>
          </div>

          <div className="hidden lg:block">
            <p className="text-[11px] uppercase tracking-wide text-slate-400">Largura da tela</p>
            <div className="mt-1 flex gap-1">
              {(
                [
                  ["compacto", "Compacto", "mais estreito, como era antes: conteúdo mais junto"],
                  ["cheia", "Largura cheia", "usa toda a largura disponível do monitor"],
                ] as const
              ).map(([valor, rotulo, dica]) => (
                <button key={valor} type="button" onClick={() => escolherLargura(valor)} title={dica} aria-pressed={largura === valor} className={`${ESCOLHA} ${largura === valor ? ESCOLHIDO : NAO_ESCOLHIDO}`}>
                  {rotulo}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-wide text-slate-400">Aplicativo</p>
            {app.situacao === "instalado" ? (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Você está no app instalado.</p>
            ) : app.situacao === "pode_instalar" ? (
              <button
                type="button"
                onClick={() => void app.instalar()}
                className="mt-1 w-full rounded-md bg-teal-600 px-2 py-1.5 text-xs font-medium text-white transition hover:bg-teal-700"
              >
                Instalar o app
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setVerComo((v) => !v)}
                  className="mt-1 w-full rounded-md border border-teal-500 px-2 py-1.5 text-xs font-medium text-teal-700 transition hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-500/10"
                >
                  Como instalar o app
                </button>
                {verComo && (
                  <p className="mt-1.5 text-xs leading-snug text-slate-500 dark:text-slate-400">
                    {app.situacao === "iphone"
                      ? "No Safari: toque em Compartilhar (o quadrado com a seta) e em \"Adicionar à Tela de Início\"."
                      : "No Chrome: toque em ⋮ (três pontinhos) e em \"Instalar app\" ou \"Adicionar à tela inicial\". Se tiver acabado de remover o app, recarregue a página antes; se ainda aparecer \"Abrir app\", ele continua instalado."}
                  </p>
                )}
              </>
            )}
          </div>
          <button
            type="button"
            onClick={sair}
            className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Sair
          </button>
        </div>
      )}
    </div>
  );
}

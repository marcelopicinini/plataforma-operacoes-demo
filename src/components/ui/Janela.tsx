"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { BOTAO_RUIM, BOTAO_SECUNDARIO } from "./base";

const pilha: number[] = [];
let proximaJanela = 0;
let ignorarVoltar = 0;

export default function Janela({
  titulo,
  aoFechar,
  acoes,
  largura = "max-w-5xl",
  sujo = false,
  children,
}: {
  titulo: ReactNode;
  aoFechar: () => void;

  acoes?: ReactNode;

  largura?: string;

  sujo?: boolean;
  children: ReactNode;
}) {
  const idDoTitulo = useId();
  const [perguntando, setPerguntando] = useState(false);

  const sujoAgora = useRef(sujo);
  const perguntandoAgora = useRef(false);
  useEffect(() => {
    sujoAgora.current = sujo;
  }, [sujo]);
  useEffect(() => {
    perguntandoAgora.current = perguntando;
  }, [perguntando]);

  const fechar = useRef(aoFechar);
  useEffect(() => {
    fechar.current = aoFechar;
  }, [aoFechar]);

  const pedirFechar = useCallback(() => {
    if (perguntandoAgora.current) setPerguntando(false);
    else if (sujoAgora.current) setPerguntando(true);
    else fechar.current();
  }, []);

  useEffect(() => {
    const eu = ++proximaJanela;
    pilha.push(eu);
    const noTopo = () => pilha[pilha.length - 1] === eu;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape" && noTopo()) pedirFechar();
    };
    window.addEventListener("keydown", aoTeclar);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let fechadaPeloVoltar = false;
    let empilhou = false;
    const aoVoltar = () => {
      if (ignorarVoltar > 0) {
        ignorarVoltar--;
        return;
      }
      if (!noTopo()) return;

      if (sujoAgora.current) {
        window.history.pushState({ ...(window.history.state ?? {}), janelaAberta: true }, "");
        setPerguntando(true);
        return;
      }
      fechadaPeloVoltar = true;
      fechar.current();
    };

    const tique = window.setTimeout(() => {
      window.history.pushState({ ...(window.history.state ?? {}), janelaAberta: true }, "");
      empilhou = true;
      window.addEventListener("popstate", aoVoltar);
    }, 0);

    return () => {
      window.clearTimeout(tique);
      window.removeEventListener("keydown", aoTeclar);
      window.removeEventListener("popstate", aoVoltar);
      const i = pilha.indexOf(eu);
      if (i >= 0) pilha.splice(i, 1);

      if (pilha.length === 0) document.body.style.overflow = antes;
      if (empilhou && !fechadaPeloVoltar && window.history.state?.janelaAberta) {
        if (pilha.length > 0) ignorarVoltar++;
        window.history.back();
      }
    };
  }, [pedirFechar]);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center sm:items-start sm:p-6">
      <div aria-hidden onClick={pedirFechar} className="absolute inset-0 bg-slate-900/60 backdrop-blur-[1px]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={idDoTitulo}
        className={`relative flex max-h-full w-full flex-col overflow-hidden bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)] sm:rounded-lg ${largura} dark:bg-slate-950`}
      >
        <div
          className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800"

          style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
        >
          <h2 id={idDoTitulo} className="min-w-0 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {titulo}
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            {acoes}
            <button
              type="button"
              onClick={pedirFechar}
              aria-label="Fechar"
              title="Fechar (Esc)"
              className="rounded-md px-2 py-1 text-lg leading-none text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              ×
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {perguntando && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/85 p-4 dark:bg-slate-950/85">
            <div role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Descartar o que foi digitado?</p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Há alterações nesta janela que ainda não foram gravadas. Se fechar agora, elas se perdem.
              </p>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button type="button" autoFocus onClick={() => setPerguntando(false)} className={BOTAO_SECUNDARIO}>
                  Continuar editando
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPerguntando(false);
                    fechar.current();
                  }}
                  className={BOTAO_RUIM}
                >
                  Descartar e fechar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

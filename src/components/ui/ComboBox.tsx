"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface OpcaoCombo {
  value: string;
  label: string;

  dica?: string;
}

function normalizar(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\./g, "");
}

const ALTURA_DA_LISTA = 240;

export default function ComboBox({
  opcoes,
  valor,
  onChange,
  placeholder = "Selecione…",
  disabled,
  compacto = false,
}: {
  opcoes: OpcaoCombo[];
  valor: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;

  compacto?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const refLista = useRef<HTMLUListElement>(null);

  const [posicao, setPosicao] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);
  const medir = useCallback(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const embaixo = window.innerHeight - r.bottom;
    const abreParaCima = embaixo < ALTURA_DA_LISTA + 8 && r.top > embaixo;
    setPosicao(
      abreParaCima
        ? { left: r.left, width: r.width, bottom: window.innerHeight - r.top + 4 }
        : { left: r.left, width: r.width, top: r.bottom + 4 }
    );
  }, []);
  useLayoutEffect(() => {
    if (!aberto) return;
    medir();

    window.addEventListener("scroll", medir, true);
    window.addEventListener("resize", medir);
    return () => {
      window.removeEventListener("scroll", medir, true);
      window.removeEventListener("resize", medir);
    };
  }, [aberto, medir]);

  const selecionada = opcoes.find((o) => o.value === valor);

  const filtradas = useMemo(() => {
    const palavras = normalizar(busca.trim()).split(/\s+/).filter(Boolean);
    if (palavras.length === 0) return opcoes;
    return opcoes.filter((o) => {
      const alvo = normalizar(o.label);
      return palavras.every((p) => alvo.includes(p));
    });
  }, [busca, opcoes]);

  useEffect(() => {
    function aoClicarFora(e: MouseEvent) {
      const alvo = e.target as Node;
      if (ref.current && !ref.current.contains(alvo) && !refLista.current?.contains(alvo)) {
        setAberto(false);
        setBusca("");
      }
    }
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, []);

  return (
    <div ref={ref} className="relative">
      <input
        value={aberto ? busca : selecionada?.label ?? ""}
        onChange={(e) => {
          setBusca(e.target.value);
          setAberto(true);
        }}
        onFocus={() => {
          setBusca("");
          setAberto(true);
        }}

        onClick={() => {
          if (!aberto) {
            setBusca("");
            setAberto(true);
          }
        }}
        disabled={disabled}
        placeholder={placeholder}
        title={aberto ? undefined : selecionada?.dica}
        className={`w-full rounded-md border border-slate-300 ${compacto ? "px-2 py-1 text-xs" : "px-3 py-2 text-sm"} text-slate-800 outline-none focus:border-teal-500 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-950`}
      />
      {aberto && !disabled && posicao && typeof document !== "undefined" && createPortal(
        <ul
          ref={refLista}
          style={{ position: "fixed", left: posicao.left, width: posicao.width, top: posicao.top, bottom: posicao.bottom, maxHeight: ALTURA_DA_LISTA }}
          className="z-[70] overflow-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {filtradas.slice(0, 200).map((o) => (
            <li key={o.value || "vazio"}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(o.value);
                  setAberto(false);
                  setBusca("");
                }}
                className={`block w-full px-3 py-1.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 ${
                  o.value === valor
                    ? "font-medium text-teal-700 dark:text-teal-400"
                    : "text-slate-700 dark:text-slate-200"
                }`}
              >
                {o.label}
                {o.dica && <span className="block text-xs font-normal leading-snug text-slate-500 dark:text-slate-400">{o.dica}</span>}
              </button>
            </li>
          ))}
          {filtradas.length === 0 && (
            <li className="px-3 py-2 text-sm text-slate-400">Nada encontrado</li>
          )}
        </ul>,
        document.body
      )}
    </div>
  );
}

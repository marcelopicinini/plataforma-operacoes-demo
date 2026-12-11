"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { filtrarEquipamentos } from "@/lib/manutencao/equipamentos";

export default function CampoComSugestao({
  valor,
  onChange,
  opcoes,
  placeholder,
  id,
  maxLength,
  vazio = "Nada cadastrado com esse nome. Pode escrever o valor novo.",
}: {
  valor: string;
  onChange: (v: string) => void;
  opcoes: string[];
  placeholder?: string;
  id?: string;
  maxLength?: number;

  vazio?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [destaque, setDestaque] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);

  const idDaLista = useId();

  const filtradas = useMemo(
    () => filtrarEquipamentos(valor, opcoes).slice(0, 50),
    [valor, opcoes]
  );

  useEffect(() => {
    function aoClicarFora(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false);
    }
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, []);

  function escolher(v: string) {
    onChange(v);
    setAberto(false);
    setDestaque(-1);
  }

  function aoTeclar(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setAberto(false);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!aberto) {
        setAberto(true);
        return;
      }
      const passo = e.key === "ArrowDown" ? 1 : -1;
      setDestaque((d) => {
        const proximo = d + passo;
        if (proximo < 0) return filtradas.length - 1;
        if (proximo >= filtradas.length) return 0;
        return proximo;
      });
      return;
    }

    if (e.key === "Enter" && aberto && destaque >= 0 && filtradas[destaque]) {
      e.preventDefault();
      escolher(filtradas[destaque]);
    }
  }

  return (
    <div ref={ref} className="relative">
      <input
        id={id}
        value={valor}
        maxLength={maxLength}
        onChange={(e) => {
          onChange(e.target.value);
          setAberto(true);
          setDestaque(-1);
        }}
        onFocus={() => setAberto(true)}
        onKeyDown={aoTeclar}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={aberto}
        aria-controls={idDaLista}
        aria-autocomplete="list"
        className="w-full rounded-md border border-slate-300 px-3 py-2 pr-9 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />

      <button
        type="button"
        tabIndex={-1}
        onClick={() => setAberto((a) => !a)}
        aria-label="Ver a lista"
        className="absolute right-2 top-1/2 -translate-y-1/2 px-1 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
      >
        ▾
      </button>

      {aberto && (
        <ul
          id={idDaLista}
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {filtradas.length === 0 ? (
            <li className="px-3 py-2 text-sm text-slate-400">{vazio}</li>
          ) : (
            filtradas.map((o, i) => (
              <li key={o}>
                <button
                  type="button"
                  onMouseEnter={() => setDestaque(i)}
                  onClick={() => escolher(o)}
                  className={`w-full px-3 py-1.5 text-left text-sm transition ${
                    i === destaque
                      ? "bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300"
                      : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  {o}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

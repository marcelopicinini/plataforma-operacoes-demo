"use client";

import { useState } from "react";

function tokenizar(spec: string): { texto: string; editavel: boolean }[] {
  const regex =
    /(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?|(?<![A-Za-zÀ-ú])[A-E](?![A-Za-zÀ-ú]))/g;
  const segs: { texto: string; editavel: boolean }[] = [];
  let ultimo = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(spec)) !== null) {
    if (m.index > ultimo)
      segs.push({ texto: spec.slice(ultimo, m.index), editavel: false });
    segs.push({ texto: m[0], editavel: true });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < spec.length) segs.push({ texto: spec.slice(ultimo), editavel: false });
  return segs;
}

export default function EditorEspecificacao({
  valor,
  onChange,
  disabled,
}: {
  valor: string;
  onChange: (novo: string) => void;
  disabled?: boolean;
}) {
  const [textoLivre, setTextoLivre] = useState(false);
  const segs = tokenizar(valor);
  const temEditaveis = segs.some((s) => s.editavel);

  if (textoLivre || !temEditaveis) {
    return (
      <span className="flex items-center gap-1">
        <input
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder="Especificação"
          className="w-full rounded border border-slate-300 px-1 py-0.5 text-sm text-slate-700 outline-none focus:border-teal-500 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:disabled:bg-slate-950"
        />
        {temEditaveis && (
          <button
            type="button"
            onClick={() => setTextoLivre(false)}
            title="Travar a frase (editar só números)"
            className="text-xs text-slate-400 hover:text-teal-600"
          >
            🔒
          </button>
        )}
      </span>
    );
  }

  function editarToken(idx: number, novo: string) {
    const montado = segs.map((s, i) => (i === idx ? novo : s.texto)).join("");
    onChange(montado);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-0.5 leading-relaxed">
      {segs.map((s, i) =>
        s.editavel ? (
          <input
            key={i}
            value={s.texto}
            onChange={(e) => editarToken(i, e.target.value)}
            disabled={disabled}
            inputMode="text"
            style={{ width: `${Math.max(2, s.texto.length + 1)}ch` }}
            className="rounded border border-teal-300 bg-teal-50/50 px-1 py-0.5 text-center text-sm text-slate-800 outline-none focus:border-teal-500 disabled:opacity-60 dark:border-teal-800 dark:bg-teal-500/10 dark:text-slate-100"
          />
        ) : (
          <span key={i} className="whitespace-pre text-sm text-slate-500 dark:text-slate-400">
            {s.texto}
          </span>
        )
      )}
      {!disabled && (
        <button
          type="button"
          onClick={() => setTextoLivre(true)}
          title="Editar a frase inteira (destravar)"
          className="ml-1 text-xs text-slate-300 hover:text-slate-500"
        >
          ✎
        </button>
      )}
    </span>
  );
}

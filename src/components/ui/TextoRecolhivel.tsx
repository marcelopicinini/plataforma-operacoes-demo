"use client";

import { useState, type ReactNode } from "react";

// Mostra só a primeira frase de uma explicação longa; o resto abre com um clique.
// Quem chega à tela vê o essencial, e quem quer o porquê não perde nada.
export function primeiraFrase(texto: string): [string, string] {
  const m = /^(.{30,}?[.!?:])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ"“(])/.exec(texto);
  if (!m || texto.length - m[1].length < 40) return [texto, ""];
  return [m[1], texto.slice(m[0].length)];
}

export default function TextoRecolhivel({ texto, prefixo, className = "" }: { texto: ReactNode; prefixo?: ReactNode; className?: string }) {
  const [aberto, setAberto] = useState(false);
  if (typeof texto !== "string") return <p className={className}>{prefixo}{texto}</p>;
  const [inicio, resto] = primeiraFrase(texto);
  return (
    <p className={className}>
      {prefixo}
      {inicio}
      {resto && (
        <>
          {aberto && <> {resto}</>}{" "}
          <button
            type="button"
            onClick={() => setAberto((a) => !a)}
            aria-expanded={aberto}
            className="whitespace-nowrap font-medium underline decoration-dotted underline-offset-2 opacity-80 hover:opacity-100 print:hidden"
          >
            {aberto ? "menos" : "mais"}
          </button>
        </>
      )}
    </p>
  );
}

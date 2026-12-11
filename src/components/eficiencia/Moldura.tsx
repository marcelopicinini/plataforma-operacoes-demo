"use client";

import { GuardaEficiencia, NavEficiencia } from "./Comum";

export default function Moldura({
  atual,
  titulo,
  descricao,
  children,
}: {
  atual: string;
  titulo: string;
  descricao: string;
  children: React.ReactNode;
}) {
  return (
    <GuardaEficiencia>
      <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
        <div className="largura-painel">
          <header className="mb-4">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{titulo}</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{descricao}</p>
          </header>
          <NavEficiencia atual={atual} />
          {children}
        </div>
      </main>
    </GuardaEficiencia>
  );
}

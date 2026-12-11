import type { ReactNode } from "react";

export type TipoDePagina = "leitura" | "painel" | "planilha";

const LARGURA: Record<TipoDePagina, string> = {
  leitura: "largura-leitura",
  painel: "largura-painel",
  planilha: "w-full",
};

const MARGEM: Record<TipoDePagina, string> = {
  leitura: "px-4 sm:px-8",
  painel: "px-4 sm:px-6 lg:px-8",
  planilha: "px-3 sm:px-5",
};

export default function Pagina({
  titulo,
  subtitulo,
  tipo = "painel",
  acao,
  cabecalhoNaImpressao = true,
  children,
}: {
  titulo: string;

  subtitulo?: ReactNode;
  tipo?: TipoDePagina;

  acao?: ReactNode;

  cabecalhoNaImpressao?: boolean;
  children: ReactNode;
}) {
  return (
    <main className={`flex-1 bg-pagina py-6 sm:py-8 dark:bg-slate-900 ${MARGEM[tipo]}`}>
      <div className={`mx-auto ${LARGURA[tipo]}`}>
        <header className={`mb-5 flex flex-wrap items-start justify-between gap-3 sm:mb-6 ${cabecalhoNaImpressao ? "" : "print:hidden"}`}>
          <div className="min-w-0 border-l-[3px] border-teal-600 pl-3 dark:border-teal-500">
            <h1 className="text-xl font-semibold text-marca sm:text-2xl">
              {titulo}
            </h1>
            {subtitulo && (
              <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
                {subtitulo}
              </p>
            )}
          </div>
          {acao && <div className="shrink-0">{acao}</div>}
        </header>
        {children}
      </div>
    </main>
  );
}

export const GRADE = {

  cartoes: "grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5",

  blocos: "grid gap-4 grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]",

  atalhos: "grid gap-2 grid-cols-2 sm:gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]",

  paineis: "grid gap-4 xl:grid-cols-2",

  filtros: "grid gap-2 grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]",
} as const;

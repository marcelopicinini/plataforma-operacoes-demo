import Diagnostico from "@/components/pcp/Diagnostico";

import { FILTROS_VALIDOS, VISTAS_VALIDAS, type Filtro, type Vista } from "@/lib/pcp/filtros";
import GuardaRecurso from "@/components/layout/GuardaRecurso";

export default async function DiagnosticoPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const bruto = params.filtro;

  const filtroInicial = FILTROS_VALIDOS.includes(bruto as Filtro)
    ? (bruto as Filtro)
    : undefined;

  const vistaInicial = VISTAS_VALIDAS.includes(params.vista as Vista) ? (params.vista as Vista) : undefined;

  return (
    <GuardaRecurso recurso="pcp.diagnostico" papeis={["admin", "gestor", "pcp"]}>
      <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
        <div className="largura-painel">
          <header className="mb-6">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Diagnóstico da programação
            </h1>
            <p className="mt-1 max-w-4xl text-sm text-slate-500 dark:text-slate-400">
              O que a programação de hoje vai produzir de verdade, e onde ela não
              fecha. Duas vistas do mesmo assunto: o caminho de cada OP pela
              fábrica e o que acontece dentro de cada máquina.
            </p>
          </header>
          <Diagnostico inicial={vistaInicial} filtroInicial={filtroInicial} />
        </div>
      </main>
    </GuardaRecurso>
  );
}

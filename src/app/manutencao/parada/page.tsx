import PlanejamentoParada from "@/components/manutencao/PlanejamentoParada";

export default function ParadaPage() {
  return (

    <main className="flex-1 bg-pagina px-3 py-8 sm:px-5 dark:bg-slate-900">
      <div className="w-full">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Planejamento Parada Final de Ano
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Todas as demandas da parada, com custo e investimento separados. É o
            que vai para a aprovação da diretoria.
          </p>
        </header>
        <PlanejamentoParada />
      </div>
    </main>
  );
}

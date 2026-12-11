import PlanoPreventivo from "@/components/manutencao/PlanoPreventivo";

export default function PlanoPreventivoPage() {
  return (

    <main className="flex-1 bg-pagina px-3 py-5 sm:px-10 sm:py-8 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6 hidden sm:block">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Plano anual de preventivas
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Abre no que falta fazer no mês. No <strong>plano completo</strong> ficam
            quais preventivas cada máquina tem e <strong>em que meses</strong>: é de
            lá que a lista de demandas do mês é gerada, na virada de cada mês.
          </p>
        </header>
        <PlanoPreventivo />
      </div>
    </main>
  );
}

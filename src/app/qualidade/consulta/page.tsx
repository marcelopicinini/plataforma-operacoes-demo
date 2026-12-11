import ConsultaEnsaios from "@/components/qualidade/ConsultaEnsaios";

export default function ConsultaPage() {
  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Consulta de Resultados
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Todos os laudos num registro único, no lugar de um Excel por laudo. Filtre por família,
            produto ou período: a média das amostras sai calculada, conta que antes era feita à mão.
          </p>
        </header>

        <ConsultaEnsaios />
      </div>
    </main>
  );
}

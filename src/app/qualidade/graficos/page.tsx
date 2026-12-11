import GraficosControle from "@/components/qualidade/GraficosControle";
import GuardaRecurso from "@/components/layout/GuardaRecurso";

export default function GraficosPage() {
  return (
    <GuardaRecurso recurso="qualidade.graficos" papeis={["admin", "gestor", "engenharia", "consulta", "pcp"]}>
      <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
        <div className="largura-painel">
          <header className="mb-6">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Gráficos/Comparativos de Resultados
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Análises que não existiam quando cada laudo era um Excel separado: comparar produtos,
              famílias e laudos, acompanhar a tendência de cada ensaio, ver a aprovação por família e
              medir quanto do que entra é de fato testado.
            </p>
          </header>

          <GraficosControle />
        </div>
      </main>
    </GuardaRecurso>
  );
}

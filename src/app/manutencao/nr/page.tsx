import PainelNr from "@/components/manutencao/PainelNr";
import GuardaRecurso from "@/components/layout/GuardaRecurso";

export const metadata = { title: "Conformidade NR" };

export default function NrPage() {
  return (
    <GuardaRecurso recurso="manutencao.nr" alternativo="manutencao.nrResumo" papeis={["admin"]}>
      <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
        <div className="largura-painel">

          <header className="mb-6">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Conformidade NR</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
              Adequação às normas de segurança (NR-12 em máquinas, NR-10 em elétrica, NR-35 em altura e
              itens prediais). Para quem audita: a Visão geral mostra o tamanho do problema, Máquinas mostra cada equipamento
              com risco e evidências, e Pendências, Plano e Realizados mostram o que falta, a prioridade e o que já foi feito.
            </p>
          </header>
          <PainelNr />
        </div>
      </main>
    </GuardaRecurso>
  );
}

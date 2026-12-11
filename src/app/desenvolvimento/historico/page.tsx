import { Suspense } from "react";
import { Carregando } from "@/components/ui/base";
import HistoricoProjetos from "@/components/projetos/HistoricoProjetos";
import Abas from "@/components/projetos/Abas";

export const metadata = { title: "Histórico de desenvolvimentos" };

export default function Pagina() {
  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Histórico de desenvolvimentos
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
            Todas as fichas, para procurar. As Análises respondem como a engenharia vai; esta
            responde onde está aquela variante.
          </p>
        </header>
        <Abas atual="/desenvolvimento/historico" />
        <div className="mt-4">

          <Suspense fallback={<Carregando />}>
            <HistoricoProjetos />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

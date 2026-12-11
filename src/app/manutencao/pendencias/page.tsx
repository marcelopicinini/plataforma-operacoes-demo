import MinhasPendencias from "@/components/manutencao/MinhasPendencias";

export const metadata = { title: "Minhas pendências" };

export default function PendenciasPage() {
  return (

    <main className="flex-1 bg-pagina px-3 py-5 sm:px-10 sm:py-8 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-4 hidden sm:block">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Minhas pendências</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Tudo o que está com você: os chamados em que você é o dono ou ajuda, e as preventivas do mês.
          </p>
        </header>
        <MinhasPendencias />
      </div>
    </main>
  );
}

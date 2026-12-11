import QuadroSequencia from "@/components/pcp/QuadroSequencia";

export default function SequenciarPage() {
  return (
    <main className="flex-1 bg-pagina px-3 py-6 sm:px-5 dark:bg-slate-900">
      <div className="w-full">
        <header className="mb-4">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Sequenciar a produção</h1>
        </header>
        <QuadroSequencia />
      </div>
    </main>
  );
}

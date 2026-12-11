import ControleEnsaios from "@/components/qualidade/ControleEnsaios";

export default function ControlePage() {
  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Registro de Ensaios
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Onde cada amostra está guardada fisicamente: laudo, resultado,
            data e local de armazenamento. O local pode ser editado direto na linha.
          </p>
        </header>

        <ControleEnsaios />
      </div>
    </main>
  );
}

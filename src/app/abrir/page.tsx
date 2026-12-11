import FormAbrirChamado from "@/components/manutencao/FormAbrirChamado";

export const metadata = {
  title: "Abrir chamado de manutenção",
};

export default function AbrirPage() {
  return (
    <main className="min-h-screen flex-1 bg-pagina px-4 py-10 dark:bg-slate-900">
      <div className="mx-auto max-w-2xl">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Abrir chamado de manutenção
          </h1>

          <p className="mt-1 text-slate-600 dark:text-slate-400">
            Campos com <span className="font-semibold text-teal-700 dark:text-teal-400">*</span> são
            obrigatórios. Quanto mais claro o chamado, menos ida e volta até o conserto.
          </p>
        </header>

        <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
          <FormAbrirChamado />
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          Plataforma de Operações Industriais · demonstração
        </p>
      </div>
    </main>
  );
}

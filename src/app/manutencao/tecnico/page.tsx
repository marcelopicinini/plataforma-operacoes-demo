import TelaTecnico from "@/components/manutencao/TelaTecnico";

export default function TecnicoPage() {
  return (

    <main className="flex-1 bg-pagina px-3 py-5 sm:px-10 sm:py-8 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-4 sm:mb-5">
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl dark:text-slate-100">
            Controle de atividades
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            A fila da equipe. Assumir, marcar o que está travado e concluir.
          </p>
        </header>
        <TelaTecnico />
      </div>
    </main>
  );
}

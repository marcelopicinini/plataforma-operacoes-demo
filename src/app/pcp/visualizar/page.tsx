import VisualizarProgramacao from "@/components/pcp/VisualizarProgramacao";
import GuardaRecurso from "@/components/layout/GuardaRecurso";

export default function VisualizarPage() {
  return (
    <GuardaRecurso recurso="pcp.visualizar" papeis={["admin", "gestor", "pcp", "consulta"]}>
      <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
        <div className="largura-painel">
          <header className="mb-6">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Visualizar programação
            </h1>
            <p className="mt-1 max-w-4xl text-sm text-slate-500 dark:text-slate-400">
              A fila publicada de cada máquina, hora a hora, do jeito que vai para a
              impressão. Só leitura: os tempos e as marcas de fim de dia são ajustados na
              aba Sequenciar.
            </p>
          </header>
          <VisualizarProgramacao />
        </div>
      </main>
    </GuardaRecurso>
  );
}

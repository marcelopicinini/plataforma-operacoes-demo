import MinhasSolicitacoes from "@/components/manutencao/MinhasSolicitacoes";
import GuardaRecurso from "@/components/layout/GuardaRecurso";

export const metadata = { title: "Minhas solicitações" };

export default function SolicitacoesPage() {
  return (
    <GuardaRecurso recurso="manutencao.solicitacoes" papeis={["admin", "gestor", "manutencao"]}>
      <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
        <div className="largura-painel">
          <header className="mb-6">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Minhas solicitações
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              O andamento de cada chamado que você abriu, e dos chamados do seu
              setor: na fila, em andamento, aguardando peça ou concluído, com o que
              foi feito.
            </p>
          </header>
          <MinhasSolicitacoes />
        </div>
      </main>
    </GuardaRecurso>
  );
}

import PromessaDePrazo from "@/components/pcp/PromessaDePrazo";
import GuardaRecurso from "@/components/layout/GuardaRecurso";

export default function PromessaPage() {
  return (
    <GuardaRecurso recurso="pcp.promessa" papeis={["admin"]}>
      <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
        <div className="largura-painel">
          <header className="mb-6">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Promessa de prazo</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Para responder o comercial antes de o pedido existir: escolha o item, as peças e, se houver, a data que o
              cliente quer. A plataforma põe uma OP simulada no fim da fila de cada máquina do caminho do item e diz
              quando ela sai, quanto custa furar a fila e se o material chega a tempo. Nada é gravado.
            </p>
          </header>
          <PromessaDePrazo />
        </div>
      </main>
    </GuardaRecurso>
  );
}

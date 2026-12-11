import ConsultaOp from "@/components/pcp/ConsultaOp";

export const metadata = { title: "Consultar OP" };

export default function ConsultaOpPage() {
  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Consultar OP
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Digite o número e veja tudo o que a plataforma sabe daquela OP: quantidade, cliente,
            ferramenta, prazo, e <strong>por quais máquinas ela passa e quando</strong> em cada
            uma. Sai do mesmo cálculo que desenha o Gantt e colore a coluna Entrega.
          </p>
        </header>
        <ConsultaOp />
      </div>
    </main>
  );
}

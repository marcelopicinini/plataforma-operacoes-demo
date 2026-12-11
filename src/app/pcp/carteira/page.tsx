import Carteira from "@/components/pcp/Carteira";

export const metadata = { title: "Carteira" };

export default function CarteiraPage() {
  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Carteira de produção
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Tudo o que ainda falta produzir, lido da programação e do ERP sem ninguém exportar nada: o que está em máquina, o que está fora da fila e o que precisa de atenção.
          </p>
        </header>
        <Carteira />
      </div>
    </main>
  );
}

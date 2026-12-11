import Cadastros from "@/components/manutencao/Cadastros";

export default function CadastrosPage() {
  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Cadastros da manutenção
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Quem é a equipe e quais são os equipamentos. É o que as outras telas
            oferecem nas listas, para o dado não depender de quem digita.
          </p>
        </header>
        <Cadastros />
      </div>
    </main>
  );
}

import TrocarSenha from "@/components/auth/TrocarSenha";

export default function TrocarSenhaPage() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-pagina px-4 dark:bg-slate-900">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Trocar senha
          </h1>
          <p className="mt-1 text-sm font-medium text-teal-600 dark:text-teal-400">
            Operações Industriais
          </p>
        </div>
        <TrocarSenha />
      </div>
    </main>
  );
}

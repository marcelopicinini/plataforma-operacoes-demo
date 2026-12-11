import LoginForm from "@/components/auth/LoginForm";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-pagina px-4 dark:bg-slate-900">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-lg font-semibold text-marca">
            Plataforma de Operações Industriais
          </h1>
          <p className="mt-1 text-sm font-medium text-teal-600 dark:text-teal-400">
            Manutenção industrial e conformidade NR-12
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Versão de demonstração com dados fictícios
          </p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}

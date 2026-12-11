"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { apagarCopiasLocais } from "@/lib/app/copiaLocal";

export default function ContaNaoLiberada() {
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    criarClienteNavegador()
      .auth.getUser()
      .then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  const sair = async () => {
    await apagarCopiasLocais();
    await criarClienteNavegador().auth.signOut();
    window.location.href = "/login";
  };

  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-pagina px-6 py-12 dark:bg-slate-900">
      <div className="w-full max-w-lg rounded-lg border border-amber-300 bg-white p-7 shadow-sm dark:border-amber-800/60 dark:bg-slate-950">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-500">
          Acesso pendente
        </p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900 dark:text-slate-100">
          Sua conta ainda não foi liberada
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Você entrou{email ? ` como ${email}` : ""}, então a senha está certa. O
          que falta é a liberação de acesso, que é feita por quem administra a
          plataforma. Enquanto ela não acontecer, nenhuma tela vai mostrar
          informação, e isso é proposital: é assim que a plataforma evita que
          alguém veja dado que não deveria.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Fale com quem administra a plataforma. A liberação é feita em um
          clique e diz quais telas você vai usar.
        </p>
        <button
          onClick={sair}
          className="mt-6 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Sair
        </button>
      </div>
    </main>
  );
}

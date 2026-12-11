"use client";

import Link from "next/link";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import type { Papel } from "@/lib/perfil/usePapel";
import { RECURSOS } from "@/lib/perfil/catalogo";
import { Carregando } from "@/components/ui/base";

export default function GuardaRecurso({
  recurso,
  alternativo,
  papeis = [],
  children,
}: {
  recurso: string;

  alternativo?: string;

  papeis?: Papel[];
  children: React.ReactNode;
}) {
  const principal = useAcessoDaTela(recurso, papeis);
  const outro = useAcessoDaTela(alternativo ?? recurso, papeis);
  const carregado = principal.carregado && outro.carregado;
  const podeVer = principal.podeVer || (!!alternativo && outro.podeVer);

  if (!carregado) {
    return <Carregando />;
  }

  if (podeVer) return <>{children}</>;

  const nome = RECURSOS.find((r) => r.id === recurso)?.nome ?? "esta tela";
  return (
    <main className="flex-1 bg-pagina px-6 py-10 sm:px-10 dark:bg-slate-900">
      <div className="mx-auto max-w-lg rounded-lg border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        <p className="font-semibold">Você não tem acesso a {nome}.</p>
        <p className="mt-1">
          Se precisar, peça ao administrador para liberar em Usuários → Permissões por usuário.
        </p>
        <Link
          href="/"
          className="mt-3 inline-block rounded-md border border-amber-400 px-3 py-1.5 transition hover:bg-amber-100 dark:hover:bg-amber-500/20"
        >
          Voltar para a Home
        </Link>
      </div>
    </main>
  );
}

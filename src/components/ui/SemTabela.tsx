"use client";

import { usePapel } from "@/lib/perfil/usePapel";

export function SemTabela({ migracao }: { migracao: string }) {
  const { papel } = usePapel();
  if (papel !== "admin") {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        Esta parte ainda não foi ativada; avise o administrador.
      </p>
    );
  }
  return (
    <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
      Este módulo ainda não existe no banco: rode <code className="font-mono">{migracao}</code> no SQL
      Editor do Supabase.
    </p>
  );
}

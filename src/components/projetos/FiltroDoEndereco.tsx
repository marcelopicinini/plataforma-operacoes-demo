"use client";

import Link from "next/link";

export default function FiltroDoEndereco({ texto, limpar }: { texto: string; limpar: string }) {
  return (
    <p className="text-sm text-slate-600 dark:text-slate-300">
      Mostrando só {texto}.{" "}
      <Link href={limpar} className="text-teal-700 underline decoration-dotted underline-offset-2 dark:text-teal-400">
        mostrar tudo
      </Link>
    </p>
  );
}

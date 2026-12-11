"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Pagina from "@/components/layout/Pagina";
import { TELA_SEM_DADOS } from "@/lib/demo/textosDasTelas";

export default function ForaDaDemo({ modulo, caminho }: { modulo: string; caminho: string }) {
  const rota = (usePathname() ?? "").replace(/\/$/, "");
  const faria = TELA_SEM_DADOS[rota];
  return (
    <Pagina titulo="Tela sem dados nesta demonstração" tipo="leitura">
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        <p>
          A demonstração não abre esta tela porque não há dados para exibir aqui.
          {faria ? ` Ela serviria para ${faria}.` : ""}
        </p>
        <Link href={caminho} className="mt-4 inline-block font-medium text-teal-700 hover:underline dark:text-teal-400">
          Voltar para {modulo}
        </Link>
      </div>
    </Pagina>
  );
}

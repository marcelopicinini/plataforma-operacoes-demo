"use client";

import { usePathname, useRouter } from "next/navigation";
import Avisos from "@/components/layout/Avisos";
import MenuDaConta from "@/components/layout/MenuDaConta";
import { ehRaiz, paiDoCaminho, tituloDoCaminho } from "@/lib/app/navegacaoDoApp";

export default function BarraDoApp() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const raiz = ehRaiz(pathname);

  function voltar() {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push(paiDoCaminho(pathname));
  }

  return (
    <header
      className="sticky top-0 z-20 flex items-center gap-1 border-b border-slate-200 bg-white/95 px-2 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-950/95"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      {raiz ? (
        <span className="w-2" aria-hidden />
      ) : (
        <button
          type="button"
          onClick={voltar}
          aria-label="Voltar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 transition active:bg-slate-200 dark:text-slate-300 dark:active:bg-slate-800"
        >
          <svg viewBox="0 0 24 24" aria-hidden className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      <h1 className="min-w-0 flex-1 truncate py-3 text-[17px] font-semibold text-marca">{tituloDoCaminho(pathname)}</h1>
      <div className="flex shrink-0 items-center gap-1">
        <Avisos noTopo />
        <MenuDaConta />
      </div>
    </header>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { filtrarPorAcesso } from "@/lib/perfil/visibilidade";
import { abaAtiva, abasDoCaminho } from "@/lib/app/navegacaoDoApp";
import IconeDoApp from "./IconeDoApp";

const ITEM = "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 pb-1.5 pt-2 text-[11px] font-medium leading-tight transition active:opacity-60";

export default function BarraInferior({ abrirMenu }: { abrirMenu: () => void }) {
  const pathname = usePathname() ?? "/";
  const { podeVer, podeVerModulo, carregado } = usePermissoes();

  const abas = filtrarPorAcesso(abasDoCaminho(pathname), {
    carregado,
    podeVer: (r) => (r.includes(".") ? podeVer(r) : podeVerModulo(r)),
    recursoDe: (a) => a.recurso,
  });

  return (
    <nav
      aria-label="Navegação do aplicativo"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-950/95"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {abas.map((a) => {
        const ativa = abaAtiva(a, pathname);
        return (
          <Link
            key={a.chave}
            href={a.caminho}
            aria-current={ativa ? "page" : undefined}
            className={`${ITEM} ${ativa ? "text-teal-700 dark:text-teal-300" : "text-slate-500 dark:text-slate-400"}`}
          >
            <span className={`flex h-7 w-12 items-center justify-center rounded-full transition ${ativa ? "bg-teal-100 dark:bg-teal-500/20" : ""}`}>
              <IconeDoApp nome={a.icone} />
            </span>
            <span className="max-w-full truncate tracking-tight">{a.rotulo}</span>
          </Link>
        );
      })}
      <button type="button" onClick={abrirMenu} className={`${ITEM} text-slate-500 dark:text-slate-400`}>
        <span className="flex h-7 w-12 items-center justify-center rounded-full">
          <IconeDoApp nome="menu" />
        </span>
        <span>Menu</span>
      </button>
    </nav>
  );
}

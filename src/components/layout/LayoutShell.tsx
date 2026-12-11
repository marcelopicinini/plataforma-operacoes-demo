"use client";

import { usePathname, useRouter } from "next/navigation";
import { paiDoCaminho } from "@/lib/app/navegacaoDoApp";
import Sidebar from "@/components/layout/Sidebar";
import BarraInferior from "@/components/layout/BarraInferior";
import AssistenteDaFabrica from "@/components/assistente/AssistenteDaFabrica";
import BarraDoApp from "@/components/layout/BarraDoApp";
import Avisos from "@/components/layout/Avisos";
import MenuDaConta from "@/components/layout/MenuDaConta";
import CartoesNoCelular from "@/components/layout/CartoesNoCelular";
import PuxarParaAtualizar from "@/components/layout/PuxarParaAtualizar";
import CobrarTrocaDeSenha from "@/components/auth/CobrarTrocaDeSenha";
import ContaNaoLiberada from "@/components/auth/ContaNaoLiberada";
import { CAMINHO_DO_CODIGO } from "@/lib/auth/autenticador";
import { TarjaDaRota } from "@/components/layout/TarjaEmConstrucao";
import BeneficioDaTela from "./BeneficioDaTela";
import { usePapel } from "@/lib/perfil/usePapel";
import { useMenu } from "@/lib/perfil/useMenu";

const PAINEL_DE_TV = /^\/tv\/.+/;

function Hamburguer() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M2 4h12M2 8h12M2 12h12" />
    </svg>
  );
}

export default function LayoutShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { liberado, carregado } = usePapel();

  const menu = useMenu();
  const semBarra =
    pathname === "/login" ||
    pathname.startsWith("/auth") ||

    pathname === "/abrir" ||

    pathname === "/apontar" ||
    pathname.startsWith("/apontar/") ||

    pathname === "/trocar-senha" ||

    pathname === CAMINHO_DO_CODIGO ||
    PAINEL_DE_TV.test(pathname);

  if (semBarra) {
    return <>{children}</>;
  }

  if (carregado && !liberado) {
    return <ContaNaoLiberada />;
  }

  const naHome = pathname === "/" || pathname === "/pessoal";

  function voltar() {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push(paiDoCaminho(pathname));
  }
  const gaveta = menu.carregado && menu.estreito && menu.aberto;

  const presaAJanela = "sticky top-0 h-screen self-start";
  const classeDaBarra = !menu.carregado
    ? "hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:self-start"
    : menu.aberto
      ? gaveta
        ?
          "fixed inset-y-0 right-0 z-40 flex overflow-y-auto shadow-2xl"
        : `flex ${presaAJanela}`
      : "hidden";

  return (

    <div className="flex min-h-full min-w-0 flex-1">

      <CobrarTrocaDeSenha />

      {gaveta && (
        <div
          onClick={menu.fechar}
          aria-hidden
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-[1px]"
        />
      )}

      <Sidebar className={classeDaBarra} aoNavegar={menu.estreito ? menu.fechar : undefined} celular={gaveta} />

      <div className="flex min-h-full min-w-0 flex-1 flex-col [&>*]:min-w-0">

        <BarraDoApp />
        <div className="hidden items-center gap-2 border-b border-slate-200 bg-white px-4 py-2 lg:flex dark:border-slate-800 dark:bg-slate-950">
          <button
            onClick={menu.alternar}
            aria-expanded={menu.aberto}
            aria-label={menu.aberto ? "Recolher o menu" : "Abrir o menu"}
            title={menu.aberto ? "Recolher o menu (o conteúdo ganha a largura)" : "Abrir o menu"}
            className="rounded-md border border-slate-300 px-2 py-1.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Hamburguer />
          </button>
          <button
            onClick={voltar}
            disabled={naHome}
            className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Voltar"
          >
            ← Voltar
          </button>

          {menu.carregado && !menu.aberto && (
            <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">Operações Industriais</span>
          )}

          <div className="ml-auto flex items-center gap-2">
            <Avisos noTopo />
            <MenuDaConta />
          </div>
        </div>


        <TarjaDaRota caminho={pathname} />
        <BeneficioDaTela caminho={pathname} />
        {children}

        <div aria-hidden className="h-16 shrink-0 lg:hidden" />
      </div>
      <BarraInferior abrirMenu={menu.alternar} />
      <AssistenteDaFabrica />

      <CartoesNoCelular />

      <PuxarParaAtualizar />
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MODULOS } from "@/lib/perfil/modulos";
import { estadoDeAcesso } from "@/lib/perfil/visibilidade";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { moduloIdPorCaminho } from "@/lib/perfil/catalogo";

export default function Sidebar({
  className = "flex",
  aoNavegar,
  celular = false,
}: {

  celular?: boolean;

  className?: string;

  aoNavegar?: () => void;
}) {
  const pathname = usePathname();

  const { podeVerModulo, carregado } = usePermissoes();

  const itens = [
    ...MODULOS.map((m) => ({
      nome: m.nome,
      caminho: m.caminho,
      disponivel: m.disponivel,
      acessivel:

        m.disponivel && podeVerModulo(moduloIdPorCaminho(m.caminho)),
    })),
  ];

  return (
    <aside
      className={`${celular ? "w-[86vw] max-w-sm border-l" : "w-60 border-r"} shrink-0 flex-col border-barra-borda bg-barra ${className}`}
    >
      <div className="flex items-start gap-2 border-b border-barra-borda px-5 py-4">
        <div className="min-w-0 flex-1">

          <p className="text-sm font-semibold text-white">
            Operações Industriais
          </p>
          <p className="text-xs text-slate-400">Demonstração · fábrica fictícia</p>
        </div>

        {aoNavegar && (
          <button
            type="button"
            onClick={aoNavegar}
            aria-label="Fechar o menu"
            className="rounded-md border border-slate-600 px-2 py-0.5 text-sm text-slate-300 transition hover:bg-white/10"
          >
            ×
          </button>
        )}
      </div>

      <nav className={celular ? "grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto px-3 py-4" : "min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4"}>
        {itens.map((item) => {

          const ativo = pathname === item.caminho || (item.caminho !== "/" && pathname.startsWith(item.caminho + "/"));

          const estado = estadoDeAcesso(carregado, item.acessivel);
          if (estado === "sem_acesso") return null;
          if (estado === "esperando") {
            return (
              <div
                key={item.caminho}
                aria-busy="true"
                className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-slate-500"
                title="conferindo o acesso"
              >
                <span>{item.nome}</span>
              </div>
            );
          }

          return (
            <Link
              key={item.caminho}
              href={item.caminho}
              onClick={aoNavegar}
              className={`${celular ? "flex min-h-14 items-center rounded-lg border border-barra-borda px-3 py-3" : "block rounded-md px-3 py-2"} text-sm font-medium transition ${
                ativo
                  ? "bg-teal-400 font-semibold text-[#0b2342] shadow-sm dark:bg-teal-500/20 dark:font-medium dark:text-teal-300"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              {item.nome}
            </Link>
          );
        })}
      </nav>

    </aside>
  );
}

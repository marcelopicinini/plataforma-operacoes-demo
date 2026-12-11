"use client";

import Link from "next/link";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { filtrarPorAcesso } from "@/lib/perfil/visibilidade";
import { recursoIdPorCaminho } from "@/lib/perfil/catalogo";

const ABAS = [

  { href: "/desenvolvimento", nome: "Início" },

  { href: "/desenvolvimento/solicitar", nome: "Solicitar ficha" },
  { href: "/desenvolvimento/nova", nome: "Nova ficha" },

  { href: "/desenvolvimento/solicitacoes", nome: "Solicitações" },

  { href: "/desenvolvimento/acompanhamento", nome: "Acompanhamento" },
  { href: "/desenvolvimento/programacao", nome: "Programação" },
  { href: "/desenvolvimento/validacao", nome: "Validação de entrega" },

  { href: "/desenvolvimento/aguardando-retorno", nome: "Aguardando retorno cliente" },

  { href: "/desenvolvimento/cadastro", nome: "Cadastro" },

  { href: "/desenvolvimento/indicadores", nome: "Indicadores" },
  { href: "/desenvolvimento/analises", nome: "Análises" },

  { href: "/desenvolvimento/historico", nome: "Histórico" },
];

const ABA_DE_ORIGEM: Record<string, string> = {
  "/desenvolvimento/etiquetas": "/desenvolvimento/programacao-eng",
};

export default function Abas({ atual }: { atual: string }) {
  const aceso = ABA_DE_ORIGEM[atual] ?? atual;

  const { carregado, podeVer } = usePermissoes();
  const visiveis = filtrarPorAcesso(ABAS, {
    carregado,
    podeVer,
    recursoDe: (a) => recursoIdPorCaminho(a.href),
  });
  return (
    <nav className="mb-4 flex flex-wrap gap-1 border-b border-slate-200 print:hidden dark:border-slate-800">
      {visiveis.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${
            a.href === aceso
              ? "border-teal-500 text-teal-700 dark:text-teal-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          {a.nome}
        </Link>
      ))}
    </nav>
  );
}

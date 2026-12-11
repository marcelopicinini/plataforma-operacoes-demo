"use client";

import Link from "next/link";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { Carregando, Vazio } from "@/components/ui/base";

const COM_MES = ["LINHA ALFA", "LINHA BETA"];

export default function EscolherTv() {
  const { maquinas, carregado } = useProgramacaoAtiva();
  if (!carregado) return <Carregando oQue="a programação" />;
  if (maquinas.length === 0) return <Vazio titulo="Não há programação importada: o painel não tem o que mostrar." />;
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Gestão à vista na planta</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Escolha a linha. A tela abre em cheio e alterna entre a máquina e a fábrica; o realizado vem do MES (onde há coletor) ou
        do apontamento pela tela da máquina.
      </p>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {[...maquinas]
          .sort((a, b) => a.descricao.localeCompare(b.descricao, "pt-BR"))
          .map((m) => (
            <li key={m.centro}>
              <Link
                href={`/tv/${encodeURIComponent(m.descricao)}`}
                className="flex min-h-16 items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-lg font-medium text-slate-800 transition hover:border-teal-400 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                <span>{m.descricao}</span>
                <span className="text-xs text-slate-400">{COM_MES.includes(m.descricao) ? "MES" : "apontamento"} · {m.itens.length} OPs</span>
              </Link>
            </li>
          ))}
      </ul>
    </main>
  );
}

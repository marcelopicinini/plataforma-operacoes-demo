"use client";

import TextoRecolhivel from "@/components/ui/TextoRecolhivel";
import { useState } from "react";
import Link from "next/link";
import { Carregando } from "@/components/ui/base";
import { type Papel } from "@/lib/perfil/usePapel";
import { useAcessoDoModulo } from "@/lib/perfil/useAcessoDaTela";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { recursoIdPorCaminho } from "@/lib/perfil/catalogo";
import { filtrarPorAcesso } from "@/lib/perfil/visibilidade";
import type { Direcao, Tendencia } from "@/lib/eficiencia/metricas";

export const CORES = {
  principal: "#14b8a6",
  comparacao: "#94a3b8",
  secundaria: "#3b82f6",
  ruim: "#ef4444",
  bom: "#10b981",
};

export const nf = (n: number, casas = 0) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export const pct = (n: number, casas = 1) => `${nf(n * 100, casas)}%`;

export const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function horasMin(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = Math.round(minutos - h * 60);
  return h > 0 ? `${h}h${String(m).padStart(2, "0")}` : `${m} min`;
}

const PODE_VER_EFICIENCIA: Papel[] = ["admin", "gestor", "pcp"];

export function GuardaEficiencia({ children }: { children: React.ReactNode }) {
  const acesso = useAcessoDoModulo("eficiencia", PODE_VER_EFICIENCIA);
  if (!acesso.carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <main className="flex-1 px-6 py-16 text-center">
        <p className="text-lg text-slate-500 dark:text-slate-400">
          Eficiência de produção: acesso restrito.
        </p>
      </main>
    );
  }
  return <>{children}</>;
}

export function Cartao({
  titulo,
  valor,
  unidade,
  apoio,
  tom = "neutro",
}: {
  titulo: string;
  valor: string;
  unidade?: string;
  apoio?: React.ReactNode;
  tom?: "neutro" | "bom" | "ruim";
}) {
  const cor =
    tom === "bom"
      ? "text-emerald-600 dark:text-emerald-400"
      : tom === "ruim"
        ? "text-rose-600 dark:text-rose-400"
        : "text-slate-900 dark:text-slate-100";
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {titulo}
      </p>
      <p className={`mt-1 font-mono text-3xl leading-none font-bold tabular-nums ${cor}`}>
        {valor}
        {unidade && <span className="ml-1 text-lg font-normal">{unidade}</span>}
      </p>
      {apoio && <div className="mt-2 text-sm text-slate-500 dark:text-slate-400">{apoio}</div>}
    </div>
  );
}

const SETA: Record<Direcao, string> = {
  melhorou: "▼",
  piorou: "▲",
  estavel: "→",
  sem_base: "",
};

export function Variacao({ t, sufixo = "" }: { t: Tendencia; sufixo?: string }) {
  if (t.direcao === "sem_base") {
    return <span className="text-xs text-slate-400">sem base para comparar</span>;
  }
  if (t.direcao === "estavel") {
    return <span className="text-xs text-slate-500">estável</span>;
  }
  const bom = t.direcao === "melhorou";
  const seta = t.variacao > 0 ? "▲" : "▼";
  return (
    <span
      className={`text-xs font-semibold ${
        bom ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
      }`}
      title={`de ${nf(t.base, 1)} para ${nf(t.recente, 1)}`}
    >
      {seta} {t.variacaoRelativa !== null ? pct(Math.abs(t.variacaoRelativa), 0) : ""}
      {sufixo} {bom ? "melhor" : "pior"}
      <span className="sr-only">{SETA[t.direcao]}</span>
    </span>
  );
}

export function Secao({
  titulo,
  descricao,
  children,
  acao,
}: {
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
  acao?: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <header className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo}</h2>
          {descricao && (
            <TextoRecolhivel texto={descricao} className="mt-0.5 text-sm text-slate-500 dark:text-slate-400" />
          )}
        </div>
        {acao}
      </header>
      {children}
    </section>
  );
}

export function ErroDados({ erro }: { erro: string }) {
  const faltaTabela = /eficiencia_import/.test(erro) && /find the table|does not exist/i.test(erro);
  if (faltaTabela) {
    return (
      <div className="mt-8 rounded-lg border border-amber-300 bg-amber-50 p-6 dark:border-amber-500/30 dark:bg-amber-500/10">
        <p className="font-medium text-amber-900 dark:text-amber-200">
          Falta rodar a migração 23 no Supabase.
        </p>
        <p className="mt-2 text-sm text-amber-800 dark:text-amber-300">
          A aba está pronta, mas a tabela onde as importações ficam guardadas ainda não existe.
          Abra o SQL Editor do Supabase, cole o conteúdo de{" "}
          <code className="rounded bg-amber-100 px-1 dark:bg-amber-500/20">
            supabase/23-eficiencia.sql
          </code>{" "}
          e clique em Run uma vez. Depois recarregue esta tela.
        </p>
      </div>
    );
  }
  return <p className="mt-8 text-sm text-rose-500">Não consegui ler os dados: {erro}</p>;
}

export function SemDados({ mensagem }: { mensagem: string }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
      <p className="text-slate-500 dark:text-slate-400">{mensagem}</p>
    </div>
  );
}

export function FonteDoDado({
  periodo,
  importadoEm,
  arquivos,
}: {
  periodo: string;
  importadoEm: string | null;
  arquivos: number;
}) {

  const [agora] = useState(() => Date.now());
  if (!importadoEm) return null;
  const dias = (agora - new Date(importadoEm).getTime()) / 86_400_000;
  const velho = dias > 75;
  const envelhecendo = dias > 45;

  return (
    <p className="text-sm text-slate-500 dark:text-slate-400">
      {periodo && <>Período {periodo} · </>}
      {arquivos} arquivo{arquivos === 1 ? "" : "s"} · importado{" "}
      {new Date(importadoEm).toLocaleDateString("pt-BR")}
      {(velho || envelhecendo) && (
        <span
          className={`ml-2 rounded px-2 py-0.5 text-xs font-medium ${
            velho
              ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
              : "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
          }`}
        >
          há {Math.floor(dias)} dias
          {velho ? ", passou um fechamento inteiro, reimporte" : ", vale reimportar"}
        </span>
      )}
    </p>
  );
}

export function BotaoExportar({
  nome,
  colunas,
  linhas,
}: {
  nome: string;
  colunas: string[];
  linhas: (string | number)[][];
}) {
  function baixar() {
    const escapar = (c: string | number) => `"${String(c).replace(/"/g, '""')}"`;
    const csv = [colunas, ...linhas].map((l) => l.map(escapar).join(";")).join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${nome}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (linhas.length === 0) return null;
  return (
    <button
      onClick={baixar}
      className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
    >
      Exportar {linhas.length} linhas
    </button>
  );
}

export function NavEficiencia({ atual }: { atual: string }) {
  const { carregado, podeVer } = usePermissoes();

  const abas = [
    { href: "/eficiencia/gestao-a-vista", nome: "Gestão à vista" },
    { href: "/eficiencia", nome: "Visão geral" },
    { href: "/eficiencia/maquinas", nome: "Máquinas" },
    { href: "/eficiencia/paradas", nome: "Paradas" },
    { href: "/eficiencia/oee", nome: "OEE" },
    { href: "/eficiencia/analise-producao", nome: "Análise de produção" },
    { href: "/eficiencia/velocidades", nome: "Velocidades" },
    { href: "/eficiencia/metas", nome: "Metas de tempo" },
  ];

  const visiveis = filtrarPorAcesso(abas, {
    carregado,
    podeVer,
    recursoDe: (a) => recursoIdPorCaminho(a.href),
  });
  return (
    <nav className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
      {visiveis.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${
            a.href === atual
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

export function FiltroLinha({
  linhas,
  valor,
  aoMudar,
}: {
  linhas: string[];
  valor: string;
  aoMudar: (v: string) => void;
}) {
  if (linhas.length === 0) return null;
  const opcoes = ["Todas", ...linhas];
  return (
    <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
      {opcoes.map((o) => (
        <button
          key={o}
          onClick={() => aoMudar(o)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
            o === valor
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

export function AvisoDados({
  brutos,
  descartados,
  atipicas = [],
  descartes = [],
}: {
  brutos: number;
  descartados: number;
  atipicas?: string[];
  descartes?: { motivo: string; quantidade: number }[];
}) {
  if (brutos === 0) return null;
  const proporcao = descartados / brutos;
  return (
    <details className="mt-3 rounded-md bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">
      <summary className="cursor-pointer list-none">
        {nf(brutos)} apontamentos lidos, {nf(descartados)} descartados pelas regras do manual (
        {pct(proporcao, 0)}).
        {proporcao > 0.25 && (
          <strong className="ml-1 text-amber-700 dark:text-amber-400">
            Descarte alto: vale conferir a exportação antes de decidir por estes números.
          </strong>
        )}
        {atipicas.length > 0 && (
          <span className="ml-1">
            {atipicas.join(" e ")} {atipicas.length > 1 ? "têm" : "tem"} menos dias úteis e
            distorce{atipicas.length > 1 ? "m" : ""} a tendência.
          </span>
        )}
        <span className="ml-1 text-teal-700 dark:text-teal-400">ver por quê</span>
      </summary>

      <ul className="mt-2 space-y-0.5 border-t border-slate-200 pt-2 dark:border-slate-800">
        {descartes.map((d) => (
          <li key={d.motivo} className="flex justify-between gap-4">
            <span>{d.motivo}</span>
            <span className="font-mono tabular-nums">{nf(d.quantidade)}</span>
          </li>
        ))}
        {descartes.length === 0 && <li>Nenhum descarte registrado.</li>}
      </ul>
      <p className="mt-2 text-slate-500 dark:text-slate-500">
        As faixas são do manual de padrões, seção 5: velocidade entra só entre 5 e 17 pç/min;
        horas e ocupação, entre 2 e 40. Fora disso é erro de apontamento.
      </p>
    </details>
  );
}

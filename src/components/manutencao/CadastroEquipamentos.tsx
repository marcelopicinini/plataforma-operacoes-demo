"use client";

import { useState } from "react";
import { useEquipamentos, type Equipamento } from "@/lib/manutencao/useEquipamentos";
import { Carregando } from "@/components/ui/base";

export default function CadastroEquipamentos() {
  const { equipamentos, carregado, tabelaExiste, erro, acrescentar, alternarAtivo, renomear } =
    useEquipamentos();
  const [novo, setNovo] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [filtro, setFiltro] = useState("");

  if (!carregado) {
    return <Carregando oQue="os equipamentos" />;
  }

  if (!tabelaExiste) {
    return (
      <p className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
        O cadastro de equipamentos ainda não está disponível. Rode, no SQL Editor
        do Supabase, <code className="font-mono">44-cadastro-de-equipamentos.sql</code>.
        Ele cria a tabela, dá as permissões e já semeia com as máquinas do plano
        preventivo (sem as talhas). Enquanto isso, o formulário de abrir chamado
        continua sugerindo os nomes do histórico.
      </p>
    );
  }

  async function comAviso(acao: Promise<string | null>) {
    setSalvando(true);
    setAviso(await acao);
    setSalvando(false);
  }

  const f = filtro.trim().toLowerCase();
  const visiveis = f
    ? equipamentos.filter((e) => e.nome.toLowerCase().includes(f))
    : equipamentos;
  const ativos = visiveis.filter((e) => e.ativo);
  const inativos = visiveis.filter((e) => !e.ativo);

  const linha = (e: Equipamento) => (
    <li
      key={e.id}
      className="flex flex-wrap items-center gap-3 border-b border-slate-100 py-2 dark:border-slate-800/60"
    >
      <input
        defaultValue={e.nome}
        onBlur={(ev) => ev.target.value !== e.nome && comAviso(renomear(e, ev.target.value))}
        className={`w-72 rounded border border-transparent px-2 py-1 text-sm hover:border-slate-300 focus:border-teal-500 focus:outline-none dark:hover:border-slate-700 dark:focus:bg-slate-900 ${
          e.ativo ? "text-slate-800 dark:text-slate-100" : "text-slate-400 line-through"
        }`}
      />
      <span
        className={`rounded-full px-2 py-0.5 text-xs ${
          e.ativo
            ? "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300"
            : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        }`}
      >
        {e.ativo ? "Ativo" : "Inativo"}
      </span>
      <button
        type="button"
        disabled={salvando}
        onClick={() => comAviso(alternarAtivo(e))}
        className="ml-auto rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        {e.ativo ? "Tornar inativo" : "Reativar"}
      </button>
    </li>
  );

  return (
    <div className="space-y-4">
      {(aviso || erro) && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
          {aviso ?? erro}
        </p>
      )}

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const falha = await acrescentar(novo);
          setAviso(falha);
          if (!falha) setNovo("");
        }}
        className="flex flex-wrap gap-2"
      >
        <input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          placeholder="Nome da máquina nova"
          className="min-w-56 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={salvando || !novo.trim()}
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
        >
          Cadastrar
        </button>

        <button
          type="button"
          disabled={salvando || equipamentos.filter((e) => e.ativo).length === 0}
          onClick={async () => {
            setSalvando(true);
            try {
              const { imprimirQrDosEquipamentos } = await import("@/lib/manutencao/qrEquipamentos");
              await imprimirQrDosEquipamentos(
                equipamentos.filter((e) => e.ativo).map((e) => e.nome)
              );
              setAviso(null);
            } catch {
              setAviso("Não consegui gerar o PDF dos QR codes. Tente de novo.");
            }
            setSalvando(false);
          }}
          className="rounded-md border border-teal-500 px-4 py-2 text-sm font-medium text-teal-700 transition hover:bg-teal-50 disabled:opacity-40 dark:text-teal-400 dark:hover:bg-teal-950/40"
          title="Uma etiqueta por máquina ativa, com QR que abre o chamado já preenchido"
        >
          Imprimir QR das máquinas
        </button>
      </form>

      <input
        value={filtro}
        onChange={(e) => setFiltro(e.target.value)}
        placeholder="Filtrar a lista…"
        className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
      />

      <div>
        <h3 className="text-sm font-medium text-slate-700 dark:text-slate-200">
          No formulário ({ativos.length})
        </h3>
        <p className="mb-1 text-xs text-slate-400">
          São estas que a página pública de abrir chamado oferece na lista. Quem
          escrever um nome fora dela vê o aviso de equipamento novo.
        </p>
        <ul>{ativos.map(linha)}</ul>
        {ativos.length === 0 && (
          <p className="py-3 text-sm text-amber-700 dark:text-amber-400">
            Nenhum equipamento ativo{f ? " neste filtro" : ""}. O formulário
            volta a sugerir só o histórico.
          </p>
        )}
      </div>

      {inativos.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Fora do formulário ({inativos.length})
          </h3>
          <p className="mb-1 text-xs text-slate-400">
            Somem da lista pública e continuam no histórico dos chamados.
          </p>
          <ul>{inativos.map(linha)}</ul>
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useTecnicos, type Tecnico } from "@/lib/manutencao/useTecnicos";
import { criarClienteNavegador } from "@/lib/supabase/client";
import ComboBox from "@/components/ui/ComboBox";
import { Carregando } from "@/components/ui/base";

interface Conta {
  id: string;
  nome: string | null;
  email: string | null;
}

function useContas(ligado: boolean): Conta[] {
  const [contas, setContas] = useState<Conta[]>([]);
  useEffect(() => {
    if (!ligado) return;
    let vivo = true;
    (async () => {
      const { data } = await criarClienteNavegador()
        .from("perfis")
        .select("id, nome, email")
        .order("email");
      if (vivo) setContas((data ?? []) as Conta[]);
    })();
    return () => {
      vivo = false;
    };
  }, [ligado]);
  return contas;
}

const rotuloDaConta = (c: Conta) =>
  c.nome?.trim() ? `${c.nome.trim()} (${c.email ?? "sem e-mail"})` : c.email ?? c.id;

export default function CadastroTecnicos() {
  const { tecnicos, carregado, tabelaExiste, temVinculo, erro, acrescentar, alternarAtivo, renomear, vincular } =
    useTecnicos();
  const contas = useContas(tabelaExiste && temVinculo);
  const [novo, setNovo] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  if (!carregado) {
    return <Carregando oQue="os técnicos" />;
  }

  if (!tabelaExiste) {
    return (
      <p className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
        O cadastro de técnicos ainda não está disponível. Rode, no SQL Editor do
        Supabase, <code className="font-mono">39-cadastro-de-tecnicos.sql</code> e
        depois <code className="font-mono">40-grant-tecnico.sql</code>. São os
        dois: a 39 cria a tabela e a 40 dá a permissão, e sem a segunda o Postgres
        recusa a consulta antes de olhar qualquer regra. Enquanto isso, a tela da
        equipe continua usando os nomes que já aparecem no histórico.
      </p>
    );
  }

  async function comAviso(acao: Promise<string | null>) {
    setSalvando(true);
    setAviso(await acao);
    setSalvando(false);
  }

  const ativos = tecnicos.filter((t) => t.ativo);
  const inativos = tecnicos.filter((t) => !t.ativo);

  const linha = (t: Tecnico) => (
    <li
      key={t.id}
      className="flex flex-wrap items-center gap-3 border-b border-slate-100 py-2 dark:border-slate-800/60"
    >
      <input
        defaultValue={t.nome}
        onBlur={(e) => e.target.value !== t.nome && comAviso(renomear(t, e.target.value))}
        className={`w-48 rounded border border-transparent px-2 py-1 text-sm hover:border-slate-300 focus:border-teal-500 focus:outline-none dark:hover:border-slate-700 dark:focus:bg-slate-900 ${
          t.ativo ? "text-slate-800 dark:text-slate-100" : "text-slate-400 line-through"
        }`}
      />
      <span
        className={`rounded-full px-2 py-0.5 text-xs ${
          t.ativo
            ? "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300"
            : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        }`}
      >
        {t.ativo ? "Ativo" : "Inativo"}
      </span>

      {temVinculo && (

        <div
          className="w-64"
          title="A conta da plataforma deste técnico. Ligada, a tela da equipe abre com o que está com ele."
        >
          <ComboBox
            opcoes={[
              { value: "", label: "Sem conta ligada" },
              ...(t.usuarioId && !contas.some((c) => c.id === t.usuarioId)
                ? [{ value: t.usuarioId, label: "Conta ligada" }]
                : []),
              ...contas.map((c) => ({ value: c.id, label: rotuloDaConta(c) })),
            ]}
            valor={t.usuarioId ?? ""}
            disabled={salvando}
            onChange={(v) => {
              if (v !== (t.usuarioId ?? "")) comAviso(vincular(t, v || null));
            }}
          />
        </div>
      )}
      <button
        type="button"
        disabled={salvando}
        onClick={() => comAviso(alternarAtivo(t))}
        className="ml-auto rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        {t.ativo ? "Tornar inativo" : "Reativar"}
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
          placeholder="Nome de quem entrou na equipe"
          className="min-w-56 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={salvando || !novo.trim()}
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
        >
          Cadastrar
        </button>
      </form>

      <div>
        <h3 className="text-sm font-medium text-slate-700 dark:text-slate-200">
          Na equipe ({ativos.length})
        </h3>
        <p className="mb-1 text-xs text-slate-400">
          São estes que aparecem no seletor &quot;quem está trabalhando&quot; da
          tela da equipe, e são os únicos a quem um chamado pode ser alocado.
          {temVinculo
            ? " Quem tem conta própria na plataforma pode ter a conta ligada ao nome: a tela da equipe abre para ele com o que está com ele e o que está sem ninguém."
            : " Para ligar a conta de cada técnico ao nome, rode 198-tecnico-do-usuario.sql no SQL Editor do Supabase."}
        </p>
        <ul>{ativos.map(linha)}</ul>
        {ativos.length === 0 && (
          <p className="py-3 text-sm text-amber-700 dark:text-amber-400">
            Nenhum técnico ativo. A tela da equipe fica sem seletor, e ninguém
            consegue assumir nem fechar chamado.
          </p>
        )}
      </div>

      {inativos.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Saíram da equipe ({inativos.length})
          </h3>
          <p className="mb-1 text-xs text-slate-400">
            Somem do seletor e continuam no histórico: o que eles fecharam
            continua sendo deles.
          </p>
          <ul>{inativos.map(linha)}</ul>
        </div>
      )}
    </div>
  );
}

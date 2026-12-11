"use client";

import { Carregando } from "@/components/ui/base";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { problemasDaSenha, TAMANHO_MINIMO } from "@/lib/perfil/senha";

export default function TrocarSenha() {
  const router = useRouter();
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [problemas, setProblemas] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [sessao, setSessao] = useState<"checando" | "tem" | "nao">("checando");

  useEffect(() => {
    const supabase = criarClienteNavegador();

    supabase.auth.getUser().then(({ data }) => {
      setSessao(data.user ? "tem" : "nao");
    });
  }, []);

  async function salvar() {
    const encontrados = problemasDaSenha(nova, confirmacao);
    setProblemas(encontrados);
    if (encontrados.length > 0) return;

    setSalvando(true);

    let corpo: { ok?: boolean; erro?: string; problemas?: string[]; aviso?: string } = {};
    try {
      const r = await fetch("/api/usuarios/senha-trocada", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ senha: nova }),
      });
      corpo = (await r.json().catch(() => ({}))) as typeof corpo;
      if (!r.ok || !corpo.ok) {
        setProblemas(corpo.problemas?.length ? corpo.problemas : [corpo.erro ?? `Não consegui gravar (${r.status}).`]);
        setSalvando(false);
        return;
      }
    } catch {
      setProblemas(["Não consegui falar com o servidor. A senha não foi trocada; tente de novo."]);
      setSalvando(false);
      return;
    }

    setSalvando(false);
    setPronto(true);
    if (corpo.aviso) setProblemas([corpo.aviso]);
  }

  if (sessao === "checando") {
    return <Carregando />;
  }

  if (sessao === "nao") {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
        <p className="text-sm text-slate-700 dark:text-slate-200">
          Este link não vale mais, ou você não está logado.
        </p>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Entre com a sua senha atual e troque por aqui, ou peça uma senha nova
          ao administrador da plataforma.
        </p>
        <button
          type="button"
          onClick={() => router.push("/login")}
          className="mt-4 rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
        >
          Ir para o login
        </button>
      </div>
    );
  }

  if (pronto) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
          Senha trocada.
        </p>
        {problemas.map((p) => (
          <p key={p} className="mt-2 text-sm text-amber-700 dark:text-amber-400">
            {p}
          </p>
        ))}
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Guarde a senha nova no seu gerenciador de senhas.
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-4 rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
        >
          Continuar
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
      className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950"
    >
      <label className="block text-sm">
        <span className="text-slate-600 dark:text-slate-400">Senha nova</span>
        <input
          type="password"
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          autoComplete="new-password"
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-slate-600 dark:text-slate-400">Repita a senha nova</span>
        <input
          type="password"
          value={confirmacao}
          onChange={(e) => setConfirmacao(e.target.value)}
          autoComplete="new-password"
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </label>

      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        Pelo menos {TAMANHO_MINIMO} caracteres. Use o seu gerenciador de senhas
        para gerar e guardar.
      </p>

      {problemas.length > 0 && (
        <ul className="mt-3 space-y-1">
          {problemas.map((p) => (
            <li key={p} className="text-sm text-rose-600 dark:text-rose-400">
              {p}
            </li>
          ))}
        </ul>
      )}

      <button
        type="submit"
        disabled={salvando}
        className="mt-4 w-full rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
      >
        {salvando ? "Gravando…" : "Trocar senha"}
      </button>
    </form>
  );
}

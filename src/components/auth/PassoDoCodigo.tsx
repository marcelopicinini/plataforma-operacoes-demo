"use client";

import { useEffect, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import {
  codigoCompleto,
  fatoresVerificados,
  limparCodigo,
  traduzirErroDoAutenticador,
} from "@/lib/auth/autenticador";
import { BOTAO, BOTAO_SECUNDARIO, botaoMiudo } from "@/components/ui/base";

const ULTIMO_APARELHO = "plataforma.autenticador.ultimo";

interface Aparelho {
  id: string;
  nome: string;
}

export default function PassoDoCodigo({
  aoConcluir,
  aoTrocarDeConta,
  explicacao = "Abra o aplicativo autenticador no celular e digite o código de 6 números que ele mostra para a Plataforma de Operações.",
}: {
  aoConcluir: () => void;

  aoTrocarDeConta?: () => void;
  explicacao?: string;
}) {
  const [aparelhos, setAparelhos] = useState<Aparelho[] | null>(null);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const emCurso = useRef(false);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const supabase = criarClienteNavegador();
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (!vivo) return;
      if (error) {
        console.warn("[autenticador] lista de aparelhos:", error.message);
        setErro(traduzirErroDoAutenticador(error));
        setAparelhos([]);
        return;
      }
      const lista = fatoresVerificados(data.totp).map((f) => ({ id: f.id, nome: f.friendly_name || "Autenticador" }));
      let ultimo: string | null = null;
      try {
        ultimo = localStorage.getItem(ULTIMO_APARELHO);
      } catch {

      }
      setAparelhos(lista);
      setEscolhido(lista.find((a) => a.id === ultimo)?.id ?? lista[0]?.id ?? null);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  async function conferir(valor: string) {

    if (!escolhido || !codigoCompleto(valor) || emCurso.current) return;
    emCurso.current = true;
    setConferindo(true);
    setErro(null);
    const supabase = criarClienteNavegador();
    const desafio = await supabase.auth.mfa.challenge({ factorId: escolhido });
    const resultado = desafio.error
      ? { error: desafio.error }
      : await supabase.auth.mfa.verify({ factorId: escolhido, challengeId: desafio.data.id, code: valor });
    if (resultado.error) {
      console.warn("[autenticador] conferência:", resultado.error.message);
      setErro(traduzirErroDoAutenticador(resultado.error));
      setCodigo("");
      setConferindo(false);
      emCurso.current = false;

      setTimeout(() => campo.current?.focus(), 0);
      return;
    }
    try {
      localStorage.setItem(ULTIMO_APARELHO, escolhido);
    } catch {

    }
    aoConcluir();
  }

  if (aparelhos === null) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">Conferindo os seus aparelhos…</p>;
  }

  if (aparelhos.length === 0) {
    return (
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <p>{erro ?? "Esta conta não tem autenticador cadastrado, então não há código para digitar."}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={aoConcluir} className={BOTAO}>
            Continuar
          </button>
          {aoTrocarDeConta && (
            <button type="button" onClick={aoTrocarDeConta} className={BOTAO_SECUNDARIO}>
              Entrar com outra conta
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void conferir(codigo);
      }}
      className="space-y-4"
    >
      <div>
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Código do autenticador</p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{explicacao}</p>
      </div>

      {aparelhos.length > 1 && (
        <div>
          <p className="mb-1 text-xs text-slate-500 dark:text-slate-400">Qual aparelho você está usando?</p>
          <div className="flex flex-wrap gap-1.5">
            {aparelhos.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setEscolhido(a.id);
                  setErro(null);
                  campo.current?.focus();
                }}
                aria-pressed={escolhido === a.id}
                className={botaoMiudo(escolhido === a.id, true)}
              >
                {a.nome}
              </button>
            ))}
          </div>
        </div>
      )}

      <input
        ref={campo}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        autoFocus
        aria-label="Código de 6 números"
        placeholder="000000"
        value={codigo}
        disabled={conferindo}
        onChange={(e) => {
          const limpo = limparCodigo(e.target.value);
          setCodigo(limpo);
          setErro(null);

          if (codigoCompleto(limpo)) void conferir(limpo);
        }}
        className="w-full rounded-md border border-slate-300 px-3 py-2 text-center font-mono text-2xl tracking-[0.4em] text-slate-900 outline-none focus:border-teal-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />

      {erro && <p className="text-sm text-red-500">{erro}</p>}

      <button type="submit" disabled={conferindo || !codigoCompleto(codigo)} className={`w-full ${BOTAO}`}>
        {conferindo ? "Conferindo…" : "Confirmar"}
      </button>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Perdeu o celular? Use o outro aparelho cadastrado. Sem nenhum deles, o administrador remove o
        autenticador da sua conta e você volta a entrar só com a senha.
      </p>

      {aoTrocarDeConta && (
        <button type="button" onClick={aoTrocarDeConta} className={`w-full ${BOTAO_SECUNDARIO}`}>
          Entrar com outra conta
        </button>
      )}
    </form>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { destinoSeguro } from "@/lib/perfil/destinoDoLogin";
import PassoDoCodigo from "@/components/auth/PassoDoCodigo";
import {
  ehFalhaDeRede,
  explicarFalhaDeRede,
  hostDe,
  type Explicacao,
  type Sondagem,
} from "@/lib/auth/explicarFalhaDeRede";

async function alcanca(url: string, init: RequestInit = {}): Promise<boolean> {
  const controle = new AbortController();
  const tempo = setTimeout(() => controle.abort(), 5000);
  try {
    await fetch(url, { ...init, cache: "no-store", signal: controle.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(tempo);
  }
}

async function sondar(): Promise<Sondagem> {
  const urlSupabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const chave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const [plataforma, supabase] = await Promise.all([
    alcanca("/login", { method: "HEAD" }),
    urlSupabase ? alcanca(`${urlSupabase}/auth/v1/health`, { headers: { apikey: chave } }) : Promise.resolve(null),
  ]);
  return { online: typeof navigator === "undefined" ? true : navigator.onLine, plataforma, supabase };
}

function traduzirErroDeLogin(mensagem: string, status?: number): string | null {
  if (ehFalhaDeRede(mensagem)) return null;
  if (/invalid login credentials/i.test(mensagem)) return "E-mail ou senha incorretos.";
  if (/email not confirmed/i.test(mensagem)) {
    return "Este e-mail ainda não foi confirmado. Procure a mensagem de confirmação na sua caixa de entrada ou peça ao administrador para liberar a conta.";
  }
  if (status === 429 || /rate limit|too many requests|security purposes/i.test(mensagem)) {
    return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
  }
  console.warn("[login]", mensagem);
  return "Não foi possível entrar agora. Tente de novo; se continuar, fale com o administrador.";
}

function semEndereco(titulo: string, host: string): string {
  if (!host) return titulo;
  return titulo.split(`, ${host}`).join("").split(host).join("o servidor de login");
}

export default function LoginForm({ etapaInicial = "senha" }: { etapaInicial?: "senha" | "codigo" }) {
  const router = useRouter();
  const [etapa, setEtapa] = useState<"senha" | "codigo">(etapaInicial);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [explicacao, setExplicacao] = useState<Explicacao | null>(null);
  const [sondando, setSondando] = useState(false);
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    if (etapaInicial !== "codigo") return;
    let vivo = true;
    void (async () => {
      const { data } = await criarClienteNavegador().auth.mfa.getAuthenticatorAssuranceLevel();
      if (!vivo) return;
      if (!data?.currentLevel) {
        router.replace("/login");
        return;
      }
      if (data.currentLevel === "aal2" || data.nextLevel !== "aal2") {
        router.replace(destinoSeguro(window.location.search));
        router.refresh();
      }
    })();
    return () => {
      vivo = false;
    };
  }, [etapaInicial, router]);

  function seguir() {
    router.push(destinoSeguro(window.location.search));
    router.refresh();
  }

  async function trocarDeConta() {
    await criarClienteNavegador().auth.signOut();
    setSenha("");
    setEtapa("senha");
    if (etapaInicial === "codigo") router.replace("/login");
  }

  async function entrarComoVisitante() {
    setErro(null);
    setCarregando(true);
    try {
      const r = await fetch("/api/demo/entrar", { method: "POST" });
      const j = (await r.json().catch(() => ({}))) as { erro?: string };
      if (!r.ok) {
        setErro(j.erro ?? "Não foi possível entrar na demonstração agora.");
        setCarregando(false);
        return;
      }
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa para a sessão nova valer em toda a tela
      window.location.assign("/");
    } catch {
      setErro("Não foi possível entrar na demonstração agora.");
      setCarregando(false);
    }
  }

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    await autenticar(email.trim(), senha);
  }

  async function autenticar(emailUsado: string, senhaUsada: string) {
    setErro(null);
    setExplicacao(null);
    setCarregando(true);

    const supabase = criarClienteNavegador();
    const { error } = await supabase.auth.signInWithPassword({
      email: emailUsado,
      password: senhaUsada,
    });

    if (error) {
      setCarregando(false);
      const traduzido = traduzirErroDeLogin(error.message, error.status);
      if (traduzido) {
        setErro(traduzido);
        return;
      }

      setErro("Não foi possível falar com o servidor de login.");
      setSondando(true);
      const sondagem = await sondar();
      setSondando(false);
      setExplicacao(explicarFalhaDeRede(error.message, sondagem, hostDe(process.env.NEXT_PUBLIC_SUPABASE_URL)));
      return;
    }

    const { data: degrau } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (degrau?.nextLevel === "aal2" && degrau.currentLevel !== "aal2") {
      setCarregando(false);
      setEtapa("codigo");
      return;
    }

    seguir();
  }

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      {etapa === "codigo" ? (
        <PassoDoCodigo aoConcluir={seguir} aoTrocarDeConta={() => void trocarDeConta()} />
      ) : (
        <form onSubmit={entrar} className="space-y-4">
          {(
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void entrarComoVisitante()}
                disabled={carregando}
                className="w-full rounded-md bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-50"
              >
                {carregando ? "Entrando…" : "Entrar na demonstração (sem cadastro)"}
              </button>
              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                Dados fictícios. Fique à vontade para abrir, editar e concluir chamados: a base volta ao original todo dia.
              </p>
              <p className="pt-2 text-center text-[11px] uppercase tracking-wide text-slate-400">ou entre com uma conta</p>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              E-mail
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Senha
            </label>
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
              autoComplete="current-password"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          {erro && !explicacao && (
            <p className="text-sm text-red-500">
              {erro}
              {sondando && <span className="ml-2 text-xs text-slate-400">descobrindo o motivo…</span>}
            </p>
          )}

          {explicacao && (
            <div className="space-y-2 rounded-md border border-red-300 bg-red-50 px-3 py-2.5 text-sm dark:border-red-800/60 dark:bg-red-500/10">
              <p className="font-medium text-red-800 dark:text-red-300">
                {semEndereco(explicacao.titulo, hostDe(process.env.NEXT_PUBLIC_SUPABASE_URL))}
              </p>

              <details>
                <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-red-700/80 dark:text-red-300/80">
                  Detalhes para a TI
                </summary>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-xs text-red-800 dark:text-red-200">
                  {explicacao.paraTi.map((p) => (
                    <li key={p} className="break-words">
                      {p}
                    </li>
                  ))}
                </ol>
                <p className="mt-1 font-mono text-[11px] text-red-700/70 dark:text-red-300/60">{explicacao.tecnico}</p>
              </details>
            </div>
          )}

          <button
            type="submit"
            disabled={carregando}
            className="w-full rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
          >
            {carregando ? "Entrando…" : "Entrar"}
          </button>
        </form>
      )}
    </div>
  );
}

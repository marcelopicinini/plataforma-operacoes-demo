"use client";

import { useEffect, useRef, useState } from "react";

type Mensagem = { papel: "usuario" | "assistente"; texto: string; consultas?: string[]; erro?: boolean };

const SUGESTOES = [
  "Qual linha piorou nesta semana e por quê?",
  "Quais são as 3 maiores paradas da Linha Beta nos últimos 30 dias?",
  "Tem OP atrasada? De quais clientes?",
  "Qual família de produto tem mais refugo no mês?",
];

function Texto({ texto }: { texto: string }) {
  // Markdown mínimo: listas com "-" ou "*" e **negrito**.
  const linhas = texto.split("\n");
  return (
    <div className="space-y-1">
      {linhas.map((l, i) => {
        const item = /^\s*[-*•]\s+/.test(l);
        const conteudo = l.replace(/^\s*[-*•]\s+/, "");
        const partes = conteudo.split(/(\*\*[^*]+\*\*)/g).map((p, k) =>
          p.startsWith("**") && p.endsWith("**") ? <strong key={k}>{p.slice(2, -2)}</strong> : <span key={k}>{p}</span>
        );
        if (!l.trim()) return <div key={i} className="h-1" />;
        return item ? (
          <div key={i} className="flex gap-2 pl-1"><span className="text-teal-500">•</span><span>{partes}</span></div>
        ) : (
          <p key={i}>{partes}</p>
        );
      })}
    </div>
  );
}

export default function AssistenteDaFabrica() {
  const [aberto, setAberto] = useState(false);
  const [ligado, setLigado] = useState<boolean | null>(null);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto || ligado !== null) return;
    fetch("/api/assistente")
      .then((r) => r.json())
      .then((j: { ligado?: boolean }) => setLigado(!!j.ligado))
      .catch(() => setLigado(false));
  }, [aberto, ligado]);

  useEffect(() => {
    fim.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensagens, ocupado]);

  async function perguntar(pergunta: string) {
    const p = pergunta.trim();
    if (!p || ocupado) return;
    const historico = mensagens.filter((m) => !m.erro).map(({ papel, texto }) => ({ papel, texto }));
    setMensagens((m) => [...m, { papel: "usuario", texto: p }]);
    setTexto("");
    setOcupado(true);
    try {
      const r = await fetch("/api/assistente", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pergunta: p, historico }),
      });
      const j = (await r.json()) as { texto?: string; consultas?: string[]; erro?: string };
      setMensagens((m) => [
        ...m,
        j.texto ? { papel: "assistente", texto: j.texto, consultas: j.consultas } : { papel: "assistente", texto: j.erro ?? "Falhou.", erro: true },
      ]);
    } catch {
      setMensagens((m) => [...m, { papel: "assistente", texto: "Sem conexão com o assistente.", erro: true }]);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        className="fixed right-4 bottom-20 z-40 flex items-center gap-2 rounded-full bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:bg-teal-500 lg:bottom-5"
      >
        <span aria-hidden>✦</span> {aberto ? "Fechar assistente" : "Pergunte à fábrica"}
      </button>

      {aberto && (
        <section
          aria-label="Assistente de operações"
          className="fixed right-4 bottom-36 z-40 flex max-h-[70vh] w-[min(26rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl lg:bottom-20 dark:border-slate-700 dark:bg-slate-900"
        >
          <header className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Assistente de operações (IA)</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Responde consultando os dados da fábrica fictícia pelas mesmas regras das telas. Cada resposta mostra o que foi consultado.
            </p>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
            {ligado === false && (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                O assistente está desligado nesta instalação (falta a chave da API).
              </p>
            )}
            {mensagens.length === 0 && ligado !== false && (
              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">Experimente:</p>
                {SUGESTOES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void perguntar(s)}
                    className="block w-full rounded-md border border-slate-200 px-3 py-2 text-left text-xs text-slate-700 transition hover:border-teal-500 hover:bg-teal-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-teal-950/30"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            {mensagens.map((m, i) =>
              m.papel === "usuario" ? (
                <div key={i} className="ml-8 rounded-lg bg-teal-600 px-3 py-2 text-white">{m.texto}</div>
              ) : (
                <div
                  key={i}
                  className={`mr-4 rounded-lg px-3 py-2 ${m.erro ? "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300" : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100"}`}
                >
                  <Texto texto={m.texto} />
                  {!!m.consultas?.length && (
                    <p className="mt-2 border-t border-slate-200 pt-1.5 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      Consultou: {m.consultas.join(" · ")}
                    </p>
                  )}
                </div>
              )
            )}
            {ocupado && <p className="text-xs text-slate-400">Consultando os dados…</p>}
            <div ref={fim} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void perguntar(texto);
            }}
            className="border-t border-slate-200 p-3 dark:border-slate-800"
          >
            <div className="flex gap-2">
              <input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                maxLength={500}
                placeholder="Pergunte sobre produção, paradas, refugo ou prazos"
                disabled={ligado === false}
                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={ocupado || !texto.trim() || ligado === false}
                className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-teal-500 disabled:opacity-40"
              >
                Enviar
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-slate-400">
              Usa o Google Gemini no plano gratuito, escolhido para manter a demonstração com custo zero. Dados 100% fictícios.
            </p>
          </form>
        </section>
      )}
    </>
  );
}

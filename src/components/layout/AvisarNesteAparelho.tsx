"use client";

import { useCallback, useEffect, useState } from "react";

const CHAVE_PUBLICA = process.env.NEXT_PUBLIC_VAPID_CHAVE_PUBLICA ?? "";

function paraBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const b = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const saida = new Uint8Array(new ArrayBuffer(b.length));
  for (let i = 0; i < b.length; i++) saida[i] = b.charCodeAt(i);
  return saida;
}

type Estado = "carregando" | "sem_suporte" | "iphone_sem_instalar" | "sem_chaves" | "bloqueado" | "desligado" | "ligado";

export default function AvisarNesteAparelho({ tema, rotulo }: { tema: string; rotulo: string }) {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const conferir = useCallback(async () => {
    if (!CHAVE_PUBLICA) return setEstado("sem_chaves");
    const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const instalado = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      return setEstado(iphone && !instalado ? "iphone_sem_instalar" : "sem_suporte");
    }
    if (Notification.permission === "denied") return setEstado("bloqueado");
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const insc = await reg?.pushManager.getSubscription();
    setEstado(insc ? "ligado" : "desligado");
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void conferir();
  }, [conferir]);

  /* eslint-enable react-hooks/set-state-in-effect */
  async function ligar() {
    setOcupado(true);
    setAviso(null);
    try {
      const licenca = await Notification.requestPermission();
      if (licenca !== "granted") {
        setEstado(licenca === "denied" ? "bloqueado" : "desligado");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const insc = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: paraBytes(CHAVE_PUBLICA) }));
      const r = await fetch("/api/notificacoes/inscrever", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tema, inscricao: insc.toJSON(), aparelho: navigator.userAgent.slice(0, 120) }),
      });
      if (!r.ok) {
        const corpo = (await r.json().catch(() => ({}))) as { erro?: string };
        setAviso(corpo.erro ?? `Não consegui ligar (${r.status}).`);
        return;
      }
      setEstado("ligado");
      setAviso("Pronto: este aparelho avisa quando entrar chamado novo.");
    } catch (e) {
      setAviso(`Não consegui ligar: ${(e as Error).message}`);
    } finally {
      setOcupado(false);
    }
  }

  async function desligar() {
    setOcupado(true);
    setAviso(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const insc = await reg?.pushManager.getSubscription();
      if (insc) {
        await fetch(`/api/notificacoes/inscrever?${new URLSearchParams({ endpoint: insc.endpoint, tema })}`, { method: "DELETE" });
        await insc.unsubscribe();
      }
      setEstado("desligado");
    } finally {
      setOcupado(false);
    }
  }

  const texto: Partial<Record<Estado, string>> = {
    sem_suporte: "Este navegador não recebe avisos.",
    iphone_sem_instalar: "No iPhone, instale a plataforma na tela de início (Compartilhar → Adicionar à Tela de Início) para receber avisos.",
    sem_chaves: "Os avisos no celular ainda não estão configurados na plataforma.",
    bloqueado: "Os avisos estão bloqueados neste navegador: libere nas configurações do site.",
  };

  if (estado === "carregando") return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {estado === "ligado" || estado === "desligado" ? (
        <button
          type="button"
          onClick={estado === "ligado" ? desligar : ligar}
          disabled={ocupado}
          className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-1.5 font-medium transition disabled:opacity-50 ${
            estado === "ligado"
              ? "border-teal-600 bg-teal-600 text-white"
              : "border-slate-300 text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:text-slate-200"
          }`}
          title={estado === "ligado" ? "Parar os avisos neste aparelho" : "Receber um aviso neste aparelho quando entrar chamado novo"}
        >
          <span aria-hidden>{estado === "ligado" ? "🔔" : "🔕"}</span>
          {estado === "ligado" ? `${rotulo}: ligado neste aparelho` : `${rotulo} neste aparelho`}
        </button>
      ) : (
        <span className="text-xs text-slate-500 dark:text-slate-400">{texto[estado]}</span>
      )}
      {aviso && <span className="text-xs text-slate-500 dark:text-slate-400">{aviso}</span>}
    </div>
  );
}

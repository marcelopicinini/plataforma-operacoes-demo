"use client";

import { useEffect, useState } from "react";

type EventoDeInstalacao = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let guardado: EventoDeInstalacao | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    guardado = e as EventoDeInstalacao;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    guardado = null;
    avisar();
  });
}

export type SituacaoDoApp = "pode_instalar" | "instalado" | "iphone" | "sem_suporte";

function situacaoAgora(): SituacaoDoApp {
  if (typeof window === "undefined") return "sem_suporte";
  const noApp = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  if (noApp) return "instalado";
  if (guardado) return "pode_instalar";
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) return "iphone";
  return "sem_suporte";
}

export function useInstalarApp() {
  const [situacao, setSituacao] = useState<SituacaoDoApp>("sem_suporte");
  useEffect(() => {
    const atualizar = () => setSituacao(situacaoAgora());
    atualizar();
    ouvintes.add(atualizar);
    return () => {
      ouvintes.delete(atualizar);
    };
  }, []);

  async function instalar(): Promise<boolean> {
    if (!guardado) return false;
    const e = guardado;
    await e.prompt();
    const escolha = await e.userChoice;
    guardado = null;
    avisar();
    return escolha.outcome === "accepted";
  }

  return { situacao, instalar };
}

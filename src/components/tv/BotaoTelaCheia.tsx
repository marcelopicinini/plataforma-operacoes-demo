"use client";

import { useEffect, useState } from "react";

export default function BotaoTelaCheia() {
  const [cheia, setCheia] = useState(false);

  useEffect(() => {
    const aoMudar = () => setCheia(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", aoMudar);
    return () => document.removeEventListener("fullscreenchange", aoMudar);
  }, []);

  async function alternar() {
    try {

      if (typeof document.documentElement.requestFullscreen !== "function") return;
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {

    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      title={cheia ? "Sair da tela cheia" : "Deixar em tela cheia (o F11 também serve)"}

      className="rounded-md border border-slate-700 bg-slate-900/80 px-2 py-1 text-sm text-slate-400 opacity-30 transition hover:border-teal-500 hover:text-teal-300 hover:opacity-100"
    >
      {cheia ? "⤡" : "⛶"}
    </button>
  );
}

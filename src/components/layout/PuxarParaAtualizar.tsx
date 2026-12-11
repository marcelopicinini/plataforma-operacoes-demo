"use client";

import { useEffect, useState } from "react";

const LIMIAR = 72;

export default function PuxarParaAtualizar() {
  const [puxado, setPuxado] = useState(0);
  const [recarregando, setRecarregando] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const instalado = window.matchMedia("(display-mode: standalone)").matches;
    if (!instalado) return;

    let inicioY: number | null = null;
    let distancia = 0;

    const comecar = (e: TouchEvent) => {
      inicioY = window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
      distancia = 0;
    };
    const mover = (e: TouchEvent) => {
      if (inicioY === null) return;
      const d = e.touches[0].clientY - inicioY;

      if (window.scrollY > 0) inicioY = null;
      if (inicioY === null || d <= 0) {
        if (distancia) {
          distancia = 0;
          setPuxado(0);
        }
        return;
      }

      distancia = Math.min(LIMIAR * 1.6, d * 0.5);
      setPuxado(distancia);
    };
    const soltar = () => {
      if (inicioY !== null && distancia >= LIMIAR) {
        setRecarregando(true);
        window.location.reload();
      } else {
        setPuxado(0);
      }
      inicioY = null;
      distancia = 0;
    };

    window.addEventListener("touchstart", comecar, { passive: true });
    window.addEventListener("touchmove", mover, { passive: true });
    window.addEventListener("touchend", soltar);
    window.addEventListener("touchcancel", soltar);
    return () => {
      window.removeEventListener("touchstart", comecar);
      window.removeEventListener("touchmove", mover);
      window.removeEventListener("touchend", soltar);
      window.removeEventListener("touchcancel", soltar);
    };
  }, []);

  if (!puxado && !recarregando) return null;
  const pronto = recarregando || puxado >= LIMIAR;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center lg:hidden"
      style={{ transform: `translateY(${Math.min(puxado, LIMIAR) - 40}px)`, opacity: Math.min(1, puxado / LIMIAR) }}
    >
      <span
        className={`mt-2 rounded-full border px-3 py-1 text-xs shadow-sm ${
          pronto
            ? "border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300"
            : "border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
        }`}
      >
        {recarregando ? "Atualizando…" : pronto ? "Solte para atualizar" : "Puxe para atualizar"}
      </span>
    </div>
  );
}

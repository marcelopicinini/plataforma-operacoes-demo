"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const FOLGA = 0.985;

const MINIMA = 0.45;

export default function CaberNaTela({ children, ativo }: { children: ReactNode; ativo: boolean }) {
  const moldura = useRef<HTMLDivElement>(null);
  const palco = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);

  useLayoutEffect(() => {
    const m = moldura.current;
    const p = palco.current;
    if (!m || !p || !ativo || typeof ResizeObserver === "undefined") return;

    let quadro = 0;
    const ajustar = () => {
      const W = m.clientWidth;
      const H = m.clientHeight;
      if (!W || !H) return;

      let s = 1;
      for (let i = 0; i < 5; i++) {
        p.style.width = `${W / s}px`;
        p.style.height = `${H / s}px`;

        let falta = 0;
        for (const el of p.querySelectorAll<HTMLElement>("[data-caber]")) {
          falta = Math.max(falta, el.scrollHeight - el.clientHeight);
        }
        const altura = Math.max(p.scrollHeight, H / s + falta);
        if (altura <= H / s + 1) break;
        s = Math.max(MINIMA, Math.min(1, (H / altura) * FOLGA));
        if (s === MINIMA) break;
      }
      p.style.width = `${W / s}px`;
      p.style.height = `${H / s}px`;
      setEscala((e) => (Math.abs(e - s) < 0.005 ? e : s));
    };
    const pedir = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(ajustar);
    };

    ajustar();

    const ro = new ResizeObserver(pedir);
    ro.observe(m);
    for (const filho of p.children) ro.observe(filho);
    const mo = new MutationObserver(pedir);
    mo.observe(p, { childList: true, subtree: true, characterData: true });
    return () => {
      cancelAnimationFrame(quadro);
      ro.disconnect();
      mo.disconnect();
    };
  }, [ativo]);

  return (
    <div ref={moldura} className="relative h-full w-full overflow-hidden">
      <div
        ref={palco}
        className="flex flex-col"
        style={{ transform: `scale(${escala})`, transformOrigin: "top left" }}
      >
        {children}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { botaoMiudo } from "@/components/ui/base";
import type { NrDaTela } from "@/lib/nr/useNr";
import type { AnexoNr } from "@/lib/nr/tipos";
import { anexosDe } from "./AnexosNr";

type Momento = "antes" | "depois";

function Coluna({ nr, registroId, momento, podeEditar }: { nr: NrDaTela; registroId: string; momento: Momento; podeEditar: boolean }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const fotos = anexosDe(nr, registroId).filter((a) => a.momento === momento);
  const chaves = fotos.map((a) => a.id).join(",");

  useEffect(() => {
    let vivo = true;
    (async () => {
      const novos: Record<string, string> = {};
      for (const a of fotos) {
        const u = await nr.linkDoAnexo(a);
        if (u) novos[a.id] = u;
      }
      if (vivo) setLinks(novos);
    })();
    return () => {
      vivo = false;
    };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaves]);

  async function subir(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setEnviando(true);
    setMsg(null);
    for (const f of Array.from(arquivos)) {
      const e = await nr.enviarAnexo("nr_pendencia", registroId, f, momento);
      if (e) {
        setMsg(e);
        break;
      }
    }
    setEnviando(false);
    if (entrada.current) entrada.current.value = "";
  }

  const abrir = (a: AnexoNr) => links[a.id] && window.open(links[a.id], "_blank", "noopener");

  return (
    <div className="min-w-0 flex-1 rounded-md border border-slate-200 p-2 dark:border-slate-800">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold uppercase tracking-wide ${momento === "antes" ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>{momento}</span>
        {podeEditar && (
          <>
            <button type="button" disabled={enviando} onClick={() => entrada.current?.click()} className={botaoMiudo(false)}>
              {enviando ? "enviando…" : `+ foto de ${momento}`}
            </button>
            <input ref={entrada} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => void subir(e.target.files)} />
          </>
        )}
      </div>
      {fotos.length === 0 ? (
        <p className="py-4 text-center text-[11px] text-slate-400">{momento === "antes" ? "Sem foto de antes." : "Sem foto de depois."}</p>
      ) : (
        <div className="grid grid-cols-2 gap-1">
          {fotos.map((a) =>
            links[a.id] ? (
              <button key={a.id} type="button" onClick={() => abrir(a)} title={`${a.nome} · ${a.enviadoEm.slice(0, 10).split("-").reverse().join("/")}`} className="overflow-hidden rounded">

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={links[a.id]} alt={a.nome} className="h-24 w-full object-cover" />
              </button>
            ) : (
              <span key={a.id} className="flex h-24 items-center justify-center rounded bg-slate-100 text-[10px] text-slate-400 dark:bg-slate-900">
                carregando…
              </span>
            )
          )}
        </div>
      )}
      {msg && <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{msg}</p>}
    </div>
  );
}

export default function FotosAntesDepois({ nr, registroId, podeEditar }: { nr: NrDaTela; registroId: string; podeEditar: boolean }) {
  if (nr.base.anexosDisponivel === false) return null;
  return (
    <div className="space-y-1">
      <div className="text-xs font-medium text-slate-700 dark:text-slate-200">Antes e depois da adequação</div>
      <div className="flex gap-2">
        <Coluna nr={nr} registroId={registroId} momento="antes" podeEditar={podeEditar} />
        <Coluna nr={nr} registroId={registroId} momento="depois" podeEditar={podeEditar} />
      </div>
      <p className="text-[11px] text-slate-400">No celular o botão abre a câmera. Clique na foto para ver grande.</p>
    </div>
  );
}

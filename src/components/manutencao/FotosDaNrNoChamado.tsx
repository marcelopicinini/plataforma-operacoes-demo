"use client";

import { useEffect, useState } from "react";

interface Foto { id: string; nome: string; momento: "antes" | "depois"; url: string }

export default function FotosDaNrNoChamado({ chamadoId, compacto = false }: { chamadoId: string; compacto?: boolean }) {
  const [fotos, setFotos] = useState<Foto[] | null>(null);
  const [aberta, setAberta] = useState<Foto | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/manutencao/nr-chamado/fotos?chamado=${encodeURIComponent(chamadoId)}`)
      .then((r) => (r.ok ? r.json() : { fotos: [] }))
      .then((j: { fotos?: Foto[] }) => vivo && setFotos(j.fotos ?? []))
      .catch(() => vivo && setFotos([]));
    return () => {
      vivo = false;
    };
  }, [chamadoId]);

  if (!fotos) return compacto ? null : <p className="text-xs text-slate-400">Buscando as fotos da NR…</p>;
  const antes = fotos.filter((f) => f.momento === "antes");
  const depois = fotos.filter((f) => f.momento === "depois");

  const ampliada = aberta && (
    <div role="dialog" aria-label={aberta.nome} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4" onClick={() => setAberta(null)}>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={aberta.url} alt={aberta.nome} className="max-h-full max-w-full rounded" />
      <p className="absolute bottom-3 left-0 right-0 text-center text-xs text-white/80">{aberta.nome} · toque para fechar</p>
    </div>
  );

  if (compacto) {
    if (antes.length === 0) return null;
    return (
      <div className="mt-2 flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">antes</span>
        {antes.map((f) => (
          <button key={f.id} type="button" onClick={() => setAberta(f)} title={`${f.nome} (ampliar)`} className="overflow-hidden rounded border border-slate-200 dark:border-slate-700">

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt={f.nome} className="h-14 w-auto" />
          </button>
        ))}
        {ampliada}
      </div>
    );
  }

  const coluna = (rotulo: string, lista: Foto[], cor: string, vazio: string) => (
    <div className="min-w-0 flex-1">
      <p className={`mb-1 text-[11px] font-semibold uppercase tracking-wide ${cor}`}>{rotulo}</p>
      {lista.length === 0 ? (
        <p className="rounded border border-dashed border-slate-200 py-4 text-center text-[11px] text-slate-400 dark:border-slate-700">{vazio}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {lista.map((f) => (
            <button key={f.id} type="button" onClick={() => setAberta(f)} title={f.nome} className="overflow-hidden rounded border border-slate-200 hover:ring-2 hover:ring-slate-400 dark:border-slate-700">

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt={f.nome} className="h-28 w-auto max-w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
      <p className="text-[11px] uppercase tracking-wide text-slate-400">Fotos da NR · onde é o serviço</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        {coluna("Antes", antes, "text-amber-700 dark:text-amber-400", "Sem foto de antes.")}
        {coluna("Depois", depois, "text-emerald-700 dark:text-emerald-400", "A foto de depois vai na pendência, na Conformidade NR.")}
      </div>
      {antes.some((f) => f.nome.startsWith("ANTES · APR")) && (
        <p className="text-[11px] text-slate-400">A foto de antes é a do cenário na APR do laudo. As setas e números do laudo ficam no PDF da APR.</p>
      )}
      {ampliada}
    </div>
  );
}

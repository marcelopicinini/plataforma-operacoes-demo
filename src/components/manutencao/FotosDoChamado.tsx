"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { apagarFoto, enviarFoto, lerFotos, type FotoDoChamado, type MomentoDaFoto } from "@/lib/manutencao/fotos";
import { Aviso, botaoMiudo } from "@/components/ui/base";

const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Ampliada({ f, aoFechar }: { f: FotoDoChamado; aoFechar: () => void }) {
  return (
    <div role="dialog" aria-label={f.nome} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4" onClick={aoFechar}>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      {f.url && <img src={f.url} alt={f.nome} className="max-h-full max-w-full rounded" />}
      <p className="absolute bottom-3 left-0 right-0 text-center text-xs text-white/80">
        {f.momento === "servico" ? "serviço" : "problema"} · {f.enviadoPorNome ?? "sem nome"} · {quando(f.enviadoEm)} · toque para fechar
      </p>
    </div>
  );
}

export function FotosDoChamado({ chamadoId, podeEnviar, podeApagar }: { chamadoId: string; podeEnviar: boolean; podeApagar: boolean }) {
  const [fotos, setFotos] = useState<FotoDoChamado[] | null>(null);
  const [semTabela, setSemTabela] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<MomentoDaFoto | null>(null);
  const [aberta, setAberta] = useState<FotoDoChamado | null>(null);
  const entradas = { problema: useRef<HTMLInputElement>(null), servico: useRef<HTMLInputElement>(null) };

  const ler = useCallback(async () => {
    const r = await lerFotos(criarClienteNavegador(), [chamadoId]);
    setFotos(r.fotos);
    setSemTabela(r.semTabela);
    if (r.erro) setErro(r.erro);
  }, [chamadoId]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void ler();
  }, [ler]);

  /* eslint-enable react-hooks/set-state-in-effect */
  async function subir(momento: MomentoDaFoto, arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setEnviando(momento);
    setErro(null);
    for (const f of Array.from(arquivos).slice(0, 6)) {
      const e = await enviarFoto(criarClienteNavegador(), chamadoId, f, momento);
      if (e) {
        setErro(e);
        break;
      }
    }
    setEnviando(null);
    await ler();
  }

  if (semTabela) return <p className="text-[11px] text-slate-400">Fotos: falta rodar a migração supabase/257-fotos-do-chamado.sql.</p>;
  if (!fotos) return <p className="text-xs text-slate-400">Buscando as fotos…</p>;

  const coluna = (momento: MomentoDaFoto, rotulo: string) => {
    const lista = fotos.filter((f) => (f.momento ?? "problema") === momento);
    return (
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2">
          <span className={`text-[11px] font-semibold uppercase tracking-wide ${momento === "problema" ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>{rotulo}</span>
          {podeEnviar && (
            <>
              <input ref={entradas[momento]} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => { void subir(momento, e.target.files); e.target.value = ""; }} />
              <button type="button" disabled={enviando !== null} onClick={() => entradas[momento].current?.click()} className={botaoMiudo(false)}>
                {enviando === momento ? "enviando…" : "+ foto"}
              </button>
            </>
          )}
        </div>
        {lista.length === 0 ? (
          <p className="rounded border border-dashed border-slate-200 py-3 text-center text-[11px] text-slate-400 dark:border-slate-700">sem foto</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {lista.map((f) => (
              <div key={f.id} className="relative">
                <button type="button" onClick={() => setAberta(f)} title={`${f.enviadoPorNome ?? ""} · ${quando(f.enviadoEm)}`} className="overflow-hidden rounded border border-slate-200 dark:border-slate-700">

                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {f.url ? <img src={f.url} alt={f.nome} className="h-24 w-auto" /> : <span className="block p-3 text-[11px] text-slate-400">sem link</span>}
                </button>
                {podeApagar && (
                  <button
                    type="button"
                    onClick={async () => {
                      const e = await apagarFoto(criarClienteNavegador(), f);
                      if (e) setErro(e);
                      await ler();
                    }}
                    className="absolute right-0.5 top-0.5 rounded bg-black/60 px-1 text-[10px] text-white"
                    title="Apagar esta foto"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
      <p className="text-[11px] uppercase tracking-wide text-slate-400">Fotos do chamado</p>
      <Aviso tom="ruim" texto={erro} />
      <div className="flex flex-col gap-3 sm:flex-row">
        {coluna("problema", "Problema")}
        {coluna("servico", "Serviço")}
      </div>
      {aberta && <Ampliada f={aberta} aoFechar={() => setAberta(null)} />}
    </div>
  );
}

export function useFotosDosChamados() {
  const [porChamado, setPorChamado] = useState<Map<string, FotoDoChamado[]>>(new Map());
  const recarregar = useCallback(async () => {
    const r = await lerFotos(criarClienteNavegador());
    const m = new Map<string, FotoDoChamado[]>();
    for (const f of r.fotos) m.set(f.chamadoId, [...(m.get(f.chamadoId) ?? []), f]);
    setPorChamado(m);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recarregar();
  }, [recarregar]);

  return { porChamado, recarregar };
}

export function MiniaturasDoChamado({ fotos }: { fotos: FotoDoChamado[] | undefined }) {
  const [aberta, setAberta] = useState<FotoDoChamado | null>(null);
  if (!fotos?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {fotos.slice(0, 5).map((f) => (
        <button key={f.id} type="button" onClick={(e) => { e.stopPropagation(); setAberta(f); }} title={f.momento === "servico" ? "foto do serviço" : "foto do problema"} className={`overflow-hidden rounded border ${f.momento === "servico" ? "border-emerald-300 dark:border-emerald-700" : "border-amber-300 dark:border-amber-700"}`}>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          {f.url && <img src={f.url} alt={f.nome} className="h-12 w-auto" />}
        </button>
      ))}
      {fotos.length > 5 && <span className="text-[11px] text-slate-400">+{fotos.length - 5}</span>}
      {aberta && <Ampliada f={aberta} aoFechar={() => setAberta(null)} />}
    </div>
  );
}

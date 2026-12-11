"use client";

import { useRef, useState } from "react";
import { botaoMiudo } from "@/components/ui/base";
import { usePergunta } from "@/components/ui/Pergunta";
import type { NrDaTela } from "@/lib/nr/useNr";
import type { AnexoNr } from "@/lib/nr/tipos";

const ACEITOS = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx";

const tamanhoEmTexto = (b: number | null) => (b === null ? "" : b >= 1_048_576 ? `${(b / 1_048_576).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function anexosDe(nr: NrDaTela, registroId: string): AnexoNr[] {
  return (nr.base.anexos ?? []).filter((a) => a.registroId === registroId);
}

export default function AnexosNr({
  nr,
  tabela,
  registroId,
  podeEditar,
  titulo = "Anexos",
  ajuda,
}: {
  nr: NrDaTela;
  tabela: AnexoNr["tabela"];
  registroId: string;
  podeEditar: boolean;
  titulo?: string;

  ajuda?: string;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const pergunta = usePergunta();
  const meus = anexosDe(nr, registroId);

  if (nr.base.anexosDisponivel === false) {
    return <p className="text-[11px] text-slate-400">Anexos: falta rodar a migração supabase/237-nr-anexos.sql.</p>;
  }

  async function subir(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setEnviando(true);
    setMsg(null);
    for (const f of Array.from(arquivos)) {
      const e = await nr.enviarAnexo(tabela, registroId, f);
      if (e) {
        setMsg(e);
        break;
      }
    }
    setEnviando(false);
    if (entrada.current) entrada.current.value = "";
  }

  async function abrir(a: AnexoNr) {
    const url = await nr.linkDoAnexo(a);
    if (url) window.open(url, "_blank", "noopener");
    else setMsg(`Não consegui abrir "${a.nome}".`);
  }

  async function apagar(a: AnexoNr) {
    if (!(await pergunta.confirmar({ titulo: "Apagar anexo", texto: `Apagar "${a.nome}"? O arquivo sai do espaço e não volta; o histórico guarda que ele existiu.`, sim: "Apagar", nao: "Voltar" }))) return;
    const e = await nr.apagarAnexo(a);
    if (e) setMsg(e);
  }

  return (
    <div className="space-y-1 text-xs">
      {pergunta.janela}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-slate-700 dark:text-slate-200">{titulo}</span>
        {meus.length > 0 && <span className="text-slate-400">{meus.length}</span>}
        {podeEditar && (
          <>
            <button type="button" disabled={enviando} onClick={() => entrada.current?.click()} className={botaoMiudo(false)}>
              {enviando ? "enviando…" : "anexar arquivo"}
            </button>
            <input ref={entrada} type="file" multiple accept={ACEITOS} className="hidden" onChange={(e) => void subir(e.target.files)} />
          </>
        )}
      </div>
      {ajuda && meus.length === 0 && <p className="text-[11px] text-slate-400">{ajuda}</p>}
      {meus.length > 0 && (
        <ul className="space-y-0.5">
          {meus.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => void abrir(a)} className="text-teal-700 hover:underline dark:text-teal-400" title="Abre por um link de 5 minutos">
                {a.nome}
              </button>
              <span className="text-[10px] text-slate-400">
                {tamanhoEmTexto(a.tamanho)} · {new Date(a.enviadoEm).toLocaleDateString("pt-BR")}
              </span>
              {podeEditar && (
                <button type="button" onClick={() => void apagar(a)} className="text-[10px] text-rose-600 hover:underline dark:text-rose-400">
                  apagar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="text-[11px] text-rose-700 dark:text-rose-400">{msg}</p>}
    </div>
  );
}

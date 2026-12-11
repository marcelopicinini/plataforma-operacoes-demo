"use client";

import { useCallback, useState } from "react";
import Janela from "./Janela";
import { BOTAO, BOTAO_RUIM, BOTAO_SECUNDARIO, INPUT } from "./base";

interface OpcoesDaPergunta {

  titulo?: string;

  texto: string;

  sim?: string;

  nao?: string;

  perigo?: boolean;
}

interface OpcoesDoTexto extends OpcoesDaPergunta {

  rotulo?: string;
  placeholder?: string;

  obrigatorio?: boolean;

  inicial?: string;
}

type Pedido =
  | { tipo: "sim"; opcoes: OpcoesDaPergunta; responder: (v: boolean) => void }
  | { tipo: "texto"; opcoes: OpcoesDoTexto; responder: (v: string | null) => void };

function QuadroDaPergunta({ pedido, aoTerminar }: { pedido: Pedido; aoTerminar: () => void }) {
  const [texto, setTexto] = useState(pedido.tipo === "texto" ? (pedido.opcoes.inicial ?? "") : "");
  const o = pedido.opcoes;
  const falta = pedido.tipo === "texto" && !!pedido.opcoes.obrigatorio && texto.trim() === "";

  const responder = (sim: boolean) => {
    if (pedido.tipo === "sim") pedido.responder(sim);
    else pedido.responder(sim ? texto.trim() : null);
    aoTerminar();
  };

  return (
    <Janela titulo={o.titulo ?? "Confirmar"} largura="max-w-lg" aoFechar={() => responder(false)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!falta) responder(true);
        }}
        className="space-y-3 text-sm text-slate-700 dark:text-slate-200"
      >
        <p className="whitespace-pre-line">{o.texto}</p>
        {pedido.tipo === "texto" && (
          <label className="block text-xs text-slate-500 dark:text-slate-400">
            {pedido.opcoes.rotulo ?? (pedido.opcoes.obrigatorio ? "Obrigatório" : "Opcional")}
            <textarea
              autoFocus
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {

                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (!falta) responder(true);
                }
              }}
              placeholder={pedido.opcoes.placeholder}
              rows={2}
              className={`${INPUT} mt-1 block w-full`}
            />
          </label>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="submit" disabled={falta} autoFocus={pedido.tipo === "sim"} className={o.perigo ? BOTAO_RUIM : BOTAO}>
            {o.sim ?? (pedido.tipo === "texto" ? "Confirmar" : "Sim")}
          </button>
          <button type="button" onClick={() => responder(false)} className={BOTAO_SECUNDARIO}>
            {o.nao ?? "Cancelar"}
          </button>
        </div>
      </form>
    </Janela>
  );
}

export function usePergunta() {
  const [pedido, setPedido] = useState<Pedido | null>(null);

  const confirmar = useCallback(
    (opcoes: OpcoesDaPergunta) => new Promise<boolean>((resolve) => setPedido({ tipo: "sim", opcoes, responder: resolve })),
    []
  );
  const pedirTexto = useCallback(
    (opcoes: OpcoesDoTexto) => new Promise<string | null>((resolve) => setPedido({ tipo: "texto", opcoes, responder: resolve })),
    []
  );

  const janela = pedido ? <QuadroDaPergunta key={String(pedido.opcoes.texto)} pedido={pedido} aoTerminar={() => setPedido(null)} /> : null;
  return { confirmar, pedirTexto, janela };
}

export type Pergunta = ReturnType<typeof usePergunta>;

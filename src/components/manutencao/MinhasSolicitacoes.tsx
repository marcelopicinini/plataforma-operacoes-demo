"use client";

import { useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { Carregando } from "@/components/ui/base";

type Chamado = {
  id: string;
  aberto_em: string | null;
  solicitante: string | null;
  solicitante_usuario: string | null;
  setor: string | null;
  local: string | null;
  descricao: string | null;
  urgencia: string | null;
  estado: string;
  servico_realizado: string | null;
  realizado_em: string | null;
  aguardando_o_que: string | null;
};

const ESTADO: Record<string, { rotulo: string; classe: string }> = {
  aberto: { rotulo: "na fila", classe: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  em_andamento: { rotulo: "em andamento", classe: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300" },
  aguardando_peca: { rotulo: "aguardando peça", classe: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  aguardando_fornecedor: { rotulo: "aguardando fornecedor", classe: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  concluido: { rotulo: "concluído", classe: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300" },
  cancelado: { rotulo: "cancelado", classe: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" },
};

const dataBR = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR") : "–";

export default function MinhasSolicitacoes() {
  const [chamados, setChamados] = useState<Chamado[] | null>(null);
  const [meuId, setMeuId] = useState<string | null>(null);
  const [meuSetor, setMeuSetor] = useState<string>("");
  const [recorte, setRecorte] = useState<"minhas" | "setor">("minhas");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const supabase = criarClienteNavegador();
      const { data: sessao } = await supabase.auth.getUser();
      const id = sessao?.user?.id ?? null;
      if (!vivo) return;
      setMeuId(id);
      if (id) {
        const { data: perfil } = await supabase
          .from("perfis")
          .select("setor")
          .eq("id", id)
          .maybeSingle();
        if (vivo) setMeuSetor(((perfil as { setor?: string | null } | null)?.setor ?? "").trim());
      }

      const { data, error } = await supabase
        .from("manutencao_chamados")
        .select(
          "id, aberto_em, solicitante, solicitante_usuario, setor, local, descricao, urgencia, estado, servico_realizado, realizado_em, aguardando_o_que"
        )
        .order("aberto_em", { ascending: false, nullsFirst: false })
        .limit(300);
      if (!vivo) return;
      if (error) setErro(error.message);
      else setChamados((data ?? []) as Chamado[]);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const listadas = useMemo(() => {
    if (!chamados) return [];
    if (recorte === "minhas") {

      return chamados.filter((c) => c.solicitante_usuario === meuId);
    }
    return chamados;
  }, [chamados, recorte, meuId]);

  if (erro) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        Não consegui ler as solicitações: {erro}
      </p>
    );
  }
  if (chamados === null) {
    return <Carregando oQue="as suas solicitações" />;
  }

  const abertas = listadas.filter((c) => c.estado !== "concluido" && c.estado !== "cancelado");
  const fechadas = listadas.filter((c) => c.estado === "concluido" || c.estado === "cancelado");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setRecorte("minhas")}
          className={`rounded-md border px-3 py-1.5 text-sm transition ${
            recorte === "minhas"
              ? "border-teal-500 font-medium text-teal-700 dark:text-teal-400"
              : "border-slate-300 text-slate-500 dark:border-slate-700 dark:text-slate-400"
          }`}
        >
          Abertas por mim
        </button>
        <button
          type="button"
          onClick={() => setRecorte("setor")}
          className={`rounded-md border px-3 py-1.5 text-sm transition ${
            recorte === "setor"
              ? "border-teal-500 font-medium text-teal-700 dark:text-teal-400"
              : "border-slate-300 text-slate-500 dark:border-slate-700 dark:text-slate-400"
          }`}
        >
          Tudo que posso ver{meuSetor ? ` (meu setor: ${meuSetor})` : ""}
        </button>
        <span className="ml-auto text-xs text-slate-400">
          {abertas.length} em aberto · {fechadas.length} encerradas
        </span>
      </div>

      {recorte === "minhas" && !meuSetor && (
        <p className="text-xs text-slate-400">
          Chamados abertos ANTES do vínculo por usuário (ou sem login, pelo QR) aparecem no
          recorte do setor. Se o teu perfil ainda não tem setor, peça ao administrador para
          preencher na tela de Usuários.
        </p>
      )}

      {listadas.length === 0 && (
        <p className="py-8 text-center text-sm text-slate-400">
          Nenhuma solicitação neste recorte.
        </p>
      )}

      {[...abertas, ...fechadas].map((c) => {
        const e = ESTADO[c.estado] ?? { rotulo: c.estado, classe: "bg-slate-100 text-slate-600" };
        return (
          <div
            key={c.id}
            className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${e.classe}`}>
                {e.rotulo}
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {c.local || "(sem equipamento)"}
              </span>
              <span className="ml-auto text-xs text-slate-400">
                aberto em {dataBR(c.aberto_em)}
                {c.solicitante ? ` por ${c.solicitante}` : ""}
                {c.setor ? ` · ${c.setor}` : ""}
              </span>
            </div>
            {c.descricao && (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{c.descricao}</p>
            )}
            {(c.estado === "aguardando_peca" || c.estado === "aguardando_fornecedor") &&
              c.aguardando_o_que && (
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                  aguardando: {c.aguardando_o_que}
                </p>
              )}
            {c.estado === "concluido" && (
              <p className="mt-1 text-xs text-teal-700 dark:text-teal-400">
                concluído em {dataBR(c.realizado_em)}
                {c.servico_realizado ? `: ${c.servico_realizado}` : ""}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

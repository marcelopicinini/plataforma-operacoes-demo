"use client";

import { useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";
import { botaoMiudo, ThOrdenavel } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import { DIAS_DE_PEDIDO_PARADO, type EntregaRetirada } from "@/lib/pcp/entregasProximas";

export const MOTIVOS_DE_TIRAR = [
  { id: "nao_fechado", rotulo: "pedido não fechado", texto: "Pedido não fechado no ERP (pedir baixa ao comercial)" },
  { id: "nao_recebe", rotulo: "cliente não recebe mais", texto: "Cliente não vai mais receber" },
  { id: "atendido", rotulo: "já atendido", texto: "Já atendido de outra forma" },
  { id: "outro", rotulo: "outro", texto: "" },
] as const;

const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
const brDia = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

async function gravar(l: { chave: string; pedido: string; item: string; cliente: string; pendente: number }, motivo: string, nome: string | null): Promise<string | null> {
  const sb = criarClienteNavegador();
  const quem = (await sb.auth.getUser()).data.user?.id ?? null;
  const r = await sb
    .from("pcp_entrega_retirada")
    .upsert(
      { chave: l.chave, pedido: l.pedido, item: l.item, cliente: l.cliente, pendente: l.pendente, motivo, retirado_em: new Date().toISOString(), retirado_por: quem, retirado_por_nome: nome },
      { onConflict: "empresa_id,chave" }
    )
    .select("id");
  return conferirEscrita(r, "tirar o item da lista");
}

export function BotaoTirar({
  linha,
  nome,
  aoGravar,
}: {
  linha: { chave: string; pedido: string; item: string; cliente: string; pendente: number; diasDeAtraso: number };
  nome: string | null;
  aoGravar: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState<(typeof MOTIVOS_DE_TIRAR)[number]["id"]>("nao_fechado");
  const [outro, setOutro] = useState("");
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const texto = motivo === "outro" ? outro.trim() : (MOTIVOS_DE_TIRAR.find((x) => x.id === motivo)?.texto ?? "");

  if (!aberto) {
    return (
      <div className="space-y-0.5 text-right">
        {linha.diasDeAtraso >= DIAS_DE_PEDIDO_PARADO && (
          <p className="whitespace-nowrap text-[11px] text-amber-700 dark:text-amber-400" title="Muito tempo depois do faturamento esperado: costuma ser pedido que não foi fechado no ERP.">
            parado há {linha.diasDeAtraso} dias
          </p>
        )}
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600 transition hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          tirar
        </button>
      </div>
    );
  }
  return (
    <div className="w-60 space-y-1.5 text-left">
      <div className="flex flex-wrap gap-1">
        {MOTIVOS_DE_TIRAR.map((x) => (
          <button key={x.id} type="button" title={x.texto || "escrever o motivo"} onClick={() => setMotivo(x.id)} className={botaoMiudo(motivo === x.id)}>
            {x.rotulo}
          </button>
        ))}
      </div>
      {motivo === "outro" && (
        <input
          value={outro}
          onChange={(e) => setOutro(e.target.value)}
          placeholder="qual o motivo"
          className="w-full rounded border border-slate-300 px-1.5 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      )}
      <p className="text-[11px] text-slate-400">Não mexe no ERP. Volta para a lista sozinho se o pendente mudar lá.</p>
      {erro && <p className="text-[11px] text-red-600 dark:text-red-400">{erro}</p>}
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={gravando || !texto}
          onClick={async () => {
            setGravando(true);
            const e = await gravar(linha, texto, nome);
            setGravando(false);
            if (e) setErro(e);
            else {
              setAberto(false);
              aoGravar();
            }
          }}
          className="rounded bg-teal-600 px-2 py-0.5 text-[11px] font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
        >
          {gravando ? "tirando…" : "tirar da lista"}
        </button>
        <button type="button" onClick={() => setAberto(false)} className="rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300">
          cancelar
        </button>
      </div>
    </div>
  );
}

export function ListaDosTirados({ retiradas, podeEditar, aoMudar }: { retiradas: readonly EntregaRetirada[]; podeEditar: boolean; aoMudar: () => void }) {
  const [aberta, setAberta] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  if (!retiradas.length) return null;
  const pecas = retiradas.reduce((s, r) => s + r.pendente, 0);
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800">
      <button
        type="button"
        onClick={() => setAberta((v) => !v)}
        aria-expanded={aberta}
        className="flex w-full items-center justify-between px-4 py-2 text-left text-xs text-slate-600 transition hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-900/40"
      >
        <span>
          <strong>Tirados da lista</strong> pelo PCP: {retiradas.length} {retiradas.length === 1 ? "item" : "itens"}, {fmt(pecas)} pç. Seguem abertos no ERP.
        </span>
        <span className="text-teal-700 dark:text-teal-400">{aberta ? "esconder" : "ver"}</span>
      </button>
      {aberta && (
        <div className="overflow-x-auto border-t border-slate-200 px-4 pb-3 dark:border-slate-800">
          {erro && <p className="pt-2 text-xs text-red-600 dark:text-red-400">{erro}</p>}
          <Ordenavel linhas={retiradas} ordemNatural="do tirado mais recente">
            {(o) => (
          <table className="mt-2 w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400">
                <ThOrdenavel {...o.cabecalho("cliente", true)} maiusculas={false} className="py-1 pr-3 font-medium">Cliente</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("pedido", true)} maiusculas={false} className="py-1 pr-3 font-medium">Pedido</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("descricao", true)} maiusculas={false} className="py-1 pr-3 font-medium">Item</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("pendente")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Pendente</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("faturamento", true)} maiusculas={false} className="py-1 pr-3 font-medium">Faturamento</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("motivo", true)} maiusculas={false} className="py-1 pr-3 font-medium">Motivo</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("em", true)} maiusculas={false} className="py-1 pr-3 font-medium">Quem e quando</ThOrdenavel>
                <th className="py-1" />
              </tr>
            </thead>
            <tbody>
              {o.linhas.map((r) => (
                <tr key={r.chave} className="border-t border-slate-100 align-top dark:border-slate-800/60">
                  <td className="py-1 pr-3 text-slate-700 dark:text-slate-200">{r.cliente}</td>
                  <td className="py-1 pr-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {r.pedido}/{r.sequencia}
                  </td>
                  <td className="py-1 pr-3 text-slate-600 dark:text-slate-300">
                    {r.descricao} <span className="font-mono text-[11px] text-slate-400">{r.item}</span>
                  </td>
                  <td className="py-1 pr-3 text-right tabular-nums text-slate-700 dark:text-slate-200">{fmt(r.pendente)}</td>
                  <td className="py-1 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{brDia(r.faturamento)}</td>
                  <td className="py-1 pr-3 text-slate-600 dark:text-slate-300">{r.motivo}</td>
                  <td className="py-1 pr-3 text-slate-400">
                    {r.por ?? ""} {brDia(r.em)}
                  </td>
                  <td className="py-1 text-right">
                    {podeEditar && (
                      <button
                        type="button"
                        onClick={async () => {
                          const x = await criarClienteNavegador().from("pcp_entrega_retirada").delete().eq("chave", r.chave).select("id");
                          const e = conferirEscrita(x, "devolver o item à lista");
                          if (e) setErro(e);
                          else aoMudar();
                        }}
                        className="text-teal-700 hover:underline dark:text-teal-400"
                      >
                        devolver à lista
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
            )}
          </Ordenavel>
        </div>
      )}
    </div>
  );
}

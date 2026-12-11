"use client";

import { useState } from "react";
import { dataBr } from "@/lib/formato";
import { sugerirPecas, type Vinculo } from "@/lib/comercial/vinculos";
import type { CandidatoDeVinculo, VinculoAutomatico } from "@/lib/comercial/useVinculos";
import { BOTAO, BOTAO_SECUNDARIO, INPUT, botaoMiudo } from "@/components/ui/base";

const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
const chave = (c: Pick<CandidatoDeVinculo, "pedido" | "sequencia">) => `${c.pedido}|${c.sequencia}`;

type Escolhido = { c: CandidatoDeVinculo; pecas: string };

export default function VinculoDaOp({
  op,
  saldoDaOp,
  vinculos,
  automaticos = [],
  candidatos,
  podeEditar,
  gravando,
  vincular,
  desfazer,
}: {

  op: string;

  saldoDaOp: number | null;
  vinculos: Vinculo[];

  automaticos?: VinculoAutomatico[];
  candidatos: CandidatoDeVinculo[];
  podeEditar: boolean;
  gravando: boolean;
  vincular: (c: CandidatoDeVinculo, op: string, pecas: number) => Promise<string | null>;
  desfazer: (v: Vinculo) => Promise<string | null>;
}) {
  const [aberto, setAberto] = useState(false);
  const [escolhidos, setEscolhidos] = useState<Escolhido[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);

  const jaVinculado = vinculos.reduce((s, v) => s + v.pecas, 0);
  const sobraDaOp = saldoDaOp === null ? null : Math.max(0, saldoDaOp - jaVinculado);

  function comSugestao(lista: CandidatoDeVinculo[]): Escolhido[] {
    const sugestoes = sugerirPecas(lista.map((c) => c.falta), sobraDaOp);
    return lista.map((c, i) => ({ c, pecas: sugestoes[i] > 0 ? String(sugestoes[i]) : "" }));
  }

  function escolher(c: CandidatoDeVinculo, somar: boolean) {
    setAviso(null);
    if (!somar) return setEscolhidos(comSugestao([c]));
    const ja = escolhidos.some((e) => chave(e.c) === chave(c));
    setEscolhidos(comSugestao(ja ? escolhidos.filter((e) => chave(e.c) !== chave(c)).map((e) => e.c) : [...escolhidos.map((e) => e.c), c]));
  }

  function mudarPecas(k: string, valor: string) {
    setEscolhidos((lista) => lista.map((e) => (chave(e.c) === k ? { ...e, pecas: valor } : e)));
  }

  function fechar() {
    setAberto(false);
    setEscolhidos([]);
    setAviso(null);
  }

  async function confirmar() {
    if (!escolhidos.length) return;
    const lidos = escolhidos.map((e) => ({ c: e.c, m: Number(String(e.pecas).replace(",", ".")) }));
    const semPecas = lidos.find((x) => !Number.isFinite(x.m) || x.m <= 0);
    if (semPecas) return setAviso(`Informe as peças desta OP que vão para o pedido ${semPecas.c.pedido}/${semPecas.c.sequencia}.`);

    for (let i = 0; i < lidos.length; i++) {
      const problema = await vincular(lidos[i].c, op, lidos[i].m);
      if (problema) {
        setEscolhidos(escolhidos.slice(i));
        return setAviso(i > 0 ? `${i} vinculado(s); o pedido ${lidos[i].c.pedido}/${lidos[i].c.sequencia} falhou: ${problema}` : problema);
      }
    }
    fechar();
  }

  return (
    <div className="space-y-1 text-xs">
      {vinculos.map((v) => (
        <div key={v.id} className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="font-mono text-slate-700 dark:text-slate-200">{v.pedido}/{v.sequencia}</span>
          <span className="text-slate-500 dark:text-slate-400">{fmt(v.pecas)} pç</span>
          {podeEditar && (
            <button
              type="button"
              disabled={gravando}
              onClick={async () => setAviso(await desfazer(v))}
              title="Desfazer este vínculo"
              className="text-slate-400 hover:text-rose-600 disabled:opacity-50"
            >
              ×
            </button>
          )}
        </div>
      ))}
      {vinculos.length === 0 && !aberto && automaticos.length > 0 &&
        automaticos.map((a) => (
          <div
            key={`${a.pedido}|${a.sequencia}`}
            className="flex items-center gap-1.5 whitespace-nowrap"
            title={`Vínculo automático: o pedido que entrou primeiro fica com a OP que termina primeiro, no mesmo item (a conta das Entregas pendentes). ${a.cliente}${a.entrega ? `, entrega ${dataBr(a.entrega)}` : ""}. Vincular à mão substitui.`}
          >
            <span className="font-mono text-slate-500 dark:text-slate-400">{a.pedido}/{a.sequencia}</span>
            <span className="text-slate-400">{fmt(a.pecas)} pç</span>
            <span className="rounded bg-slate-100 px-1 text-[10px] uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">auto</span>
          </div>
        ))}
      {vinculos.length === 0 && !aberto && automaticos.length === 0 && (
        <span className="text-slate-400" title="Nenhum pedido aberto do mesmo item para esta OP atender, nem vínculo gravado.">sem pedido</span>
      )}
      {podeEditar && !aberto && (sobraDaOp === null || sobraDaOp > 0 || vinculos.length === 0) && (
        <button type="button" onClick={() => setAberto(true)} className={botaoMiudo(false)} title="Escolher o pedido que esta OP atende">
          vincular
        </button>
      )}
      {aberto && (
        <div className="w-72 max-w-full space-y-2 rounded-md border border-slate-300 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-slate-950">
          <div className="text-slate-500 dark:text-slate-400">
            Pedidos abertos do mesmo item{sobraDaOp !== null ? ` · ${fmt(sobraDaOp)} pç livres na OP` : ""}
            {candidatos.length > 1 && <span className="block text-[11px] text-slate-400">Ctrl+clique para escolher mais de um</span>}
          </div>
          {candidatos.length === 0 ? (
            <p className="text-slate-500">Nenhum pedido aberto deste item na carteira (ou o ERP ainda não respondeu).</p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {candidatos.map((c) => {
                const ativo = escolhidos.some((e) => chave(e.c) === chave(c));
                return (
                  <li key={chave(c)}>
                    <button
                      type="button"
                      aria-pressed={ativo}
                      onClick={(e) => escolher(c, e.ctrlKey || e.metaKey)}
                      className={`w-full rounded border px-2 py-1 text-left transition ${
                        ativo ? "border-teal-500 bg-teal-50 dark:bg-teal-500/10" : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
                      } ${c.falta === 0 ? "opacity-60" : ""}`}
                      title={c.falta === 0 ? "Este pedido já está inteiro vinculado a OPs." : undefined}
                    >
                      <div className="flex justify-between gap-2">
                        <span className="truncate font-medium text-slate-800 dark:text-slate-100">{c.cliente}</span>
                        <span className="whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">falta {fmt(c.falta)} pç</span>
                      </div>
                      <div className="flex justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{c.pedido}/{c.sequencia}</span>
                        <span>entrega {dataBr(c.entrega)}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {escolhidos.map((e) => (
            <div key={chave(e.c)} className="flex items-center gap-2">
              <input
                value={e.pecas}
                onChange={(ev) => mudarPecas(chave(e.c), ev.target.value)}
                inputMode="decimal"
                className={`${INPUT} w-24`}
                placeholder="peças"
                aria-label={`Peças desta OP para o pedido ${e.c.pedido}/${e.c.sequencia}`}
              />
              <span className="text-slate-500">
                pç desta OP{escolhidos.length > 1 && <span className="font-mono"> · {e.c.pedido}/{e.c.sequencia}</span>}
              </span>
            </div>
          ))}
          {aviso && <p className="text-rose-600 dark:text-rose-400">{aviso}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={confirmar} disabled={!escolhidos.length || gravando} className={BOTAO}>
              {gravando ? "gravando…" : escolhidos.length > 1 ? `Vincular ${escolhidos.length}` : "Vincular"}
            </button>
            <button type="button" onClick={fechar} className={BOTAO_SECUNDARIO}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {aviso && !aberto && <p className="text-rose-600 dark:text-rose-400">{aviso}</p>}
    </div>
  );
}

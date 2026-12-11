"use client";

import { useState } from "react";
import Janela from "@/components/ui/Janela";
import { Aviso, BOTAO, BOTAO_SECUNDARIO, Chip, INPUT, botaoMiudo } from "@/components/ui/base";
import { criarClienteNavegador } from "@/lib/supabase/client";
import {
  ETIQUETAS,
  ROTULO_DA_ETIQUETA,
  desfazerImpressao,
  marcarImpressos,
  salvarAnotacao,
  situacaoDoComercial,
  type DoComercial,
  type Etiqueta,
  type ItemParaImprimir,
} from "@/lib/comercial/anotacoes";

const brDia = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
const brQuando = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export interface ItemDoComercial extends ItemParaImprimir {
  chave: string;

  entrega: string | null;
}

export function ChipsDoComercial({ chave, entrega, dc, compacto = false }: { chave: string; entrega: string | null; dc: DoComercial | null; compacto?: boolean }) {
  if (!dc || dc.semTabela) return null;
  const s = situacaoDoComercial(chave, entrega, dc);
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {s.impresso ? (
        <Chip
          tom="bom"
          rotulo={`impresso ${brQuando(s.impresso.impressoEm)}`}
          title={`Folha impressa${s.impresso.impressoPorNome ? ` por ${s.impresso.impressoPorNome}` : ""}${s.impresso.origem === "planilha" ? " (veio da planilha do comercial)" : ""}: a expedição pode separar.`}
        />
      ) : (
        !compacto && <span className="text-[11px] text-slate-400">não impresso</span>
      )}
      {s.aguardaPagamento && <Chip tom="ruim" rotulo="aguarda pagamento" title="À vista: não faturar antes de o pagamento entrar." />}
      {s.etiquetas
        .filter((e) => !(e === "a_vista" && s.aguardaPagamento))
        .map((e) => (
          <Chip key={e} tom={ROTULO_DA_ETIQUETA[e].tom} rotulo={e === "a_vista" ? "à vista · pago" : ROTULO_DA_ETIQUETA[e].rotulo} title={ROTULO_DA_ETIQUETA[e].explica} />
        ))}
      {s.clienteQuerOutraData && <Chip tom="cliente" rotulo={`cliente quer ${brDia(s.clienteQuerOutraData)}`} title="A data que o cliente quer, anotada pelo comercial; a entrega do ERP é outra." />}
      {s.dataFaturar && <Chip tom="espera" rotulo={`faturar ${brDia(s.dataFaturar)}`} title="Data combinada para faturar." />}
      {s.texto && !compacto && (
        <span className="max-w-[16rem] truncate text-[11px] text-slate-500" title={s.texto}>
          {s.texto}
        </span>
      )}
    </span>
  );
}

export default function ComercialDoItem({
  item,
  doMesmoPedido,
  dc,
  podeEditar,
  aoMudar,
  compacto = false,
}: {
  item: ItemDoComercial;

  doMesmoPedido?: ItemDoComercial[];
  dc: DoComercial | null;
  podeEditar: boolean;
  aoMudar: () => void;
  compacto?: boolean;
}) {
  const [aberta, setAberta] = useState(false);
  if (!dc) return null;
  if (dc.semTabela) return compacto ? null : <span className="text-[11px] text-slate-400">falta a migração 256</span>;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <ChipsDoComercial chave={item.chave} entrega={item.entrega} dc={dc} compacto={compacto} />
      {podeEditar && (
        <button type="button" onClick={(e) => { e.stopPropagation(); setAberta(true); }} className="text-[11px] font-medium text-teal-700 hover:underline dark:text-teal-400">
          {dc.impressoes.has(item.chave) || dc.anotacoes.has(item.chave) ? "editar" : "imprimir · anotar"}
        </button>
      )}
      {aberta && <JanelaDoComercial item={item} doMesmoPedido={doMesmoPedido ?? [item]} dc={dc} aoFechar={() => setAberta(false)} aoMudar={aoMudar} />}
    </div>
  );
}

function JanelaDoComercial({ item, doMesmoPedido, dc, aoFechar, aoMudar }: { item: ItemDoComercial; doMesmoPedido: ItemDoComercial[]; dc: DoComercial; aoFechar: () => void; aoMudar: () => void }) {
  const a = dc.anotacoes.get(item.chave) ?? null;
  const imp = dc.impressoes.get(item.chave) ?? null;
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>(a?.etiquetas ?? []);
  const [dataCliente, setDataCliente] = useState(a?.dataCliente ?? "");
  const [dataFaturar, setDataFaturar] = useState(a?.dataFaturar ?? "");
  const [texto, setTexto] = useState(a?.texto ?? "");
  const [pago, setPago] = useState(!!a?.pagamentoOkEm);
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const naoImpressos = doMesmoPedido.filter((i) => !dc.impressoes.has(i.chave));

  async function rodar(f: () => Promise<string | null>) {
    setGravando(true);
    setErro(null);
    const e = await f();
    setGravando(false);
    if (e) return setErro(e);
    aoMudar();
    aoFechar();
  }

  const sb = criarClienteNavegador();
  const alternar = (e: Etiqueta) => setEtiquetas((l) => (l.includes(e) ? l.filter((x) => x !== e) : [...l, e]));

  return (
    <Janela titulo={`${item.cliente} · pedido ${item.pedido}/${item.sequencia} · item ${item.item}`} aoFechar={aoFechar} largura="max-w-2xl">
      <div className="space-y-5 text-sm">
        <Aviso tom="ruim" texto={erro} />
        <section className="space-y-2">
          <h3 className="font-semibold text-slate-800 dark:text-slate-100">Impressão da folha do pedido</h3>
          <p className="text-xs text-slate-500">
            Imprimir é o aviso para a expedição separar e faturar: a Separação e o Para faturar mostram quem foi impresso, quando e por quem.
          </p>
          {imp ? (
            <div className="flex flex-wrap items-center gap-2">
              <Chip tom="bom" rotulo={`impresso ${brQuando(imp.impressoEm)}`} />
              <span className="text-xs text-slate-500">
                {imp.impressoPorNome ? `por ${imp.impressoPorNome}` : ""}
                {imp.origem === "planilha" ? " · veio da planilha do comercial" : ""}
              </span>
              <button type="button" disabled={gravando} onClick={() => void rodar(() => desfazerImpressao(sb, imp.id))} className={botaoMiudo(false)}>
                desfazer (marquei errado)
              </button>
              <button type="button" disabled={gravando} onClick={() => void rodar(() => marcarImpressos(sb, [item]))} className={botaoMiudo(false)}>
                imprimi de novo agora
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={gravando} onClick={() => void rodar(() => marcarImpressos(sb, [item]))} className={BOTAO}>
                Marcar este item como impresso agora
              </button>
              {naoImpressos.length > 1 && (
                <button type="button" disabled={gravando} onClick={() => void rodar(() => marcarImpressos(sb, naoImpressos))} className={BOTAO_SECUNDARIO}>
                  Marcar o pedido inteiro ({naoImpressos.length} itens abertos)
                </button>
              )}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold text-slate-800 dark:text-slate-100">Anotações</h3>
          <div className="flex flex-wrap gap-1.5">
            {ETIQUETAS.map((e) => (
              <button key={e.id} type="button" title={e.explica} onClick={() => alternar(e.id)} className={botaoMiudo(etiquetas.includes(e.id))}>
                {e.rotulo}
              </button>
            ))}
          </div>
          {etiquetas.includes("a_vista") && (
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={pago} onChange={(e) => setPago(e.target.checked)} />
              Pagamento confirmado: a expedição pode faturar
              {a?.pagamentoOkEm && <span className="text-slate-400">(confirmado em {brQuando(a.pagamentoOkEm)})</span>}
            </label>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-slate-600 dark:text-slate-300">
              Data que o cliente quer
              <input type="date" value={dataCliente} onChange={(e) => setDataCliente(e.target.value)} className={`${INPUT} mt-1`} />
              <span className="mt-0.5 block text-[11px] text-slate-400">entrega no ERP: {brDia(item.entrega) || "sem data"}</span>
            </label>
            <label className="text-xs text-slate-600 dark:text-slate-300">
              Data combinada para faturar
              <input type="date" value={dataFaturar} onChange={(e) => setDataFaturar(e.target.value)} className={`${INPUT} mt-1`} />
            </label>
          </div>
          <label className="block text-xs text-slate-600 dark:text-slate-300">
            Anotação livre
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} placeholder="ex.: OC 03/11, cliente pediu para segurar" className={`${INPUT} mt-1`} />
          </label>
          <button
            type="button"
            disabled={gravando}
            onClick={() =>
              void rodar(() =>
                salvarAnotacao(
                  sb,
                  { pedido: item.pedido, sequencia: item.sequencia, item: item.item },
                  {
                    etiquetas,
                    dataCliente: dataCliente || null,
                    dataFaturar: dataFaturar || null,
                    texto,
                    pagamentoOk: etiquetas.includes("a_vista") ? (pago !== !!a?.pagamentoOkEm ? pago : undefined) : a?.pagamentoOkEm ? false : undefined,
                  }
                )
              )
            }
            className={BOTAO}
          >
            {gravando ? "Gravando…" : "Gravar anotações"}
          </button>
        </section>
      </div>
    </Janela>
  );
}

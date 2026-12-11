"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { buscarJson } from "@/lib/buscar";
import { baixarPlanilha } from "@/lib/pcp/exportarPlanilha";
import { dataBr } from "@/lib/formato";
import { Aviso, Cartao, Carregando, Chip, INPUT, Secao, botao, botaoMiudo, ThOrdenavel } from "@/components/ui/base";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useMeuNome } from "@/lib/perfil/useMeuNome";
import { JANELAS, JANELA_PADRAO } from "@/lib/dw/leadTime";
import type { LinhaAtendimento, LinhaPanorama, PromessaVista } from "@/lib/dw/atendimento";
import {
  filtrar, linhaDaPlanilha, panoramaPorCliente, resumir,
  COLUNAS_DA_PLANILHA, DIAS_PRONTO_ANTES, FILTRO_PADRAO, NOME_DO_NA_DATA, REGRA_DO_NA_DATA, TOLERANCIA_QUANTIDADE,
  type FiltroDeEstado, type FiltroDoAtendimento, type Veredito,
} from "@/lib/pcp/atendimento";
import Ordenavel from "@/components/ui/Ordenavel";
import ComboBox from "@/components/ui/ComboBox";
import { UTEIS_NA_PROXIMA_LEITURA } from "@/lib/datas/diasUteis";

type RespostaPanorama = {
  ok: boolean; mensagem?: string; oQueFazer?: string; lidoEm?: string; daTabela?: boolean; ms?: number;
  dias?: number; linhas?: LinhaPanorama[]; acompanhados?: string[]; faltaMigracao?: boolean;
};
type RespostaCliente = {
  ok: boolean; mensagem?: string; oQueFazer?: string; lidoEm?: string; daTabela?: boolean; ms?: number;
  cliente?: string; dias?: number; linhas?: LinhaAtendimento[]; promessas?: Record<string, PromessaVista>; promessasErro?: string | null;
};

const inteiro = (n: number) => Math.round(n).toLocaleString("pt-BR");
const pecas = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} pç`);
const pct = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`);
const emDias = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Number.isInteger(n) ? n : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${Math.abs(n) === 1 ? "dia" : "dias"}`);

const emCorridos = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Number.isInteger(n) ? n : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${Math.abs(n) === 1 ? "dia corrido" : "dias corridos"}`);
const emUteis = (n: number | null | undefined) => (n === null || n === undefined ? "sem dado" : `${Number.isInteger(n) ? n : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${Math.abs(n) === 1 ? "dia útil" : "dias úteis"}`);

const mediaUteis = (corridos: number | null, uteis: number | null) =>
  corridos === null ? "—" : uteis === null ? "sem dado" : uteis.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const relogio = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
const hojeLocalISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const chave = (l: LinhaAtendimento) => `${l.pedido}|${l.sequencia}|${l.item}`;

const ESTADOS: { id: FiltroDeEstado; rotulo: string }[] = [
  { id: "todos", rotulo: "todos" },
  { id: "faturados", rotulo: "faturados" },
  { id: "abertos", rotulo: "em aberto" },
  { id: "atrasados", rotulo: "atrasados (ou vencidos)" },
  { id: "pronto_antes", rotulo: "prontos antes de faturar" },
  { id: "fora_da_quantidade", rotulo: "fora da quantidade" },
];

export default function AtendimentoDoCliente() {
  const acesso = useAcessoDaTela("pcp.leadTime", ["admin", "gestor", "pcp"]);
  const { nome: meuNome } = useMeuNome();
  const hoje = useMemo(() => hojeLocalISO(), []);
  const [dias, setDias] = useState<number>(JANELA_PADRAO);
  const [panorama, setPanorama] = useState<RespostaPanorama | null>(null);
  const [carregandoPanorama, setCarregandoPanorama] = useState(false);
  const [cliente, setCliente] = useState("");
  const [retrato, setRetrato] = useState<RespostaCliente | null>(null);
  const [carregandoCliente, setCarregandoCliente] = useState(false);
  const [filtro, setFiltro] = useState<FiltroDoAtendimento>(FILTRO_PADRAO);
  const [aberta, setAberta] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const carregarPanorama = useCallback(async (recarregar = false) => {
    setCarregandoPanorama(true);
    const r = await buscarJson<RespostaPanorama>(`/api/pcp/atendimento?dias=${dias}${recarregar ? "&recarregar=1" : ""}`);
    setCarregandoPanorama(false);
    setPanorama(r.ok ? r.dados : { ok: false, mensagem: r.mensagem });
  }, [dias]);

  const abrirCliente = useCallback(async (c: string, recarregar = false) => {
    const nome = c.trim();
    if (!nome) return;
    setCarregandoCliente(true);
    setAberta(null);
    setFiltro(FILTRO_PADRAO);
    const r = await buscarJson<RespostaCliente>(`/api/pcp/atendimento?cliente=${encodeURIComponent(nome)}&dias=${dias}${recarregar ? "&recarregar=1" : ""}`);
    setCarregandoCliente(false);
    setRetrato(r.ok ? { ...r.dados, cliente: r.dados.cliente ?? nome } : { ok: false, mensagem: r.mensagem, cliente: nome });
  }, [dias]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void carregarPanorama();
  }, [carregarPanorama]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const clientes = useMemo(() => (panorama?.ok && panorama.linhas ? panoramaPorCliente(panorama.linhas) : []), [panorama]);
  const acompanhados = useMemo(() => new Set((panorama?.acompanhados ?? []).map((c) => c.toUpperCase())), [panorama]);
  const linhas = useMemo(() => (retrato?.ok ? retrato.linhas ?? [] : []), [retrato]);
  const resumo = useMemo(() => resumir(linhas, hoje), [linhas, hoje]);
  const visiveis = useMemo(() => filtrar(linhas, hoje, filtro), [linhas, hoje, filtro]);

  async function acompanhar(c: string) {
    const sb = criarClienteNavegador();
    const r = await sb.from("pcp_cliente_acompanhado").insert({ cliente: c, criado_por: meuNome ?? null, nota: "acompanhado pela tela" });
    if (r.error) {
      setMsg(r.error.code === "42501" ? "Sem permissão para acompanhar clientes: a matriz de acesso precisa liberar EDITAR em Lead time (PCP)." : /42P01|PGRST205/.test(r.error.code ?? "") ? "Falta rodar a migração supabase/161-atendimento-ao-cliente.sql." : r.error.message);
      return;
    }
    setMsg(`${c} passa a ser acompanhado: o coletor traz o detalhe na próxima passada (de hora em hora, do PC da empresa).`);
    void carregarPanorama();
  }

  async function exportar() {
    const nome = `Atendimento ${retrato?.cliente ?? "cliente"} ${hoje}`;
    await baixarPlanilha(nome, [...COLUNAS_DA_PLANILHA], visiveis.map(({ linha, veredito }) => linhaDaPlanilha(linha, veredito)));
  }

  if (!acesso.carregado) return <Carregando oQue="o atendimento" />;

  return (
    <div className="space-y-5">

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <span className="block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Janela (pela entrada do pedido)</span>
          <div className="mt-1 flex gap-1">
            {JANELAS.map((j) => (
              <button key={j} type="button" onClick={() => setDias(j)} className={botaoMiudo(dias === j)}>{j} dias</button>
            ))}
          </div>
        </div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void abrirCliente(cliente); }}>
          <label className="text-xs text-slate-600 dark:text-slate-300">
            Cliente (como o ERP grafa)
            <input list="atendimento-clientes" value={cliente} onChange={(e) => setCliente(e.target.value)} className={`${INPUT} mt-1 block w-64`} placeholder="ex.: IMPLEMENTOS VALE VERDE" />
          </label>
          <datalist id="atendimento-clientes">{clientes.map((c) => <option key={c.cliente} value={c.cliente} />)}</datalist>
          <button type="submit" className={botao("firme", "normal")} disabled={!cliente.trim()}>ver o cliente</button>
        </form>
        <button type="button" onClick={() => void carregarPanorama(true)} className={`ml-auto ${botao("calmo", "medio")}`} disabled={carregandoPanorama} title="Pede a leitura de verdade ao ERP. Só funciona de dentro da rede da empresa (a plataforma publicada não alcança o ERP); de fora, serve o último retrato.">
          {carregandoPanorama ? "lendo…" : "reler o panorama"}
        </button>
      </div>

      {msg && <Aviso tom={/permiss|Falta|erro/i.test(msg) ? "ruim" : "ok"} texto={msg} />}
      {panorama?.faltaMigracao && <Aviso tom="atencao" texto="Falta rodar supabase/161-atendimento-ao-cliente.sql: sem ela não há lista de clientes acompanhados nem memória da data solicitada. O panorama funciona mesmo assim." />}

      <Secao
        titulo="Panorama por cliente"
        explica={
          <>
            Um resumo por cliente da janela escolhida: quantos itens de pedido entraram, quantos saíram na nota, quantos na data solicitada e na
            quantidade, e as <strong>médias</strong> de dias (a mediana e as faixas estão no detalhe do cliente). Clique no cliente para abrir o
            detalhe; só os <strong>acompanhados</strong> têm detalhe fora da rede da empresa, porque é o coletor que o traz.
          </>
        }
      >
        {carregandoPanorama && !panorama ? (
          <p className="mt-3 text-sm text-slate-500">Lendo…</p>
        ) : !panorama?.ok ? (
          <div className="mt-3"><Aviso tom="atencao" texto={[panorama?.mensagem ?? "O panorama ainda não foi lido do ERP.", panorama?.oQueFazer, "De fora da rede, o retrato chega pelo coletor (npx tsx scripts/erp-coletar.ts no PC da empresa)."].filter(Boolean).join(" ")} /></div>
        ) : (
          <>
            <p className="mt-2 text-xs text-slate-400">
              Dado lido em {relogio(panorama.lidoEm)} · {clientes.length} clientes com pedido na janela. Médias em dias corridos e em dias
              úteis (segunda a sexta, sem feriados).
              {clientes.some((c) => c.mediaDiasNf !== null && c.mediaUteisNf === null) && (
                <span className="block text-amber-700 dark:text-amber-400">Onde aparece “sem dado”: {UTEIS_NA_PROXIMA_LEITURA}.</span>
              )}
            </p>
            <div className="mt-2 max-h-[28rem] overflow-auto rounded-md border border-slate-200 dark:border-slate-800">
              <Ordenavel linhas={clientes} ordemNatural="do panorama">
                {(o) => (
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-left uppercase tracking-wide text-slate-500 dark:bg-slate-900/80">
                      <tr>
                        <ThOrdenavel {...o.cabecalho("cliente", true)} className="px-2 py-1.5">Cliente</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("itens")} alinhamento="direita" className="px-2 py-1.5">Itens</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("faturados")} alinhamento="direita" className="px-2 py-1.5">Faturados</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("pctNaData")} alinhamento="direita" className="px-2 py-1.5" title="Na data solicitada (primeira nota), só pela data do ERP: a primeira nota até a data de entrega do ERP, que é a renegociada. Este panorama é da empresa inteira e não passa pela planilha do comercial: a data que o CLIENTE pediu só entra ao abrir o cliente. Só contam os faturados que têm data.">Na data (ERP)</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("pctNaQtd")} alinhamento="direita" className="px-2 py-1.5" title={`Atendida ≥ pedida, com ${TOLERANCIA_QUANTIDADE * 100}% de folga.`}>Na qtd</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("mediaDiasNf")} alinhamento="direita" className="px-2 py-1.5" title="Média de dias corridos da entrada do pedido à primeira nota.">Entrada→nota corridos</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("mediaUteisNf")} alinhamento="direita" className="px-2 py-1.5" title="A mesma média em dias úteis: segunda a sexta, sem feriados.">Entrada→nota úteis</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("mediaDiasPronto")} alinhamento="direita" className="px-2 py-1.5" title="Média de dias corridos da entrada ao primeiro lote no estoque: o lead time da indústria.">Indústria corridos</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("mediaUteisPronto")} alinhamento="direita" className="px-2 py-1.5 max-sm:hidden" title="A mesma média em dias úteis: segunda a sexta, sem feriados.">Indústria úteis</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("mediaDiasEspera")} alinhamento="direita" className="px-2 py-1.5 max-sm:hidden" title="Média de dias corridos do lote no estoque à nota: a espera para faturar.">Espera corridos</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("mediaUteisEspera")} alinhamento="direita" className="px-2 py-1.5 max-sm:hidden" title="A mesma média em dias úteis: segunda a sexta, sem feriados.">Espera úteis</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("abertos")} alinhamento="direita" className="px-2 py-1.5">Abertos</ThOrdenavel>
                        <th className="px-2 py-1.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((c) => {
                        const acompanhado = acompanhados.has(c.cliente.toUpperCase());
                        return (
                          <tr key={c.cliente} className={`border-t border-slate-100 dark:border-slate-900 ${retrato?.cliente === c.cliente ? "bg-teal-50/50 dark:bg-teal-500/5" : ""}`}>
                            <td className="px-2 py-1.5">
                              <button type="button" onClick={() => { setCliente(c.cliente); void abrirCliente(c.cliente); }} className="font-medium text-teal-700 hover:underline dark:text-teal-400">{c.cliente}</button>
                              {acompanhado && <Chip rotulo="acompanhado" tom="bom" />}
                            </td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{inteiro(c.itens)}<span className="block text-[10px] text-slate-400">{pecas(c.pecasPedidos)}</span></td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{inteiro(c.faturados)}</td>
                            <td className={`px-2 py-1.5 text-right tabular-nums ${c.pctNaData !== null && c.pctNaData < 80 ? "text-rose-700 dark:text-rose-400" : ""}`}>{pct(c.pctNaData)}<span className="block text-[10px] text-slate-400">de {inteiro(c.comData)}</span></td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{pct(c.pctNaQtd)}<span className="block text-[10px] text-slate-400">de {inteiro(c.comQtd)}</span></td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{c.mediaDiasNf === null ? "—" : c.mediaDiasNf.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{mediaUteis(c.mediaDiasNf, c.mediaUteisNf)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{c.mediaDiasPronto === null ? "—" : c.mediaDiasPronto.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums max-sm:hidden">{mediaUteis(c.mediaDiasPronto, c.mediaUteisPronto)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums max-sm:hidden">{c.mediaDiasEspera === null ? "—" : c.mediaDiasEspera.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums max-sm:hidden">{mediaUteis(c.mediaDiasEspera, c.mediaUteisEspera)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{inteiro(c.abertos)}{c.abertosVencidos > 0 && <span className="block text-[10px] text-rose-600 dark:text-rose-400">{c.abertosVencidos} vencidos</span>}</td>
                            <td className="px-2 py-1.5 text-right">
                              {!acompanhado && acesso.podeEditar && !panorama.faltaMigracao && (
                                <button type="button" onClick={() => void acompanhar(c.cliente)} className={botaoMiudo(false)} title="O coletor passa a trazer o detalhe deste cliente a cada passada.">acompanhar</button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
            </div>
          </>
        )}
      </Secao>

      {carregandoCliente && <Carregando oQue={`o atendimento de ${cliente}`} />}
      {!carregandoCliente && retrato && !retrato.ok && (
        <Aviso tom="atencao" texto={[`${retrato.cliente}: ${retrato.mensagem ?? "sem retrato"}.`, retrato.oQueFazer, acompanhados.has((retrato.cliente ?? "").toUpperCase()) ? "O cliente é acompanhado: o coletor traz o retrato na próxima passada." : "Fora da rede da empresa só há detalhe para clientes acompanhados. Acompanhe-o no panorama e o coletor traz na próxima passada."].filter(Boolean).join(" ")} />
      )}
      {!carregandoCliente && retrato?.ok && <DetalheDoCliente retrato={retrato} resumo={resumo} visiveis={visiveis} filtro={filtro} onFiltro={setFiltro} aberta={aberta} onAbrir={setAberta} onExportar={() => void exportar()} onReler={() => void abrirCliente(retrato.cliente ?? "", true)} hoje={hoje} />}
    </div>
  );
}

function DetalheDoCliente({ retrato, resumo, visiveis, filtro, onFiltro, aberta, onAbrir, onExportar, onReler, hoje }: {
  retrato: RespostaCliente;
  resumo: ReturnType<typeof resumir>;
  visiveis: { linha: LinhaAtendimento; veredito: Veredito }[];
  filtro: FiltroDoAtendimento;
  onFiltro: (f: FiltroDoAtendimento) => void;
  aberta: string | null;
  onAbrir: (k: string | null) => void;
  onExportar: () => void;
  onReler: () => void;
  hoje: string;
}) {
  const r = resumo;
  const promessas = retrato.promessas ?? {};
  const mudaram = Object.values(promessas).filter((p) => p.mudancas > 0).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{retrato.cliente}</h2>
        <span className="text-xs text-slate-400">{r.itens} itens de pedido em {retrato.dias} dias · lido em {relogio(retrato.lidoEm)}</span>
        <button type="button" onClick={onReler} className={`ml-auto ${botao("calmo", "medio")}`} title="Só funciona de dentro da rede da empresa.">reler do ERP</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

        <div title={REGRA_DO_NA_DATA}>
        <Cartao titulo={NOME_DO_NA_DATA} valor={pct(r.naData.pct)} sufixo={`${r.naData.sim} de ${r.naData.sim + r.naData.nao} faturados com data${r.naData.semData ? ` · ${r.naData.semData} sem data` : ""} · ${r.fonteDaData.planilha} medidos pela data que o cliente pediu, ${r.fonteDaData.erp} pela do ERP (renegociada)`} tom={r.naData.pct === null ? "neutro" : r.naData.pct >= 90 ? "bom" : r.naData.pct >= 75 ? "atencao" : "ruim"} />
        </div>
        <Cartao titulo="Prazo empurrado no ERP" valor={r.empurrados.itens} sufixo={r.fonteDaData.planilha === 0 ? "nenhum item deste cliente foi achado na planilha de liberações do comercial: o prazo está sendo julgado pela data renegociada" : `${r.empurrados.itens === 1 ? "item teve" : "itens tiveram"} a data de entrega adiada depois que o cliente pediu · ${r.empurrados.diasSomados} dias somados${r.empurrados.itens ? ` · média ${(r.empurrados.diasSomados / r.empurrados.itens).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} d` : ""}`} tom={r.fonteDaData.planilha === 0 ? "neutro" : r.empurrados.itens ? "atencao" : "bom"} />
        <Cartao titulo="Atendeu a quantidade" valor={pct(r.naQuantidade.pct)} sufixo={`${r.naQuantidade.nao} ${r.naQuantidade.nao === 1 ? "item saiu" : "itens saíram"} com menos do que o pedido (folga de ${TOLERANCIA_QUANTIDADE * 100}%)`} tom={r.naQuantidade.pct === null ? "neutro" : r.naQuantidade.pct >= 95 ? "bom" : "atencao"} />
        <Cartao titulo="Entrada → nota (mediana)" valor={emCorridos(r.entradaNf.mediana)} sufixo={`${emUteis(r.entradaNfUteis.mediana)} · p90 ${emDias(r.entradaNf.p90)} (${emUteis(r.entradaNfUteis.p90)}) · ${r.faturados} faturados`} />
        <Cartao titulo="Entrada → pronto: a indústria" valor={emCorridos(r.entradaPronto.mediana)} sufixo={`${emUteis(r.entradaProntoUteis.mediana)} · p90 ${emDias(r.entradaPronto.p90)} (${emUteis(r.entradaProntoUteis.p90)}) · ${r.entradaPronto.n} com OP e lote no estoque`} tom="neutro" />
        <Cartao titulo="Pronto → nota: a espera para faturar" valor={emCorridos(r.prontoNf.mediana)} sufixo={`${emUteis(r.prontoNfUteis.mediana)} · ${r.prontoAntes.itens} ${r.prontoAntes.itens === 1 ? "item ficou" : "itens ficaram"} prontos ${DIAS_PRONTO_ANTES}+ dias antes da nota (${r.prontoAntes.diasSomados} dias somados)`} tom={r.prontoAntes.itens ? "atencao" : "neutro"} />
        <Cartao titulo="Atrasos: de quem foram" valor={r.atrasos.total} sufixo={`indústria ${r.atrasos.industria} · faturamento ${r.atrasos.faturamento} · sem como saber ${r.atrasos.indefinido}${r.atrasos.diasMedio !== null ? ` · média ${r.atrasos.diasMedio.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} d, pior ${r.atrasos.diasMaximo} d` : ""}`} tom={r.atrasos.total ? (r.atrasos.industria > r.atrasos.faturamento ? "ruim" : "atencao") : "bom"} />
        <Cartao titulo="Em aberto" valor={r.abertos} sufixo={`${r.abertosVencidos} vencidos · ${r.abertosProntos} prontos aguardando nota · ${r.abertosEmProducao} em produção · ${r.abertosSemOp} sem OP`} tom={r.abertosVencidos ? "ruim" : "neutro"} />
        <Cartao titulo="Passou pela fábrica" valor={r.origem.producao} sufixo={`${r.origem.estoque} saíram do estoque ou sem OP casada · ${r.cancelados} cancelados`} tom="neutro" />
      </div>

      <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
        <strong>Como ler:</strong>{" "}
        {`“Pedida” é a data que o CLIENTE PEDIU, da planilha de liberações do comercial. “ERP” é a data válida hoje no pedido, que o PCP reescreve a cada renegociação — quando a plataforma tem as duas, julga pela do cliente e mostra o empurrão${
          mudaram ? `; ${mudaram} ${mudaram === 1 ? "item mudou" : "itens mudaram"} de data no ERP desde que a plataforma passou a olhar` : ""
        }. “Pronto” é o primeiro lote da OP no estoque, pela régua de produção da casa; item de revenda não tem pronto. O elo OP ↔ pedido casa pelo número do pedido na OP e ainda não foi medido contra o ERP: item fabricado sem OP casada aparece assim, não como “do estoque”. Os dias aparecem corridos (no calendário) e úteis (segunda a sexta, sem feriados).`}
        {retrato.promessasErro && <span className="block text-amber-700 dark:text-amber-400">{retrato.promessasErro}</span>}
      </div>

      <div className="flex flex-wrap items-end gap-2 text-xs">
        <label className="text-slate-600 dark:text-slate-300">Mostrar<div className="mt-1 w-56"><ComboBox opcoes={ESTADOS.map((e) => ({ value: e.id, label: e.rotulo }))} valor={filtro.estado} onChange={(v) => onFiltro({ ...filtro, estado: v as FiltroDeEstado })} /></div></label>
        <input value={filtro.busca} onChange={(e) => onFiltro({ ...filtro, busca: e.target.value })} placeholder="pedido, OC, nota, item, material, OP…" className={`${INPUT} min-w-[18rem] flex-1`} />
        <span className="pb-2 text-slate-400">{visiveis.length} de {r.itens}</span>
        <button type="button" onClick={onExportar} className={botao("firme", "medio")} disabled={!visiveis.length} title="A planilha com as colunas da tela mais o veredito por linha: o relatório para responder ao comercial.">baixar planilha</button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <Ordenavel linhas={visiveis} ordemNatural="do cliente" valorDe={({ linha: l, veredito: v }, c) => (c === "pedido" ? l.pedido : c === "material" ? l.descricao : c === "pedida" ? l.pedida : c === "entrada" ? l.entrada : c === "solicitada" ? l.solicitadaPlanilha ?? l.solicitada : c === "pronto" ? l.prontoEm : c === "nota" ? l.primeiraNf : c === "dias" ? v.diasEntradaNf : c === "uteis" ? v.uteisEntradaNf : c === "veredito" ? v.estado : null)}>
          {(o) => (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase tracking-wide text-slate-500 dark:bg-slate-900/60">
                <tr>
                  <ThOrdenavel {...o.cabecalho("pedido")} className="px-2 py-1.5">Pedido · OC</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("material", true)} className="px-2 py-1.5">Material</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("pedida")} alinhamento="direita" className="px-2 py-1.5">Pedida → atendida</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("entrada")} className="px-2 py-1.5">Entrada</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("solicitada")} className="px-2 py-1.5" title="Em cima, a data que o cliente pediu (planilha do comercial). Embaixo, a data do ERP, que é a renegociada. O prazo é julgado pela de cima quando ela existe.">Pedida · ERP</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("pronto")} className="px-2 py-1.5">OP → pronto</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("nota")} className="px-2 py-1.5">Nota</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("dias")} alinhamento="direita" className="px-2 py-1.5" title="Dias corridos. Entrada → nota; embaixo, indústria (entrada → pronto) e espera (pronto → nota).">Corridos</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("uteis")} alinhamento="direita" className="px-2 py-1.5" title="Os mesmos em dias úteis (segunda a sexta, sem feriados). Entrada → nota; embaixo, indústria e espera.">Úteis</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("veredito", true)} className="px-2 py-1.5">Veredito</ThOrdenavel>
                  <th className="px-2 py-1.5" />
                </tr>
              </thead>
              <tbody>
                {o.linhas.map(({ linha: l, veredito: v }) => {
                  const k = chave(l);
                  const p = promessas[k];
                  return (
                    <LinhaDoAtendimento key={k} l={l} v={v} p={p} aberta={aberta === k} onAbrir={() => onAbrir(aberta === k ? null : k)} hoje={hoje} />
                  );
                })}
                {visiveis.length === 0 && <tr><td colSpan={11} className="py-8 text-center text-sm text-slate-400">Nenhum item neste filtro.</td></tr>}
              </tbody>
            </table>
          )}
        </Ordenavel>
      </div>
    </div>
  );
}

function LinhaDoAtendimento({ l, v, p, aberta, onAbrir, hoje }: { l: LinhaAtendimento; v: Veredito; p: PromessaVista | undefined; aberta: boolean; onAbrir: () => void; hoje: string }) {
  const atrasou = (v.atrasoDias ?? 0) > 0;
  const vencido = (v.diasParaSolicitada ?? 0) < 0 && v.estado === "aberto";
  return (
    <>
      <tr className={`border-t border-slate-100 align-top dark:border-slate-900 ${atrasou || vencido ? "bg-rose-50/40 dark:bg-rose-500/5" : ""} ${aberta ? "bg-teal-50/40 dark:bg-teal-500/5" : ""}`}>
        <td className="px-2 py-1.5 font-mono text-slate-700 dark:text-slate-200">{l.pedido}<span className="block text-[10px] font-sans text-slate-400">{l.ordemCompra ? `OC ${l.ordemCompra}` : ""}{l.sequencia ? ` · seq ${l.sequencia}` : ""}</span></td>
        <td className="px-2 py-1.5 max-w-[16rem]"><span className="line-clamp-2 font-medium text-slate-800 dark:text-slate-100" title={l.descricao}>{l.descricao || l.item}</span><span className="block font-mono text-[10px] text-slate-400">{l.item}</span></td>
        <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{pecas(l.pedida)} → {pecas(l.atendida)}{v.naQuantidade === false && <span className="block text-[10px] text-rose-600 dark:text-rose-400">faltou {pecas(v.faltouPecas)}</span>}</td>
        <td className="px-2 py-1.5 whitespace-nowrap">{dataBr(l.entrada)}<span className="block text-[10px] text-slate-400">{l.usuario}</span></td>
        <td className="px-2 py-1.5 whitespace-nowrap">
          <span className={v.fonteDaData === "planilha" ? "font-medium text-slate-800 dark:text-slate-100" : "text-slate-400"} title={v.fonteDaData === "planilha" ? "A data que o cliente pediu, da planilha de liberações do comercial. É contra ela que o prazo foi julgado." : "Este item não foi achado na planilha de liberações do comercial."}>{l.solicitadaPlanilha ? dataBr(l.solicitadaPlanilha) : "sem data do cliente"}</span>
          <span className="block text-[10px] text-slate-500">ERP {l.solicitada ? dataBr(l.solicitada) : "—"}{v.empurrouDias !== null && v.empurrouDias !== 0 ? ` · ${v.empurrouDias > 0 ? "+" : ""}${v.empurrouDias} d` : ""}</span>
          {p && p.mudancas > 0 && <Chip rotulo={`mudou ${p.mudancas}×`} tom="espera" />}
        </td>
        <td className="px-2 py-1.5 whitespace-nowrap">
          {l.ops > 0 ? (
            <>
              <span className="font-mono">{l.listaOps.slice(0, 2).join(", ")}{l.listaOps.length > 2 ? ` +${l.listaOps.length - 2}` : ""}</span>
              <span className="block text-[10px] text-slate-500">{l.prontoEm ? `pronto ${dataBr(l.prontoEm)}` : l.opInicio ? `início ${dataBr(l.opInicio)} · ${l.opEstado ?? ""}` : (l.opEstado ?? "sem entrada no estoque")}</span>
            </>
          ) : <span className="text-slate-400">{l.item.startsWith("711") ? "revenda" : "sem OP casada"}</span>}
        </td>
        <td className="px-2 py-1.5 whitespace-nowrap">{l.nota ? <>{l.nota}{l.serie ? `/${l.serie}` : ""}<span className="block text-[10px] text-slate-500">{l.primeiraNf ? dataBr(l.primeiraNf) : ""}{l.notas > 1 ? ` · ${l.notas} notas` : ""}</span></> : <span className="text-slate-400">—</span>}</td>
        <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
          {v.estado === "faturado" ? <>{v.diasEntradaNf ?? "—"}<span className="block text-[10px] text-slate-500">ind. {v.diasEntradaPronto ?? "—"} · esp. {v.diasProntoNf ?? "—"}</span></> : v.estado === "aberto" ? <span className={vencido ? "text-rose-600 dark:text-rose-400" : "text-slate-500"}>{v.diasParaSolicitada === null ? "—" : v.diasParaSolicitada < 0 ? `venceu há ${-v.diasParaSolicitada} d` : `vence em ${v.diasParaSolicitada} d`}</span> : "—"}
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
          {v.estado === "faturado" ? <>{v.uteisEntradaNf ?? "—"}<span className="block text-[10px] text-slate-500">ind. {v.uteisEntradaPronto ?? "—"} · esp. {v.uteisProntoNf ?? "—"}</span></> : v.estado === "aberto" && v.uteisEntradaPronto !== null ? <span className="text-[10px] text-slate-500">ind. {v.uteisEntradaPronto}</span> : "—"}
        </td>
        <td className="px-2 py-1.5">
          <div className="flex flex-wrap gap-1">
            {v.estado === "cancelado" && <Chip rotulo="cancelado" tom="neutro" />}
            {v.estado === "faturado" && v.naData === true && <Chip rotulo={v.atrasoDias === 0 ? "no dia" : `${-(v.atrasoDias ?? 0)} d antes`} tom="bom" />}
            {v.estado === "faturado" && v.naData === false && <Chip rotulo={`${v.atrasoDias} d depois`} tom="ruim" />}
            {v.estado === "faturado" && v.naData === null && <Chip rotulo="sem data solicitada" tom="neutro" />}
            {v.fonteDaData === "erp" && v.estado !== "cancelado" && <Chip rotulo="julgado pela data do ERP" tom="neutro" />}
            {(v.empurrouDias ?? 0) > 0 && <Chip rotulo={`prazo empurrado ${v.empurrouDias} d`} tom="cliente" />}
            {v.dono === "industria" && <Chip rotulo="atraso: indústria" tom="ruim" />}
            {v.dono === "faturamento" && <Chip rotulo="atraso: faturamento" tom="cliente" />}
            {v.dono === "indefinido" && <Chip rotulo="atraso: sem como saber" tom="neutro" />}
            {(v.diasProntoNf ?? 0) >= DIAS_PRONTO_ANTES && <Chip rotulo={`pronto ${v.diasProntoNf} d antes de faturar`} tom="espera" />}
            {v.estado === "aberto" && v.situacaoAberto === "pronto_aguardando_nf" && <Chip rotulo="pronto, aguardando nota" tom="espera" />}
            {v.estado === "aberto" && v.situacaoAberto === "em_producao" && <Chip rotulo="em produção" tom="trabalho" />}
            {v.estado === "aberto" && v.situacaoAberto === "sem_op" && <Chip rotulo="sem OP" tom="neutro" />}
          </div>
        </td>
        <td className="px-2 py-1.5 text-right"><button type="button" onClick={onAbrir} className={botaoMiudo(aberta)}>{aberta ? "fechar" : "linha do tempo"}</button></td>
      </tr>
      {aberta && (
        <tr className="border-t border-slate-100 bg-slate-50/70 dark:border-slate-900 dark:bg-slate-900/30">
          <td colSpan={11} className="px-4 py-3">
            <div className="grid gap-4 lg:grid-cols-3">
              <ol className="space-y-1.5 text-xs lg:col-span-2">
                <Marco quando={l.entrada} titulo="Pedido implantado" texto={`por ${l.usuario || "?"} · ${pecas(l.pedida)} pedidos`} />
                <Marco quando={l.liberadaEm} titulo={l.liberadaEm ? "Comercial liberou para produção" : "Sem liberação achada na planilha do comercial"} texto={l.liberadaEm ? `o cliente pediu para ${l.solicitadaPlanilha ? dataBr(l.solicitadaPlanilha) : "—"}${l.ltPlanilha !== null ? ` · ${l.ltPlanilha} dias úteis de prazo na liberação` : ""}` : "o prazo deste item está sendo julgado pela data do ERP, que é a renegociada"} />
                <Marco quando={l.solicitada} titulo="Data de entrega no ERP" texto={p && p.historico.length ? `mudou ${p.mudancas}× desde que a plataforma olha: ${p.historico.map((h) => `${h.de ? dataBr(h.de) : "—"} → ${h.para ? dataBr(h.para) : "—"} (${dataBr(h.em.slice(0, 10))})`).join("; ")}` : p ? `vista pela plataforma desde ${dataBr(p.primeiraVistaEm.slice(0, 10))}, sem mudança` : "a válida hoje, renegociação incluída"} />
                <Marco quando={l.opInicio} titulo={l.ops > 0 ? `OP ${l.listaOps.join(", ")} iniciada` : "Sem OP casada a este pedido"} texto={l.ops > 0 ? `${l.opEstado ?? ""}${l.qtdOrdem !== null ? ` · ordem ${pecas(l.qtdOrdem)}` : ""}${l.produzida !== null ? ` · produzida ${pecas(l.produzida)}` : ""}` : l.item.startsWith("711") ? "item de revenda: sai do estoque" : "ou saiu do estoque, ou o elo pedido ↔ OP não casou"} />
                <Marco quando={l.prontoEm} titulo="Primeiro lote no estoque (a indústria terminou)" texto={l.prontoEm ? `${pecas(l.prontoPecas)} entraram${l.prontoAte && l.prontoAte !== l.prontoEm ? `, o último em ${dataBr(l.prontoAte)}` : ""}${v.diasEntradaPronto !== null ? ` · ${v.diasEntradaPronto} dias corridos (${emUteis(v.uteisEntradaPronto)}) depois do pedido` : ""}${v.prontoAteASolicitada === true ? " · dentro da data solicitada" : v.prontoAteASolicitada === false ? " · DEPOIS da data solicitada" : ""}` : l.ops > 0 ? "ainda sem entrada no estoque" : "—"} />
                <Marco quando={l.primeiraNf} titulo={l.nota ? `Nota ${l.nota}${l.serie ? `/${l.serie}` : ""}` : "Sem nota fiscal"} texto={l.primeiraNf ? `${l.notas} nota(s) · ${pecas(l.faturada)} faturados${l.pesoKg ? ` · ${l.pesoKg.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} kg` : ""}${l.ultimaNf && l.ultimaNf !== l.primeiraNf ? ` · última em ${dataBr(l.ultimaNf)}` : ""}${v.diasProntoNf !== null ? ` · ${v.diasProntoNf} dias corridos (${emUteis(v.uteisProntoNf)}) depois de pronto` : ""}` : v.estado === "aberto" ? `saldo ${pecas(l.saldo)} · situação ${l.situacao || "—"}` : ""} />
              </ol>
              <div className="rounded-md border border-slate-200 p-3 text-xs dark:border-slate-800">
                <p className="font-medium text-slate-800 dark:text-slate-100">Leitura</p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">{v.frase}</p>
                <p className="mt-2 text-[11px] text-slate-400">Retrato de {dataBr(hoje)}. Situação no ERP: {l.situacao || "—"}.</p>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function Marco({ quando, titulo, texto }: { quando: string | null; titulo: string; texto: string }) {
  return (
    <li className="flex gap-3 border-l-2 border-slate-200 pl-3 dark:border-slate-800">
      <span className={`w-20 shrink-0 font-mono ${quando ? "text-slate-700 dark:text-slate-200" : "text-slate-300"}`}>{quando ? dataBr(quando) : "—"}</span>
      <span><span className="font-medium text-slate-800 dark:text-slate-100">{titulo}</span> <span className="text-slate-600 dark:text-slate-300">{texto}</span></span>
    </li>
  );
}

"use client";

import { useMemo, useState } from "react";
import { Chip, INPUT, Secao, ThOrdenavel, botao } from "@/components/ui/base";
import JanelaDaOp, { NumeroDaOp } from "@/components/comercial/JanelaDaOp";
import ComboBox from "@/components/ui/ComboBox";
import Ordenavel from "@/components/ui/Ordenavel";
import { baixarPlanilha, type Celula } from "@/lib/pcp/exportarPlanilha";
import type { RespostaDaProducao } from "@/lib/leadTime/contrato";
import type { LinhaDaOp } from "@/lib/leadTime/producao";
import { mesAnterior, mesesAte } from "@/lib/leadTime/tela";
import {
  AvisosDoDado,
  Escolha,
  EstadoDaLeitura,
  IdadeDoRetrato,
  LegendaDoPeriodo,
  MaisLinhas,
  avisoDasFalhas,
  dataCurta,
  dec,
  extraDoPeriodo,
  int,
  mesBr,
  temPeriodo,
  urlDaProducao,
  useRota,
  type CorpoDaProducao,
} from "./comum";
import type { PropsDaSubAba } from "./AbaLeadTime";

export const FILTROS_DA_REGUA = [
  { id: "todas", rotulo: "todas" },
  { id: "atrasada_replica", rotulo: "atrasadas (réplica)" },
  { id: "fora_qtd_replica", rotulo: "fora da quantidade (réplica)" },
  { id: "diferem", rotulo: "réplica ≠ corrigida" },
  { id: "renegociadas", rotulo: "data do PCP trocada" },
  { id: "empurradas", rotulo: "empurradas até o fim" },
  { id: "sem_data", rotulo: "sem data do PCP" },
  { id: "sem_replica", rotulo: "a réplica não julga" },
  { id: "aprovada_acima", rotulo: "aprovada acima de 1,5 × a ordem" },
  { id: "fim_antes", rotulo: "fim antes da emissão" },
  { id: "sem_emissao_ti", rotulo: "sem emissão da ti_ord-prod" },
] as const;
type FiltroDaRegua = (typeof FILTROS_DA_REGUA)[number]["id"];

const FONTE: Record<string, string> = {
  txt: "TXT da programação",
  renegociacao: "renegociação do ERP",
  prazo_erp: "prazo do ERP",
  nenhuma: "nenhuma",
  ti_ord_prod: "ti_ord-prod",
  data_inicio: "Data Início",
  ultima_entrada: "última entrada no estoque",
  fim_operacao: "fim da última operação",
  ti_produzida_menos_refugada: "produzida − refugada (ti)",
  produzida_menos_refugo_operacao: "produzida − refugo das operações",
  estoque: "aprovada pelo estoque",
  produzida: "produzida (com refugo)",
};

function passa(l: LinhaDaOp, f: FiltroDaRegua): boolean {
  const c = l.corrigida;
  switch (f) {
    case "atrasada_replica": return l.replica?.noPrazo === false;
    case "fora_qtd_replica": return l.replica?.naQuantidade === false;
    case "diferem": return !!l.replica && c.eficacia !== null && Math.abs(l.replica.eficacia - c.eficacia) > 1e-9;
    case "renegociadas": return c.renegociada;
    case "empurradas": return c.empurradaAteOFim;
    case "sem_data": return l.terminada && !c.dataPcpUltima;
    case "sem_replica": return l.terminada && !l.replica;
    case "aprovada_acima": return l.qtdOrdem > 0 && l.aprovada > l.qtdOrdem * 1.5;
    case "fim_antes": return !!l.fimReal && !!l.emissao && l.fimReal < l.emissao;
    case "sem_emissao_ti": return l.fontes.emissao !== "ti_ord_prod";
    default: return true;
  }
}

const marca = (b: boolean | null | undefined, sim = "sim", nao = "não") => (b === null || b === undefined ? <span className="text-slate-300 dark:text-slate-600">sem dado</span> : b ? <span className="text-emerald-700 dark:text-emerald-400">{sim}</span> : <span className="font-semibold text-rose-700 dark:text-rose-400">{nao}</span>);
const ef = (n: number | null | undefined) => (n === null || n === undefined ? "" : n === 1 ? "1" : n === 0 ? "0" : "0,5");
const dataXlsx = (iso: string | null | undefined): Celula => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const sn = (b: boolean | null | undefined) => (b === null || b === undefined ? null : b ? "sim" : "não");

const COLUNAS_DO_EXCEL = [
  "OP", "Item", "Descrição", "Estado", "LM", "Abaixo de 50 pç", "Emissão", "Fonte da emissão", "Início", "Prazo do ERP",
  "PCP primeira", "Fonte da primeira", "PCP última", "Fonte da última", "Datas no TXT", "Renegociações (ERP)", "Fim real", "Fonte do fim",
  "Qtd. OP", "Produzida", "Aprovada", "Fonte da aprovada", "ti produzida − refugada", "produzida − refugo das operações", "aprovada pelo estoque",
  "Réplica: exigido", "Réplica: no prazo", "Réplica: na quantidade", "Réplica: eficácia", "Réplica: lead time (úteis)", "Réplica: período",
  "Corrigida: exigido", "Corrigida: no prazo (primeira)", "Corrigida: no prazo (última)", "Corrigida: na quantidade", "Corrigida: eficácia",
  "Corrigida: lead time (úteis)", "Corrigida: lead time (corridos)", "Dias empurrados", "Empurrada até o fim", "Fora do universo",
  "Fim revisão", "Última entrada aprovada", "Fim da operação", "Término f_ord_prod", "Último movimento ti",
];
function linhaDoExcel(l: LinhaDaOp): Celula[] {
  const r = l.replica;
  const c = l.corrigida;
  return [
    l.op, l.item, l.descricao, l.estado, sn(l.loteParcial), sn(c.pequena), dataXlsx(l.emissao), FONTE[l.fontes.emissao], dataXlsx(l.inicio), dataXlsx(l.prazoErp),
    dataXlsx(l.pcp.primeira), FONTE[l.fontes.primeira], dataXlsx(l.pcp.ultima), FONTE[l.fontes.ultima], l.pcp.datasDoTxt.join(" "), l.renegociacoes ? l.renegociacoes.n : null, dataXlsx(l.fimReal), FONTE[l.fontes.fim],
    l.qtdOrdem, l.produzida, l.aprovada, FONTE[l.fontes.aprovada], l.candidatasAprovada.tiMenosRefugada, l.candidatasAprovada.produzidaMenosRefugoOperacao, l.candidatasAprovada.estoque,
    r?.exigido ?? null, sn(r?.noPrazo), sn(r?.naQuantidade), r?.eficacia ?? null, r?.leadTime ?? null, r?.periodo ?? null,
    c.exigido, sn(c.noPrazoPrimeira), sn(c.noPrazoUltima), sn(c.naQuantidade), c.eficacia, c.leadTimeUteis, c.leadTimeCorridos, c.diasEmpurrados, sn(c.empurradaAteOFim), sn(c.foraDoUniverso),
    dataXlsx(l.candidatasFim.fimRevisao), dataXlsx(l.candidatasFim.ultimaEntradaAprovada), dataXlsx(l.candidatasFim.fimOperacao), dataXlsx(l.candidatasFim.terminoOrdProd), dataXlsx(l.candidatasFim.ultimoMovimentoTi),
  ];
}

export default function OpsDoLeadTime({ producao, filtro, hoje, periodo }: PropsDaSubAba) {
  const [mes, setMes] = useState<string>(filtro.mes ?? mesAnterior(hoje));
  const [estado, setEstado] = useState<"todas" | "terminadas" | "abertas">((filtro.estado as "terminadas") ?? "todas");
  const [regua, setRegua] = useState<FiltroDaRegua>((filtro.regua as FiltroDaRegua) ?? "todas");
  const [loteParcial, setLoteParcial] = useState<"todas" | "so" | "sem">("todas");
  const [pequenas, setPequenas] = useState<"todas" | "so" | "sem">("todas");

  const [opAberta, setOpAberta] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [quantos, setQuantos] = useState(500);
  const [aberta, setAberta] = useState<string | null>(null);
  const comPeriodo = temPeriodo(periodo);
  const lido = useRota<CorpoDaProducao>(urlDaProducao(producao, comPeriodo ? { visao: "ops", limite: 8000, ...extraDoPeriodo(periodo) } : { visao: "ops", mes, limite: 8000 }));
  const dados = lido.r?.ok && lido.r.dados.ok ? (lido.r.dados as RespostaDaProducao) : null;
  const doQue = comPeriodo ? "do período" : mes ? `emitidas em ${mesBr(mes)}` : "do retrato";
  const meses = useMemo(() => [...mesesAte(hoje, 14)].reverse(), [hoje]);

  const linhas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (dados?.ops ?? []).filter(
      (l) =>
        (estado === "todas" || (estado === "terminadas") === l.terminada) &&
        passa(l, regua) &&
        (loteParcial === "todas" || (loteParcial === "so") === l.loteParcial) &&
        (pequenas === "todas" || (pequenas === "so") === l.corrigida.pequena) &&
        (!q || `${l.op} ${l.item} ${l.descricao}`.toLowerCase().includes(q))
    );
  }, [dados, estado, regua, loteParcial, pequenas, busca]);

  return (
    <Secao
      titulo="As OPs, uma a uma"
      explica="Toda OP de produto acabado do retrato com as datas do PCP, o fim real, as quantidades e as duas réguas lado a lado. Clique numa OP para ver as datas do TXT, as renegociações e as candidatas a aprovada e a fim."
      acoes={
        <button type="button" className={botao("calmo", "pequeno")} disabled={!linhas.length} onClick={() => baixarPlanilha(`lead-time-ops-${comPeriodo ? `${periodo.de || "inicio"}_${periodo.ate || hoje}` : mes || "todos"}-${hoje}`, COLUNAS_DO_EXCEL, linhas.map(linhaDoExcel), "OPs")}>
          Excel ({int(linhas.length)} OPs)
        </button>
      }
    >
      <div className="space-y-2">
        <LegendaDoPeriodo
          periodo={periodo}
          lado="producao"
          dataPcp={producao.dataPcp}
          semPeriodo={`sem filtro de data na barra de cima: ${mes ? `as OPs emitidas em ${mesBr(mes)}` : "todas as OPs do retrato"} (o mês da emissão, abaixo).`}
        />
        <div className="flex flex-wrap items-center gap-3">
          {!comPeriodo && (
            <label className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              mês da emissão{" "}
              <div className="w-72">
                <ComboBox
                  opcoes={[
                    ...meses.map((m) => ({ value: m, label: mesBr(m) })),
                    { value: "", label: "todos os meses (o retrato inteiro, mais pesado)" },
                  ]}
                  valor={mes}
                  onChange={(v) => { setMes(v); setQuantos(500); }}
                />
              </div>
            </label>
          )}
          <Escolha rotulo="estado" valor={estado} mudar={setEstado} opcoes={[{ id: "todas", rotulo: "todas" }, { id: "terminadas", rotulo: "terminadas" }, { id: "abertas", rotulo: "abertas" }]} />
          <Escolha rotulo="lote parcial" valor={loteParcial} mudar={setLoteParcial} opcoes={[{ id: "todas", rotulo: "todas" }, { id: "so", rotulo: "só lote parcial" }, { id: "sem", rotulo: "sem lotes parciais" }]} />
          <Escolha rotulo="abaixo de 50 pç" valor={pequenas} mudar={setPequenas} opcoes={[{ id: "todas", rotulo: "todas" }, { id: "so", rotulo: "só pequenas" }, { id: "sem", rotulo: "sem pequenas" }]} />
        </div>
        <Escolha rotulo="régua" valor={regua} mudar={(v) => { setRegua(v); setQuantos(500); }} opcoes={FILTROS_DA_REGUA.map((f) => ({ id: f.id, rotulo: f.rotulo }))} />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="OP, item ou descrição…" className={`${INPUT} max-w-xs`} />
      </div>

      <div className="mt-3 space-y-2">
        {!dados ? (
          <EstadoDaLeitura leitura={lido} oQue={comPeriodo ? "as OPs do período" : mes ? `as OPs de ${mesBr(mes)}` : "todas as OPs do retrato"} titulo="OPs" />
        ) : (
          <>
            <IdadeDoRetrato rotulo="OPs de produto acabado" lidoEm={dados.lidoEm} corpo={dados} recarregar={lido.recarregar} />
            <AvisosDoDado avisos={[avisoDasFalhas(dados.falhas, "nas colunas da ti_ord-prod e da renegociação"), (dados.totalOps ?? 0) > (dados.limite ?? 0) ? `${comPeriodo ? "O período" : "O mês"} tem ${int(dados.totalOps)} OPs e a rota trouxe ${int(dados.limite)}: ${comPeriodo ? "encurte o período" : "escolha um mês"}.` : null]} />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {int(linhas.length)} de {int(dados.ops?.length ?? 0)} OPs {doQue}. Réplica: as fórmulas da planilha do indicador oficial. Corrigida: no prazo contra a{" "}
              {dados.opcoes.dataPcp === "primeira" ? "primeira" : "última"} data do PCP, quantidade sem degrau.
            </p>
            <div className="overflow-x-auto">
              <Ordenavel
                linhas={linhas}
                ordemNatural="do retrato"
                valorDe={(l, k) => {
                  switch (k) {
                    case "primeira": return l.pcp.primeira;
                    case "ultima": return l.pcp.ultima;
                    case "reneg": return l.renegociacoes?.n ?? (l.corrigida.renegociada ? 1 : 0);
                    case "efRep": return l.replica?.eficacia ?? null;
                    case "efCor": return l.corrigida.eficacia;

                    case "lt": return l.corrigida.leadTimeCorridos;
                    case "exigido": return l.replica?.exigido ?? l.corrigida.exigido;
                    default: return (l as unknown as Record<string, unknown>)[k];
                  }
                }}
              >
                {(o) => (
                  <table className="w-full min-w-[1480px] text-sm">
                    <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <tr>
                        <ThOrdenavel {...o.cabecalho("op")} className="py-1.5 pr-2">OP</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("descricao", true)} className="py-1.5 pr-2">Item</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("estado", true)} className="py-1.5 pr-2">Estado</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("emissao")} className="py-1.5 pr-2">Emissão</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("inicio")} className="py-1.5 pr-2">Início</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("primeira")} className="py-1.5 pr-2" title="A primeira data que o PCP deu: a antiga da primeira renegociação, ou a primeira do TXT.">PCP 1ª</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("ultima")} className="py-1.5 pr-2" title="A última data do PCP: a Dt. Reneg da planilha.">PCP última</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("reneg")} alinhamento="direita" className="py-1.5 pr-2">Reneg.</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("fimReal")} className="py-1.5 pr-2">Fim real</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("qtdOrdem")} alinhamento="direita" className="py-1.5 pr-2">Ordem</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("produzida")} alinhamento="direita" className="py-1.5 pr-2">Produzida</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("aprovada")} alinhamento="direita" className="py-1.5 pr-2">Aprovada</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("exigido")} alinhamento="direita" className="py-1.5 pr-2" title="Réplica: OP × 95% − 20 pç (até 21 pç, a OP). Corrigida embaixo: sem o degrau.">Exigido</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("efRep")} alinhamento="direita" className="py-1.5 pr-2" title="Prazo · quantidade · eficácia pela planilha.">Réplica</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("efCor")} alinhamento="direita" className="py-1.5 pr-2" title="Prazo (primeira e última) · quantidade · eficácia pela corrigida.">Corrigida</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("lt")} alinhamento="direita" className="py-1.5" title="Emissão da OP ao fim, em dias corridos; embaixo, em dias úteis com o calendário completo.">Lead time</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.slice(0, quantos).map((l) => {
                        const ativa = aberta === l.op;
                        const c = l.corrigida;
                        return [
                          <tr key={l.op} onClick={() => setAberta(ativa ? null : l.op)} className={`cursor-pointer border-b border-slate-100 align-top dark:border-slate-800/60 ${ativa ? "bg-teal-50 dark:bg-teal-500/10" : "hover:bg-slate-50 dark:hover:bg-slate-900"}`}>
                            <td className="py-1.5 pr-2 font-mono text-xs">
                              <NumeroDaOp op={l.op} abrir={setOpAberta}>{l.op}</NumeroDaOp>
                            </td>
                            <td className="max-w-[15rem] py-1.5 pr-2">
                              <div className="truncate text-xs text-slate-700 dark:text-slate-200" title={l.descricao}>{l.descricao || l.item}</div>
                              <div className="flex gap-1">
                                {l.loteParcial && <Chip rotulo="lote parcial" tom="cliente" />}
                                {c.pequena && <Chip rotulo="< 50 pç" tom="fila" />}
                                {c.foraDoUniverso && <Chip rotulo="fora da corrigida" tom="neutro" />}
                              </div>
                            </td>
                            <td className="py-1.5 pr-2 text-xs">{l.estado}</td>
                            <td className="py-1.5 pr-2 tabular-nums">
                              {dataCurta(l.emissao, "sem dado")}
                              {l.fontes.emissao !== "ti_ord_prod" && <div className="text-[10px] text-amber-600" title="Sem a emissão da ti_ord-prod: vale a Data Início.">{FONTE[l.fontes.emissao]}</div>}
                            </td>
                            <td className="py-1.5 pr-2 tabular-nums">{dataCurta(l.inicio)}</td>
                            <td className="py-1.5 pr-2 tabular-nums">{dataCurta(l.pcp.primeira, "sem data")}</td>
                            <td className="py-1.5 pr-2 tabular-nums">
                              {dataCurta(l.pcp.ultima, "sem data")}
                              <div className="text-[10px] text-slate-400">{FONTE[l.fontes.ultima]}</div>
                            </td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">
                              {l.renegociacoes ? l.renegociacoes.n || "" : <span className="text-slate-300 dark:text-slate-600" title="A consulta da renegociação falhou ou não rodou.">sem dado</span>}
                              {c.diasEmpurrados ? <div className={`text-[10px] ${c.diasEmpurrados > 0 ? "text-amber-600" : "text-slate-400"}`}>{c.diasEmpurrados > 0 ? "+" : ""}{c.diasEmpurrados} d</div> : null}
                            </td>
                            <td className="py-1.5 pr-2 tabular-nums">
                              {dataCurta(l.fimReal, l.terminada ? "sem fim" : "")}
                              {c.empurradaAteOFim && <div className="text-[10px] text-rose-600">empurrada até o fim</div>}
                            </td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{dec(l.qtdOrdem)}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{dec(l.produzida)}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums" title={FONTE[l.fontes.aprovada]}>
                              {dec(l.aprovada)}
                              {l.fontes.aprovada === "produzida" && <div className="text-[10px] text-amber-600">é a produzida</div>}
                            </td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">
                              {l.replica ? dec(l.replica.exigido) : ""}
                              <div className="text-[10px] text-slate-400">{dec(c.exigido)}</div>
                            </td>
                            <td className="py-1.5 pr-2 text-right text-xs">
                              {l.replica ? (
                                <>
                                  {marca(l.replica.noPrazo, "prazo", "atraso")} · {marca(l.replica.naQuantidade, "qtd", "falta")}
                                  <div className="font-semibold">{ef(l.replica.eficacia)}</div>
                                </>
                              ) : (
                                <span className="text-slate-400">{l.terminada ? "não julga" : "aberta"}</span>
                              )}
                            </td>
                            <td className="py-1.5 pr-2 text-right text-xs">
                              {l.terminada ? (
                                <>
                                  {marca(c.noPrazoPrimeira, "1ª ok", "1ª atraso")} · {marca(c.noPrazoUltima, "últ. ok", "últ. atraso")} · {marca(c.naQuantidade, "qtd", "falta")}
                                  <div className="font-semibold">{c.eficacia === null ? "sem data" : ef(c.eficacia)}</div>
                                </>
                              ) : (
                                <span className="text-slate-400">aberta</span>
                              )}
                            </td>
                            <td className="py-1.5 text-right tabular-nums">
                              {c.leadTimeCorridos === null ? "" : <span className="font-semibold">{c.leadTimeCorridos} dias</span>}
                              {c.leadTimeUteis !== null && <div className="text-[10px] text-slate-400">{c.leadTimeUteis} du</div>}
                            </td>
                          </tr>,
                          ativa ? (
                            <tr key={`${l.op}-detalhe`} className="border-b border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40">
                              <td colSpan={16} className="px-3 py-3">
                                <DetalheDaOp l={l} />
                              </td>
                            </tr>
                          ) : null,
                        ];
                      })}
                      {linhas.length === 0 && (
                        <tr>
                          <td colSpan={16} className="py-6 text-center text-sm text-slate-400">Nenhuma OP com esse filtro.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
            </div>
            <MaisLinhas mostrando={quantos} total={linhas.length} mais={() => setQuantos((q) => q + 500)} />
          </>
        )}
      </div>
      {opAberta && <JanelaDaOp key={opAberta} op={opAberta} aoFechar={() => setOpAberta(null)} />}
    </Secao>
  );
}

function DetalheDaOp({ l }: { l: LinhaDaOp }) {
  const ca = l.candidatasAprovada;
  const cf = l.candidatasFim;
  return (
    <div className="grid gap-3 text-xs text-slate-700 lg:grid-cols-3 dark:text-slate-200">
      <div className="space-y-1">
        <p className="font-semibold">As datas do PCP</p>
        <p>
          No TXT da programação: {l.pcp.datasDoTxt.length ? l.pcp.datasDoTxt.map((d) => dataCurta(d)).join(" → ") : "a OP não apareceu nas fotos do TXT guardadas pela plataforma"}
          {l.pcp.vistaDe ? `; vista de ${dataCurta(l.pcp.vistaDe)} a ${dataCurta(l.pcp.vistaAte)}` : ""}.
        </p>
        <p>
          Renegociações no ERP:{" "}
          {l.renegociacoes === null
            ? "sem dado (a consulta da f_rs_renegoc_op falhou ou não rodou)"
            : l.renegociacoes.n === 0
              ? "nenhuma"
              : l.renegociacoes.historico.map((h) => `${dataCurta(h.antiga, "?")} → ${dataCurta(h.nova, "?")}`).join("; ")}
          .
        </p>
        <p className="text-slate-500 dark:text-slate-400">
          Primeira de: {FONTE[l.fontes.primeira]}; última de: {FONTE[l.fontes.ultima]}; prazo atual do ERP: {dataCurta(l.prazoErp, "sem dado")}.
        </p>
      </div>
      <div className="space-y-1">
        <p className="font-semibold">As candidatas a aprovada</p>
        <ul className="space-y-0.5">
          <li>produzida − refugada (ti_ord-prod): {ca.tiMenosRefugada === null ? "sem dado" : dec(ca.tiMenosRefugada)}</li>
          <li>produzida − refugo das operações: {ca.produzidaMenosRefugoOperacao === null ? "sem dado" : dec(ca.produzidaMenosRefugoOperacao)}</li>
          <li>aprovada pelo estoque: {ca.estoque === null ? "sem dado" : dec(ca.estoque)}</li>
          <li>produzida (com refugo): {dec(ca.produzida)}</li>
        </ul>
        <p className="text-slate-500 dark:text-slate-400">Em uso: {FONTE[l.fontes.aprovada]}. A Reconciliação diz qual delas bate com a Qtd. Prod Ap da planilha.</p>
      </div>
      <div className="space-y-1">
        <p className="font-semibold">As candidatas a fim real</p>
        <ul className="space-y-0.5">
          <li>última entrada no estoque: {dataCurta(cf.ultimaEntrada, "sem dado")}</li>
          <li>última entrada aprovada: {dataCurta(cf.ultimaEntradaAprovada, "sem dado")}</li>
          <li>fim da última operação: {dataCurta(cf.fimOperacao, "sem dado")}</li>
          <li>fim na revisão final: {dataCurta(cf.fimRevisao, "sem dado")}</li>
          <li>Data Término (f_ord_prod): {dataCurta(cf.terminoOrdProd, "sem dado")}</li>
          <li>último movimento (ti_ord-prod): {dataCurta(cf.ultimoMovimentoTi, "sem dado")}</li>
        </ul>
        <p className="text-slate-500 dark:text-slate-400">Em uso: {FONTE[l.fontes.fim]}.</p>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { Aviso, Chip, Secao, ThOrdenavel, botao } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import { baixarPlanilha, type Celula } from "@/lib/pcp/exportarPlanilha";
import { calendarioDaPlanilha } from "@/lib/datas/feriados";
import type { RespostaDaProducao } from "@/lib/leadTime/contrato";
import type { LinhaDaOp } from "@/lib/leadTime/producao";
import {
  ABA_DA_PLANILHA,
  EXPLICA_A_CAUSA,
  ROTULO_DA_CAUSA,
  conferirFormulas,
  lerPlanilhaDaControladoria,
  reconciliar,
  type CausaDaDiferenca,
  type LinhaDaPlanilha,
  type PlanilhaLida,
} from "@/lib/leadTime/reconciliacao";
import { agregarCorrigida, agregarReplica, mesIso } from "@/lib/leadTime/tela";
import {
  Escolha,
  Indicador,
  LegendaDoPeriodo,
  MaisLinhas,
  buscarComMemoria,
  dataCurta,
  dec,
  extraDoPeriodo,
  int,
  mesBr,
  mesNoPeriodo,
  pct,
  temPeriodo,
  urlDaProducao,
  useCalendario,
  useRota,
  type CorpoDaProducao,
  type OpcoesDaProducaoNaTela,
} from "./comum";
import type { PropsDaSubAba } from "./AbaLeadTime";

const LOTE_DE_OPS = 300;

type Leitura = { estado: "nada" } | { estado: "lendo"; nome: string } | { estado: "falhou"; nome: string; mensagem: string } | { estado: "lida"; nome: string; planilha: Extract<PlanilhaLida, { ok: true }>; ms: number };

const ef = (n: number | null | undefined) => (n === null || n === undefined ? "" : n === 1 ? "1" : n === 0 ? "0" : "0,5");
const TOM: Record<CausaDaDiferenca, "bom" | "ruim" | "espera" | "neutro" | "cliente"> = {
  igual: "bom",
  aprovada_vs_produzida: "espera",
  qtd_op_diferente: "espera",
  dt_real_diferente: "espera",
  dt_reneg_diferente: "espera",
  sem_dt_reneg: "espera",
  plataforma_nao_julga: "neutro",
  op_so_na_planilha: "cliente",
  op_fora_da_planilha: "cliente",
  outra: "ruim",
};

async function lerArquivo(arquivo: File): Promise<{ nome: string; linhas: unknown[][] }[]> {
  const buffer = await arquivo.arrayBuffer();
  const XLSX = await import("xlsx");
  const nomes = XLSX.read(buffer, { type: "array", bookSheets: true }).SheetNames;
  const alvo = nomes.find((n) => n.trim().toUpperCase() === ABA_DA_PLANILHA);
  const ler = alvo ? [alvo] : nomes.filter((n) => !/^CP0507$/i.test(n.trim()));
  const wb = XLSX.read(buffer, { type: "array", cellDates: false, sheets: ler });
  return ler.filter((n) => wb.Sheets[n]).map((nome) => ({ nome, linhas: XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: null }) as unknown[][] }));
}

export default function ReconciliacaoComAControladoria({ producao, hoje, periodo: recorte }: PropsDaSubAba) {
  const [leitura, setLeitura] = useState<Leitura>({ estado: "nada" });
  const [mesEscolhido, setPeriodo] = useState<string | null>(null);
  const [aprovadaPor, setAprovadaPor] = useState<OpcoesDaProducaoNaTela["aprovadaPor"]>(producao.aprovadaPor);
  const [plataforma, setPlataforma] = useState<{ chave: string; linhas: LinhaDaOp[]; erro: string | null } | null>(null);
  const [causa, setCausa] = useState<"diferentes" | "todas" | CausaDaDiferenca>("diferentes");
  const [quantos, setQuantos] = useState(500);
  const calendario = useCalendario();
  const opcoes = useMemo(() => ({ ...producao, aprovadaPor }), [producao, aprovadaPor]);
  const comRecorte = temPeriodo(recorte);
  const resumo = useRota<CorpoDaProducao>(leitura.estado === "lida" ? urlDaProducao(opcoes, extraDoPeriodo(recorte)) : null);

  async function carregar(arquivo: File | undefined) {
    if (!arquivo) return;
    setLeitura({ estado: "lendo", nome: arquivo.name });
    setPlataforma(null);
    const t0 = Date.now();
    try {
      const abas = await lerArquivo(arquivo);
      const p = lerPlanilhaDaControladoria(abas);
      if (!p.ok) return setLeitura({ estado: "falhou", nome: arquivo.name, mensagem: p.mensagem });
      setLeitura({ estado: "lida", nome: arquivo.name, planilha: p, ms: Date.now() - t0 });
      setPeriodo(p.periodos[0]?.periodo ?? null);
    } catch (e) {
      setLeitura({ estado: "falhou", nome: arquivo.name, mensagem: e instanceof Error ? e.message : "Não consegui ler o arquivo." });
    }
  }

  const planilha = leitura.estado === "lida" ? leitura.planilha : null;

  const mesesDaPlanilha = useMemo(() => {
    const todos = planilha?.periodos.slice(0, 24) ?? [];
    if (!comRecorte || recorte.por !== "pedido") return todos;
    const cruzam = todos.filter((p) => mesNoPeriodo(mesIso(p.periodo), recorte));
    return cruzam.length ? cruzam : todos;
  }, [planilha, comRecorte, recorte]);
  const periodo = mesEscolhido && mesesDaPlanilha.some((p) => p.periodo === mesEscolhido) ? mesEscolhido : mesesDaPlanilha[0]?.periodo ?? null;
  const chave = planilha && periodo ? `${periodo}|${aprovadaPor}|${leitura.estado === "lida" ? leitura.nome : ""}` : null;
  useEffect(() => {
    if (!planilha || !periodo || !chave) return;
    let vivo = true;
    (async () => {
      const doMes = await buscarComMemoria<CorpoDaProducao>(urlDaProducao(opcoes, { visao: "ops", mes: mesIso(periodo), limite: 8000 }));
      if (!vivo) return;
      if (!doMes.ok || !doMes.dados.ok) {
        setPlataforma({ chave, linhas: [], erro: doMes.ok ? (doMes.dados as { mensagem?: string }).mensagem ?? "sem retrato da produção ainda" : doMes.mensagem });
        return;
      }
      const linhas = [...((doMes.dados as RespostaDaProducao).ops ?? [])];
      const tem = new Set(linhas.map((l) => l.op));
      const faltam = [...new Set(planilha.linhas.filter((l) => l.periodo === periodo && !tem.has(l.op)).map((l) => l.op))];
      for (let i = 0; i < faltam.length; i += LOTE_DE_OPS) {
        const r = await buscarComMemoria<CorpoDaProducao>(urlDaProducao(opcoes, { visao: "ops", ops: faltam.slice(i, i + LOTE_DE_OPS).join(","), limite: 8000 }));
        if (!vivo) return;
        if (r.ok && r.dados.ok) linhas.push(...((r.dados as RespostaDaProducao).ops ?? []));
      }
      if (vivo) setPlataforma({ chave, linhas, erro: null });
    })();
    return () => {
      vivo = false;
    };
  }, [planilha, periodo, chave, opcoes]);

  const feriadosDaPlanilha = useMemo(() => calendarioDaPlanilha(calendario.feriados.some((f) => f.origem === "planilha_controladoria") ? calendario.feriados : undefined), [calendario.feriados]);

  const recortadas = useMemo(() => {
    if (!planilha) return null;
    const lp = plataforma && plataforma.chave === chave && !plataforma.erro ? plataforma.linhas : [];
    if (!comRecorte) return { planilha: planilha.linhas, plataforma: lp };
    const dentro = (d: string | null | undefined) => !!d && (!recorte.de || d.slice(0, 10) >= recorte.de) && (!recorte.ate || d.slice(0, 10) <= recorte.ate);
    const daOp = (l: LinhaDaOp) => (recorte.por === "pedido" ? l.emissao : producao.dataPcp === "primeira" ? l.pcp.primeira : l.pcp.ultima);
    const daPlanilha = (s: LinhaDaPlanilha) => (recorte.por === "pedido" ? s.emissao : s.dtReneg);
    const porOp = new Map(lp.map((l) => [l.op, l]));
    const passa = (op: string, s?: LinhaDaPlanilha) => {
      const l = porOp.get(op);
      return dentro(l ? daOp(l) : s ? daPlanilha(s) : null);
    };
    return { planilha: planilha.linhas.filter((s) => passa(s.op, s)), plataforma: lp.filter((l) => passa(l.op)) };
  }, [planilha, plataforma, chave, comRecorte, recorte, producao.dataPcp]);

  const conferencia = useMemo(() => (recortadas && periodo ? conferirFormulas(recortadas.planilha.filter((l) => l.periodo === periodo), feriadosDaPlanilha) : null), [recortadas, periodo, feriadosDaPlanilha]);
  const resultado = useMemo(
    () => (recortadas && periodo && plataforma && plataforma.chave === chave && !plataforma.erro ? reconciliar(recortadas.planilha, recortadas.plataforma, periodo, feriadosDaPlanilha) : null),
    [recortadas, periodo, plataforma, chave, feriadosDaPlanilha]
  );
  const r = resumo.r?.ok && resumo.r.dados.ok ? (resumo.r.dados as RespostaDaProducao) : null;
  const doMes = periodo && r ? { rep: agregarReplica(r.replica.meses, new Set([mesIso(periodo)])), cor: agregarCorrigida(r.corrigida.meses, new Set([mesIso(periodo)])) } : null;
  const lista = useMemo(() => (resultado ? resultado.ops.filter((o) => (causa === "todas" ? true : causa === "diferentes" ? o.causa !== "igual" : o.causa === causa)) : []), [resultado, causa]);

  function exportar() {
    if (!resultado) return;
    const linhas: Celula[][] = resultado.ops.map((o) => [
      o.op, ROTULO_DA_CAUSA[o.causa], o.notas.join("; "), o.linha?.descricao ?? o.planilha?.descricao ?? null,
      o.planilha?.qtdOp ?? null, o.planilha?.aprovada ?? null, o.planilha?.dtReneg ?? null, o.planilha?.dtReal ?? null, o.planilha?.emissao ?? null, o.eficaciaPlanilha,
      o.plataforma?.qtdOp ?? null, o.plataforma ? Math.round(o.plataforma.aprovada * 10) / 10 : null, o.plataforma?.dtReneg ?? null, o.plataforma?.dtReal ?? null, o.plataforma?.emissao ?? null, o.eficaciaPlataforma,
      o.linha?.fontes.aprovada ?? null, o.linha?.fontes.ultima ?? null,
    ]);
    baixarPlanilha(
      `reconciliacao-indicador oficial-${periodo}-${hoje}`,
      ["OP", "Causa", "Diferenças de campo", "Descrição", "Planilha: Qtd. OP", "Planilha: aprovada", "Planilha: Dt. Reneg", "Planilha: Dt. Real", "Planilha: emissão", "Planilha: eficácia", "Plataforma: Qtd. OP", "Plataforma: aprovada", "Plataforma: Dt. Reneg", "Plataforma: Dt. Real", "Plataforma: emissão", "Plataforma: eficácia", "Fonte da aprovada", "Fonte da Dt. Reneg"],
      linhas,
      "Reconciliação"
    );
  }

  return (
    <div className="space-y-4">
      <LegendaDoPeriodo
        periodo={recorte}
        lado="producao"
        dataPcp={producao.dataPcp}
        semPeriodo="sem filtro de data: o mês inteiro escolhido na planilha (o PERIODO, mês da emissão)."
      />
      {comRecorte && (
        <p className="text-[11px] text-slate-400">
          Na comparação, só entram as OPs do mês da planilha com a data dentro do período; a OP que só a planilha tem usa a {recorte.por === "pedido" ? "emissão" : "Dt. Reneg"} dela.
        </p>
      )}
      <Secao
        titulo="Carregar a planilha do indicador oficial"
        explica={`O arquivo "Eficacia e Lead Time - Industria" (o do ano ou o do mês). A plataforma lê só a aba BD, no seu navegador: nada é gravado nem enviado. Depois escolha o mês (o PERIODO da planilha, o mês da emissão).`}
      >
        <div className="flex flex-wrap items-center gap-3">
          <input type="file" accept=".xlsx,.xlsm,.xls" onChange={(e) => carregar(e.target.files?.[0])} className="text-sm" />
          {leitura.estado === "lendo" && <span className="text-xs text-slate-500">lendo {leitura.nome}… (o arquivo do ano tem uma aba oculta pesada; a leitura pula ela)</span>}
          {leitura.estado === "lida" && (
            <span className="text-xs text-slate-500">
              {leitura.nome}: aba {leitura.planilha.aba}, {int(leitura.planilha.linhas.length)} OPs em {(leitura.ms / 1000).toFixed(1)} s{leitura.planilha.ignoradas ? `, ${int(leitura.planilha.ignoradas)} linhas sem OP ou sem data ignoradas` : ""}.
            </span>
          )}
        </div>
        {leitura.estado === "falhou" && <div className="mt-2"><Aviso tom="ruim" texto={`${leitura.nome}: ${leitura.mensagem}`} /></div>}
        {planilha && (
          <div className="mt-3 space-y-2">
            {planilha.avisos.map((a) => (
              <Aviso key={a} tom="atencao" texto={a} />
            ))}
            <Escolha rotulo="mês (PERIODO)" valor={periodo ?? ""} mudar={(v) => { setPeriodo(v); setQuantos(500); }} opcoes={mesesDaPlanilha.map((p) => ({ id: p.periodo, rotulo: `${mesBr(p.periodo)} (${p.ops})` }))} />
            <Escolha
              rotulo="aprovada da plataforma"
              valor={aprovadaPor}
              mudar={setAprovadaPor}
              opcoes={[
                { id: "ti", rotulo: "produzida − refugada (ti)" },
                { id: "refugo_operacao", rotulo: "produzida − refugo das operações" },
                { id: "estoque", rotulo: "aprovada pelo estoque" },
                { id: "produzida", rotulo: "produzida" },
              ]}
            />
          </div>
        )}
      </Secao>

      {planilha && periodo && (
        <Secao titulo={`O mês de ${mesBr(periodo)}: as duas eficácias`} explica="A da planilha (o que o Excel calculou), a da plataforma nas MESMAS OPs, e a da plataforma no universo inteiro do mês (todas as OPs de produto acabado terminadas), réplica e corrigida.">
          {!plataforma || plataforma.chave !== chave ? (
            <p className="py-6 text-center text-sm text-slate-400">Buscando as OPs da plataforma do mês e as que a planilha tem em outro mês…</p>
          ) : plataforma.erro ? (
            <Aviso tom="atencao" texto={`Não deu para buscar as OPs da plataforma: ${plataforma.erro}`} />
          ) : resultado ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                <Indicador titulo="Planilha do indicador oficial" valor={pct(resultado.eficaciaPlanilha)} base={`${int(resultado.opsNaPlanilha)} OPs no mês${comRecorte ? " e no período" : ""}`} significa="Soma da EFICACIA ÷ OPs, como a aba Indicadores." />
                <Indicador titulo="Plataforma nas mesmas OPs" valor={pct(resultado.eficaciaPlataformaMesmasOps)} base={`${int(resultado.opsJulgadasNasDuas)} OPs julgadas nas duas`} significa="A réplica, com os dados do ERP, só nas OPs que a planilha tem." />
                <Indicador titulo="Plataforma, universo do mês (réplica)" valor={pct(doMes?.rep.eficacia)} base={doMes ? `${int(doMes.rep.ops)} OPs${comRecorte ? " no período" : ""}` : "lendo o resumo"} significa="As mesmas fórmulas sobre todas as OPs de produto acabado terminadas emitidas no mês, lotes parciais e pequenas incluídas." />
                <Indicador titulo="Corrigida do mês" valor={pct(doMes?.cor.eficacia)} base={doMes ? `${int(doMes.cor.comData)} OPs julgadas` : "lendo o resumo"} significa="Primeira data do PCP, sem degrau, OP sem data fora." />
              </div>
              {conferencia && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  As fórmulas da planilha refeitas sobre as colunas DELA: {int(conferencia.eficaciaIgual)} de {int(conferencia.conferidas)} com a mesma EFICACIA e {int(conferencia.leadTimeIgual)} com o mesmo LEAD TIME
                  {conferencia.diferentes.length ? ` (diferentes: ${conferencia.diferentes.slice(0, 5).map((d) => `OP ${d.op} ${ef(d.planilha)} × ${ef(d.refeita)}`).join("; ")})` : ""}. É a prova de que a plataforma entende a régua; a diferença que sobra é de DADO.
                </p>
              )}
              <ContagemDasCausas contagem={resultado.contagem} escolher={(c) => { setCausa(c); setQuantos(500); }} />
              <FontesQueBatem r={resultado.fontesQueBatem} />
            </div>
          ) : null}
        </Secao>
      )}

      {resultado && (
        <Secao
          titulo="OP a OP"
          explica="A planilha à esquerda, a plataforma à direita, e a causa de cada diferença."
          acoes={
            <button type="button" className={botao("calmo", "pequeno")} onClick={exportar}>
              Excel ({int(resultado.ops.length)} OPs)
            </button>
          }
        >
          <Escolha
            rotulo="mostrar"
            valor={causa}
            mudar={(v) => { setCausa(v); setQuantos(500); }}
            opcoes={[{ id: "diferentes", rotulo: "só as diferentes" }, { id: "todas", rotulo: "todas" }, ...(Object.keys(ROTULO_DA_CAUSA) as CausaDaDiferenca[]).filter((c) => resultado.contagem[c] > 0).map((c) => ({ id: c, rotulo: `${ROTULO_DA_CAUSA[c]} (${resultado.contagem[c]})` }))]}
          />
          <div className="mt-2 overflow-x-auto">
            <Ordenavel linhas={lista} ordemNatural="da planilha" valorDe={(o, k) => (k === "causa" ? ROTULO_DA_CAUSA[o.causa] : k === "efP" ? o.eficaciaPlanilha : k === "efX" ? o.eficaciaPlataforma : (o as unknown as Record<string, unknown>)[k])}>
              {(o) => (
                <table className="w-full min-w-[1240px] text-sm">
                  <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <tr>
                      <ThOrdenavel {...o.cabecalho("op")} className="py-1.5 pr-2">OP</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("causa", true)} className="py-1.5 pr-2">Causa</ThOrdenavel>
                      <th className="py-1.5 pr-2 text-left uppercase">Planilha (OP, aprovada, Dt. Reneg, Dt. Real)</th>
                      <ThOrdenavel {...o.cabecalho("efP")} alinhamento="direita" className="py-1.5 pr-2">Eficácia planilha</ThOrdenavel>
                      <th className="py-1.5 pr-2 text-left uppercase">Plataforma (OP, aprovada, Dt. Reneg, Dt. Real)</th>
                      <ThOrdenavel {...o.cabecalho("efX")} alinhamento="direita" className="py-1.5 pr-2">Eficácia plataforma</ThOrdenavel>
                      <th className="py-1.5 text-left uppercase">Diferenças</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.slice(0, quantos).map((x) => (
                      <tr key={`${x.op}-${x.causa}`} className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800/60">
                        <td className="py-1.5 pr-2 font-mono text-xs">
                          {x.op}
                          <div className="max-w-[12rem] truncate font-sans text-[11px] text-slate-400">{x.linha?.descricao ?? x.planilha?.descricao}</div>
                        </td>
                        <td className="py-1.5 pr-2">
                          <Chip rotulo={ROTULO_DA_CAUSA[x.causa]} tom={TOM[x.causa]} title={EXPLICA_A_CAUSA[x.causa]} />
                        </td>
                        <td className="py-1.5 pr-2 text-xs tabular-nums">
                          {x.planilha ? `${dec(x.planilha.qtdOp)} · ${dec(x.planilha.aprovada)} · ${dataCurta(x.planilha.dtReneg, "vazia")} · ${dataCurta(x.planilha.dtReal)}` : <span className="text-slate-400">não está na planilha</span>}
                        </td>
                        <td className="py-1.5 pr-2 text-right font-semibold tabular-nums">{ef(x.eficaciaPlanilha)}</td>
                        <td className="py-1.5 pr-2 text-xs tabular-nums">
                          {x.plataforma ? `${dec(x.plataforma.qtdOp)} · ${dec(x.plataforma.aprovada)} · ${dataCurta(x.plataforma.dtReneg, "vazia")} · ${dataCurta(x.plataforma.dtReal)}` : <span className="text-slate-400">{x.linha ? `${x.linha.estado}: a réplica não julga` : "não está no retrato"}</span>}
                        </td>
                        <td className="py-1.5 pr-2 text-right font-semibold tabular-nums">{ef(x.eficaciaPlataforma)}</td>
                        <td className="py-1.5 text-xs text-slate-500 dark:text-slate-400">{x.notas.join("; ")}</td>
                      </tr>
                    ))}
                    {lista.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-sm text-slate-400">Nenhuma OP nesta causa.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
          <MaisLinhas mostrando={quantos} total={lista.length} mais={() => setQuantos((q) => q + 500)} />
        </Secao>
      )}
    </div>
  );
}

function ContagemDasCausas({ contagem, escolher }: { contagem: Record<CausaDaDiferenca, number>; escolher: (c: CausaDaDiferenca) => void }) {
  const linhas = (Object.keys(ROTULO_DA_CAUSA) as CausaDaDiferenca[]).map((c) => ({ causa: c, rotulo: ROTULO_DA_CAUSA[c], n: contagem[c], explica: EXPLICA_A_CAUSA[c] }));
  return (
    <div className="overflow-x-auto">
      <Ordenavel linhas={linhas} ordemNatural="das causas">
        {(o) => (
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <ThOrdenavel {...o.cabecalho("rotulo", true)} className="py-1.5 pr-2">Causa</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("n")} alinhamento="direita" className="py-1.5 pr-2">OPs</ThOrdenavel>
                <th className="py-1.5 text-left uppercase">O que é</th>
              </tr>
            </thead>
            <tbody>
              {o.linhas.map((l) => (
                <tr key={l.causa} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                  <td className="py-1.5 pr-2">
                    <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => escolher(l.causa)} disabled={!l.n}>
                      <Chip rotulo={l.rotulo} tom={TOM[l.causa]} />
                    </button>
                  </td>
                  <td className={`py-1.5 pr-2 text-right font-semibold tabular-nums ${l.causa === "outra" && l.n ? "text-rose-700 dark:text-rose-400" : ""}`}>{int(l.n)}</td>
                  <td className="py-1.5 text-xs text-slate-500 dark:text-slate-400">{l.explica}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Ordenavel>
    </div>
  );
}

function FontesQueBatem({ r }: { r: ReturnType<typeof reconciliar>["fontesQueBatem"] }) {
  const ROT: Record<string, string> = {
    tiMenosRefugada: "produzida − refugada (ti_ord-prod)",
    produzidaMenosRefugoOperacao: "produzida − refugo das operações",
    estoque: "aprovada pelo estoque",
    produzida: "produzida (com refugo)",
    ultimaEntrada: "última entrada no estoque",
    ultimaEntradaAprovada: "última entrada aprovada",
    fimOperacao: "fim da última operação",
    fimRevisao: "fim na revisão final",
    terminoOrdProd: "Data Término (f_ord_prod)",
    ultimoMovimentoTi: "último movimento (ti_ord-prod)",
    ultimaDoPcp: "última data do PCP (a da plataforma)",
    primeiraDoPcp: "primeira data do PCP",
    prazoErp: "prazo atual do ERP",
  };
  const linhas = [
    ...Object.entries(r.aprovada).map(([k, n]) => ({ id: `a-${k}`, coluna: "Qtd. Prod Ap", candidata: ROT[k] ?? k, n })),
    ...Object.entries(r.fim).map(([k, n]) => ({ id: `f-${k}`, coluna: "Dt. Real", candidata: ROT[k] ?? k, n })),
    ...Object.entries(r.dtReneg).map(([k, n]) => ({ id: `r-${k}`, coluna: "Dt. Reneg", candidata: ROT[k] ?? k, n })),
  ].map((l) => ({ ...l, pct: r.base ? (l.n / r.base) * 100 : null }));
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">Qual coluna do ERP é a da planilha? (nas {int(r.base)} OPs casadas)</p>
      <div className="overflow-x-auto">
        <Ordenavel linhas={linhas} ordemNatural="da coluna">
          {(o) => (
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <ThOrdenavel {...o.cabecalho("coluna", true)} className="py-1.5 pr-2">Coluna da planilha</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("candidata", true)} className="py-1.5 pr-2">Candidata no ERP</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("n")} alinhamento="direita" className="py-1.5 pr-2">Iguais</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("pct")} alinhamento="direita" className="py-1.5">%</ThOrdenavel>
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((l) => (
                  <tr key={l.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                    <td className="py-1 pr-2 text-xs">{l.coluna}</td>
                    <td className="py-1 pr-2 text-xs">{l.candidata}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">{int(l.n)}</td>
                    <td className="py-1 text-right tabular-nums">{pct(l.pct, "")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Ordenavel>
      </div>
      <p className="mt-1 text-[11px] text-slate-400">Quantidade igual com 0,5 pç de folga; data, no mesmo dia. A candidata que bate na maioria é a que a régua deve usar (Ajustes das réguas, aprovada).</p>
    </div>
  );
}

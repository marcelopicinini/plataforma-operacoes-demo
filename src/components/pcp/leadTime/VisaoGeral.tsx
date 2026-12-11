"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Secao, ThOrdenavel } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import type { FamiliaDoCliente } from "@/lib/dw/cumprimento";
import type { RespostaDaProducao, RespostaDoCliente } from "@/lib/leadTime/contrato";
import { agregarCorrigida, agregarReplica, clienteNoPeriodo, explicarDiferenca, mesIso, mesesAte } from "@/lib/leadTime/tela";
import { NOME_DO_NO_PRAZO, regraDoNoPrazo } from "@/lib/leadTime/cliente";
import {
  AvisosDoDado,
  Escolha,
  EstadoDaLeitura,
  IdadeDoRetrato,
  Indicador,
  LegendaDoPeriodo,
  SemRetrato,
  avisoDasFalhas,
  dec,
  extraDoCliente,
  extraDoPeriodo,
  familiasDoEscopo,
  int,
  mesBr,
  pct,
  temPeriodo,
  tomDoPercentual,
  urlDaProducao,
  urlDoCliente,
  useRota,
  type CorpoDaProducao,
  type EscopoDoLeadTime,
} from "./comum";
import type { PropsDaSubAba } from "./AbaLeadTime";

type Canal = "todos" | "venda_direta" | "distribuidora";

const COR = { f700: "#0d9488", f711: "#6366f1", replica: "#94a3b8", corrigida: "#0d9488" } as const;

export default function VisaoGeral({ producao, cliente, navegar, hoje, periodo, escopo }: PropsDaSubAba) {
  const extra = extraDoPeriodo(periodo);

  const cli = useRota<RespostaDoCliente>(urlDoCliente(cliente, extraDoCliente(periodo, escopo)));
  const prod = useRota<CorpoDaProducao>(urlDaProducao(producao, extra));
  const com711 = escopo === "tudo";
  const meses12 = useMemo(() => mesesAte(hoje, 12), [hoje]);
  const [canal, setCanal] = useState<Canal>("todos");
  const [metricaCliente, setMetricaCliente] = useState<"noPrazo" | "completo" | "otif" | "eficacia5050">("noPrazo");
  const [metricaProducao, setMetricaProducao] = useState<"eficacia" | "noPrazo" | "naQuantidade">("eficacia");

  const c = cli.r?.ok ? cli.r.dados : null;
  const p = prod.r?.ok && prod.r.dados.ok ? (prod.r.dados as RespostaDaProducao) : null;
  const comPeriodo = temPeriodo(periodo);

  const meses = useMemo(() => {
    if (!comPeriodo) return meses12;
    const todos = new Set<string>([...(c?.meses ?? []).map((g) => g.mes), ...(p?.corrigida.meses ?? []).map((m) => m.mes), ...(p?.replica.meses ?? []).map((m) => mesIso(m.periodo))]);
    return [...todos].filter(Boolean).sort();
  }, [comPeriodo, meses12, c, p]);
  const alvo = useMemo(() => new Set(meses), [meses]);

  const unicoMes = comPeriodo && p && p.corrigida.meses.length === 1 ? p.corrigida.meses[0].mes : null;

  const tendencia = useMemo(
    () =>
      meses.map((m) => {
        const s = new Set([m]);
        const f7 = c ? clienteNoPeriodo(c.meses, "700", s, canal).pct : null;
        const f1 = c ? clienteNoPeriodo(c.meses, "711", s, canal).pct : null;
        const rep = p ? agregarReplica(p.replica.meses, s) : null;
        const cor = p ? agregarCorrigida(p.corrigida.meses, s) : null;
        const mc = p?.corrigida.meses.find((x) => x.mes === m);
        return {
          mes: m,
          rotulo: mesBr(m),
          c700: f7?.[metricaCliente] ?? null,
          c711: f1?.[metricaCliente] ?? null,
          ot700: f7?.noPrazo ?? null,
          otif700: f7?.otif ?? null,
          ot711: f1?.noPrazo ?? null,
          otif711: f1?.otif ?? null,
          replica: rep ? rep[metricaProducao] : null,
          corrigida: cor ? cor[metricaProducao] : null,
          efRep: rep?.eficacia ?? null,
          efCor: cor?.eficacia ?? null,
          opsRep: rep?.ops ?? 0,
          ltMediana: mc?.leadTimeUteis.mediana ?? null,
          mesFechado: mc ? mc.mesFechado : null,
        };
      }),
    [meses, c, p, canal, metricaCliente, metricaProducao]
  );

  return (
    <div className="space-y-4">
      <LegendaDoPeriodo periodo={periodo} lado="ambos" escopo={escopo} dataPcp={producao.dataPcp} semPeriodo={`sem filtro de data, de ${mesBr(meses12[0])} a ${mesBr(meses12[11])}.`} />
      <div className="flex flex-wrap items-center gap-3">
        <Escolha rotulo="canal (cliente)" valor={canal} mudar={setCanal} opcoes={[
            { id: "todos", rotulo: "todos" },
            { id: "venda_direta", rotulo: "venda direta", title: "Pedidos implantados pelas analistas da venda direta." },
            { id: "distribuidora", rotulo: "distribuidora", title: "Pedidos implantados pelos demais (o canal de quem vendeu, não a família do item: o 711 é escolhido em Itens, na barra de cima)." },
          ]}
        />
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Na tendência, o mês do cliente é o da data comprometida (o atrasado em aberto conta no mês em que venceu); na produção, o mês é o da emissão da OP, como na planilha da
        indicador oficial.
      </p>

      <div className="grid gap-4 xl:grid-cols-2">
        <Secao titulo="Cumprimento ao cliente" explica={com711 ? "O item de pedido contra a data comprometida, pelas notas fiscais. O 700 (fabricado) e o 711 (revenda) são réguas separadas: nunca somadas." : "O item de pedido 700 (fabricado) contra a data comprometida, pelas notas fiscais."}>
          {cli.carregando || !cli.r || !cli.r.ok ? (
            <EstadoDaLeitura leitura={cli} oQue={com711 ? "a régua do cliente (o 711 é um ano de revenda e pode levar alguns segundos)" : "a régua do cliente"} titulo="Cumprimento ao cliente" />
          ) : (
            <BlocoDoCliente dados={cli.r.dados} alvo={alvo} canal={canal} escopo={escopo} recarregar={cli.recarregar} navegar={navegar} />
          )}
        </Secao>
        <Secao titulo="Cumprimento da produção" explica="A OP contra a data do PCP. A régua do indicador oficial refeita ao dia, e ao lado a corrigida. São a mesma OP olhada de dois jeitos: nunca somadas com o cliente.">
          <EstadoDaLeitura leitura={prod} oQue="a régua da produção" titulo="Cumprimento da produção" />
          {p && <BlocoDaProducao dados={p} alvo={alvo} unicoMes={unicoMes} recarregar={prod.recarregar} navegar={navegar} />}
        </Secao>
      </div>

      <Secao titulo={comPeriodo ? "Tendência no período" : "Tendência dos últimos 12 meses"} explica="O mesmo número, mês a mês. Mês sem base fica em branco no gráfico (nunca zero).">
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Ao cliente</span>
              <Escolha valor={metricaCliente} mudar={setMetricaCliente} opcoes={[{ id: "noPrazo", rotulo: "no prazo" }, { id: "completo", rotulo: "completo" }, { id: "otif", rotulo: "OTIF" }, { id: "eficacia5050", rotulo: "50/50" }]} />
            </div>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={tendencia} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} vertical={false} />
                  <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} />
                  <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11 }} width={52} />
                  <Tooltip {...TOOLTIP} formatter={(v) => pct(typeof v === "number" ? v : null)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="c700" name="700" stroke={COR.f700} strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />
                  {com711 && <Line type="monotone" dataKey="c711" name="711" stroke={COR.f711} strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Da produção</span>
              <Escolha valor={metricaProducao} mudar={setMetricaProducao} opcoes={[{ id: "eficacia", rotulo: "eficácia" }, { id: "noPrazo", rotulo: "no prazo" }, { id: "naQuantidade", rotulo: "na quantidade" }]} />
            </div>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={tendencia} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} vertical={false} />
                  <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} />
                  <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11 }} width={52} />
                  <Tooltip {...TOOLTIP} formatter={(v) => pct(typeof v === "number" ? v : null)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="replica" name="réplica do indicador oficial" stroke={COR.replica} strokeWidth={2} strokeDasharray="5 3" dot={{ r: 2 }} connectNulls={false} />
                  <Line type="monotone" dataKey="corrigida" name="corrigida" stroke={COR.corrigida} strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <Ordenavel linhas={tendencia} ordemNatural="do mês">
            {(o) => (
              <table className="w-full min-w-[820px] text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <ThOrdenavel {...o.cabecalho("mes", true)} className="py-1.5 pr-2">Mês</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("ot700")} alinhamento="direita" className="py-1.5 pr-2" title={`${NOME_DO_NO_PRAZO}, itens 700: ${regraDoNoPrazo(cliente)}`}>700 no prazo</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("otif700")} alinhamento="direita" className="py-1.5 pr-2">700 OTIF</ThOrdenavel>
                    {com711 && <ThOrdenavel {...o.cabecalho("ot711")} alinhamento="direita" className="py-1.5 pr-2" title={`${NOME_DO_NO_PRAZO}, itens 711: ${regraDoNoPrazo(cliente)}`}>711 no prazo</ThOrdenavel>}
                    {com711 && <ThOrdenavel {...o.cabecalho("otif711")} alinhamento="direita" className="py-1.5 pr-2">711 OTIF</ThOrdenavel>}
                    <ThOrdenavel {...o.cabecalho("opsRep")} alinhamento="direita" className="py-1.5 pr-2">OPs</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("efRep")} alinhamento="direita" className="py-1.5 pr-2">Réplica</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("efCor")} alinhamento="direita" className="py-1.5 pr-2">Corrigida</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("ltMediana")} alinhamento="direita" className="py-1.5 pr-2" title="Mediana da emissão ao fim da OP, em dias úteis com o calendário completo.">Lead time OP (mediana, úteis)</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("mesFechado")} className="py-1.5">Mês fechado?</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((t) => (
                    <tr key={t.mes} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                      <td className="py-1.5 pr-2 font-medium text-slate-800 dark:text-slate-100">{t.rotulo}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{pct(t.ot700, "")}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{pct(t.otif700, "")}</td>
                      {com711 && <td className="py-1.5 pr-2 text-right tabular-nums">{pct(t.ot711, "")}</td>}
                      {com711 && <td className="py-1.5 pr-2 text-right tabular-nums">{pct(t.otif711, "")}</td>}
                      <td className="py-1.5 pr-2 text-right tabular-nums text-slate-500">{t.opsRep ? int(t.opsRep) : ""}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{pct(t.efRep, "")}</td>
                      <td className="py-1.5 pr-2 text-right font-semibold tabular-nums">{pct(t.efCor, "")}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{t.ltMediana === null ? "" : dec(t.ltMediana)}</td>
                      <td className="py-1.5 text-xs text-slate-500">{t.mesFechado === null ? "" : t.mesFechado ? "sim" : "não, há OP aberta"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      </Secao>
    </div>
  );
}

function BlocoDoCliente({
  dados,
  alvo,
  canal,
  escopo,
  recarregar,
  navegar,
}: {
  dados: RespostaDoCliente;
  alvo: ReadonlySet<string>;
  canal: Canal;
  escopo: EscopoDoLeadTime;
  recarregar: () => void;
  navegar: PropsDaSubAba["navegar"];
}) {
  const falhas = dados.familias.flatMap((f) => (f.ok ? f.falhas.map((x) => `${f.familia}: ${x}`) : []));
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-0.5">
        {dados.familias.map((f) => (
          <IdadeDoRetrato key={f.familia} rotulo={`Itens ${f.familia}`} lidoEm={f.ok ? f.lidoEm : null} corpo={f} recarregar={recarregar} />
        ))}
      </div>
      <AvisosDoDado avisos={[dados.calendario.aviso, dados.cadastro.aviso, ...dados.elos.avisos, avisoDasFalhas(falhas, "nos itens")]} />
      {(familiasDoEscopo(escopo) as FamiliaDoCliente[]).map((fam) => {
        const f = dados.familias.find((x) => x.familia === fam);
        if (!f || !f.ok) {
          return <SemRetrato key={fam} titulo={`Item ${fam}: sem retrato ainda`} mensagem={f && !f.ok ? f.mensagem : "A rota não trouxe esta família."} oQueFazer={f && !f.ok ? f.oQueFazer : undefined} />;
        }
        const { contagem: k, pct: x } = clienteNoPeriodo(dados.meses, fam, alvo, canal);
        return (
          <div key={fam} className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Item {fam} {fam === "700" ? "(fabricado)" : "(revenda)"} <span className="text-xs font-normal text-slate-400">· {int(k.itens)} itens no período, {int(k.julgados)} julgados</span>
            </h3>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Indicador titulo={NOME_DO_NO_PRAZO} valor={pct(x.noPrazo)} tom={tomDoPercentual(x.noPrazo)} base={`${int(k.noPrazo)} de ${int(k.julgados)} julgados`} significa={regraDoNoPrazo(dados.opcoes)} />
              <Indicador titulo="Completo" valor={pct(x.completo)} tom={tomDoPercentual(x.completo)} base={`${int(k.completos)} de ${int(k.comQuantidade)} com quantidade`} significa="O faturado até a data ficou entre o mínimo e o máximo que o cliente aceita." />
              <Indicador titulo="OTIF" valor={pct(x.otif)} tom={tomDoPercentual(x.otif)} base={`${int(k.otif)} de ${int(k.comQuantidade)}`} significa="No prazo e completo ao mesmo tempo: o item que o cliente recebeu do jeito combinado." />
              <Indicador titulo="Eficácia 50/50" valor={pct(x.eficacia5050)} tom={tomDoPercentual(x.eficacia5050)} base="(no prazo + completo) ÷ 2" significa="A lógica do indicador oficial (metade data, metade quantidade) aplicada ao pedido do cliente." />
            </div>
            <ul className="grid gap-x-4 gap-y-0.5 text-xs text-slate-600 sm:grid-cols-2 dark:text-slate-300">
              <li>
                Começou a receber até a data (o número das telas antigas): <strong>{pct(x.primeiraNotaAteAData)}</strong>{" "}
                <span className="text-slate-400">({int(k.primeiraNotaAteAData)} de {int(k.comPrimeiraNota)}, sem folga)</span>
              </li>
              <li>
                Atrasados: <strong>{int(k.atrasados)}</strong>, dos quais <strong>{int(k.atrasoDeUmDiaUtil)}</strong> por exatamente 1 dia útil; atraso médio {x.atrasoMedioUteis === null ? "sem atraso" : `${dec(x.atrasoMedioUteis)} dias úteis`}
              </li>
              <li>
                Vencidos ainda em aberto (contam como atrasados): <strong className={k.emAbertoVencidos ? "text-rose-700 dark:text-rose-400" : ""}>{int(k.emAbertoVencidos)}</strong>
              </li>
              <li>
                Pedida igualada à atendida pelo ERP: <strong>{int(k.pedidaAjustada)}</strong> <span className="text-slate-400">(o completo delas não mede nada)</span>
              </li>
              <li className="sm:col-span-2 text-slate-500 dark:text-slate-400">
                Fora da conta: {int(k.aVencer)} a vencer, {int(k.semData)} sem data, {int(k.semNota)} saídos sem nota casada, {int(k.remessa ?? 0)} de remessa ou amostra (sem nota de venda), {int(k.cancelados)} cancelados.{" "}
                <button type="button" className="underline hover:text-teal-600" onClick={() => navegar("pedidos", { familia: fam, estado: "atrasados" })}>
                  ver os atrasados
                </button>
              </li>
            </ul>
          </div>
        );
      })}
      <p className="text-[11px] text-slate-400">
        Data julgada: {dados.opcoes.data === "atual" ? "a atual do pedido ([Data Entrega Item], renegociação incluída)" : "a Data Entrada Origem (candidata a original, a confirmar)"}. Folga e tolerância: as de cada
        cliente ({int(dados.cadastro.clientes)} cadastrados){dados.cadastro.comReguaDeEntrega ? "" : "; sem a migração 205, todos seguem o padrão da casa"}.
      </p>
    </div>
  );
}

function BlocoDaProducao({ dados, alvo, unicoMes, recarregar, navegar }: { dados: RespostaDaProducao; alvo: ReadonlySet<string>; unicoMes: string | null; recarregar: () => void; navegar: PropsDaSubAba["navegar"] }) {
  const rep = agregarReplica(dados.replica.meses, alvo);
  const cor = agregarCorrigida(dados.corrigida.meses, alvo);
  const mes = unicoMes ? dados.corrigida.meses.find((m) => m.mes === unicoMes) : null;
  const frase = explicarDiferenca(rep, cor, { dataPcp: dados.opcoes.dataPcp, incluirLoteParcial: dados.opcoes.incluirLoteParcial, incluirPequenas: dados.opcoes.incluirPequenas });
  return (
    <div className="space-y-3">
      <IdadeDoRetrato rotulo="OPs de produto acabado" lidoEm={dados.lidoEm} corpo={dados} recarregar={recarregar} />
      <AvisosDoDado avisos={[dados.calendario.aviso, avisoDasFalhas(dados.falhas, "nas OPs"), dados.fotos.erro ? `As fotos do TXT da programação não foram lidas (${dados.fotos.erro}): a data do PCP cai na renegociação do ERP ou no prazo.` : null]} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Réplica do indicador oficial</h3>
          <Indicador titulo="Eficácia (réplica)" valor={pct(rep.eficacia)} tom={tomDoPercentual(rep.eficacia)} base={`${int(rep.ops)} OPs terminadas · ${int(rep.semDtReneg)} sem Dt. Reneg`} significa="As fórmulas da planilha, exatamente: (% no prazo contra a ÚLTIMA data do PCP + % na quantidade aprovada ≥ 95% − 20 pç) ÷ 2." />
          <div className="grid grid-cols-2 gap-2">
            <Indicador titulo="No prazo" valor={pct(rep.noPrazo)} significa="Fim real até a última data do PCP; sem data vale zero." />
            <Indicador titulo="Na quantidade" valor={pct(rep.naQuantidade)} significa="Aprovada ≥ OP × 95% − 20 pç (até 21 pç, a OP inteira)." />
          </div>
          <p className="text-[11px] text-slate-400">Lead time médio: {rep.leadTimeMedio === null ? "sem base" : `${dec(rep.leadTimeMedio, 2)} dias úteis`} (da emissão à véspera do fim, aba Feriados).</p>
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Corrigida</h3>
          <Indicador titulo="Eficácia (corrigida)" valor={pct(cor.eficacia)} tom={tomDoPercentual(cor.eficacia)} base={`${int(cor.comData)} OPs julgadas · ${int(cor.semData)} sem data do PCP, fora`} significa={`No prazo contra a ${dados.opcoes.dataPcp === "primeira" ? "PRIMEIRA" : "última"} data do PCP, quantidade sem degrau, OP sem data fora do julgamento.`} />
          <div className="grid grid-cols-2 gap-2">
            <Indicador titulo="No prazo" valor={pct(cor.noPrazo)} significa={`Fim real até a ${dados.opcoes.dataPcp === "primeira" ? "primeira" : "última"} data que o PCP deu.`} />
            <Indicador titulo="Na quantidade" valor={pct(cor.naQuantidade)} significa="Aprovada ≥ máx(OP × 95% − 20 pç; 50% da OP)." />
          </div>
          <p className="text-[11px] text-slate-400">
            {int(cor.renegociadas)} OPs com a data do PCP trocada, {int(cor.empurradasAteOFim)} empurradas até o dia do fim.
            {mes ? ` Lead time do mês: mediana ${dec(mes.leadTimeUteis.mediana)} dias úteis (${dec(mes.leadTimeCorridos.mediana)} corridos).` : ""}
            {cor.mesesAbertos.length ? ` Ainda com OP aberta (o número muda): ${cor.mesesAbertos.map(mesBr).join(", ")}.` : ""}
          </p>
        </div>
      </div>
      <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:bg-slate-900 dark:text-slate-200">{frase}</p>
      <p className="text-[11px] text-slate-400">As duas réguas rodam sobre todas as OPs de produto acabado terminadas no período.</p>
    </div>
  );
}

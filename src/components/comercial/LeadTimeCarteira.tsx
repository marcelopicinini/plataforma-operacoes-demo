"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import EstadoDoErp from "@/components/ui/EstadoDoErp";
import Ordenavel from "@/components/ui/Ordenavel";
import { Carregando, Cartao, Chip, Secao, ThOrdenavel, botao, botaoMiudo } from "@/components/ui/base";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { dataBr, dataHoraBr, inteiro } from "@/lib/formato";
import { baixarPlanilha } from "@/lib/pcp/exportarPlanilha";
import { DEFINICAO_DIAS_UTEIS } from "@/lib/datas/diasUteis";
import {
  CORTE_CENSURA_DIAS,
  semanaDe,
  somarDias,
  type AnaliseLtCarteira,
  type FaixaDeCarteira,
  type OpComCarteira,
  type RespostaLtCarteira,
} from "@/lib/pcp/leadTimeCarteira";

const COR = {
  lead: "#0d9488",
  cinza: "#94a3b8",
  media: "#115e59",
  carteira: "#d97706",
};

const decimal = (n: number | null | undefined, casas = 1) =>
  n === null || n === undefined || !Number.isFinite(n) ? "sem dado" : n.toLocaleString("pt-BR", { maximumFractionDigits: casas });
const emDias = (n: number | null | undefined) => (n === null || n === undefined ? "sem dado" : `${decimal(n)} ${Math.abs(n) === 1 ? "dia" : "dias"}`);

const emCorridos = (n: number | null | undefined) => (n === null || n === undefined ? "sem dado" : `${decimal(n)} ${Math.abs(n) === 1 ? "dia corrido" : "dias corridos"}`);
const emUteis = (n: number | null | undefined) => (n === null || n === undefined ? "sem dado" : `${decimal(n)} ${Math.abs(n) === 1 ? "dia útil" : "dias úteis"}`);
const mil = (m: number) => `${(m / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil m`;
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function rotuloDaFaixa(f: FaixaDeCarteira): string {
  if (f.de === null && f.ate === null) return "toda carteira";
  if (f.de === null) return `abaixo de ${mil(f.ate as number)}`;
  if (f.ate === null) return `${mil(f.de)} ou mais`;
  return `${mil(f.de)} a ${mil(f.ate)}`;
}

function dataExcel(iso: string | null | undefined): Date | null {
  return iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? new Date(`${iso.slice(0, 10)}T12:00:00`) : null;
}

type Fonte = "dw" | "previa";

export default function LeadTimeCarteira() {
  const [dados, setDados] = useState<RespostaLtCarteira | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [escolhida, setEscolhida] = useState<Fonte | null>(null);
  const [eixo, setEixo] = useState<"inicio" | "fim">("inicio");

  const [regua, setRegua] = useState<"corridos" | "uteis">("corridos");
  const [baixando, setBaixando] = useState(false);

  const carregar = useCallback(async () => {
    setFalha(null);
    try {
      const r = await fetch("/api/pcp/lead-time-carteira");
      if (!r.ok) {
        setFalha(`A rota respondeu ${r.status}.`);
        return;
      }
      setDados((await r.json()) as RespostaLtCarteira);
    } catch (e) {
      setFalha(`Não consegui falar com a rota: ${(e as Error).message}`);
    }
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    carregar();
  }, [carregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const dw = dados?.dw.ok ? dados.dw : null;
  const previa = dados?.previa.ok ? dados.previa : null;
  const fonte: Fonte | null = escolhida === "dw" && dw ? "dw" : escolhida === "previa" && previa ? "previa" : dw ? "dw" : previa ? "previa" : null;
  const atual: { analise: AnaliseLtCarteira; ops: OpComCarteira[] } | null = fonte === "dw" ? dw : fonte === "previa" ? previa : null;

  const semanas = useMemo(() => {
    if (!atual) return [];
    const pontos = eixo === "inicio" ? atual.analise.porSemanaInicio : atual.analise.porSemanaFim;
    return pontos.map((p) => {
      const med = regua === "uteis" ? p.medianaUteis : p.mediana;
      const mm = regua === "uteis" ? p.mediaMovelUteis : p.mediaMovel;
      return {
        semana: ddmm(p.semana),
        mediana: p.censurada ? null : med,
        medianaCinza: p.censurada ? med : null,
        mediaMovel: mm === null || mm === undefined ? null : Math.round(mm * 10) / 10,
        carteira: p.carteira === null ? null : Math.round(p.carteira / 100) / 10,
        n: p.n,
      };
    });
  }, [atual, eixo, regua]);
  const unidadeDoGrafico = regua === "uteis" ? "dias úteis" : "dias corridos";

  const faixas = useMemo(() => (atual ? atual.analise.faixas.map((f) => ({ ...f, rotulo: rotuloDaFaixa(f) })) : []), [atual]);

  if (falha) {
    return (
      <Secao titulo="Lead time × carteira">
        <p className="mt-3 text-sm text-rose-700 dark:text-rose-300">
          {falha}{" "}
          <button onClick={carregar} className="underline">
            tentar de novo
          </button>
        </p>
      </Secao>
    );
  }
  if (!dados) {
    return (
      <Secao titulo="Lead time × carteira">
        <Carregando oQue="o lead time × carteira" />
      </Secao>
    );
  }

  const exportar = async () => {
    if (!atual || !fonte) return;
    setBaixando(true);
    try {
      const corte = atual.analise.corte;
      await baixarPlanilha(
        `lead-time-x-carteira-${fonte === "dw" ? "erp" : "previa"}-${dados.hoje}`,
        ["OP", "Início", "Fim", "Dias corridos", "Dias úteis", "Peças (ordem)", "Carteira no início (pç)", "OPs na carteira", "Fim por", "Na conta"],
        atual.ops.map((o) => [
          o.op,
          dataExcel(o.inicio),
          dataExcel(o.fim),
          o.dias,
          o.diasUteis ?? null,
          Math.round(o.pecas),
          o.carteira === null ? null : Math.round(o.carteira),
          o.opsNaCarteira,
          o.fonteDoFim === "operacao" ? "última operação" : o.fonteDoFim === "estoque" ? "entrada no estoque" : "revisão final",
          somarDias(semanaDe(o.inicio), 6) > corte ? "não: semana recente" : o.carteira === null ? "não: sem carteira no dia" : "sim",
        ])
      );
    } finally {
      setBaixando(false);
    }
  };

  const a = atual?.analise ?? null;
  const little = a?.little ?? null;
  const diferencaLittle =
    little && little.leadTimePrevisto !== null && little.leadTimeMedido
      ? ((little.leadTimePrevisto - little.leadTimeMedido) / little.leadTimeMedido) * 100
      : null;

  const seletor = (
    <div className="flex flex-wrap items-center gap-2">
      <button
        onClick={() => setEscolhida("dw")}
        disabled={!dw}
        className={botaoMiudo(fonte === "dw")}
        title="Da criação da OP até a última operação apontada, com a carteira reconstruída pelas OPs do ERP."
      >
        ERP: criação → última operação
      </button>
      <button
        onClick={() => setEscolhida("previa")}
        disabled={!previa}
        className={botaoMiudo(fonte === "previa")}
        title="Carteira das fotos da programação importada, contra o lead time até a revisão final já guardado."
      >
        prévia: fotos da programação
      </button>
      <button onClick={exportar} disabled={!atual || baixando} className={botao("calmo", "pequeno")}>
        {baixando ? "gerando…" : "exportar para Excel"}
      </button>
    </div>
  );

  return (
    <Secao
      titulo="Lead time × carteira"
      explica="A carteira do dia em que a OP começou pesa no tempo até ela terminar? Só produto acabado (item 700). É o lead time de produção por OP; o do pedido inteiro vem quando o vínculo pedido → OP estiver fechado na plataforma."
      acoes={seletor}
    >
      <div className="mt-3 space-y-4">
        {!dados.dw.ok && (
          <p className="rounded-md border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/30 dark:text-sky-200">
            A leitura do ERP desta análise (criação → última operação) ainda não chegou. {dados.dw.mensagem}
            {previa ? " Enquanto isso, a tela mostra a prévia." : ""}
          </p>
        )}
        {dw && <EstadoDoErp corpo={dados} recarregar={carregar} />}

        {fonte === "previa" && (
          <p className="text-sm text-amber-800 dark:text-amber-300">
            <Chip rotulo="prévia" tom="espera" /> Prévia (lead time até a revisão final, carteira das fotos da programação)
            {previa ? `, com as fotos de ${dataBr(previa.fotos.de)} a ${dataBr(previa.fotos.ate)} (${previa.fotos.dias} dias).` : "."}
          </p>
        )}
        {fonte === "dw" && dw && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ERP lido em {dataHoraBr(dw.lidoEm)}: {inteiro(dw.lidas)} OPs de produto acabado começadas desde {dataBr(dw.lidasDesde)}. Análise das começadas nos
            últimos {dados.janelaDias} dias.
          </p>
        )}

        {!a || !atual ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Sem dado para cruzar ainda: {dados.previa.ok ? "" : dados.previa.mensagem}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Cartao titulo="OPs na conta" valor={inteiro(a.n, { zeroVisivel: true })} sufixo={`de ${dataBr(a.desde)} até a semana de ${dataBr(a.corte)}`} />
              <Cartao
                titulo="relação com a carteira"
                valor={a.correlacao.forca ?? "sem dado"}
                tom={a.correlacao.forca === "forte" ? "ruim" : a.correlacao.forca === "moderada" ? "atencao" : "neutro"}
                sufixo={a.spearman === null ? undefined : `Spearman ${a.spearman.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              />
              <Cartao
                titulo="lead time mediano"
                valor={emCorridos(a.geral.mediana)}
                sufixo={`${emUteis(a.geralUteis?.mediana)} · média ${emDias(a.geral.media)} (${emUteis(a.geralUteis?.media)})`}
              />
              <Cartao
                titulo="conta de Little (carteira ÷ vazão)"
                valor={emCorridos(little?.leadTimePrevisto)}
                sufixo={`${emUteis(little?.leadTimePrevistoUteis)} · medido: ${emDias(little?.leadTimeMedido)} (${emUteis(little?.leadTimeMedidoUteis)})`}
              />
            </div>
            <p className="max-w-3xl text-sm text-slate-700 dark:text-slate-200">{a.correlacao.frase}</p>

            <div className="overflow-x-auto">
              <Ordenavel linhas={faixas} ordemNatural="da menor carteira para a maior">
                {(o) => (
                  <table className="w-full min-w-[22rem] text-sm sm:min-w-[48rem]">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <ThOrdenavel {...o.cabecalho("de")} className="py-2 pr-3 font-medium">carteira no início da OP</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("n")} alinhamento="direita" className="py-2 pr-3 font-medium">OPs</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("mediana")} alinhamento="direita" className="py-2 pr-3 font-medium">mediana corridos</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("medianaUteis")} alinhamento="direita" className="py-2 pr-3 font-medium" title="segunda a sexta, sem feriados">mediana úteis</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("media")} alinhamento="direita" className="py-2 pr-3 font-medium max-sm:hidden">média corridos</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("mediaUteis")} alinhamento="direita" className="py-2 pr-3 font-medium max-sm:hidden">média úteis</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((f) => (
                        <tr key={f.rotulo} className="border-b border-slate-100 dark:border-slate-800/60">
                          <td className="py-2 pr-3 text-slate-700 dark:text-slate-200">{f.rotulo}</td>
                          <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{inteiro(f.n, { zeroVisivel: true })}</td>
                          <td className="py-2 pr-3 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">{emDias(f.mediana)}</td>
                          <td className="py-2 pr-3 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-200">{emDias(f.medianaUteis)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300 max-sm:hidden">{emDias(f.media)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300 max-sm:hidden">{emDias(f.mediaUteis)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                As faixas são os quartos da carteira observada: cada uma tem perto de um quarto das OPs.
              </p>
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">semana de:</span>
                <button onClick={() => setEixo("inicio")} className={botaoMiudo(eixo === "inicio")}>
                  início da OP
                </button>
                <button onClick={() => setEixo("fim")} className={botaoMiudo(eixo === "fim")}>
                  fim da OP
                </button>
                <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">em:</span>
                <button onClick={() => setRegua("corridos")} className={botaoMiudo(regua === "corridos")}>
                  dias corridos
                </button>
                <button onClick={() => setRegua("uteis")} className={botaoMiudo(regua === "uteis")} title="segunda a sexta, sem feriados">
                  dias úteis
                </button>
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  barras: mediana da semana em {unidadeDoGrafico} · linha escura: média móvel de 4 semanas · laranja: carteira média (mil m, eixo da direita)
                  {eixo === "inicio" ? ` · cinza: semanas dos últimos ${CORTE_CENSURA_DIAS} dias, fora da conta` : " · cinza: a semana corrente"}
                </span>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={semanas} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                    <CartesianGrid vertical={false} strokeOpacity={0.15} />
                    <XAxis dataKey="semana" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="dias" tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${v} d`} />
                    <YAxis yAxisId="carteira" orientation="right" tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${v} mil`} />
                    <Tooltip
                      {...TOOLTIP}
                      formatter={(v, nome) =>
                        v === null || v === undefined
                          ? ["sem dado", String(nome)]
                          : nome === "carteira média"
                            ? [`${Number(v).toLocaleString("pt-BR")} mil m`, String(nome)]
                            : [`${Number(v).toLocaleString("pt-BR")} ${unidadeDoGrafico}`, String(nome)]
                      }
                      labelFormatter={(l) => `semana de ${String(l)}`}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar yAxisId="dias" dataKey="mediana" name="mediana" stackId="lt" fill={COR.lead} radius={[3, 3, 0, 0]} maxBarSize={28} />
                    <Bar yAxisId="dias" dataKey="medianaCinza" name="mediana (recente)" stackId="lt" fill={COR.cinza} radius={[3, 3, 0, 0]} maxBarSize={28} />
                    <Line yAxisId="dias" type="monotone" dataKey="mediaMovel" name="média móvel 4 sem." stroke={COR.media} strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />
                    <Line yAxisId="carteira" type="monotone" dataKey="carteira" name="carteira média" stroke={COR.carteira} strokeWidth={2} strokeDasharray="4 3" dot={false} connectNulls />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="max-w-3xl space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <p className="font-semibold text-slate-600 dark:text-slate-300">Como a conta é feita</p>
              {fonte === "dw" ? (
                <p>1. Lead time: dias corridos e dias úteis da criação da OP até a última operação apontada (sem operação, a última entrada no estoque).</p>
              ) : (
                <p>1. Lead time: dias corridos e dias úteis da criação da OP até o fim da revisão final (IN-01 e IN-04).</p>
              )}
              <p>
                {DEFINICAO_DIAS_UTEIS} Corridos são contados no calendário: de sexta para segunda, 3 corridos e 1 útil. A relação com a carteira
                (Spearman) é medida nos corridos.
              </p>
              {fonte === "dw" ? (
                <p>
                  2. Carteira no início: peças (quantidade da ordem) das OPs de produto acabado que estavam abertas naquele dia, reconstruída pelas próprias OPs; as
                  zumbis ficam fora.
                </p>
              ) : (
                <p>2. Carteira no início: a foto da programação importada no dia (ou até 4 dias antes), cada OP uma vez, sem base pintada.</p>
              )}
              <p>
                3. Relação por Spearman (pelos postos, para uma OP muito demorada não decidir sozinha). As semanas começadas nos últimos {CORTE_CENSURA_DIAS}{" "}
                dias ficam fora: as OPs longas delas ainda estão rodando.
              </p>
            </div>

            <p className="max-w-3xl text-xs text-slate-500 dark:text-slate-400">
              Fora da conta: {inteiro(a.censuradas, { zeroVisivel: true })} OPs das semanas recentes
              {a.semCarteira ? `, ${inteiro(a.semCarteira)} sem carteira conhecida no dia do início` : ""}
              {fonte === "dw" && dw
                ? `, ${inteiro(dw.exclusoes.abertas, { zeroVisivel: true })} ainda abertas, ${inteiro(dw.exclusoes.semProducao, { zeroVisivel: true })} encerradas sem produção, ${inteiro(dw.exclusoes.semFinalizacao, { zeroVisivel: true })} encerradas sem operação nem entrada no estoque e ${inteiro(dw.exclusoes.fimInvalido, { zeroVisivel: true })} com fim inválido. Na carteira reconstruída, ${inteiro(dw.abertasNaCarteira, { zeroVisivel: true })} abertas contam como carteira de hoje (${dw.regraDasAbertas === "programacao" ? "na programação importada ou liberadas há até 7 dias" : "sem programação importada: começadas há até 60 dias"}) e ${inteiro(dw.zumbis, { zeroVisivel: true })} zumbis ficam fora.`
                : ". Entram só as OPs de produto acabado encerradas que passaram pela revisão final, das mais recentes guardadas na lista do lead time."}
            </p>

            {little && little.leadTimePrevisto !== null && (
              <p className="max-w-3xl text-xs text-slate-500 dark:text-slate-400">
                Conferência de Little: carteira média de {mil(little.carteiraMedia ?? 0)} ÷ {inteiro(little.vazaoPorDia)} pç finalizados por dia ={" "}
                {emCorridos(little.leadTimePrevisto)}, contra {emCorridos(little.leadTimeMedido)} medidos em média nas {inteiro(little.n)} OPs finalizadas no
                período. Em dias úteis (vazão de {inteiro(little.vazaoPorDiaUtil)} pç por dia útil): {emUteis(little.leadTimePrevistoUteis)} previstos
                contra {emUteis(little.leadTimeMedidoUteis)} medidos.{" "}
                {diferencaLittle !== null && Math.abs(diferencaLittle) <= 20
                  ? "As duas contas batem de perto: a carteira e o lead time estão falando da mesma fábrica."
                  : `Diferença de ${decimal(diferencaLittle, 0)}%: a régua da carteira e a do lead time não medem exatamente a mesma coisa${fonte === "previa" ? " (a foto conta a OP enquanto ela está em qualquer máquina, e o lead time aqui para na revisão final)" : ""}, então vale ler as faixas e não o número absoluto.`}
              </p>
            )}

            {fonte === "dw" && dw?.comparacaoComFotos && dw.comparacaoComFotos.dias.length > 0 && (
              <details className="max-w-3xl text-xs text-slate-500 dark:text-slate-400">
                <summary className="cursor-pointer">
                  Conferência da carteira reconstruída contra as fotos da programação: em {dw.comparacaoComFotos.dias.length} dias com foto, a reconstruída
                  ficou em mediana {decimal(dw.comparacaoComFotos.medianaDiferencaPct, 0)}% da foto (diferença média de{" "}
                  {decimal(dw.comparacaoComFotos.mediaAbsolutaPct, 0)} pontos; as duas séries acompanham-se com Spearman{" "}
                  {decimal(dw.comparacaoComFotos.acompanha, 2)}).
                </summary>
                <div className="mt-2 overflow-x-auto">
                  <Ordenavel linhas={dw.comparacaoComFotos.dias} ordemNatural="por dia">
                    {(o) => (
                      <table className="w-full min-w-[32rem] text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800 dark:text-slate-400">
                            <ThOrdenavel {...o.cabecalho("dia", true)} className="py-1 pr-3 font-medium">dia</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("reconstruida")} alinhamento="direita" className="py-1 pr-3 font-medium">reconstruída (pç)</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("foto")} alinhamento="direita" className="py-1 pr-3 font-medium">foto (pç)</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("opsReconstruida")} alinhamento="direita" className="py-1 pr-3 font-medium">OPs rec.</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("opsFoto")} alinhamento="direita" className="py-1 pr-3 font-medium">OPs foto</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("diferencaPct")} alinhamento="direita" className="py-1 pr-3 font-medium">diferença</ThOrdenavel>
                          </tr>
                        </thead>
                        <tbody>
                          {o.linhas.map((d) => (
                            <tr key={d.dia} className="border-b border-slate-100 dark:border-slate-800/60">
                              <td className="py-1 pr-3">{dataBr(d.dia)}</td>
                              <td className="py-1 pr-3 text-right tabular-nums">{inteiro(d.reconstruida)}</td>
                              <td className="py-1 pr-3 text-right tabular-nums">{inteiro(d.foto)}</td>
                              <td className="py-1 pr-3 text-right tabular-nums">{inteiro(d.opsReconstruida)}</td>
                              <td className="py-1 pr-3 text-right tabular-nums">{inteiro(d.opsFoto)}</td>
                              <td className="py-1 pr-3 text-right tabular-nums">{d.diferencaPct === null ? "" : `${decimal(d.diferencaPct, 0)}%`}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </Ordenavel>
                </div>
              </details>
            )}
          </>
        )}

        <p className="max-w-3xl text-xs text-slate-400 dark:text-slate-500">
          {dados.historico.existe
            ? dados.historico.dias > 0
              ? `Histórico diário da carteira: ${dados.historico.dias} ${dados.historico.dias === 1 ? "dia gravado" : "dias gravados"} desde ${dataBr(dados.historico.desde)}, a cada leitura do ERP. Com alguns meses, ele passa a ser a régua de carteira desta conta.`
              : "O histórico diário da carteira começa a ser gravado na próxima leitura do ERP."
            : "O histórico diário da carteira ainda não está sendo gravado: falta rodar a migração 194 no Supabase."}
        </p>
      </div>
    </Secao>
  );
}

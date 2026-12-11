"use client";

import { baseDoPlano } from "@/lib/pcp/plano";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { useParametros } from "@/lib/pcp/useParametros";
import { useTodosOsCortes } from "@/lib/pcp/useCortesDoDia";
import { planoDaFabrica } from "@/lib/pcp/plano";
import { calcularCarteira, cargaDasMaquinas, comForaDaProgramacao } from "@/lib/pcp/carteira";
import Ordenavel from "@/components/ui/Ordenavel";
import { CaixaDeCabecalho, ThOrdenavel } from "@/components/ui/base";
import JanelaDaOp, { NumeroDaOp } from "@/components/comercial/JanelaDaOp";
import EstadoDoErp from "@/components/ui/EstadoDoErp";
import { useProduzidoDoMes } from "@/lib/pcp/useProduzidoDoMes";
import { EXPLICACAO_DA_PERDA, EXPLICACAO_DO_PRODUZIDO, ROTULO_DA_PERDA } from "@/lib/producao/perda";
import { useDadosDw } from "@/components/dw/ProducaoDw";

const fmt = (n: number) => n.toLocaleString("pt-BR");
const um = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const diaMes = (d: Date | null) =>
  d ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` : "—";
const pct = (p: number | null) =>
  p === null ? "—" : `${(p * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

const ddmm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

export function CarteiraResumo() {
  const { maquinas, carregado, erro , importadoEmIso } = useProgramacaoAtiva();
  const { configDe, carregado: paramsOk } = useParametros();
  const cortes = useTodosOsCortes();
  const produzido = useProduzidoDoMes();

  const { dados: doErp } = useDadosDw();
  const saldos = useMemo(() => (doErp?.ok ? (doErp.saldos ?? []) : []), [doErp]);

  const fora = useMemo(() => (doErp?.ok ? (doErp.foraDaProgramacao ?? []) : []), [doErp]);
  const [aberto, setAberto] = useState(false);

  const [verSemData, setVerSemData] = useState(false);

  const [opAberta, setOpAberta] = useState<string | null>(null);
  const c = useMemo(
    () => (maquinas.length ? calcularCarteira(comForaDaProgramacao(maquinas, fora), undefined, saldos) : null),
    [maquinas, saldos, fora]
  );

  const base = useMemo(() => baseDoPlano(new Date(), importadoEmIso), [importadoEmIso]);
  const carga = useMemo(() => {
    if (!maquinas.length || !paramsOk) return null;
    const plano = planoDaFabrica(maquinas, configDe, { base, cortesPorCentro: cortes.porCentro });
    return cargaDasMaquinas(maquinas, plano, configDe);
  }, [maquinas, paramsOk, configDe, base, cortes.porCentro]);

  if (erro) {
    return (
      <div className="mb-6 rounded-lg border border-red-300 bg-red-50 px-5 py-4 dark:border-red-800/60 dark:bg-red-500/10">
        <p className="text-sm font-semibold text-red-800 dark:text-red-300">Não foi possível ler a programação</p>
        <p className="mt-1 text-sm text-red-700 dark:text-red-300/90">{erro}</p>
        <p className="mt-2 text-xs text-red-700/80 dark:text-red-300/70">
          Isto <strong>não</strong> significa que a programação foi perdida. Não reimporte o TXT antes de resolver o
          erro: a importação apaga a programação atual antes de gravar a nova.
        </p>
      </div>
    );
  }

  if (!carregado || !c) return null;

  const maxDias = Math.max(1, ...(carga?.maquinas.map((m) => m.dias ?? 0) ?? [0]));

  return (
    <CaixaDeCabecalho className="mb-6">
      <div className="grid gap-x-8 gap-y-4 px-5 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)_minmax(0,1.3fr)]">

        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Carteira de produção · saldo</p>

          <p className="mt-0.5 text-3xl font-semibold text-slate-900 dark:text-slate-100">
            {fmt(c.saldo)} <span className="text-lg font-normal text-slate-400">peças</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ordem {fmt(c.pecas)} pç · {c.ops} OPs · média de {fmt(c.mediaPorOp)} pç por OP

            {c.basePintadaFora.ops > 0 && (
              <span className="text-slate-400">
                {" "}· sem {c.basePintadaFora.ops === 1 ? "1 OP" : `${c.basePintadaFora.ops} OPs`} de base pintada ({fmt(c.basePintadaFora.pecas)} pç)
              </span>
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">

            {c.porMes
              .map((m) => (
                <div key={m.rotulo}>
                  <p className="text-base font-semibold tabular-nums text-slate-800 dark:text-slate-100">{fmt(m.pecas)}</p>
                  <p className="text-xs text-slate-400">
                    {m.rotulo} · {m.ops} OPs
                  </p>
                </div>
              ))}
            <button
              type="button"
              onClick={() => setAberto((a) => !a)}
              className="self-center rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {aberto ? "menos" : "por cliente"}
            </button>
          </div>

          {(produzido.geral || produzido.falha) && (
            <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
              <p
                className="text-xs uppercase tracking-wide text-slate-400"
                title={`Produzido: ${EXPLICACAO_DO_PRODUZIDO}. ${ROTULO_DA_PERDA}: ${EXPLICACAO_DA_PERDA}. A mesma conta da reunião das 9h e dos indicadores de produção. Lote médio pela quantidade da ordem, sem as lote parcial.`}
              >
                Produzido no mês{produzido.de ? ` · ${ddmm(produzido.de)} a ${ddmm(produzido.ate)}` : ""}
              </p>
              {produzido.geral ? (
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-5 gap-y-1">
                  <p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmt(Math.round(produzido.geral.aprovado))} <span className="text-sm font-normal text-slate-400">pç</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {produzido.geral.ops} OPs · lote médio{" "}
                    <strong className="tabular-nums text-slate-700 dark:text-slate-200">
                      {produzido.geral.loteMedio === null ? "—" : `${fmt(produzido.geral.loteMedio)} pç`}
                    </strong>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400" title={EXPLICACAO_DA_PERDA}>
                    {ROTULO_DA_PERDA.toLowerCase()} <strong className="tabular-nums text-slate-700 dark:text-slate-200">{pct(produzido.geral.perda)}</strong>
                    {typeof produzido.geral.fora === "number" ? (
                      <>
                        {" "}(refugo {pct(produzido.geral.perdaRefugo ?? null)}, {fmt(Math.round(produzido.geral.refugado))} pç · fora de especificação{" "}
                        {pct(produzido.geral.perdaFora ?? null)}, {fmt(Math.round(produzido.geral.fora))} pç)
                      </>
                    ) : (
                      <>{" "}({fmt(Math.round(produzido.geral.refugado))} pç de refugo)</>
                    )}
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-xs text-slate-400">Não consegui ler o produzido do ERP agora: {produzido.falha}</p>
              )}
              <EstadoDoErp corpo={produzido.corpo} recarregar={produzido.recarregar} className="mt-1 text-xs" />
            </div>
          )}
        </div>

        <div>
          <p
            className="text-xs uppercase tracking-wide text-slate-400"
            title="Lote médio = peças da carteira por OP, sem as OPs de lote parcial, que contam nas OPs e nas peças."
          >
            A ser produzido por segmento
          </p>
          <div className="mt-1.5 space-y-2.5">
            {c.segmentos.map((s) => (
              <div key={s.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{s.rotulo}</span>
                  <span className="text-sm tabular-nums text-slate-700 dark:text-slate-200">
                    <strong>{s.ops}</strong> OPs · {fmt(s.pecas)} pç
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  lote médio <strong className="tabular-nums text-slate-700 dark:text-slate-200">{s.loteMedio === null ? "—" : `${fmt(s.loteMedio)} pç`}</strong>
                  {s.lotesDeLoteParcial > 0 ? <span className="text-slate-400"> (sem {s.lotesDeLoteParcial} lote parcial)</span> : ""}
                </p>
                {s.chapa && s.chapa.ops > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400" title="Chapas estampadas, que já estão somadas nos Componentes técnicos acima.">
                    <span className="text-slate-400">dentro, chapas:</span> {s.chapa.ops} OPs · {fmt(s.chapa.pecas)} pç · lote{" "}
                    <strong className="tabular-nums text-slate-700 dark:text-slate-200">{s.chapa.loteMedio === null ? "só lote parcial" : `${fmt(s.chapa.loteMedio)} pç`}</strong>
                  </p>
                )}
                <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-1.5 rounded-full ${s.id === "seriados" ? "bg-rose-400" : "bg-sky-500"}`}
                    style={{ width: `${c.pecas > 0 ? Math.max(2, (s.pecas / c.pecas) * 100) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {produzido.segmentos && produzido.geral && (
            <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
              <p className="text-xs uppercase tracking-wide text-slate-400">Já produzido por segmento</p>
              <div className="mt-1.5 space-y-2">
                {produzido.segmentos.map((s) => (
                  <div key={s.id}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{s.rotulo}</span>
                      <span className="text-sm tabular-nums text-slate-700 dark:text-slate-200">
                        <strong>{s.ops}</strong> OPs · {fmt(s.pecas)} pç
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      lote médio <strong className="tabular-nums text-slate-700 dark:text-slate-200">{s.loteMedio === null ? "—" : `${fmt(s.loteMedio)} pç`}</strong>
                      {" "}· <span title={EXPLICACAO_DA_PERDA}>{ROTULO_DA_PERDA.toLowerCase()}</span> <strong className="tabular-nums text-slate-700 dark:text-slate-200">{pct(s.perda)}</strong>
                    </p>
                    {s.id === "tecnico" && produzido.chapa && produzido.chapa.ops > 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400" title="Chapas estampadas, que já estão somadas nos Componentes técnicos acima.">
                        <span className="text-slate-400">dentro, chapas:</span> {produzido.chapa.ops} OPs · {fmt(produzido.chapa.pecas)} pç · lote{" "}
                        <strong className="tabular-nums text-slate-700 dark:text-slate-200">{produzido.chapa.loteMedio === null ? "só lote parcial" : `${fmt(produzido.chapa.loteMedio)} pç`}</strong>
                        {" "}· {ROTULO_DA_PERDA.toLowerCase()} <strong className="tabular-nums text-slate-700 dark:text-slate-200">{pct(produzido.chapa.perda)}</strong>
                      </p>
                    )}
                    <div className="mt-1 h-1 rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-1 rounded-full ${s.id === "seriados" ? "bg-rose-400" : "bg-sky-500"}`}
                        style={{ width: `${produzido.geral!.aprovado > 0 ? Math.max(2, (s.pecas / produzido.geral!.aprovado) * 100) : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <p
            className="text-xs uppercase tracking-wide text-slate-400"
            title="Dias de trabalho = o tempo da fila (com setup e troca de ferramenta, como o plano calcula) dividido pelos minutos úteis de um dia da máquina. A data é quando a última OP da fila termina."
          >
            Fila de cada máquina · dias de trabalho
          </p>
          {!carga ? (
            <p className="mt-2 text-xs text-slate-400">Lendo os parâmetros…</p>
          ) : (
            <table className="mt-1 w-full text-xs">
              <tbody>
                {carga.maquinas.map((m) => (
                  <tr key={m.centro}>

                    <td className="max-w-[7rem] truncate py-0.5 pr-2 sm:max-w-none">
                      <Link
                        href={`/pcp/visualizar?centro=${encodeURIComponent(m.centro)}`}
                        title={`Ver a programação da ${m.descricao}`}
                        className="text-slate-700 underline decoration-slate-300 decoration-dotted underline-offset-2 hover:text-teal-700 hover:decoration-teal-500 dark:text-slate-200 dark:decoration-slate-600 dark:hover:text-teal-300"
                      >
                        {m.descricao}
                      </Link>
                    </td>
                    <td className="w-1/4 py-0.5 pr-2">
                      <div className="h-1.5 min-w-8 rounded-full bg-slate-100 dark:bg-slate-800">
                        {m.dias !== null && (
                          <div
                            className={`h-1.5 rounded-full ${m.dias >= 10 ? "bg-amber-500" : "bg-teal-500"}`}
                            style={{ width: `${Math.max(3, (m.dias / maxDias) * 100)}%` }}
                          />
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-0.5 pr-2 text-right tabular-nums font-semibold text-slate-800 dark:text-slate-100">
                      {m.dias === null ? <span className="font-normal text-slate-400" title="Sem parâmetro cadastrado: sem conta">—</span> : `${um(m.dias)} d`}
                    </td>

                    <td className="whitespace-nowrap py-0.5 pr-2 text-right tabular-nums text-slate-400 max-sm:hidden">até {diaMes(m.fim)}</td>
                    <td className="whitespace-nowrap py-0.5 pr-2 text-right tabular-nums text-slate-500 dark:text-slate-400">
                      {m.ops} OPs · {fmt(m.pecas)} pç
                    </td>
                    <td
                      className="whitespace-nowrap py-0.5 text-right tabular-nums text-slate-500 max-sm:hidden dark:text-slate-400"
                      title="Lote médio da fila: cada OP pela maior quantidade dela nesta máquina, sem as OPs de lote parcial."
                    >
                      {m.loteMedio === null ? (
                        <span className="text-slate-400">só lote parcial</span>
                      ) : (
                        <>
                          lote <strong className="font-semibold text-slate-700 dark:text-slate-200">{fmt(m.loteMedio)}</strong> pç
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {carga && carga.revisao.ops > 0 && (
            <p className="mt-1 text-[0.7rem] text-slate-400">
              Revisão final: {carga.revisao.ops} OPs, {fmt(carga.revisao.pecas)} pç nas {carga.revisao.revisoras} revisoras (não é fila, fica fora dos dias).
            </p>
          )}
        </div>
      </div>

      {aberto && (
        <div className="border-t border-slate-100 px-5 py-3 dark:border-slate-800">
          <table className="w-full max-w-lg text-sm">
            <tbody>
              {c.porCliente.map((f) => (
                <tr key={f.rotulo}>
                  <td className="py-1 pr-4 text-slate-600 dark:text-slate-300">
                    {f.rotulo === "não informado" ? <span className="text-slate-400">sem cliente no ERP</span> : f.rotulo}
                  </td>
                  <td className="py-1 pr-4 text-right text-slate-800 dark:text-slate-100">{fmt(f.pecas)} pç</td>
                  <td className="py-1 text-right text-xs text-slate-400">{f.ops} OPs</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 max-w-2xl text-xs text-slate-400">
            Cada OP entra uma vez só. Somar a coluna Qtde do relatório do ERP conta a mesma quantidade a cada máquina do
            roteiro e quase dobra o número.
          </p>
        </div>
      )}

      {c.semDataValida.ops > 0 && (
        <div className="border-t border-amber-100 dark:border-amber-900/50">
          <button
            type="button"
            onClick={() => setVerSemData((v) => !v)}
            className="w-full px-5 py-2 text-left text-xs text-amber-700 transition hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10"
            aria-expanded={verSemData}
          >
            {c.semDataValida.ops} OP(s) somando {fmt(c.semDataValida.pecas)} pç estão sem data de entrega válida no ERP.
            Elas contam na carteira acima; a data precisa ser corrigida lá.{" "}
            <span className="underline decoration-dotted">{verSemData ? "esconder" : "ver quais são"}</span>
          </button>
          {verSemData && (
            <div className="overflow-x-auto px-5 pb-3">
              <Ordenavel linhas={c.opsSemData} ordemNatural="da maior quantidade">
                {(o) => (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-slate-400">
                        <ThOrdenavel {...o.cabecalho("op")} maiusculas={false} className="py-1 pr-3 font-medium">OP</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("cliente", true)} maiusculas={false} className="py-1 pr-3 font-medium">Cliente</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("produto", true)} maiusculas={false} className="py-1 pr-3 font-medium">Produto</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("pecas")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Peças</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("dataNoErp", true)} maiusculas={false} className="py-1 font-medium" title="O que veio no campo da data de entrega do ERP. É o que precisa ser corrigido lá.">Data no ERP</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((o) => (
                        <tr key={o.op} className="border-t border-slate-100 dark:border-slate-900">
                          <td className="py-1 pr-3 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            <NumeroDaOp op={o.op} abrir={setOpAberta}>{o.op}</NumeroDaOp>
                          </td>
                          <td className="py-1 pr-3 text-slate-700 dark:text-slate-300">{o.cliente || "—"}</td>
                          <td className="py-1 pr-3 text-slate-600 dark:text-slate-400">
                            {o.produto || "—"}
                            {o.item && <span className="ml-1 font-mono text-[11px] text-slate-400">{o.item}</span>}
                          </td>
                          <td className="py-1 pr-3 text-right tabular-nums text-slate-800 dark:text-slate-100">{fmt(o.pecas)} pç</td>
                          <td className="py-1 font-mono text-amber-700 dark:text-amber-400">{o.dataNoErp || "vazio"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
            </div>
          )}
        </div>
      )}
      {opAberta && <JanelaDaOp key={opAberta} op={opAberta} aoFechar={() => setOpAberta(null)} />}
    </CaixaDeCabecalho>
  );
}

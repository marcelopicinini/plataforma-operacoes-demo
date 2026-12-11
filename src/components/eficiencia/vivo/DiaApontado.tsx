"use client";

import { useMemo } from "react";
import { nf } from "@/components/mes/AnaliseProducao";
import { ehLoteParcial } from "@/lib/dw/maquinas";
import Ordenavel from "@/components/ui/Ordenavel";
import { EXPLICACAO_DA_PERDA, ROTULO_DA_PERDA } from "@/lib/producao/perda";
import { ThOrdenavel } from "@/components/ui/base";

export type LinhaApontada = {
  dia: string;
  centro: string;
  aprovado: number;
  refugado: number;
  ops: number;
};

const hojeISO = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function diasEntre(de: string, ate: string): number {
  const a = Date.parse(`${de}T12:00:00Z`);
  const b = Date.parse(`${ate}T12:00:00Z`);
  if (isNaN(a) || isNaN(b)) return NaN;
  return Math.round((b - a) / 86_400_000);
}

function idadeEmDias(dias: number): string {
  if (!Number.isFinite(dias)) return "sem data";
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}

export default function DiaApontado({
  centroDw,
  linhas,
  carregando,
  erro,
  lidoEm,
  comSensor = false,
}: {

  centroDw: string | null;

  comSensor?: boolean;
  linhas: LinhaApontada[];
  carregando: boolean;
  erro: string | null;
  lidoEm: string | null;
}) {
  const conta = useMemo(() => {
    if (!centroDw) return null;
    const daMaquina = linhas.filter((l) => l.centro === centroDw);
    const hoje = hojeISO();
    const mes = hoje.slice(0, 7);
    const seteDias = somarDias(hoje, -6);

    const somar = (fn: (l: LinhaApontada) => boolean) =>
      daMaquina.filter(fn).reduce(
        (a, l) => ({
          aprovado: a.aprovado + l.aprovado,
          refugado: a.refugado + l.refugado,
          ops: a.ops + l.ops,
        }),
        { aprovado: 0, refugado: 0, ops: 0 }
      );

    const ultimoDia = daMaquina.reduce<string | null>(
      (mx, l) => (mx === null || l.dia > mx ? l.dia : mx),
      null
    );

    const diasComMovimento = daMaquina.filter(
      (l) => l.dia.startsWith(mes) && (l.aprovado > 0 || l.ops > 0)
    ).length;

    const mesTotal = somar((l) => l.dia.startsWith(mes));

    return {
      hoje: somar((l) => l.dia === hoje),
      semana: somar((l) => l.dia >= seteDias),
      mes: mesTotal,
      diasComMovimento,
      opsPorDia: diasComMovimento > 0 ? mesTotal.ops / diasComMovimento : null,
      pecasPorOp: mesTotal.ops > 0 ? mesTotal.aprovado / mesTotal.ops : null,
      ultimoDia,
      diasParado: ultimoDia === null ? NaN : diasEntre(ultimoDia, hoje),
      recentes: [...daMaquina].sort((a, b) => (a.dia < b.dia ? 1 : -1)).slice(0, 7),
    };
  }, [centroDw, linhas]);

  if (!centroDw) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        Esta máquina não tem ponte com o centro de trabalho do ERP. Rode{" "}
        <code className="rounded bg-amber-100 px-1 dark:bg-amber-500/20">
          scripts/_medir-descricao-centros.ts
        </code>{" "}
        e acrescente a linha da <code>d_ctrab</code> em <code>lib/dw/maquinas.ts</code> — deduzir
        pelo nome mostraria o apontamento da máquina errada.
      </p>
    );
  }
  if (carregando) {
    return <p className="py-4 text-sm text-slate-400">Lendo o apontamento do ERP…</p>;
  }
  if (erro) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        Sem leitura do apontamento: {erro}
      </p>
    );
  }
  if (!conta) return null;

  const loteParcial = ehLoteParcial(centroDw);

  const ehRevisora = /^IN-/i.test(centroDw.trim());
  const pecasPorDia = conta.diasComMovimento > 0 ? conta.mes.aprovado / conta.diasComMovimento : null;

  return (
    <div className="space-y-2">

      <div className="rounded-md border border-sky-300 bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:border-sky-800 dark:bg-sky-500/10 dark:text-sky-200">
        <span className="font-semibold">Apontamento do ERP</span>
        {comSensor
          ? ": as peças e as OPs desta máquina, que o sensor da plataforma não conta (o tempo produzindo vem dele, acima)."
          : ": esta máquina não tem sensor."}{" "}
        O apontamento é manual, fecha por DIA e sem hora, e a operação pode ser fechada no dia
        seguinte ao que a máquina rodou. Então{" "}
        <strong>o número do dia sobe ao longo do dia e pode fechar só amanhã</strong>. Julgue pelo acumulado, e use o dia só para ver
        se já apontaram.
        {conta.ultimoDia && (
          <>
            {" "}
            Último dia com apontamento: <strong>{idadeEmDias(conta.diasParado)}</strong>
            {conta.diasParado >= 2 && " — nada novo desde então"}.
          </>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {loteParcial ? (
          <>
            <div className="rounded-lg border border-sky-300 bg-white px-4 py-3 dark:border-sky-800 dark:bg-slate-950">
              <div className="text-xs font-medium text-sky-700 dark:text-sky-400">OPs por dia</div>
              <div className="mt-1 text-2xl font-bold text-sky-700 dark:text-sky-400">
                {conta.opsPorDia === null
                  ? "—"
                  : conta.opsPorDia.toFixed(1).replace(".", ",")}
              </div>
              <div className="text-xs text-slate-400">
                {nf(conta.mes.ops)} OPs no mês em {nf(conta.diasComMovimento)} dia
                {conta.diasComMovimento === 1 ? "" : "s"} com apontamento
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-xs text-slate-500 dark:text-slate-400">OPs fechadas hoje</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                {nf(conta.hoje.ops)}
              </div>

              <div className="text-xs text-slate-400">
                {conta.hoje.ops === 0 ? "ainda não apontaram nada hoje" : `${nf(conta.hoje.aprovado)} pç`}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-xs text-slate-500 dark:text-slate-400">Apontado no mês</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                {nf(conta.mes.aprovado)} pç
              </div>
              <div className="text-xs text-slate-400">
                {conta.pecasPorOp === null
                  ? "lote parcial"
                  : `${nf(conta.pecasPorOp)} pç por OP — lote parcial`}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-lg border border-sky-300 bg-white px-4 py-3 dark:border-sky-800 dark:bg-slate-950">
              <div className="text-xs font-medium text-sky-700 dark:text-sky-400">Apontado no mês</div>
              <div className="mt-1 text-2xl font-bold text-sky-700 dark:text-sky-400">
                {nf(conta.mes.aprovado)} pç
              </div>
              <div className="text-xs text-slate-400">
                {nf(conta.mes.ops)} OPs{ehRevisora ? ` · ${nf(conta.mes.refugado)} pç de refugo` : ""}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-xs text-slate-500 dark:text-slate-400">Últimos 7 dias</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                {nf(conta.semana.aprovado)} pç
              </div>
              <div className="text-xs text-slate-400">a janela onde o apontamento fecha</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-xs text-slate-500 dark:text-slate-400">Apontado até agora hoje</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                {nf(conta.hoje.aprovado)} pç
              </div>

              <div className="text-xs text-slate-400">
                {conta.hoje.aprovado === 0
                  ? "ainda não apontaram nada hoje"
                  : `${nf(conta.hoje.ops)} OPs fechadas`}
              </div>
            </div>
          </>
        )}
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
          {ehRevisora ? (
            <>

              <div className="text-xs text-slate-500 dark:text-slate-400">Refugo apontado no mês</div>
              <div className={`mt-1 text-2xl font-bold ${conta.mes.refugado > 0 ? "text-amber-700 dark:text-amber-400" : "text-slate-900 dark:text-slate-100"}`}>
                {nf(conta.mes.refugado)} pç
              </div>
              <div className="text-xs text-slate-400" title={EXPLICACAO_DA_PERDA}>a {ROTULO_DA_PERDA.toLowerCase()} (%) da fábrica está no cabeçalho do PCP</div>
            </>
          ) : (
            <>
              <div className="text-xs text-slate-500 dark:text-slate-400">Média por dia</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                {pecasPorDia === null ? "—" : `${(pecasPorDia / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil m`}
              </div>
              <div className="text-xs text-slate-400">no mês, em {nf(conta.diasComMovimento)} dia{conta.diasComMovimento === 1 ? "" : "s"} com apontamento</div>
            </>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
        <Ordenavel linhas={conta.recentes} ordemNatural="do dia mais recente">
          {(o) => (
            <table className="w-full text-sm [&_td]:pr-4 [&_td:last-child]:pr-0 [&_th]:pr-4 [&_th:last-child]:pr-0">
              <thead>

                <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800">
                  <ThOrdenavel {...o.cabecalho("dia")} maiusculas={false} className="pb-1 font-medium">Dia</ThOrdenavel>
                  {loteParcial && <ThOrdenavel {...o.cabecalho("ops")} alinhamento="direita" maiusculas={false} className="pb-1 font-medium">OPs</ThOrdenavel>}
                  <ThOrdenavel {...o.cabecalho("aprovado")} alinhamento="direita" maiusculas={false} className="pb-1 font-medium">Apontado</ThOrdenavel>
                  {ehRevisora && <ThOrdenavel {...o.cabecalho("refugado")} alinhamento="direita" maiusculas={false} className="pb-1 font-medium">Refugo</ThOrdenavel>}
                  {!loteParcial && <ThOrdenavel {...o.cabecalho("ops")} alinhamento="direita" maiusculas={false} className="pb-1 font-medium">OPs</ThOrdenavel>}
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((l) => {
                  const celulaOps = (
                    <td
                      className={`py-1.5 text-right tabular-nums ${
                        loteParcial
                          ? "font-medium text-slate-800 dark:text-slate-200"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {nf(l.ops)}
                    </td>
                  );
                  return (
                    <tr key={l.dia} className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                      <td className="py-1.5 tabular-nums text-slate-700 dark:text-slate-300">
                        {l.dia.slice(8)}/{l.dia.slice(5, 7)}
                      </td>
                      {loteParcial && celulaOps}
                      <td
                        className={`py-1.5 text-right tabular-nums ${
                          loteParcial
                            ? "text-slate-500 dark:text-slate-400"
                            : "font-medium text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {nf(l.aprovado)}
                      </td>
                      {ehRevisora && (
                        <td
                          className={`py-1.5 text-right tabular-nums ${
                            l.refugado > 0 ? "text-amber-700 dark:text-amber-400" : "text-slate-400"
                          }`}
                        >
                          {nf(l.refugado)}
                        </td>
                      )}
                      {!loteParcial && celulaOps}
                    </tr>
                  );
                })}
                {!conta.recentes.length && (
                  <tr>
                    <td colSpan={ehRevisora ? 4 : 3} className="py-3 text-slate-400">
                      Nenhum apontamento nos últimos 30 dias neste centro de trabalho ({centroDw}).
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Ordenavel>
        <p className="mt-2 text-xs text-slate-400">
          Centro de trabalho {centroDw}{" "}
          no ERP · peça RODADO na máquina: cada passagem da OP
          conta. Por isso difere do &quot;produzido&quot; do PCP, que conta só o produto acabado.
          {lidoEm && ` · ERP lido em ${new Date(lidoEm).toLocaleString("pt-BR")} (cache de 10 min)`}
        </p>
      </div>
    </div>
  );
}

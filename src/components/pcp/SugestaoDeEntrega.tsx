"use client";

import { useMemo, useState } from "react";
import Janela from "@/components/ui/Janela";
import { botao, Chip, ThOrdenavel } from "@/components/ui/base";
import { useOrdemDaTabela } from "@/lib/tabela/useOrdemDaTabela";
import { baixarPlanilha } from "@/lib/pcp/exportarPlanilha";
import { diaIso } from "@/lib/pcp/calendario";
import { formatarData, formatarDia } from "@/lib/pcp/roteiro";
import {
  contarSemData,
  rotuloDoAlerta,
  sugerirEntregas,
  type OperacaoParaEntrega,
  type SugestaoDeEntrega as Sugestao,
} from "@/lib/pcp/sugerirEntrega";

const dataCheia = (d: Date | null) => (d ? `${formatarDia(d)}/${d.getFullYear()}` : "");
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export default function SugestaoDeEntrega({
  operacoes,
  base,
  paradaDoDia,
  paradaParcialDoDia,
  semPlano,
  avisoParada,
}: {
  operacoes: OperacaoParaEntrega[];
  base: Date;
  paradaDoDia: (iso: string) => string | null;
  paradaParcialDoDia: (iso: string) => string | null;

  semPlano: boolean;

  avisoParada: string | null;
}) {
  const [aberta, setAberta] = useState(false);
  const semData = useMemo(() => contarSemData(operacoes, base), [operacoes, base]);

  return (
    <>
      <button
        type="button"
        onClick={() => setAberta(true)}
        className={botao("atencao", "pequeno")}
        title="Sugere a data de entrega de cada OP da programação que está sem data no ERP: a última máquina por onde o material passa, pelo plano, + 1 dia útil. Nada é gravado: a data vai no ERP."
      >
        Sugerir datas de entrega ({semData ? `${semData} sem data` : "nenhuma OP sem data"})
      </button>
      {aberta && (
        <JanelaDaSugestao
          operacoes={operacoes}
          base={base}
          paradaDoDia={paradaDoDia}
          paradaParcialDoDia={paradaParcialDoDia}
          semPlano={semPlano}
          avisoParada={avisoParada}
          aoFechar={() => setAberta(false)}
        />
      )}
    </>
  );
}

function JanelaDaSugestao({
  operacoes,
  base,
  paradaDoDia,
  paradaParcialDoDia,
  semPlano,
  avisoParada,
  aoFechar,
}: {
  operacoes: OperacaoParaEntrega[];
  base: Date;
  paradaDoDia: (iso: string) => string | null;
  paradaParcialDoDia: (iso: string) => string | null;
  semPlano: boolean;
  avisoParada: string | null;
  aoFechar: () => void;
}) {
  const sugestoes = useMemo(
    () => sugerirEntregas(operacoes, { base, paradaDoDia, paradaParcialDoDia }),
    [operacoes, base, paradaDoDia, paradaParcialDoDia]
  );
  const comAlerta = sugestoes.filter((s) => s.alertas.length > 0).length;
  const o = useOrdemDaTabela(sugestoes, {
    ordemNatural: "alertas primeiro, depois pela data sugerida",
    valorDe: (s: Sugestao, coluna: string) => {
      if (coluna === "data") return s.data;
      if (coluna === "alerta") return s.alertas.length ? rotuloDoAlerta(s) : "";
      if (coluna === "operacoes") return s.ultimaPelaData?.fim ?? null;
      return (s as unknown as Record<string, unknown>)[coluna];
    },
  });
  const [recado, setRecado] = useState<string | null>(null);

  async function exportar() {
    await baixarPlanilha(
      `datas-de-entrega-sugeridas-${diaIso(new Date())}`,
      ["OP", "Item", "Cliente", "Data sugerida", "Última máquina", "Fim da última máquina", "Porquê", "Alerta"],
      o.linhas.map((s) => [
        s.op,
        s.item,
        s.cliente,
        s.data,
        s.ultimaPelaData?.maquina ?? "",
        s.ultimaPelaData?.fim ?? null,
        s.porque,
        s.alertas.map((a) => a.texto).join(" "),
      ])
    );
  }

  async function copiar() {
    const texto = o.linhas
      .filter((s) => s.data)
      .map((s) => `${s.op}\t${dataCheia(s.data)}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(texto);
      setRecado("Copiado: uma linha por OP, com a data sugerida.");
    } catch {
      setRecado("O navegador não deixou copiar. Use a planilha.");
    }
  }

  return (
    <Janela
      titulo={`Datas de entrega sugeridas (${sugestoes.length} OP${sugestoes.length === 1 ? "" : "s"} sem data)`}
      aoFechar={aoFechar}
      largura="max-w-7xl"
      acoes={
        sugestoes.length > 0 && (
          <>
            <button type="button" onClick={copiar} className={botao("calmo", "pequeno")} title="Copia OP e data sugerida, uma por linha, para colar onde precisar.">
              copiar
            </button>
            <button type="button" onClick={exportar} className={botao("calmo", "pequeno")}>
              Excel
            </button>
          </>
        )
      }
    >
      <div className="space-y-3 text-xs">
        <p className="text-slate-600 dark:text-slate-300">
          A regra: a <b>última máquina por onde o material passa</b>, pela data do plano (a coluna Fim desta tela), +1 dia;
          sábado, domingo e parada da fábrica passam para o próximo dia útil.{" "}
          <b>Nada é gravado aqui: a data de entrega tem de ser colocada no ERP.</b>
        </p>
        {comAlerta > 0 && (
          <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 font-medium text-red-700 dark:border-red-900 dark:bg-red-500/10 dark:text-red-400">
            {comAlerta} OP{comAlerta === 1 ? "" : "s"} com inconsistência no plano: a última operação termina antes de um
            processo anterior, uma etapa começa antes da anterior terminar ou falta horário. Nelas a sugestão usa a data mais
            tarde de todas as operações, nunca a da última operação; confira antes de digitar no ERP.
          </p>
        )}
        {semPlano && (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-800 dark:border-amber-900 dark:bg-amber-500/10 dark:text-amber-300">
            Os horários das máquinas ainda não foram calculados (parâmetros carregando): as sugestões aparecem quando o plano estiver pronto.
          </p>
        )}
        {avisoParada && (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-800 dark:border-amber-900 dark:bg-amber-500/10 dark:text-amber-300">
            {avisoParada}
          </p>
        )}
        {recado && <p className="text-teal-700 dark:text-teal-400">{recado}</p>}

        {sugestoes.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhuma OP sem data: todas as OPs da programação têm data de entrega válida no ERP.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <ThOrdenavel {...o.cabecalho("op", true)} className="px-2 py-1.5">OP</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("item", true)} className="px-2 py-1.5">Item</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("operacoes")} className="px-2 py-1.5" title="Pela ordem do roteiro. Em negrito, a que termina por último pela data: é dela que sai a sugestão.">
                    Operações
                  </ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("data")} className="px-2 py-1.5">Data sugerida</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("porque", true)} className="px-2 py-1.5">Porquê</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("alerta", true)} className="px-2 py-1.5">Alerta</ThOrdenavel>
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((s) => {
                  const grita = s.alertas.length > 0;
                  return (
                    <tr
                      key={s.op}
                      className={`border-b border-slate-100 align-top dark:border-slate-800 ${grita ? "bg-red-50 dark:bg-red-500/10" : ""}`}
                    >
                      <td className="whitespace-nowrap px-2 py-1.5 font-medium text-slate-900 dark:text-slate-100">{s.op}</td>
                      <td className="px-2 py-1.5 text-slate-700 dark:text-slate-300">
                        {s.item}
                        {s.cliente && <div className="text-[11px] text-slate-400">{s.cliente}</div>}
                      </td>
                      <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">
                        {s.etapas.map((e, i) => (
                          <span key={`${e.centro}|${e.seq}`} className="whitespace-nowrap">
                            {i > 0 && <span className="text-slate-400"> › </span>}
                            <span
                              className={
                                e.fim === null
                                  ? "text-red-600 dark:text-red-400"
                                  : e === s.ultimaPelaData
                                    ? "font-semibold text-slate-900 dark:text-slate-100"
                                    : ""
                              }
                            >
                              {e.maquina} {e.fim ? formatarData(e.fim) : "sem horário"}
                            </span>
                          </span>
                        ))}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-semibold text-slate-900 dark:text-slate-100">
                        {s.data ? `${DIAS[s.data.getDay()]} ${dataCheia(s.data)}` : "sem sugestão"}
                      </td>
                      <td className="min-w-[16rem] px-2 py-1.5 text-slate-600 dark:text-slate-300">
                        {s.porque}
                        {s.alertas.map((a, i) => (
                          <div key={i} className="mt-1 font-medium text-red-700 dark:text-red-400">
                            {a.texto}
                          </div>
                        ))}
                      </td>
                      <td className="px-2 py-1.5">
                        {grita ? <Chip rotulo={rotuloDoAlerta(s)} tom="ruim" /> : <span className="text-slate-400">ok</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Janela>
  );
}

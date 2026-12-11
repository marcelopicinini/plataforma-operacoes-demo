"use client";

import { useMemo, useState } from "react";
import { useTiposTeste } from "@/lib/qualidade/useTiposTeste";
import {
  CRITERIO_DE_REVISAO,
  estatisticaDaFamilia,
  familiasComLaudo,
  type EnsaioParaEstatistica,
  type LinhaDaEspecificacao,
} from "@/lib/qualidade/estatisticaDaFamilia";
import { formatarTaxa } from "@/lib/qualidade/reprovacoes";
import { rotuloSlot } from "@/lib/qualidade/comparacao";
import { dataBr } from "@/lib/formato";
import { baixarPlanilha } from "@/lib/pcp/exportarPlanilha";
import ComboBox from "@/components/ui/ComboBox";
import Ordenavel from "@/components/ui/Ordenavel";
import { Cartao, Chip, ThOrdenavel, Vazio, botaoMiudo } from "@/components/ui/base";
import LaudoNaJanela from "@/components/qualidade/LaudoNaJanela";
import { ChipDoCpk } from "@/components/qualidade/CepDaQualidade";
import { caracteristicasCep, chaveDaCaracteristica, type Caracteristica } from "@/lib/qualidade/capacidade";
import { limitesDaMedicao } from "@/lib/qualidade/avaliar";

const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const nomeDaLinha = (l: LinhaDaEspecificacao) => `${l.teste}${l.slot ? ` ${rotuloSlot(l.slot)}` : ""}`;

export default function EstatisticaDaFamilia({ ensaios }: { ensaios: readonly EnsaioParaEstatistica[] }) {
  const { escalaDe } = useTiposTeste();
  const [familia, setFamilia] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);
  const [soReprovadas, setSoReprovadas] = useState(true);
  const [laudo, setLaudo] = useState<{ id: string; rotulo: string } | null>(null);
  const [exportando, setExportando] = useState(false);

  const familias = useMemo(() => familiasComLaudo(ensaios), [ensaios]);
  const resultado = useMemo(() => (familia ? estatisticaDaFamilia(ensaios, familia, escalaDe) : null), [ensaios, familia, escalaDe]);
  const linhas = useMemo(
    () => (resultado ? resultado.linhas.filter((l) => !soReprovadas || l.reprovadas > 0) : []),
    [resultado, soReprovadas]
  );
  const candidatas = resultado?.linhas.filter((l) => l.candidata).length ?? 0;

  const cepDaFamilia = useMemo(() => {
    if (!familia) return new Map<string, Caracteristica>();
    const daFamilia = ensaios.filter((e) => e.familia === familia);
    return new Map(caracteristicasCep(daFamilia, escalaDe).caracteristicas.map((c) => [c.chave, c]));
  }, [ensaios, familia, escalaDe]);
  const cpkDe = (l: LinhaDaEspecificacao): Caracteristica | null => {
    const escala = escalaDe?.(l.teste);
    if (escala?.tipoMedida === "ordinal" || escala?.tipoMedida === "binario") return null;
    const limites = limitesDaMedicao(l.especificacao, l.slot ?? undefined, escala?.sentidoMelhor);
    return limites ? (cepDaFamilia.get(chaveDaCaracteristica(familia, l.teste, l.slot, limites)) ?? null) : null;
  };

  async function exportar() {
    if (!resultado) return;
    setExportando(true);
    try {
      const linhasDoExcel = resultado.linhas.flatMap((l) => {
        const base = [
          familia,
          nomeDaLinha(l),
          l.especificacao,
          l.medicoes,
          l.reprovadas,
          Math.round(l.taxa * 1000) / 10,
          l.desde ? new Date(`${l.desde}T12:00:00`) : null,
          l.primeiraReprova ? new Date(`${l.primeiraReprova}T12:00:00`) : null,
          l.valores ? l.valores.minimo : null,
          l.valores ? l.valores.mediana : null,
          l.valores ? l.valores.maximo : null,
          l.candidata ? "sim" : "",
        ];
        if (l.reprovas.length === 0) return [[...base, "", null, "", "", ""]];
        return l.reprovas.map((r) => [...base, r.numero, r.dia ? new Date(`${r.dia}T12:00:00`) : null, r.produto ?? "", r.op ?? "", String(r.valor)]);
      });
      await baixarPlanilha(
        `estatistica-${familia}`.replace(/[^\w.-]+/g, "_").slice(0, 80),
        ["Família", "Teste", "Especificação", "Medições", "Reprovadas", "Taxa (%)", "Desde", "1ª reprova", "Mínimo medido", "Mediana medida", "Máximo medido", "Candidata a revisão", "Laudo reprovado", "Data do laudo", "Produto", "OP", "Valor reprovado"],
        linhasDoExcel
      );
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-xs text-slate-500 dark:text-slate-400">
        Escolha a família: cada linha é uma especificação (o teste, a sub-medida e o texto da especificação), com quantas
        medições reprovaram, os valores medidos e desde quando. Especificação que reprova muito e há muito tempo, com o
        cliente recebendo, é sinal de especificação a rever com o P&amp;D, não de lote ruim.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full max-w-sm">
          <ComboBox
            opcoes={familias.map((f) => ({ value: f, label: f }))}
            valor={familia}
            onChange={(f) => {
              setFamilia(f);
              setAberta(null);
            }}
            placeholder="Pesquisar família…"
          />
        </div>
        {resultado && (
          <>
            <button type="button" onClick={() => setSoReprovadas((v) => !v)} className={botaoMiudo(soReprovadas)}>
              só as que reprovaram
            </button>
            <button type="button" onClick={exportar} disabled={exportando} className={botaoMiudo(false)}>
              {exportando ? "gerando…" : "Exportar para Excel (para o P&D)"}
            </button>
          </>
        )}
      </div>

      {!resultado ? null : resultado.linhas.length === 0 ? (
        <Vazio titulo="Esta família não tem medição preenchida." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Cartao titulo="Laudos da família" valor={resultado.laudos} sufixo={resultado.desde ? `desde ${dataBr(resultado.desde)}` : undefined} />
            <Cartao titulo="Especificações medidas" valor={resultado.linhas.length} />
            <Cartao titulo="Com reprovação" valor={resultado.linhas.filter((l) => l.reprovadas > 0).length} tom="atencao" />
            <Cartao
              titulo="Candidatas a revisão"
              valor={candidatas}
              tom={candidatas ? "ruim" : "neutro"}
              sufixo={`≥ ${Math.round(CRITERIO_DE_REVISAO.taxaMinima * 100)}% em ${CRITERIO_DE_REVISAO.medicoesMinimas}+ medições, há ${CRITERIO_DE_REVISAO.diasMinimos}+ dias`}
            />
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <Ordenavel
              linhas={linhas}
              ordemNatural="das candidatas a revisão, depois de quem mais reprova"
              valorDe={(l, c) => (c === "teste" ? nomeDaLinha(l) : c === "mediana" ? (l.valores?.mediana ?? null) : c === "cpk" ? (cpkDe(l)?.indices.cpk ?? null) : (l as unknown as Record<string, unknown>)[c])}
            >
              {(o) => (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <tr>
                      <ThOrdenavel {...o.cabecalho("teste", true)} className="px-2 py-1.5">Teste</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("especificacao", true)} className="px-2 py-1.5">Especificação</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("reprovadas")} alinhamento="direita" className="px-2 py-1.5">Reprovadas</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("taxa")} alinhamento="direita" className="px-2 py-1.5">Taxa</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("desde")} className="px-2 py-1.5">Desde</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("primeiraReprova")} className="px-2 py-1.5">1ª reprova</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("mediana")} alinhamento="direita" className="px-2 py-1.5">Medido (mín · mediana · máx)</ThOrdenavel>
                      <th className="px-2 py-1.5 text-right">Reprovados (mín · máx)</th>
                      <ThOrdenavel
                        {...o.cabecalho("cpk")}
                        alinhamento="direita"
                        className="px-2 py-1.5"
                        title="Capacidade dos últimos laudos contra esta especificação: 1,33 ou mais é capaz, abaixo de 1,00 é incapaz. O gráfico está em O que está derivando, abaixo."
                      >
                        Cpk
                      </ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((l) => {
                      const expandida = aberta === l.chave;
                      return (
                        <FragmentoDaLinha
                          key={l.chave}
                          linha={l}
                          capacidade={cpkDe(l)}
                          expandida={expandida}
                          alternar={() => setAberta(expandida ? null : l.chave)}
                          abrirLaudo={(id, rotulo) => setLaudo({ id, rotulo })}
                        />
                      );
                    })}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
          <p className="text-xs text-slate-400">
            O julgamento é o mesmo do laudo (a especificação da sub-medida e a escala do catálogo). Uma medição é um valor
            preenchido: um laudo com L e T conta duas. Ensaio de nota (flexão, visual) não tem mediana. ★ candidata a revisão
            = reprova em pelo menos {Math.round(CRITERIO_DE_REVISAO.taxaMinima * 100)}% de pelo menos {CRITERIO_DE_REVISAO.medicoesMinimas} medições,
            e a primeira reprovação tem {CRITERIO_DE_REVISAO.diasMinimos} dias ou mais. É um sinal para olhar, não um veredito.
            Cpk = capacidade dos últimos laudos contra o limite da linha (o gráfico de controle está em O que está derivando,
            abaixo). Cpk baixo com taxa de reprova alta e antiga reforça a suspeita de especificação irreal.
          </p>
        </>
      )}

      {laudo && <LaudoNaJanela id={laudo.id} rotulo={laudo.rotulo} aoFechar={() => setLaudo(null)} />}
    </div>
  );
}

function FragmentoDaLinha({
  linha: l,
  capacidade,
  expandida,
  alternar,
  abrirLaudo,
}: {
  linha: LinhaDaEspecificacao;
  capacidade: Caracteristica | null;
  expandida: boolean;
  alternar: () => void;
  abrirLaudo: (id: string, rotulo: string) => void;
}) {
  return (
    <>
      <tr
        onClick={l.reprovadas ? alternar : undefined}
        className={`border-t border-slate-100 dark:border-slate-800 ${l.reprovadas ? "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/60" : ""}`}
        title={l.reprovadas ? "Clique para ver os valores que reprovaram" : undefined}
      >
        <td className="px-2 py-1.5 font-medium text-slate-800 dark:text-slate-100">
          {l.reprovadas ? (expandida ? "▾ " : "▸ ") : ""}
          {nomeDaLinha(l)}
          {l.candidata && (
            <span className="ml-1.5 align-middle">
              <Chip rotulo="★ rever spec" tom="ruim" title="Reprova muito e há muito tempo: candidata a revisão da especificação com o P&D." />
            </span>
          )}
          <div className="text-[11px] font-normal text-slate-400">{l.produtos} produto{l.produtos === 1 ? "" : "s"} · {l.laudos} laudo{l.laudos === 1 ? "" : "s"}</div>
        </td>
        <td className="px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300">{l.especificacao || "—"}</td>
        <td className="px-2 py-1.5 text-right tabular-nums">
          <span className={l.reprovadas ? "font-semibold text-red-600 dark:text-red-400" : "text-slate-500"}>{l.reprovadas}</span>
          <span className="text-slate-400"> de {l.medicoes}</span>
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums text-slate-700 dark:text-slate-200">{formatarTaxa(l.taxa)}</td>
        <td className="px-2 py-1.5 whitespace-nowrap text-xs">{dataBr(l.desde)}</td>
        <td className="px-2 py-1.5 whitespace-nowrap text-xs">{dataBr(l.primeiraReprova)}</td>
        <td className="px-2 py-1.5 text-right tabular-nums text-xs text-slate-600 dark:text-slate-300">
          {l.valores ? `${num(l.valores.minimo)} · ${num(l.valores.mediana)} · ${num(l.valores.maximo)}` : "—"}
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums text-xs text-red-600 dark:text-red-400">
          {l.valoresReprovados ? `${num(l.valoresReprovados.minimo)} · ${num(l.valoresReprovados.maximo)}` : "—"}
        </td>
        <td className="px-2 py-1.5 text-right">
          {capacidade ? (
            <ChipDoCpk c={capacidade} />
          ) : (
            <span className="text-xs text-slate-400" title="Sem limite numérico que o laudo leia, ou ensaio de grau ou nota.">
              —
            </span>
          )}
        </td>
      </tr>
      {expandida && (
        <tr className="border-t border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40">
          <td colSpan={9} className="px-4 py-2">
            <p className="mb-1 text-xs text-slate-500 dark:text-slate-400">
              As {l.reprovas.length} medições que reprovaram, da mais recente à mais antiga. Clique no laudo para abrir aqui.
            </p>
            <ul className="grid gap-x-6 gap-y-0.5 text-xs sm:grid-cols-2">
              {l.reprovas.map((r, i) => (
                <li key={`${r.ensaioId ?? r.numero}-${i}`} className="flex items-baseline gap-2">
                  {r.ensaioId ? (
                    <button type="button" onClick={() => abrirLaudo(r.ensaioId!, `Laudo ${r.numero}`)} className="font-mono font-semibold text-teal-700 hover:underline dark:text-teal-400">
                      {r.numero || "s/ nº"}
                    </button>
                  ) : (
                    <span className="font-mono font-semibold">{r.numero || "s/ nº"}</span>
                  )}
                  <span className="w-20 shrink-0 text-slate-500">{dataBr(r.dia)}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">
                    {r.produto ?? "sem produto"}
                    {r.op && <span className="text-slate-400"> · OP {r.op}</span>}
                  </span>
                  <span className="shrink-0 font-semibold text-red-600 dark:text-red-400">{String(r.valor)}</span>
                </li>
              ))}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}

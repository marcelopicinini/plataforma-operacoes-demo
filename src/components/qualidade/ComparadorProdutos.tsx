"use client";

import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ComboBox from "@/components/ui/ComboBox";

import { rotuloMes } from "@/lib/qualidade/graficos";
import { useTiposTeste } from "@/lib/qualidade/useTiposTeste";
import {
  DimensaoComparacao,
  EnsaioComparacao,
  LinhaComparacao,
  MAX_GRUPOS,
  compararGrupos,
  ensaiosDoGrupo,
  filtrarPorPeriodo,
  formatarNumero,
  gruposDisponiveis,
  mesesDisponiveis,
  resumoTextos,
  separarLinhasVazias,
} from "@/lib/qualidade/comparacao";

const LETRAS = ["A", "B", "C", "D", "E", "F"];

const ROTULO: Record<DimensaoComparacao, { um: string; muitos: string; botao: string }> = {
  produto: { um: "Produto", muitos: "produtos", botao: "Comparar produtos" },
  familia: { um: "Família", muitos: "famílias", botao: "Comparar famílias" },
  laudo: { um: "Laudo", muitos: "laudos", botao: "Comparar laudos" },
};

const CORES_GRUPO = [
  { hex: "#0ea5e9", texto: "text-sky-600 dark:text-sky-400" },
  { hex: "#8b5cf6", texto: "text-violet-600 dark:text-violet-400" },
  { hex: "#f59e0b", texto: "text-amber-600 dark:text-amber-400" },
  { hex: "#14b8a6", texto: "text-teal-600 dark:text-teal-400" },

  { hex: "#f43f5e", texto: "text-rose-600 dark:text-rose-400" },
  { hex: "#84cc16", texto: "text-lime-600 dark:text-lime-400" },
];

function formatarPercentual(v: number): string {
  return `${v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function corSituacao(situacao: string | null): string {
  if (situacao === "reprovado") return "text-red-600 dark:text-red-400";
  if (situacao === "ok") return "text-emerald-700 dark:text-emerald-400";
  return "text-slate-800 dark:text-slate-100";
}

export default function ComparadorProdutos({ ensaios }: { ensaios: EnsaioComparacao[] }) {

  const { escalaDe } = useTiposTeste();
  const [dimensao, setDimensao] = useState<DimensaoComparacao>("produto");

  const [selecionados, setSelecionados] = useState<string[]>(["", ""]);
  const [familiaFiltro, setFamiliaFiltro] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const graficoRef = useRef<HTMLDivElement>(null);
  const [exportando, setExportando] = useState(false);

  const familias = useMemo(() => {
    const set = new Set<string>();
    ensaios.forEach((e) => e.familia && set.add(e.familia));
    return [...set].sort();
  }, [ensaios]);

  const testados = useMemo(() => ensaios.filter((e) => e.testado !== false), [ensaios]);
  const meses = useMemo(() => mesesDisponiveis(testados), [testados]);

  const recorte = useMemo(() => filtrarPorPeriodo(testados, de, ate), [testados, de, ate]);

  const base = useMemo(() => {

    if (dimensao === "familia" || !familiaFiltro) return recorte.dentro;
    return recorte.dentro.filter((e) => e.familia === familiaFiltro);
  }, [recorte.dentro, familiaFiltro, dimensao]);

  const grupos = useMemo(() => gruposDisponiveis(base, dimensao), [base, dimensao]);

  const escolhidos = useMemo(
    () =>
      selecionados
        .map((valor, slot) => ({ valor, slot }))
        .filter((g) => g.valor)
        .map((g) => ({ ...g, ensaios: ensaiosDoGrupo(base, dimensao, g.valor) })),
    [selecionados, base, dimensao]
  );

  const repetidos = new Set(escolhidos.map((g) => g.valor)).size !== escolhidos.length;
  const podeComparar = escolhidos.length >= 2 && !repetidos;

  const recorteLinhas = useMemo(
    () =>
      separarLinhasVazias(
        podeComparar
          ? compararGrupos(
              escolhidos.map((g) => ({ nome: g.valor, ensaios: g.ensaios })),
              escalaDe
            )
          : []
      ),
    [podeComparar, escolhidos, escalaDe]
  );

  const linhas = recorteLinhas.comRegistro;

  const dadosGrafico = useMemo(
    () =>
      linhas
        .filter((l) => l.variacoes.some((v) => v !== null))
        .map((l) => {
          const ponto: Record<string, string | number | boolean | null> = {
            nome: l.rotulo.length > 22 ? l.rotulo.slice(0, 21) + "…" : l.rotulo,
          };
          l.variacoes.forEach((v, i) => {
            if (i === 0) return;
            ponto[LETRAS[i]] = v === null ? null : Number(v.toFixed(1));
            ponto[`reprova_${LETRAS[i]}`] = l.valores[i]?.situacao === "reprovado";
          });
          return ponto;
        }),
    [linhas]
  );

  function trocarDimensao(d: DimensaoComparacao) {
    setDimensao(d);
    setSelecionados((s) => s.map(() => ""));
    if (d === "familia") setFamiliaFiltro("");
  }

  function definirGrupo(slot: number, valor: string) {
    setSelecionados((s) => s.map((v, i) => (i === slot ? valor : v)));
  }

  async function exportarPDF() {
    setExportando(true);
    const periodo =
      de || ate ? `${de ? rotuloMes(de) : "início"} a ${ate ? rotuloMes(ate) : "hoje"}` : "todo o histórico";
    const { exportarAnalisePDF } = await import("@/lib/qualidade/exportar-analise");
    await exportarAnalisePDF({
      titulo: `Comparação de ${ROTULO[dimensao].muitos}`,
      contexto: [
        `Período: ${periodo}`,
        ...escolhidos.map(
          (g, i) => `${LETRAS[i]}${i === 0 ? " (referência)" : ""}: ${g.valor}, ${g.ensaios.length} laudo(s)`
        ),
      ],

      colunas: ["Medida", "Especificação", ...escolhidos.map((g, i) => `${g.valor} (${LETRAS[i]})`), "Média dos lados"],
      linhas: linhas.map((l) => [
        l.rotulo + (l.parcial ? " ·" : ""),
        l.especificacao || "—",
        ...l.valores.map((v, i) => {

          if ((v?.n ?? 0) === 0 && (v?.textos.length ?? 0) > 0) return resumoTextos(v!.textos);
          const media = formatarNumero(v?.media ?? null);
          const n = `(${v?.n ?? 0})`;
          if (i === 0 || l.diferencas[i] === null) return `${media} ${n}`;
          const dif = l.diferencas[i]!;
          const varia = l.variacoes[i];
          return `${media} ${n}\n${dif > 0 ? "+" : ""}${formatarNumero(dif)}${
            varia !== null ? ` (${formatarPercentual(varia)})` : ""
          }`;
        }),
        textoDaMediaDosLados(l),
      ]),
      grafico: graficoRef.current,
      nota:

        (dimensao === "laudo"
          ? "Cada lado é UM laudo: o valor é a medição dele, não uma média de vários. "
          : "Média sobre todos os laudos de cada lado. ") +
        "(n) = quantos valores numéricos entraram na conta. A última coluna é a média simples dos lados (cada lado pesa um) e, entre parênteses, quantos lados entraram. Ensaio sem número aparece com o resultado escrito (ex.: SEM DANOS) e quantos laudos o registraram. Abaixo de cada valor, a diferença frente à referência. Medidas marcadas com · existem só em alguns dos lados." +
        (recorteLinhas.escondidas.length > 0
          ? ` ${recorteLinhas.escondidas.length} medida(s) ficaram fora por estar em branco em todos os lados: ${recorteLinhas.escondidas.join(", ")}.`
          : "") +
        (dimensao === "familia"
          ? " Comparando famílias, a média mistura as variantes (projetos, clientes) de dentro de cada uma."
          : ""),
      nomeArquivo: `Comparacao ${escolhidos.map((g) => g.valor).join(" x ")}`.slice(0, 90),
    });
    setExportando(false);
  }

  const rotuloDim = ROTULO[dimensao].um;
  const opcoesGrupo = [
    { value: "", label: "escolher…" },
    ...grupos.map((g) => ({ value: g.valor, label: g.label })),
  ];
  const opcoesMes = (vazio: string) => [
    { value: "", label: vazio },
    ...meses.map((m) => ({ value: m, label: rotuloMes(m) })),
  ];
  const referencia = escolhidos[0];

  return (
    <div className="space-y-4">

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-md border border-slate-300 p-0.5 dark:border-slate-700">
          {(["produto", "familia", "laudo"] as DimensaoComparacao[]).map((d) => (
            <button
              key={d}
              onClick={() => trocarDimensao(d)}
              className={`rounded px-3 py-1 text-sm transition ${
                dimensao === d
                  ? "bg-teal-600 text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {ROTULO[d].botao}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Período:</span>
          <div className="w-28">
            <ComboBox
              opcoes={opcoesMes("desde o início")}
              valor={de}
              onChange={setDe}
              placeholder="mês…"
            />
          </div>
          <span>até</span>
          <div className="w-28">
            <ComboBox
              opcoes={opcoesMes("até hoje")}
              valor={ate}
              onChange={setAte}
              placeholder="mês…"
            />
          </div>
          {(de || ate) && (
            <button
              onClick={() => {
                setDe("");
                setAte("");
              }}
              className="rounded border border-slate-300 px-2 py-0.5 transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              limpar
            </button>
          )}
        </div>
      </div>

      {de && ate && de > ate && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
          O mês inicial é posterior ao final. Nenhum laudo cabe nesse período.
        </p>
      )}

      {dimensao !== "familia" && (
        <label className="block max-w-sm text-xs text-slate-500 dark:text-slate-400">
          Família (opcional: reduz a lista)
          <div className="mt-1">
            <ComboBox
              opcoes={[
                { value: "", label: `Todas as famílias (${familias.length})` },
                ...familias.map((f) => ({ value: f, label: f })),
              ]}
              valor={familiaFiltro}
              onChange={(v) => {
                setFamiliaFiltro(v);
                setSelecionados((s) => s.map(() => ""));
              }}
              placeholder="Buscar família…"
            />
          </div>
        </label>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {selecionados.map((valor, slot) => (
          <div key={slot}>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                <strong className={CORES_GRUPO[slot].texto}>{LETRAS[slot]}</strong>, {rotuloDim}
                {slot === 0 && <span className="ml-1 text-slate-400">(referência)</span>}
              </span>
              {selecionados.length > 2 && (
                <button
                  onClick={() => setSelecionados((s) => s.filter((_, i) => i !== slot))}
                  className="rounded px-1 text-slate-400 transition hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"
                  title="Remover este lado"
                >
                  ✕
                </button>
              )}
            </div>
            <div className="mt-1">
              <ComboBox
                opcoes={opcoesGrupo}
                valor={valor}
                onChange={(v) => definirGrupo(slot, v)}
                placeholder={`Buscar ${rotuloDim.toLowerCase()}…`}
              />
            </div>
          </div>
        ))}
        {selecionados.length < MAX_GRUPOS && (
          <div className="flex items-end">
            <button
              onClick={() => setSelecionados((s) => [...s, ""])}
              className="w-full rounded-md border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-500 transition hover:border-teal-500 hover:text-teal-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-teal-500"
            >
              + adicionar {ROTULO[dimensao].um.toLowerCase()}
            </button>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-400">
        {grupos.length} {ROTULO[dimensao].muitos} disponíveis. Até{" "}
        {MAX_GRUPOS} lados; as diferenças são sempre calculadas frente ao <strong>A</strong>.
      </p>

      {recorte.semData > 0 && (de || ate) && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          {recorte.semData} laudo(s) ficaram fora por não ter data legível registrada.
        </p>
      )}

      {repetidos && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
          Há {ROTULO[dimensao].muitos} repetidos entre os lados.
          Escolha itens diferentes.
        </p>
      )}

      {!repetidos && escolhidos.length < 2 && (
        <p className="py-6 text-center text-sm text-slate-400">
          Escolha ao menos dois {ROTULO[dimensao].muitos} para
          comparar. É calculada a média de <strong>todos</strong> os laudos de cada lado, teste a
          teste. Não é tendência no tempo, é um lado frente ao outro.
        </p>
      )}

      {podeComparar && (
        <>
          <div className="flex flex-wrap gap-4 text-xs">
            {escolhidos.map((g, i) => (
              <span key={g.slot} className="text-slate-500 dark:text-slate-400">
                <strong className={CORES_GRUPO[g.slot].texto}>{LETRAS[i]}:</strong> {g.valor}.{" "}
                {g.ensaios.length} laudo(s)
              </span>
            ))}
            {(de || ate) && (
              <span className="text-slate-400">
                Período: {de ? rotuloMes(de) : "início"} a {ate ? rotuloMes(ate) : "hoje"}
              </span>
            )}
            {linhas.length > 0 && (
              <button
                onClick={exportarPDF}
                disabled={exportando}
                className="ml-auto rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {exportando ? "Gerando…" : "Exportar PDF"}
              </button>
            )}
          </div>

          {linhas.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Nenhum resultado preenchido nos laudos destes lados no período escolhido.
            </p>
          ) : (
            <>

              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-900/40">
                      <th className="px-3 py-2">Medida</th>
                      <th className="px-3 py-2">Especificação</th>
                      {escolhidos.map((g, i) => (
                        <th
                          key={g.slot}
                          className="px-3 py-2 text-right align-bottom"
                          title={g.valor}
                        >

                          <span
                            className={`block max-w-[13rem] truncate normal-case ${CORES_GRUPO[g.slot].texto}`}
                          >
                            {g.valor}
                          </span>
                          <span className="block text-[10px] font-normal text-slate-400">
                            {LETRAS[i]}
                            {i === 0 ? " · referência" : ""}: média (n)
                          </span>
                        </th>
                      ))}
                      <th className="border-l border-slate-200 px-3 py-2 text-right align-bottom dark:border-slate-800">
                        <span className="block normal-case text-slate-600 dark:text-slate-300">Média dos lados</span>
                        <span className="block text-[10px] font-normal text-slate-400">cada lado pesa um (lados)</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map((l) => (
                      <LinhaTabela key={l.chave} linha={l} slots={escolhidos.map((g) => g.slot)} />
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-400">
                {dimensao === "laudo"
                  ? "Cada lado é UM laudo, então o valor é a medição dele, não uma média de vários. "
                  : "Média sobre todos os laudos do lado. "}
                <strong>n</strong> = quantos valores numéricos
                entraram (resultados como &quot;NA&quot; ou &quot;SEM DANOS&quot; não entram na
                média). Verde/vermelho = a média cumpre ou não a especificação. Abaixo de cada valor,
                a diferença frente ao <strong>A</strong>. A última coluna é a média simples dos lados
                escolhidos (cada lado pesa um, por mais laudos que tenha). Medidas que só alguns lados têm aparecem
                marcadas com <strong>·</strong>
                {dimensao === "familia" &&
                  ", comparando famílias, a média mistura as variantes (projetos, clientes) de dentro de cada uma"}
                . Ensaio sem número aparece com o resultado escrito (ex.:{" "}
                <strong>SEM DANOS</strong>) e quantos laudos o registraram.
                {recorteLinhas.escondidas.length > 0 && (
                  <>
                    {" "}
                    <span title={recorteLinhas.escondidas.join(", ")}>
                      {recorteLinhas.escondidas.length} medida(s) ficaram fora por estar em branco em
                      todos os lados
                    </span>
                    .
                  </>
                )}
              </p>

              {dadosGrafico.length > 0 && escolhidos.length > 1 && (
                <div>
                  <h3 className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-200">
                    Quanto cada lado difere de A ({referencia.valor}) em %
                  </h3>
                  <p className="mb-2 text-xs text-slate-400">
                    Cada teste tem unidade própria, então o gráfico mostra a diferença{" "}
                    <strong>relativa</strong>, acima de zero, o lado mede mais que A; abaixo, mede
                    menos. Se é bom ou ruim depende da especificação (barra com contorno vermelho = a
                    média daquele lado reprova).
                  </p>
                  <div className="h-72" ref={graficoRef}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={dadosGrafico}
                        margin={{ top: 4, right: 8, left: -18, bottom: 68 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#33415555" />
                        <XAxis
                          dataKey="nome"
                          angle={-38}
                          textAnchor="end"
                          interval={0}
                          height={78}
                          tick={{ fontSize: 10, fill: "#94a3b8" }}
                        />
                        <YAxis unit="%" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                        <ReferenceLine y={0} stroke="#64748b" />
                        <Tooltip
                          {...TOOLTIP}
                          formatter={(v) => formatarPercentual(Number(v))}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        {escolhidos.slice(1).map((g, i) => {
                          const letra = LETRAS[i + 1];
                          return (
                            <Bar
                              key={g.slot}
                              dataKey={letra}
                              name={`${letra}, ${g.valor}`}
                              radius={[3, 3, 0, 0]}
                            >
                              {dadosGrafico.map((d, j) => (
                                <Cell
                                  key={j}
                                  fill={CORES_GRUPO[g.slot].hex}
                                  stroke={d[`reprova_${letra}`] ? "#dc2626" : undefined}
                                  strokeWidth={d[`reprova_${letra}`] ? 2 : 0}
                                />
                              ))}
                            </Bar>
                          );
                        })}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function LinhaTabela({ linha, slots }: { linha: LinhaComparacao; slots: number[] }) {
  const { valores, diferencas, variacoes, parcial } = linha;
  return (
    <tr className="border-b border-slate-100 dark:border-slate-800/60">
      <td className="px-3 py-1.5 text-slate-800 dark:text-slate-100">
        {linha.rotulo}
        {parcial && (
          <span className="ml-1 text-amber-500" title="Só alguns dos lados têm esta medida">
            ·
          </span>
        )}
      </td>
      <td className="px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400">
        {linha.especificacao || "—"}
      </td>
      {valores.map((v, i) => {
        const dif = diferencas[i];
        const varia = variacoes[i];
        return (
          <td
            key={slots[i]}
            className={`px-3 py-1.5 text-right align-top ${corSituacao(v?.situacao ?? null)}`}
          >

            {(v?.n ?? 0) === 0 && (v?.textos.length ?? 0) > 0 ? (
              <span
                className="text-xs text-slate-600 dark:text-slate-300"
                title={v!.textos.map((t) => `${t.valor}: ${t.n}`).join("\n")}
              >
                {resumoTextos(v!.textos)}
              </span>
            ) : (
              <>
                {formatarNumero(v?.media ?? null)}
                <span className="ml-1 text-xs text-slate-400">({v?.n ?? 0})</span>

                {(v?.textos.length ?? 0) > 0 && (
                  <div
                    className="text-xs text-slate-500 dark:text-slate-400"
                    title={v!.textos.map((t) => `${t.valor}: ${t.n}`).join("\n")}
                  >
                    {resumoTextos(v!.textos)}
                  </div>
                )}
              </>
            )}
            {i > 0 && (v?.n ?? 0) > 0 && (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {dif === null ? (
                  "—"
                ) : (
                  <>
                    {dif > 0 ? "+" : ""}
                    {formatarNumero(dif)}
                    {varia !== null && (
                      <span className="ml-1 text-slate-400">({formatarPercentual(varia)})</span>
                    )}
                  </>
                )}
              </div>
            )}
          </td>
        );
      })}
      <td
        className={`border-l border-slate-200 px-3 py-1.5 text-right align-top font-medium dark:border-slate-800 ${corSituacao(linha.mediaDosLados.situacao)}`}
        title={linha.mediaDosLados.textos.map((t) => `${t.valor}: ${t.n}`).join("\n") || undefined}
      >
        {textoDaMediaDosLados(linha)}
      </td>
    </tr>
  );
}

function textoDaMediaDosLados(l: LinhaComparacao): string {
  const m = l.mediaDosLados;
  if (m.media !== null) return `${formatarNumero(m.media)} (${m.lados})`;
  return m.textos.length ? resumoTextos(m.textos) : "—";
}

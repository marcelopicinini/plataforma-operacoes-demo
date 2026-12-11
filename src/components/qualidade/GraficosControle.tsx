"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ResultadoTeste } from "@/lib/qualidade/types";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import { lerPaginado } from "@/lib/supabase/paginar";
import {
  serieResultado,
  submedidasDisponiveis,
  testeEhDeGrau,
  testesDisponiveis,
} from "@/lib/qualidade/graficos";
import {
  EnsaioComparacao,
  filtrarPorPeriodo,
  mesesDisponiveis,
} from "@/lib/qualidade/comparacao";

import { rotuloMes } from "@/lib/qualidade/graficos";
import GraficoMultiLinha from "@/components/qualidade/GraficoMultiLinha";
import ComparadorProdutos from "@/components/qualidade/ComparadorProdutos";
import CoberturaTestes from "@/components/qualidade/CoberturaTestes";
import EstatisticaDaFamilia from "@/components/qualidade/EstatisticaDaFamilia";
import CepDaQualidade from "@/components/qualidade/CepDaQualidade";
import ComboBox from "@/components/ui/ComboBox";

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
        {titulo}
      </h2>
      {children}
    </section>
  );
}

export default function GraficosControle() {

  const [ensaios, setEnsaios] = useState<(EnsaioComparacao & { id?: string })[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [familiasSel, setFamiliasSel] = useState<string[]>([]);
  const [testeChave, setTesteChave] = useState("");
  const [submedida, setSubmedida] = useState("média");

  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const graficoRef = useRef<HTMLDivElement>(null);
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    const supabase = criarClienteNavegador();
    async function carregar() {

      const lido = await lerPaginado<Record<string, unknown>>((de, ate2, contar) =>
        supabase
          .from("ensaios")

          .select(
            "id, numero, familia, produto, op, data_texto, testado, testes",
            contar ? { count: "exact" } : undefined
          )
          .range(de, ate2)
      );
      if (!lido.ok) {
        setErro(mensagemErroBanco(lido.erro, "Falha ao carregar os ensaios"));
        return;
      }
      const todos: (EnsaioComparacao & { id?: string })[] = lido.linhas.map((r) => ({
        id: (r.id as string | null) ?? undefined,
        numero: (r.numero as string | null) ?? undefined,
        familia: r.familia as string | null,
        produto: (r.produto as string | null) ?? null,
        op: (r.op as string | null) ?? null,
        data: (r.data_texto as string | null) ?? null,
        testado: (r.testado as boolean | null) ?? true,
        testes: (r.testes as ResultadoTeste[]) ?? [],
      }));
      setEnsaios(todos);
      const fams = [...new Set(todos.map((e) => e.familia).filter(Boolean) as string[])].sort();
      setFamiliasSel(fams.slice(0, 2));
      setCarregando(false);
    }
    carregar();
  }, []);

  const familias = useMemo(() => {
    const set = new Set<string>();
    ensaios.forEach((e) => e.familia && set.add(e.familia));
    return [...set].sort();
  }, [ensaios]);

  const ensaiosParaTestes = useMemo(() => {
    if (familiasSel.length === 0) return ensaios;
    const set = new Set(familiasSel);
    return ensaios.filter((e) => e.familia && set.has(e.familia));
  }, [ensaios, familiasSel]);

  const testes = useMemo(
    () => testesDisponiveis(ensaiosParaTestes),
    [ensaiosParaTestes]
  );

  const submedidas = useMemo(
    () => (testeChave ? submedidasDisponiveis(ensaiosParaTestes, testeChave) : []),
    [ensaiosParaTestes, testeChave]
  );

  const meses = useMemo(() => mesesDisponiveis(ensaios), [ensaios]);
  const noPeriodo = useMemo(
    () => filtrarPorPeriodo(ensaios, de, ate).dentro,
    [ensaios, de, ate]
  );

  const serie = useMemo(() => {
    if (familiasSel.length === 0 || !testeChave)
      return { pontos: [], familias: [], totalAmostras: 0 };
    return serieResultado(noPeriodo, familiasSel, testeChave, submedida);
  }, [noPeriodo, familiasSel, testeChave, submedida]);

  const deGrau = useMemo(() => {
    if (!testeChave) return false;
    const dentro =
      familiasSel.length === 0
        ? noPeriodo
        : noPeriodo.filter((e) => e.familia && familiasSel.includes(e.familia));
    return testeEhDeGrau(dentro, testeChave);
  }, [noPeriodo, familiasSel, testeChave]);

  function adicionarFamilia(f: string) {
    if (!f) return;
    setFamiliasSel((atual) => (atual.includes(f) ? atual : [...atual, f]));
  }
  function removerFamilia(f: string) {
    setFamiliasSel((atual) => atual.filter((x) => x !== f));
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- escolhe o primeiro ensaio quando a lista chega
    if (!testeChave && testes.length) setTesteChave(testes[0].chave);
  }, [testes, testeChave]);

  const temSub =
    submedidas.length > 1 || (submedidas.length === 1 && submedidas[0] !== "_");

  const opcoesMes = (vazio: string) => [
    { value: "", label: vazio },
    ...meses.map((m) => ({ value: m, label: rotuloMes(m) })),
  ];

  async function exportarPDF() {
    setExportando(true);
    const rotuloTeste = testes.find((t) => t.chave === testeChave)?.rotulo ?? testeChave;
    const { exportarAnalisePDF } = await import("@/lib/qualidade/exportar-analise");
    await exportarAnalisePDF({
      titulo: "Tendência de resultado",
      contexto: [
        `Ensaio: ${rotuloTeste}${temSub && submedida !== "média" ? `, ${submedida}` : ""}`,
        `Famílias: ${familiasSel.join(", ")}`,
        `Período: ${de ? rotuloMes(de) : "início"} a ${ate ? rotuloMes(ate) : "hoje"}`,
      ],

      colunas: ["Mês", ...serie.familias],
      linhas: serie.pontos.map((p) => [
        String(p.rotulo),
        ...serie.familias.map((f) => {
          const v = p[f];
          return typeof v === "number" ? v.toLocaleString("pt-BR") : "—";
        }),
      ]),
      grafico: graficoRef.current,
      nota: `Média mensal · ${serie.totalAmostras} medições. Cada valor é a média dos resultados daquele mês; valores não numéricos são ignorados. "—" = nenhuma medição da família naquele mês.`,
      nomeArquivo: `Tendencia ${rotuloTeste} ${familiasSel.join(" ")}`.slice(0, 90),
    });
    setExportando(false);
  }

  if (carregando) {
    return (
      <p className="py-12 text-center text-sm text-slate-400">
        Carregando base de ensaios…
      </p>
    );
  }
  if (erro) return <p className="py-12 text-center text-sm text-red-500">{erro}</p>;

  return (
    <div className="space-y-6">

      <Secao titulo="Comparar produtos, famílias ou laudos lado a lado">
        <ComparadorProdutos ensaios={ensaios} />
      </Secao>

      <Secao titulo="Tendência de resultado por família e ensaio: a característica está se mantendo, melhorando ou piorando?">
        <div className="space-y-3">

          <div>
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Famílias (uma linha por família: pode escolher várias)
            </label>
            <div className="mt-1 sm:max-w-md">
              <ComboBox
                opcoes={[
                  { value: "", label: "Adicionar família…" },
                  ...familias
                    .filter((f) => !familiasSel.includes(f))
                    .map((f) => ({ value: f, label: f })),
                ]}
                valor=""
                onChange={adicionarFamilia}
                placeholder="Buscar família…"
              />
            </div>
            {familiasSel.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {familiasSel.map((f) => (
                  <span
                    key={f}
                    className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                  >
                    {f}
                    <button
                      onClick={() => removerFamilia(f)}
                      className="text-teal-600 hover:text-teal-900 dark:text-teal-400"
                      title="Remover"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="flex-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              Teste a acompanhar
              <div className="mt-1">
                <ComboBox
                  opcoes={testes.map((t) => ({ value: t.chave, label: `${t.rotulo} (${t.n})` }))}
                  valor={testeChave}
                  onChange={(v) => {
                    if (v === testeChave) return;
                    setTesteChave(v);
                    setSubmedida("média");
                  }}
                  placeholder="Selecione um teste…"
                />
              </div>
            </label>

            {testeChave && temSub && (
              <label className="sm:w-56 text-xs font-medium text-slate-500 dark:text-slate-400">
                Sub-medida
                <div className="mt-1">
                  <ComboBox
                    opcoes={[{ value: "média", label: "Média (todas)" }, ...submedidas.filter((s) => s !== "_").map((s) => ({ value: s, label: s }))]}
                    valor={submedida}
                    onChange={setSubmedida}
                  />
                </div>
              </label>
            )}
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
            {serie.pontos.length > 0 && (
              <button
                onClick={exportarPDF}
                disabled={exportando}
                className="ml-auto rounded-md border border-slate-300 px-2.5 py-1 text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {exportando ? "Gerando…" : "Exportar PDF"}
              </button>
            )}
          </div>

          {de && ate && de > ate && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              O mês inicial é depois do final. Nenhum laudo entra nesse intervalo.
            </p>
          )}
        </div>

        <div className="mt-5">
          {familiasSel.length === 0 || !testeChave ? (
            <p className="py-12 text-center text-sm text-slate-400">
              Escolha ao menos uma família e um teste para ver a tendência.
            </p>
          ) : serie.pontos.length === 0 ? (
            <p className="mx-auto max-w-xl py-12 text-center text-sm text-slate-400">
              {deGrau ? (
                <>
                  Este ensaio é registrado por <strong>grau</strong> (G1 a G5),
                  não por medida. Não existe média de grau que signifique algo,
                  então não há linha de tendência. Para ver como os graus se
                  distribuem e comparar produtos, use{" "}
                  <strong>Comparar produtos ou famílias</strong> abaixo.
                </>
              ) : (
                "Sem valores numéricos para esse teste nas famílias e meses disponíveis."
              )}
            </p>
          ) : (
            <>
              <div ref={graficoRef}>
                <GraficoMultiLinha dados={serie.pontos} series={serie.familias} />
              </div>
              <p className="mt-2 text-xs text-slate-400">
                Média mensal · {serie.totalAmostras} medições usadas. Cada ponto é
                a média dos resultados daquele mês; valores não numéricos são ignorados.
              </p>
            </>
          )}
        </div>
      </Secao>

      <Secao titulo="Aprovação por família: problema de processo ou especificação a rever">
        <EstatisticaDaFamilia ensaios={ensaios} />
      </Secao>

      <Secao titulo="Quanto do que entra é testado e quanto só é guardado (skip lot)">
        <CoberturaTestes ensaios={ensaios} />
      </Secao>

      <Secao titulo="Capacidade de cada ensaio (Cpk) e alarmes antes de reprovar">
        <CepDaQualidade ensaios={ensaios} />
      </Secao>
    </div>
  );
}

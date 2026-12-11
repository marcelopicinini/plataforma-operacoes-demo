"use client";

import TextoRecolhivel from "@/components/ui/TextoRecolhivel";
import { ESTILO_TOOLTIP, ESTILO_TOOLTIP_ITEM, ESTILO_TOOLTIP_ROTULO, TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  filtrar,
  filtrarFatias,
  filtrarOps,
  mediana,
  resumirPeriodo,
  tabelaDeParadas,
  tendenciaDeParadas,
  MOTIVO_TEMPO_TOTAL,
  MOTIVO_PARADAS_TOTAIS,
  velocidadePorProduto,
  MINIMO_MIN_PARA_VELOCIDADE,
  MINIMO_OPS_POR_PRODUTO,
  opMedeVelocidade,
  SETUP_LONGO_MIN,
  baldeDoRecorte,
  type DiaMaquina,
  type FatiaDia,
  type OpDaMaquina,
  type SetupLongo,
} from "@/lib/mes/eficiencia";

import { horas } from "@/lib/mes/paradas";
import { FAIXA_VELOCIDADE } from "@/lib/eficiencia/limpeza";
import { analiseGuardada, buscarAnalise, type RespostaAnalise } from "@/lib/mes/cacheAnalise";
import Frescor from "./Frescor";
import { desviosDaMaquina } from "@/lib/mes/desvios";
import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";

export const NOMES: Record<string, string> = {
  "LA-01": "Linha Alfa",
  "LB-01": "Linha Beta",
  "PT-03": "Zincagem",
};
export const nomeDe = (m: string) => NOMES[m] ?? m;

export const MAQUINAS_CONFIAVEIS = ["LA-01", "LB-01"];

export const COR = {
  produzindo: "#0d9488",
  parada: "#d97706",
  fora: "#64748b",
  contexto: "#64748b",
};

export const nf = (n: number, casas = 0) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export const pct = (n: number, casas = 0) => `${nf(n * 100, casas)}%`;

const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export const hojeLocal = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

export function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function rotuloDia(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  return `${DIAS_SEMANA[d.getUTCDay()]} ${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

export const CORES_TENDENCIA = [
  "#3987e5",
  "#d95926",
  "#199e70",
  "#7c3aed",
  "#db2777",
  "#0891b2",
];
const MAXIMO_MOTIVOS_NA_TENDENCIA = CORES_TENDENCIA.length;

export function Cartao({
  titulo,
  valor,
  nota,
  base,
}: {
  titulo: string;
  valor: string;
  nota: string;

  base?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
      <div className="text-xs text-slate-500 dark:text-slate-400">{titulo}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{valor}</div>
      <div className="text-xs text-slate-500 dark:text-slate-400">{nota}</div>
      {base && <div className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">{base}</div>}
    </div>
  );
}

export function Secao({
  titulo,
  responde,
  children,
}: {
  titulo: string;

  responde: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{titulo}</h3>
      <TextoRecolhivel texto={responde} className="mt-0.5 mb-4 text-xs text-slate-400" />
      {children}
    </section>
  );
}

export function BotaoRotulos({ ativo, onClick }: { ativo: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`rounded-full border px-3 py-1 text-xs transition ${
        ativo
          ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-300"
          : "border-slate-300 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
      }`}
      title="Mostrar os valores nos pontos do gráfico"
    >
      rótulos {ativo ? "✓" : ""}
    </button>
  );
}

export const ESTILO_ROTULO = { fontSize: 10, fill: "#94a3b8" } as const;

export function Botao({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`rounded-md border px-3 py-1.5 text-sm transition ${
        ativo
          ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-300"
          : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

export const PRESETS = [
  { dias: 7, rotulo: "7 dias" },
  { dias: 30, rotulo: "30 dias" },
  { dias: 90, rotulo: "90 dias" },
  { dias: 365, rotulo: "1 ano" },
];

const MAXIMO_DIAS_NA_LINHA_DO_TEMPO = 42;

export default function AnaliseProducao() {

  const [resposta, setResposta] = useState<RespostaAnalise | null>(analiseGuardada);

  useEffect(() => {
    let vivo = true;
    buscarAnalise().then((d) => {
      if (!vivo) return;

      setResposta((antes) => (d.ok || antes === null ? d : antes));
    });
    return () => {
      vivo = false;
    };
  }, []);

  if (resposta === null) {
    return <p className="py-12 text-center text-sm text-slate-400">Lendo o histórico…</p>;
  }
  if (!resposta.ok || !resposta.dias || !resposta.fatias || !resposta.ops) {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <p className="font-semibold">{resposta.mensagem ?? "sem resposta"}</p>
        {resposta.oQueFazer && <p className="mt-1">{resposta.oQueFazer}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">

      <Frescor coleta={resposta.ultimaColeta ?? null} />
      <Painel
        dias={resposta.dias}
        fatias={resposta.fatias}
        ops={resposta.ops}
        opsRecusadas={resposta.opsRecusadas ?? 0}
      />
    </div>
  );
}

function Painel({
  dias,
  fatias,
  ops,
}: {
  dias: DiaMaquina[];
  fatias: FatiaDia[];
  ops: OpDaMaquina[];
  opsRecusadas: number;
}) {
  const [maquina, setMaquina] = useState<string>("LA-01");
  const [preset, setPreset] = useState<number | "livre">(30);
  const [de, setDe] = useState(() => somarDias(hojeLocal(), -29));
  const [ate, setAte] = useState(hojeLocal);

  function aplicarPreset(d: number) {
    setPreset(d);
    setAte(hojeLocal());
    setDe(somarDias(hojeLocal(), -(d - 1)));
  }

  const diasF = useMemo(() => filtrar(dias, de, ate, maquina), [dias, de, ate, maquina]);
  const fatiasF = useMemo(() => filtrarFatias(fatias, de, ate, maquina), [fatias, de, ate, maquina]);
  const opsF = useMemo(() => filtrarOps(ops, de, ate, maquina), [ops, de, ate, maquina]);

  const avisos = useMemo(
    () =>
      desviosDaMaquina(
        dias.filter((d) => d.maquina === maquina),
        hojeLocal()
      ),
    [dias, maquina]
  );

  const resumo = useMemo(() => resumirPeriodo(diasF), [diasF]);
  const velocidade = useMemo(() => velocidadePorProduto(opsF), [opsF]);

  const ritmoContraPadrao = useMemo(() => {
    const razoes: number[] = [];
    for (const o of opsF) {
      if (!opMedeVelocidade(o) || o.padrao <= 0) continue;
      razoes.push(o.pecas / o.minutosProduzindo / o.padrao);
    }
    return { mediana: mediana(razoes), ops: razoes.length };
  }, [opsF]);

  const setups = useMemo(() => {
    const todos: number[] = [];
    for (const d of diasF) todos.push(...d.setupsMin);
    const reais = todos.filter((m) => m >= 2);
    const cliques = todos.filter((m) => m < 2);
    return {
      todos,
      eventosReais: reais.length,
      cliques: cliques.length,
      minCliques: cliques.reduce((s, v) => s + v, 0),
      totalMin: todos.reduce((s, v) => s + v, 0),
    };
  }, [diasF]);

  const longos = useMemo(() => {
    const l: (SetupLongo & { maquina: string; dia: string })[] = [];
    for (const d of diasF)
      for (const s of d.setupsLongos) l.push({ ...s, maquina: d.maquina, dia: d.dia });
    return l.sort((a, b) => b.min - a.min).slice(0, 10);
  }, [diasF]);

  const totalDias = useMemo(() => {
    let n = 0;
    for (let d = de; d <= ate; d = somarDias(d, 1)) n++;
    return n;
  }, [de, ate]);

  return (
    <div className="space-y-5">

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex gap-1.5">
          {MAQUINAS_CONFIAVEIS.map((m) => (
            <Botao key={m} ativo={maquina === m} onClick={() => setMaquina(m)}>
              {nomeDe(m)}
            </Botao>
          ))}
        </div>
        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-800" />
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <Botao key={p.dias} ativo={preset === p.dias} onClick={() => aplicarPreset(p.dias)}>
              {p.rotulo}
            </Botao>
          ))}
          <Botao ativo={preset === "livre"} onClick={() => setPreset("livre")}>
            Livre
          </Botao>
        </div>
        {preset === "livre" && (
          <div className="flex items-center gap-2 text-sm">
            <input
              type="date"
              value={de}
              onChange={(e) => setDe(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <span className="text-slate-400">a</span>
            <input
              type="date"
              value={ate}
              onChange={(e) => setAte(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        )}
        <span className="ml-auto text-xs text-slate-400">
          {nomeDe(maquina)} · {rotuloDia(de)} a {rotuloDia(ate)}
        </span>
      </div>

      {avisos.length > 0 && (
        <div className="space-y-2">
          {avisos.map((a) => (
            <div
              key={a.metrica}
              className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-700/60 dark:bg-amber-950/40"
            >
              <span className="font-semibold text-amber-900 dark:text-amber-200">
                ⚠ {a.rotulo} piorou {pct(a.piora)}
              </span>
              <span className="text-amber-800 dark:text-amber-300">
                {nf(a.recente, 1)} {a.unidade} nos {a.rotuloRecente} contra {nf(a.base, 1)} em{" "}
                {a.rotuloBase}
              </span>
              <span className="text-xs text-amber-700/80 dark:text-amber-400/80">
                {a.opsRecente} OPs recentes x {a.opsBase} na base · independe do período escolhido
                acima
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Cartao
          titulo="Ocupação"
          valor={pct(resumo.ocupacao)}
          nota="do tempo ligado, produzindo"
          base={`${horas(resumo.minutosProduzindo + resumo.minutosParadaProducao)} ligada`}
        />
        <Cartao
          titulo="Parada por OP"
          valor={`${nf(resumo.minutosParadaPorOp)} min`}
          nota={`${horas(resumo.minutosParadaProducao)} paradas`}
          base={`${resumo.ops} OPs no período`}
        />
        <Cartao
          titulo="Setup por OP"
          valor={`${nf(resumo.ops > 0 ? setups.totalMin / resumo.ops : 0)} min`}
          nota={`${horas(setups.totalMin)} de setup no período`}
          base={`${resumo.ops} OPs no período`}
        />
        <Cartao
          titulo="Velocidade"
          valor={`${nf(velocidade.referencia, 1)} pç/min`}
          nota={
            ritmoContraPadrao.ops > 0
              ? `${pct(ritmoContraPadrao.mediana)} do padrão de cadastro`
              : "mediana das OPs, produzindo"
          }
          base={`${velocidade.opsNaReferencia} OPs com peça boa`}
        />
        <Cartao
          titulo="Peças"
          valor={nf(resumo.pecas)}
          nota={`dia típico ${nf(resumo.pecasPorDiaTipico)} pç`}
          base={`${resumo.diasComProducao} dias com produção`}
        />
        <Cartao
          titulo="OPs"
          valor={nf(resumo.ops)}
          nota={`${nf(resumo.opsApontadas)} com peças lançados`}
          base={`${pct(resumo.ops > 0 ? resumo.opsApontadas / resumo.ops : 0)} apontadas`}
        />
      </div>

      <LinhaDoTempo fatias={fatiasF} totalDias={totalDias} />

      <ParetoDeParadas dias={diasF} totalOps={resumo.ops} />

      <PadraoSemanal fatias={fatiasF} de={de} ate={ate} />

      <TendenciaDeMotivos dias={diasF} />

      <SetupEmFoco
        setups={setups}
        longos={longos}
        totalOps={resumo.ops}
        minutosLigado={resumo.minutosProduzindo + resumo.minutosParadaProducao}
      />

      <VelocidadePorProduto velocidade={velocidade} maquina={maquina} />

      {resumo.lancamentosDescartados > 0 && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <strong>Aviso de qualidade do dado:</strong> {nf(resumo.lancamentosDescartados)} lançamentos ({nf(resumo.pecasDescartados)} pç) ficaram fora porque a quantidade não cabe no tempo de máquina. Vale conferir o apontamento no MES.
        </p>
      )}
    </div>
  );
}

export function LinhaDoTempo({ fatias, totalDias }: { fatias: FatiaDia[]; totalDias: number }) {
  if (totalDias > MAXIMO_DIAS_NA_LINHA_DO_TEMPO) {
    return (
      <Secao
        titulo="Linha do tempo"
        responde="O que aconteceu em cada hora de cada dia. É onde o dado ganha ou perde a confiança."
      >
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Com {totalDias} dias no recorte, a linha do tempo viraria papel de parede. Escolha um
          período de até {MAXIMO_DIAS_NA_LINHA_DO_TEMPO} dias para vê-la.
        </p>
      </Secao>
    );
  }

  const linhas = [...fatias].sort((a, b) => b.dia.localeCompare(a.dia));

  return (
    <Secao
      titulo="Linha do tempo"
      responde="O que aconteceu em cada hora de cada dia. Verde-azulado produzindo, âmbar parada de produção, cinza fora do ar. O evento é fatiado na meia-noite: fim de semana aparece onde aconteceu."
    >
      <div className="flex items-center gap-4 pb-3 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm" style={{ background: COR.produzindo }} />
          produzindo
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm" style={{ background: COR.parada }} />
          parada de produção
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-slate-300 dark:bg-slate-700" />
          fora do ar
        </span>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[40rem]">

          <div className="mb-1 flex pl-20">
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="flex-1 text-center text-[10px] text-slate-400">
                {h % 3 === 0 ? `${h}h` : ""}
              </div>
            ))}
          </div>

          <div className="space-y-0.5">
            {linhas.map((f) => (
              <div key={`${f.dia}|${f.maquina}`} className="flex items-center">
                <div className="w-20 shrink-0 pr-2 text-right text-[11px] text-slate-500 dark:text-slate-400">
                  {rotuloDia(f.dia)}
                </div>
                <div className="flex h-4 flex-1 gap-px">
                  {Array.from({ length: 24 }, (_, h) => {
                    const prod = f.prod[h];
                    const parada = f.parada[h];
                    const fora = f.fora[h];
                    const total = prod + parada + fora;

                    let cor = "transparent";
                    if (total > 0) {
                      if (prod >= parada && prod >= fora) cor = COR.produzindo;
                      else if (parada >= fora) cor = COR.parada;
                      else cor = "";
                    }
                    const titulo = `${rotuloDia(f.dia)}, ${h}h: ${nf(prod)} min produzindo, ${nf(parada)} min parada, ${nf(fora)} min fora do ar`;
                    return (
                      <div
                        key={h}
                        title={titulo}
                        className={`flex-1 rounded-[2px] ${
                          total === 0
                            ? "bg-slate-100 dark:bg-slate-900"
                            : cor === ""
                              ? "bg-slate-300 dark:bg-slate-700"
                              : ""
                        }`}
                        style={cor && cor !== "transparent" ? { background: cor } : undefined}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Secao>
  );
}

type MedidaDoPareto = "pct" | "horas" | "ambos";

type LinhaDoPareto = {
  nome: string;
  nomeCompleto: string;
  tipo: string;
  fatia: number;
  acumulada: number;
  minutos: number;
  porOp: number;
  ocorrencias: number;
  media: number;
};

function CaixinhaDoPareto({ active, payload }: { active?: boolean; payload?: { payload?: LinhaDoPareto }[] }) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  return (
    <div
      style={ESTILO_TOOLTIP}
      className="min-w-52 rounded-lg px-2.5 py-2"
    >
      <div style={ESTILO_TOOLTIP_ROTULO}>{d.nomeCompleto}</div>
      <Numero rotulo="tempo parado" valor={horas(d.minutos)} />
      <Numero rotulo="por OP" valor={`${nf(d.porOp)} min`} />
      <Numero rotulo="fatia do tempo parado" valor={`${nf(d.fatia)}%`} />
      <Numero rotulo="acumulado até aqui" valor={`${nf(d.acumulada)}%`} />

      {d.ocorrencias > 0 && (
        <Numero rotulo="ocorrências" valor={`${nf(d.ocorrencias)} · ${nf(d.media, 1)} min cada`} />
      )}
    </div>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 tabular-nums" style={ESTILO_TOOLTIP_ITEM}>
      <span style={{ color: "var(--grafico-tooltip-rotulo)" }}>{rotulo}</span>
      <span className="font-semibold">{valor}</span>
    </div>
  );
}

export function ParetoDeParadas({
  dias,
  totalOps,

  recorte,
}: {
  dias: DiaMaquina[];
  totalOps: number;
  recorte?: string;
}) {
  const [agrupamento, setAgrupamento] = useState<"motivo" | "tipo">("motivo");
  const [medida, setMedida] = useState<MedidaDoPareto>("pct");

  const dados = useMemo(() => {
    const producao = tabelaDeParadas(dias, agrupamento, totalOps).filter(
      (l) => l.balde === "producao" && l.minutos > 0
    );
    const total = producao.reduce((s, l) => s + l.minutos, 0);
    if (total === 0) return [];

    const topo = producao.slice(0, 9);
    const resto = producao.slice(9);

    const ocorrenciasDoResto = resto.reduce((s, l) => s + l.ocorrencias, 0);
    const minutosDoResto = resto.reduce((s, l) => s + l.minutos, 0);
    const linhas = [
      ...topo.map((l) => ({
        nome: l.chave,
        tipo: l.tipo,
        minutos: l.minutos,
        porOp: l.minutosPorOp,
        ocorrencias: l.ocorrencias,
        media: l.media,
      })),
      ...(resto.length > 0
        ? [
            {
              nome: `outros (${resto.length})`,
              tipo: "",
              minutos: minutosDoResto,
              porOp: resto.reduce((s, l) => s + l.minutosPorOp, 0),
              ocorrencias: ocorrenciasDoResto,
              media: ocorrenciasDoResto > 0 ? minutosDoResto / ocorrenciasDoResto : 0,
            },
          ]
        : []),
    ];

    let acumulado = 0;
    return linhas.map((l): LinhaDoPareto => {
      acumulado += l.minutos;
      return {
        nome: l.nome.length > 18 ? `${l.nome.slice(0, 17)}…` : l.nome,
        nomeCompleto: l.nome,
        tipo: l.tipo,
        fatia: (l.minutos / total) * 100,
        acumulada: (acumulado / total) * 100,
        minutos: l.minutos,
        porOp: l.porOp,
        ocorrencias: l.ocorrencias,
        media: l.media,
      };
    });
  }, [dias, agrupamento, totalOps]);

  return (
    <Secao
      titulo="Onde o tempo parado se concentra"
      responde="Os dois ou três motivos que pagam o período. Barra e linha acumulada dividem a mesma régua: % do tempo de parada de produção."
    >
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Botao ativo={agrupamento === "motivo"} onClick={() => setAgrupamento("motivo")}>
          Por motivo
        </Botao>
        <Botao ativo={agrupamento === "tipo"} onClick={() => setAgrupamento("tipo")}>
          Por tipo
        </Botao>
        <span className="mx-1 text-slate-300 dark:text-slate-700">|</span>
        <Botao ativo={medida === "pct"} onClick={() => setMedida("pct")}>
          %
        </Botao>
        <Botao ativo={medida === "horas"} onClick={() => setMedida("horas")}>
          Horas
        </Botao>
        <Botao ativo={medida === "ambos"} onClick={() => setMedida("ambos")}>
          Ambos
        </Botao>
      </div>

      {dados.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">Sem parada de produção no recorte.</p>
      ) : (
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={dados} margin={{ top: 8, right: 16, bottom: 40, left: 0 }}>
              <CartesianGrid strokeDasharray="" vertical={false} strokeOpacity={0.15} />
              <XAxis
                dataKey="nome"
                tick={{ fontSize: 11 }}
                angle={-32}
                textAnchor="end"
                interval={0}
              />

              {medida !== "horas" && (
                <YAxis
                  yAxisId="pct"
                  tick={{ fontSize: 11 }}
                  domain={[0, 100]}
                  tickFormatter={(v: number) => `${v}%`}
                />
              )}
              {medida !== "pct" && (
                <YAxis
                  yAxisId="h"
                  orientation={medida === "ambos" ? "right" : "left"}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v: number) => `${nf(v / 60)}h`}
                />
              )}

              <Tooltip content={<CaixinhaDoPareto />} />
              {medida !== "horas" && (
                <Bar
                  yAxisId="pct"
                  dataKey="fatia"
                  name="fatia do tempo parado"
                  fill={COR.parada}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={medida === "ambos" ? 22 : 44}
                />
              )}
              {medida !== "pct" && (
                <Bar
                  yAxisId="h"
                  dataKey="minutos"
                  name="tempo parado"
                  fill={COR.contexto}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={medida === "ambos" ? 22 : 44}
                />
              )}

              {medida !== "horas" && (
                <Line
                  yAxisId="pct"
                  type="monotone"
                  dataKey="acumulada"
                  name="acumulado"
                  stroke={COR.contexto}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {dados.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <Ordenavel linhas={dados} ordemNatural="do Pareto">
            {(o) => (
              <table className="w-full min-w-[42rem] text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <ThOrdenavel {...o.cabecalho("nomeCompleto", true)} className="py-1.5 pr-3">{agrupamento === "tipo" ? "Tipo" : "Motivo"}</ThOrdenavel>

                    {agrupamento === "motivo" && <ThOrdenavel {...o.cabecalho("tipo", true)} className="py-1.5 pr-3">Tipo</ThOrdenavel>}
                    <ThOrdenavel {...o.cabecalho("porOp")} alinhamento="direita" className="py-1.5 pr-3">Min/OP</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("minutos")} alinhamento="direita" className="py-1.5 pr-3">Horas</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("ocorrencias")} alinhamento="direita" className="py-1.5 pr-3">Ocorrências</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("media")} alinhamento="direita" className="py-1.5 pr-3" title="Minutos por ocorrência. Ao lado do min/OP, os dois dizem se a parada é FREQUENTE ou LONGA — e isso pede remédios diferentes.">Min/ocorrência</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("fatia")} alinhamento="direita" className="py-1.5 pr-3">Fatia</ThOrdenavel>
                    <th className="py-1.5 text-right">Acumulado</th>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((d) => (
                    <tr
                      key={d.nomeCompleto}
                      className="border-b border-slate-50 last:border-0 dark:border-slate-900"
                    >
                      <td className="py-1.5 pr-3 text-slate-800 dark:text-slate-100">{d.nomeCompleto}</td>
                      {agrupamento === "motivo" && (
                        <td className="py-1.5 pr-3 text-slate-500 dark:text-slate-400">{d.tipo || "—"}</td>
                      )}

                      <td className="py-1.5 pr-3 text-right font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {nf(d.porOp, 1)} min
                      </td>
                      <td className="py-1.5 pr-3 text-right font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {horas(d.minutos)}
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-slate-500 dark:text-slate-400">
                        {d.ocorrencias > 0 ? nf(d.ocorrencias) : "—"}
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-slate-500 dark:text-slate-400">
                        {d.ocorrencias > 0 ? `${nf(d.media, 1)} min` : "—"}
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-slate-500 dark:text-slate-400">
                        {nf(d.fatia)}%
                      </td>

                      <td className="py-1.5 text-right tabular-nums text-slate-500 dark:text-slate-400">
                        {o.ordem ? "—" : `${nf(d.acumulada)}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      )}

      {dados.length > 0 && (
        <p className="mt-2 text-xs text-slate-400">
          {recorte ? `${recorte} · ` : ""}
          {nf(totalOps)} OPs no período · <strong>min/OP</strong> divide o tempo do motivo por{" "}
          <strong>todas</strong> as OPs do período, não só pelas atingidas — é assim que a meta da
          fábrica fala. Em SETUP OPERACIONAL a ocorrência <strong>é a OP</strong> (o sensor lança
          essa parada sozinho a cada fim de produção, então contar eventos confundiria).
        </p>
      )}
    </Secao>
  );
}

export function PadraoSemanal({ fatias, de, ate }: { fatias: FatiaDia[]; de: string; ate: string }) {
  const grade = useMemo(() => {

    const soma: number[][] = Array.from({ length: 7 }, () => new Array(24).fill(0));
    const ocorrencias = new Array(7).fill(0);

    for (let d = de; d <= ate; d = somarDias(d, 1)) {
      ocorrencias[new Date(`${d}T12:00:00Z`).getUTCDay()]++;
    }
    for (const f of fatias) {
      const ds = new Date(`${f.dia}T12:00:00Z`).getUTCDay();
      for (let h = 0; h < 24; h++) soma[ds][h] += f.parada[h];
    }

    const media: number[][] = soma.map((linha, ds) =>
      linha.map((v) => (ocorrencias[ds] > 0 ? v / ocorrencias[ds] : 0))
    );
    const maior = Math.max(...media.flat(), 1);
    return { media, maior, ocorrencias };
  }, [fatias, de, ate]);

  const ordem = [1, 2, 3, 4, 5, 6, 0];

  return (
    <Secao
      titulo="O padrão da semana"
      responde="Em que hora de que dia a parada de produção se concentra. Média de minutos parados naquela hora, por ocorrência do dia da semana no recorte."
    >
      <div className="overflow-x-auto">
        <div className="min-w-[40rem]">
          <div className="mb-1 flex pl-12">
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="flex-1 text-center text-[10px] text-slate-400">
                {h % 3 === 0 ? `${h}h` : ""}
              </div>
            ))}
          </div>
          <div className="space-y-0.5">
            {ordem.map((ds) => (
              <div key={ds} className="flex items-center">
                <div className="w-12 shrink-0 pr-2 text-right text-[11px] text-slate-500 dark:text-slate-400">
                  {DIAS_SEMANA[ds]}
                </div>
                <div className="flex h-5 flex-1 gap-px">
                  {Array.from({ length: 24 }, (_, h) => {
                    const v = grade.media[ds][h];
                    const alfa = v <= 0 ? 0 : 0.15 + 0.85 * (v / grade.maior);
                    return (
                      <div
                        key={h}
                        title={`${DIAS_SEMANA[ds]} ${h}h: média de ${nf(v)} min parada por ${DIAS_SEMANA[ds]} (${grade.ocorrencias[ds]} no recorte)`}
                        className="flex-1 rounded-[2px] bg-slate-100 dark:bg-slate-900"
                        style={
                          v > 0 ? { background: `rgba(217, 119, 6, ${alfa.toFixed(2)})` } : undefined
                        }
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-end gap-2 text-[10px] text-slate-400">
            <span>0 min</span>
            <div className="flex h-2.5 w-24 overflow-hidden rounded-sm">
              {[0.15, 0.35, 0.55, 0.8, 1].map((a) => (
                <div key={a} className="flex-1" style={{ background: `rgba(217, 119, 6, ${a})` }} />
              ))}
            </div>
            <span>{nf(grade.maior)} min</span>
          </div>
        </div>
      </div>
    </Secao>
  );
}

export function TendenciaDeMotivos({ dias }: { dias: DiaMaquina[] }) {

  const disponiveis = useMemo(
    () => [
      MOTIVO_TEMPO_TOTAL,
      MOTIVO_PARADAS_TOTAIS,
      ...tabelaDeParadas(dias, "motivo", 1)
        .filter((l) => l.balde === "producao" && l.minutos > 0)
        .slice(0, 8)
        .map((l) => l.chave),
    ],
    [dias]
  );

  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [rotulos, setRotulos] = useState(false);

  const ativos = escolhidos.filter((m) => disponiveis.includes(m));
  const emUso = ativos.length > 0 ? ativos : disponiveis.slice(0, 1);

  const balde = baldeDoRecorte(dias);
  const pontos = useMemo(() => tendenciaDeParadas(dias, emUso, balde), [dias, emUso, balde]);

  function alternar(motivo: string) {
    setEscolhidos(() => {
      const ja = emUso.includes(motivo);
      if (ja) return emUso.filter((m) => m !== motivo);
      if (emUso.length >= MAXIMO_MOTIVOS_NA_TENDENCIA) return emUso;
      return [...emUso, motivo];
    });
  }

  return (
    <Secao
      titulo="A evolução de um motivo"
      responde="Escolha até três itens e acompanhe os minutos POR OP ao longo do tempo. 'Tempo total' soma TODAS as paradas de produção com setup; 'Paradas totais' é a mesma soma sem o setup operacional. Por OP e não em horas: horas sobem quando a fábrica trabalha mais, e o gráfico puniria o mês cheio."
    >
      <div className="mb-3 flex flex-wrap gap-1.5">
        {disponiveis.map((m) => {
          const i = emUso.indexOf(m);
          const ativo = i >= 0;
          return (
            <button
              key={m}
              type="button"
              onClick={() => alternar(m)}
              aria-pressed={ativo}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                ativo
                  ? "border-slate-400 bg-slate-100 font-medium text-slate-800 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100"
                  : "border-slate-300 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
              }`}
            >
              {ativo && (
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: CORES_TENDENCIA[i] }}
                />
              )}
              {m.length > 26 ? `${m.slice(0, 25)}…` : m}
            </button>
          );
        })}
        <span className="ml-auto">
          <BotaoRotulos ativo={rotulos} onClick={() => setRotulos((v) => !v)} />
        </span>
      </div>

      {pontos.length < 2 ? (
        <p className="py-8 text-center text-sm text-slate-400">
          O recorte tem {pontos.length === 0 ? "nenhum" : "só um"} ponto de{" "}
          {balde === "mes" ? "mês" : "semana"}. Amplie o período para ver tendência.
        </p>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={pontos} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid vertical={false} strokeOpacity={0.15} />
              <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={(v: number) => `${v}`}
                label={{ value: "min/OP", angle: -90, position: "insideLeft", fontSize: 11 }}
              />
              <Tooltip
                {...TOOLTIP}
                labelFormatter={(rotulo, itens) => {
                  const d = itens?.[0]?.payload;
                  return d ? `${rotulo} · ${d.ops} OPs` : String(rotulo);
                }}
                formatter={(valor, nome) => [`${nf(Number(valor), 1)} min/OP`, String(nome)]}
              />
              {emUso.map((m, i) => (
                <Line
                  key={m}
                  type="monotone"
                  dataKey={(p: { valores: Record<string, number> }) => p.valores[m] ?? 0}
                  name={m}
                  stroke={CORES_TENDENCIA[i]}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                >
                  {rotulos && (
                    <LabelList
                      dataKey={(p: { valores: Record<string, number> }) => p.valores[m] ?? 0}
                      position="top"
                      formatter={(v) => nf(Number(v), 1)}
                      style={ESTILO_ROTULO}
                    />
                  )}
                </Line>
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="mt-2 text-xs text-slate-400">
        {balde === "mes" ? "Um ponto por mês" : "Um ponto por semana"} · o denominador de cada
        ponto são as OPs daquele {balde === "mes" ? "mês" : "trecho"}, mostradas ao passar o mouse.
      </p>
    </Secao>
  );
}

const FAIXAS = [
  { ate: 2, rotulo: "até 2" },
  { ate: 5, rotulo: "2 a 5" },
  { ate: 10, rotulo: "5 a 10" },
  { ate: 20, rotulo: "10 a 20" },
  { ate: 45, rotulo: "20 a 45" },
  { ate: Infinity, rotulo: "45 ou mais" },
];

export function SetupEmFoco({
  setups,
  longos,
  totalOps,
  minutosLigado,
}: {
  setups: {
    todos: number[];
    eventosReais: number;
    cliques: number;
    minCliques: number;
    totalMin: number;
  };
  longos: (SetupLongo & { maquina: string; dia: string })[];
  totalOps: number;
  minutosLigado: number;
}) {
  const histograma = useMemo(() => {
    const contagem = FAIXAS.map((f) => ({ faixa: f.rotulo, eventos: 0, minutos: 0 }));
    for (const m of setups.todos) {
      const i = FAIXAS.findIndex((f) => m < f.ate || f.ate === Infinity);
      const alvo = contagem[i === -1 ? contagem.length - 1 : i];
      alvo.eventos++;
      alvo.minutos += m;
    }
    return contagem;
  }, [setups.todos]);

  const porOp = totalOps > 0 ? setups.totalMin / totalOps : 0;

  return (
    <Secao
      titulo="Setup em foco"
      responde="O SETUP OPERACIONAL é lançado pelo SENSOR, sozinho, sempre que a máquina para de produzir; o operador só reclassifica quando registra outro motivo. Por isso a régua daqui é minutos POR OP do período, nunca a duração típica de um evento: um evento pode durar 2 minutos até alguém apontar o motivo de verdade, e a média por evento confunde."
    >
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao
          titulo="Setup por OP"
          valor={`${nf(porOp)} min`}
          nota={`${horas(setups.totalMin)} de setup no período`}
          base={`${totalOps} OPs no período`}
        />
        <Cartao
          titulo="Eventos por OP"
          valor={totalOps > 0 ? nf(setups.eventosReais / totalOps, 1) : "0"}
          nota="paradas de 2 min ou mais por ordem"
          base={`${nf(setups.eventosReais)} eventos no período`}
        />
        <Cartao
          titulo="Micro-paradas"
          valor={nf(setups.cliques)}
          nota={`abaixo de 2 min, somando só ${horas(setups.minCliques)}`}
          base="o sensor lança sozinho; inflam a contagem, não o tempo"
        />
        <Cartao
          titulo="Do tempo ligado"
          valor={pct(minutosLigado > 0 ? setups.totalMin / minutosLigado : 0)}
          nota="é setup, entre produzir e parar"
          base={`${horas(minutosLigado)} de máquina ligada`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h4 className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-200">
            A distribuição das durações
          </h4>
          <p className="mb-2 text-xs text-slate-400">
            Eventos por faixa de minutos. O tempo está à direita; a contagem, à esquerda.
          </p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={histograma} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
                <CartesianGrid vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="faixa" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  {...TOOLTIP}
                  formatter={(valor, nome) =>
                    nome === "eventos"
                      ? [nf(Number(valor)), "eventos"]
                      : [horas(Number(valor)), "tempo somado"]
                  }
                  labelFormatter={(faixa) => `${faixa} min`}
                />
                <Bar dataKey="eventos" fill={COR.parada} radius={[3, 3, 0, 0]} maxBarSize={44} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div>
          <h4 className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-200">
            Os dez piores do período
          </h4>
          <p className="mb-2 text-xs text-slate-400">
            Acima de {SETUP_LONGO_MIN} min, com dia e OP: dá para perguntar o que houve.
          </p>
          {longos.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Nenhum setup acima de {SETUP_LONGO_MIN} min no recorte.
            </p>
          ) : (
            <Ordenavel linhas={longos} ordemNatural="da mais longa">
              {(o) => (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                      <ThOrdenavel {...o.cabecalho("inicio")} className="py-1.5">Quando</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("ordem")} className="py-1.5">OP</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("min")} alinhamento="direita" className="py-1.5">Duração</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((s, i) => (
                      <tr
                        key={`${s.inicio}|${i}`}
                        className="border-b border-slate-100 dark:border-slate-800/60"
                      >
                        <td className="py-1.5 text-slate-700 dark:text-slate-200">
                          {rotuloDia(s.dia)}{" "}
                          <span className="text-slate-400">
                            {new Date(s.inicio).toLocaleTimeString("pt-BR", {
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: "America/Sao_Paulo",
                            })}
                          </span>
                        </td>
                        <td className="py-1.5 tabular-nums text-slate-600 dark:text-slate-300">
                          {s.ordem ?? "sem OP"}
                        </td>
                        <td className="py-1.5 text-right font-medium tabular-nums text-slate-900 dark:text-slate-100">
                          {nf(s.min)} min
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          )}
        </div>
      </div>
    </Secao>
  );
}

export function VelocidadePorProduto({
  velocidade,
  maquina,
}: {
  velocidade: ReturnType<typeof velocidadePorProduto>;
  maquina: string;
}) {
  const { produtos, referencia } = velocidade;
  const top = produtos.slice(0, 18);
  const maior = Math.max(referencia, ...top.map((p) => p.p75), 1) * 1.08;

  return (
    <Secao
      titulo={`Velocidade por produto na ${nomeDe(maquina)}`}
      responde="Qual produto rouba capacidade, e onde o cadastro discorda da realidade. Acabamentos e variantes do mesmo produto viram uma linha só (EIXO EX-110 ZINCADO, BRUTO e CROMADO são um produto)."
    >
      {top.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">
          Nenhum produto com {MINIMO_OPS_POR_PRODUTO} ou mais OPs limpas no recorte. Amplie o
          período.
        </p>
      ) : (
        <>

          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-8 rounded-sm" style={{ background: `${COR.produzindo}55` }} />
              metade das OPs roda dentro desta faixa
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-4 w-1 rounded-sm" style={{ background: COR.produzindo }} />
              velocidade típica (mediana)
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="h-4 w-1 rounded-sm border bg-white dark:bg-slate-950"
                style={{ borderColor: COR.parada }}
              />
              padrão de cadastro
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-4 w-px bg-slate-500 dark:bg-slate-400" />
              mediana da máquina
            </span>
            <span className="text-slate-400">
              típica à ESQUERDA do laranja = rodando abaixo do cadastro
            </span>
          </div>
          <div className="space-y-1.5">
            {top.map((p) => {

              const temPadrao = p.padrao > 0;
              const razao = temPadrao
                ? p.mediana / p.padrao
                : referencia > 0
                  ? p.mediana / referencia
                  : 0;
              const lento = razao < 0.85;
              const acima = temPadrao && razao > 1.15;
              return (
                <div key={p.item} className="flex items-center gap-2 text-sm">
                  <div
                    className="w-44 shrink-0 truncate text-slate-700 dark:text-slate-200"
                    title={p.itens > 1 ? `${p.item} · ${p.itens} variantes agrupadas` : p.item}
                  >
                    {p.item}
                    {p.itens > 1 && (
                      <span className="ml-1 text-xs text-slate-400">×{p.itens}</span>
                    )}
                  </div>
                  <div className="relative h-6 flex-1 rounded bg-slate-100 dark:bg-slate-900">

                    <div
                      className="absolute top-1.5 bottom-1.5 rounded-sm"
                      style={{
                        left: `${(p.p25 / maior) * 100}%`,
                        width: `${Math.max(((p.p75 - p.p25) / maior) * 100, 0.5)}%`,
                        background: `${COR.produzindo}55`,
                      }}
                    />

                    <span
                      className="absolute top-1/2 -translate-x-full -translate-y-1/2 pr-1 text-[10px] text-slate-400 tabular-nums"
                      style={{ left: `${(p.p25 / maior) * 100}%` }}
                    >
                      {nf(p.p25, 1)}
                    </span>
                    <span
                      className="absolute top-1/2 -translate-y-1/2 pl-1 text-[10px] text-slate-400 tabular-nums"
                      style={{ left: `${(p.p75 / maior) * 100}%` }}
                    >
                      {nf(p.p75, 1)}
                    </span>

                    <div
                      className="absolute top-1 bottom-1 w-1 rounded-sm"
                      style={{ left: `${(p.mediana / maior) * 100}%`, background: COR.produzindo }}
                      title={`${p.item}: mediana ${nf(p.mediana, 1)} pç/min em ${p.ops} OPs`}
                    />

                    {temPadrao && p.padrao <= maior && (
                      <div
                        className="absolute top-1 bottom-1 w-1 rounded-sm border bg-white dark:bg-slate-950"
                        style={{ left: `${(p.padrao / maior) * 100}%`, borderColor: COR.parada }}
                        title={`padrão de cadastro: ${nf(p.padrao, 1)} pç/min`}
                      />
                    )}

                    <div
                      className="absolute top-0 bottom-0 w-px bg-slate-500 dark:bg-slate-400"
                      style={{ left: `${(referencia / maior) * 100}%` }}
                    />
                  </div>
                  <div className="w-28 shrink-0 text-right tabular-nums sm:w-52">
                    <span
                      className={
                        lento
                          ? "font-semibold text-amber-700 dark:text-amber-400"
                          : "text-slate-700 dark:text-slate-200"
                      }
                    >
                      {nf(p.mediana, 1)} pç/min
                    </span>
                    <span className="ml-1.5 text-xs text-slate-400">
                      {temPadrao ? (
                        <>
                          {pct(razao)} do padrão {nf(p.padrao, 0)}
                          {acima ? " ↑" : ""}
                        </>
                      ) : (
                        <>{pct(razao)} da máquina</>
                      )}{" "}
                      · {p.ops} OPs
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Referência da máquina: {nf(referencia, 1)} pç/min sobre {velocidade.opsNaReferencia}{" "}
            OPs. Só entram OPs com {MINIMO_MIN_PARA_VELOCIDADE} min ou mais produzindo, peça
            limpo e velocidade de {FAIXA_VELOCIDADE.min} a {FAIXA_VELOCIDADE.max} pç/min (a régua de todas as telas); produto precisa de {MINIMO_OPS_POR_PRODUTO} OPs para ganhar linha. Em âmbar, o
            que roda abaixo de 85% do próprio padrão de cadastro: ou o padrão está otimista, ou o
            produto tem problema de processo. A seta para cima é o contrário, produto rodando bem
            acima do cadastro: o padrão está subestimado e a programação ganha folga de graça.
          </p>
        </>
      )}
    </Secao>
  );
}
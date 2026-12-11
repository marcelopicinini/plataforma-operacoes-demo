"use client";

import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { baldeDoRecorte } from "@/lib/mes/eficiencia";
import { useMemo, useState } from "react";
import {
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { filtrarOps, velocidadePorProduto } from "@/lib/mes/eficiencia";
import {
  familiasDaMaquina,
  velocidadeDaMaquina,
  tendenciaDeVelocidade,
  comMediaDaMaquina,
  MEDIA_DA_MAQUINA,
  MINIMO_OPS_FAMILIA,
} from "@/lib/mes/velocidadeDaFamilia";
import {
  BotaoRotulos,
  CORES_TENDENCIA,
  ESTILO_ROTULO,
  Secao,
  VelocidadePorProduto,
  nf,
} from "@/components/mes/AnaliseProducao";
import { ComAnalise, FiltroRecorte, useRecorte } from "./Vivo";
import { coberturaDoCadastro, type MapaDeFamilias } from "@/lib/mes/familiaDoDw";
import { useEffect } from "react";
import type { RespostaAnalise } from "@/lib/mes/cacheAnalise";
import EstadoDoErp from "@/components/ui/EstadoDoErp";
import { dataHoraBr } from "@/lib/formato";

type RespostaFamilias = {
  ok?: boolean;
  familias?: MapaDeFamilias;
  ops?: number;
  geradoEm?: string;
  mensagem?: string;
  cache?: { lidoEm?: string };
};

export default function FamiliasVivo() {
  return <ComAnalise partes={["ops"]}>{(r) => <Conteudo r={r} />}</ComAnalise>;
}

function Conteudo({ r }: { r: RespostaAnalise }) {
  const recorte = useRecorte();
  const { maquina, de, ate } = recorte;

  const opsF = useMemo(() => filtrarOps(r.ops!, de, ate, maquina), [r.ops, de, ate, maquina]);
  const velocidade = useMemo(() => velocidadePorProduto(opsF), [opsF]);

  const daMaquina = useMemo(() => velocidadeDaMaquina(opsF, maquina), [opsF, maquina]);

  const [mapa, setMapa] = useState<MapaDeFamilias | null>(null);

  const [retrato, setRetrato] = useState<RespostaFamilias | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/mes/familias")
      .then((res) => res.json())
      .then((j: RespostaFamilias) => {
        if (!vivo) return;
        setRetrato(j);
        setMapa(j?.ok ? ((j.familias ?? {}) as MapaDeFamilias) : {});
      })
      .catch(() => {
        if (!vivo) return;
        setRetrato(null);
        setMapa({});
      });
    return () => {
      vivo = false;
    };
  }, []);

  return (
    <div className="space-y-5">
      <FiltroRecorte r={recorte} />

      <MediaDaMaquina medida={daMaquina} maquina={maquina} />

      <ComoAgrupou mapa={mapa} ops={opsF.map((o) => o.ordem)} retrato={retrato} />

      <TendenciaDeFamilias r={r} maquina={maquina} de={de} ate={ate} mapa={mapa} />

      <VelocidadePorProduto velocidade={velocidade} maquina={maquina} />
    </div>
  );
}

function MediaDaMaquina({
  medida,
  maquina,
}: {
  medida: { vel: number; ops: number; minutos: number; pecas: number } | null;
  maquina: string | null;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Velocidade média {maquina ? `da ${maquina}` : "das máquinas"} no recorte
      </p>
      {medida === null ? (
        <p className="mt-1 text-sm text-slate-400">
          Sem minuto produzindo no recorte — não há denominador para uma velocidade.
        </p>
      ) : (
        <>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {String(medida.vel).replace(".", ",")}{" "}
            <span className="text-base font-normal text-slate-500 dark:text-slate-400">pç/min</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {medida.pecas.toLocaleString("pt-BR")} pç limpos ÷{" "}
            {medida.minutos.toLocaleString("pt-BR")} min produzindo, em {medida.ops} OPs. Peças
            sobre minutos — <strong>nunca média das velocidades das famílias</strong>, que daria o
            mesmo peso a uma família de 40 h e a outra de 20 min.
          </p>
        </>
      )}
    </section>
  );
}

function ComoAgrupou({
  mapa,
  ops,
  retrato,
}: {
  mapa: MapaDeFamilias | null;
  ops: readonly string[];
  retrato: RespostaFamilias | null;
}) {

  if (mapa === null) return null;

  const c = coberturaDoCadastro(mapa, ops);
  const tudo = c.doCadastro === c.total;

  const lidoEm = retrato?.cache?.lidoEm ?? retrato?.geradoEm ?? null;
  const naoRespondeu = retrato?.ok === false ? retrato.mensagem : null;

  return (
    <p
      className={`rounded-md px-3 py-2 text-xs ${
        tudo
          ? "bg-slate-50 text-slate-500 dark:bg-slate-900 dark:text-slate-400"
          : "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
      }`}
    >
      {tudo ? (
        <>
          Agrupado pela <strong>família do cadastro do ERP</strong>, casada pela OP —{" "}
          {c.total} OPs no recorte, todas encontradas.
        </>
      ) : (
        <>
          ⚠️ <strong>{c.doCadastro} de {c.total} OPs</strong> agrupadas pela família do cadastro
          do ERP. As {c.total - c.doCadastro} restantes foram agrupadas <strong>deduzindo do
          nome do item</strong>, que o MES corta em 18 caracteres, e nelas a mesma família pode
          aparecer partida em várias (EIXO, EIXO ZINCADO, EIXO BRUTO). Costuma ser o ERP
          fora da rede da fábrica, ou OP nova ainda não replicada.
        </>
      )}
      {lidoEm && (
        <span className="mt-1 block text-[11px] opacity-80">
          Cadastro lido do ERP em {dataHoraBr(lidoEm)}. O ERP só responde de dentro da rede da
          empresa: fora dela vale esta leitura, e OP criada depois dela ainda não tem família de
          cadastro. <EstadoDoErp corpo={retrato} />
        </span>
      )}
      {naoRespondeu && (
        <span className="mt-1 block text-[11px] opacity-80">
          O ERP não respondeu e não há leitura anterior guardada: {naoRespondeu}
        </span>
      )}
    </p>
  );
}

function TendenciaDeFamilias({
  r,
  maquina,
  de,
  ate,
  mapa,
}: {
  r: RespostaAnalise;
  maquina: string;
  de: string;
  ate: string;
  mapa: MapaDeFamilias | null;
}) {

  const opsF = useMemo(() => filtrarOps(r.ops!, de, ate, maquina), [r.ops, de, ate, maquina]);
  const todas = useMemo(
    () =>
      familiasDaMaquina(opsF, maquina, mapa)
        .filter((f) => f.ops >= MINIMO_OPS_FAMILIA)
        .map((f) => f.familia),
    [opsF, maquina, mapa]
  );

  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const [rotulos, setRotulos] = useState(false);
  const [busca, setBusca] = useState("");

  const chips = useMemo(() => {
    const b = busca.trim().toUpperCase();
    const encontradas = b ? todas.filter((f) => f.includes(b)).slice(0, 10) : [];
    return [...new Set([...todas.slice(0, 8), ...escolhidas.filter((f) => todas.includes(f)), ...encontradas])];
  }, [todas, escolhidas, busca]);

  const ativas = escolhidas.filter((f) => todas.includes(f));
  const emUso = ativas.length > 0 ? ativas : todas.slice(0, 1);

  const balde = baldeDoRecorte(opsF);

  const [comMaquina, setComMaquina] = useState(true);
  const pontos = useMemo(() => {
    const dasFamilias = tendenciaDeVelocidade(opsF, maquina, emUso, balde, mapa);
    return comMaquina ? comMediaDaMaquina(dasFamilias, opsF, maquina, balde) : dasFamilias;
  }, [opsF, maquina, emUso, balde, mapa, comMaquina]);

  function alternar(familia: string) {
    setEscolhidas(() => {
      const ja = emUso.includes(familia);
      if (ja) return emUso.filter((f) => f !== familia);
      if (emUso.length >= CORES_TENDENCIA.length) return emUso;
      return [...emUso, familia];
    });
  }

  return (
    <Secao
      titulo="A evolução da velocidade de uma família"
      responde="Escolha até três famílias e acompanhe os pç/min ao longo do tempo. Queda numa família específica é indicativo de processo (ferramenta, matéria-prima, regulagem) — antes de aparecer em qualquer média."
    >

      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Procurar outra família…"
        className="mb-2 w-full max-w-xs rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
      />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {chips.map((f) => {
          const i = emUso.indexOf(f);
          const ativo = i >= 0;
          return (
            <button
              key={f}
              type="button"
              onClick={() => alternar(f)}
              aria-pressed={ativo}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                ativo
                  ? "border-slate-400 bg-slate-100 font-medium text-slate-800 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100"
                  : "border-slate-300 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
              }`}
            >
              {ativo && (
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: CORES_TENDENCIA[i] }} />
              )}
              {f.length > 26 ? `${f.slice(0, 25)}…` : f}
            </button>
          );
        })}
        {chips.length === 0 && (
          <p className="text-sm text-slate-400">
            {busca.trim()
              ? `Nenhuma família com "${busca.trim()}" e base suficiente (${MINIMO_OPS_FAMILIA}+ OPs) neste recorte.`
              : `Nenhuma família com base suficiente (${MINIMO_OPS_FAMILIA}+ OPs) neste recorte.`}
          </p>
        )}
        <span className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setComMaquina((v) => !v)}
            aria-pressed={comMaquina}
            title="A velocidade da máquina inteira em cada mês (ou semana): peças limpas ÷ minutos produzindo de todas as OPs dela, nunca média das famílias."
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
              comMaquina
                ? "border-slate-400 bg-slate-100 font-medium text-slate-800 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100"
                : "border-dashed border-slate-300 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            <span className="inline-block h-0 w-3 border-t-2 border-dashed border-slate-500 dark:border-slate-300" />
            média da máquina
          </button>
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
                label={{ value: "pç/min", angle: -90, position: "insideLeft", fontSize: 11 }}
              />
              <Tooltip
                {...TOOLTIP}
                labelFormatter={(rotulo, itens) => {
                  const d = itens?.[0]?.payload as { ops?: Record<string, number> } | undefined;
                  if (!d?.ops) return String(rotulo);
                  const bases = [...emUso, ...(comMaquina ? [MEDIA_DA_MAQUINA] : [])]
                    .map((f) => (d.ops![f] ? `${f === MEDIA_DA_MAQUINA ? "máquina" : f}: ${d.ops![f]} OPs` : null))
                    .filter(Boolean)
                    .join(" · ");
                  return bases ? `${rotulo} · ${bases}` : String(rotulo);
                }}
                formatter={(valor, nome) => [`${nf(Number(valor), 1)} pç/min`, String(nome)]}
              />

              {comMaquina && (
                <Line
                  type="monotone"
                  connectNulls
                  dataKey={(p: { valores: Record<string, number> }) => p.valores[MEDIA_DA_MAQUINA] ?? null}
                  name={MEDIA_DA_MAQUINA}
                  stroke="#94a3b8"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={{ r: 3 }}
                >
                  {rotulos && (
                    <LabelList
                      dataKey={(p: { valores: Record<string, number> }) => p.valores[MEDIA_DA_MAQUINA] ?? null}
                      position="bottom"
                      formatter={(v) => (v === null ? "" : nf(Number(v), 1))}
                      style={ESTILO_ROTULO}
                    />
                  )}
                </Line>
              )}
              {emUso.map((f, i) => (
                <Line
                  key={f}
                  type="monotone"

                  connectNulls
                  dataKey={(p: { valores: Record<string, number> }) => p.valores[f] ?? null}
                  name={f}
                  stroke={CORES_TENDENCIA[i]}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                >
                  {rotulos && (
                    <LabelList
                      dataKey={(p: { valores: Record<string, number> }) => p.valores[f] ?? null}
                      position="top"
                      formatter={(v) => (v === null ? "" : nf(Number(v), 1))}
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
        {balde === "mes" ? "Um ponto por mês" : "Um ponto por semana"} · a velocidade do ponto é
        peças limpas ÷ minutos produzindo das OPs da família no trecho, nunca média de médias ·
        semana sem produção da família fica sem ponto
        {comMaquina ? " · a linha tracejada é a máquina inteira no mesmo trecho, com a mesma conta" : ""}.
      </p>
    </Secao>
  );
}

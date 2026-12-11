"use client";

import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { Cartao, Carregando, Chip, Secao, ThOrdenavel, botaoMiudo } from "@/components/ui/base";
import { useOrdemDaTabela } from "@/lib/tabela/useOrdemDaTabela";
import EstadoDoErp from "@/components/ui/EstadoDoErp";
import { CORES_TENDENCIA, MAQUINAS_CONFIAVEIS, nomeDe } from "@/components/mes/AnaliseProducao";
import { filtrar, filtrarOps, type DiaMaquina, type OpDaMaquina } from "@/lib/mes/eficiencia";
import { familiaDaOp, type MapaDeFamilias } from "@/lib/mes/familiaDoDw";
import { CENTRO_DO_DW } from "@/lib/dw/maquinas";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { decimal, inteiro, porcento } from "@/lib/formato";
import { EXPLICACAO_DA_PERDA, type LinhaDeProducao } from "@/lib/producao/perda";
import {
  COBERTURA_MINIMA_DA_QUALIDADE,
  COBERTURA_DO_OEE,
  MINIMO_OPS_DESEMPENHO,
  grandesPerdas,
  linhasPorOp,
  oeeDoRecorte,
  padroesDasFamilias,
  serieDoOee,
  type BaldeDoOee,
  type Oee,
  type ReguaDoPadrao,
} from "@/lib/eficiencia/oee";
import { ComAnalise, FiltroRecorte, useRecorte } from "./Vivo";

const pct = (v: number | null, casas = 1) => (v === null ? "-" : porcento(v * 100, casas, "-"));
const horas = (min: number | null) => (min === null ? "-" : `${decimal(min / 60, min >= 600 ? 0 : 1)} h`);

type RespostaPerdas = { ok?: boolean; linhas?: LinhaDeProducao[]; mensagem?: string; cache?: unknown };

function useFontesDoOee() {
  const [perdas, setPerdas] = useState<RespostaPerdas | null>(null);
  const [mapa, setMapa] = useState<MapaDeFamilias | null>(null);
  const [velocidades, setVelocidades] = useState<Record<string, number>>({});

  useEffect(() => {
    let vivo = true;
    fetch("/api/dw/perdas")
      .then((r) => r.json() as Promise<RespostaPerdas>)
      .then((d) => vivo && setPerdas(d))
      .catch(() => vivo && setPerdas({ ok: false, mensagem: "Não consegui falar com a plataforma." }));
    fetch("/api/mes/familias")
      .then((r) => r.json() as Promise<{ ok?: boolean; familias?: MapaDeFamilias }>)
      .then((d) => vivo && setMapa(d?.ok ? (d.familias ?? {}) : {}))
      .catch(() => vivo && setMapa({}));
    criarClienteNavegador()
      .from("parametros_maquina")
      .select("centro, velocidade")
      .then(({ data }) => {
        if (!vivo) return;
        const v: Record<string, number> = {};
        for (const p of (data ?? []) as { centro: string; velocidade: number | string | null }[]) {
          const recurso = CENTRO_DO_DW[String(p.centro).trim().toUpperCase()];
          const vel = Number(p.velocidade);
          if (recurso && vel > 0) v[recurso] = vel;
        }
        setVelocidades(v);
      });
    return () => {
      vivo = false;
    };
  }, []);

  return { perdas, mapa, velocidades };
}

export default function OeeVivo() {
  return <ComAnalise partes={["dias", "ops"]}>{(r) => <Conteudo dias={r.dias!} ops={r.ops!} />}</ComAnalise>;
}

function baldePadrao(de: string, ate: string): BaldeDoOee {
  const dias = (Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000 + 1;
  return dias > 120 ? "mes" : "semana";
}

function Conteudo({ dias, ops }: { dias: DiaMaquina[]; ops: OpDaMaquina[] }) {
  const recorte = useRecorte();
  const { maquina, de, ate } = recorte;
  const { perdas, mapa, velocidades } = useFontesDoOee();
  const [baldeEscolhido, setBalde] = useState<BaldeDoOee | null>(null);
  const balde = baldeEscolhido ?? baldePadrao(de, ate);

  const porOp = useMemo(() => linhasPorOp(perdas?.ok ? (perdas.linhas ?? []) : []), [perdas]);

  const reguas = useMemo(() => {
    const familiaDe: ReguaDoPadrao["familiaDe"] = (o) => familiaDaOp(mapa, o.ordem, o.item).familia;
    const r: Record<string, ReguaDoPadrao> = {};
    for (const m of MAQUINAS_CONFIAVEIS) {
      r[m] = {
        porFamilia: padroesDasFamilias(
          ops.filter((o) => o.maquina === m),
          familiaDe
        ),
        daMaquina: velocidades[m] ?? null,
        familiaDe,
      };
    }
    return r;
  }, [ops, mapa, velocidades]);

  const porMaquina = useMemo(
    () =>
      MAQUINAS_CONFIAVEIS.map((m) => {
        const diasF = filtrar(dias, de, ate, m);
        const oee = oeeDoRecorte(diasF, filtrarOps(ops, de, ate, m), porOp, reguas[m]);
        return { maquina: m, diasF, oee, perdas: grandesPerdas(diasF, oee) };
      }),
    [dias, ops, de, ate, porOp, reguas]
  );
  const atual = porMaquina.find((x) => x.maquina === maquina) ?? porMaquina[0];

  const serie = useMemo(
    () => serieDoOee(atual.diasF, filtrarOps(ops, de, ate, atual.maquina), porOp, reguas[atual.maquina], balde),
    [atual, ops, de, ate, porOp, reguas, balde]
  );

  if (perdas === null) return <Carregando oQue="a perda do ERP" />;

  return (
    <div className="space-y-5">
      <FiltroRecorte r={recorte} />

      {!perdas.ok && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          A perda do ERP não veio ({perdas.mensagem ?? "sem resposta"}). Sem ela não há qualidade, e o OEE não fecha:
          disponibilidade e desempenho continuam abaixo.
        </p>
      )}

      <OsQuatroNumeros oee={atual.oee} maquina={atual.maquina} />

      <Secao
        titulo={`Onde o OEE se perde: ${nomeDe(atual.maquina)}`}
        explica="O tempo ligado dividido entre as grandes perdas, em horas de máquina. As paradas saem dos motivos do MES; a velocidade e a qualidade saem dos fatores acima."
      >
        <GrandesPerdasDaMaquina g={atual.perdas} />
      </Secao>

      <Secao
        titulo={`A tendência: ${nomeDe(atual.maquina)}`}
        explica="O OEE e os três fatores balde a balde. Ponto sem OEE é balde em que um fator faltou (quase sempre a qualidade das OPs que ainda não entraram no estoque)."
        acoes={
          <div className="flex gap-1">
            {(["dia", "semana", "mes"] as const).map((b) => (
              <button key={b} type="button" className={botaoMiudo(b === balde)} onClick={() => setBalde(b)} aria-pressed={b === balde}>
                {b === "dia" ? "dia" : b === "semana" ? "semana" : "mês"}
              </button>
            ))}
          </div>
        }
      >
        <Tendencia serie={serie} />
      </Secao>

      <Secao
        titulo="Por máquina"
        explica="O mesmo período nas máquinas que o PCP programa. O OEE só aparece onde os três fatores existem."
      >
        <PorMaquina linhas={porMaquina} />
      </Secao>

      <ComoSeCalcula perdas={perdas} />
    </div>
  );
}

function OsQuatroNumeros({ oee, maquina }: { oee: Oee; maquina: string }) {
  const { disponibilidade: a, desempenho: d, qualidade: q } = oee;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Cartao
          titulo={`OEE · ${nomeDe(maquina)}`}
          valor={pct(oee.valor)}
          tom={oee.valor === null ? "atencao" : "neutro"}
          sufixo="disponibilidade × desempenho × qualidade"
        />
        <Cartao
          titulo="Disponibilidade"
          valor={pct(a.valor)}
          sufixo={`${horas(a.minutosProduzindo)} produzindo de ${horas(a.minutosLigado)} ligadas`}
        />
        <Cartao
          titulo="Desempenho"
          valor={pct(d.valor)}
          tom={d.valor !== null && d.valor > 1 ? "atencao" : "neutro"}
          sufixo={`${inteiro(d.ops, { zeroVisivel: true })} OPs contra o padrão${d.valor !== null && d.valor > 1 ? "; acima de 100%: o cadastro está abaixo do que a linha faz" : ""}`}
        />
        <Cartao
          titulo="Qualidade"
          valor={pct(q.valor)}
          sufixo={`${inteiro(q.opsComDado, { zeroVisivel: true })} de ${inteiro(q.opsNoRecorte, { zeroVisivel: true })} OPs já no estoque do ERP${q.valor === null && q.valorParcial !== null ? ` (parcial: ${pct(q.valorParcial)})` : ""}`}
        />
      </div>
      {oee.falta.length > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">Sem OEE neste recorte. Falta {oee.falta.join("; ")}.</p>
      )}
    </div>
  );
}

function GrandesPerdasDaMaquina({ g }: { g: ReturnType<typeof grandesPerdas> }) {
  const maiorMin = Math.max(1, ...g.perdas.map((p) => p.minutos ?? 0));
  const o = useOrdemDaTabela(g.perdas, { ordemNatural: "da ordem das perdas, da disponibilidade à qualidade" });
  const cab = "py-2 pr-3";
  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {g.maior ? (
          <>
            A maior perda é <strong>{g.maior.nome.toLowerCase()}</strong>: {horas(g.maior.minutos)}, {pct(g.maior.fatia)} do tempo
            ligado.
          </>
        ) : (
          "Sem perda medida neste recorte."
        )}{" "}
        Tempo ligado: {horas(g.minutosLigado)}; tempo efetivo (ligado × OEE): {horas(g.minutosEfetivos)}.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-400 uppercase dark:border-slate-800">
              <ThOrdenavel {...o.cabecalho("nome", true)} className={cab}>
                Perda
              </ThOrdenavel>
              <ThOrdenavel {...o.cabecalho("fator", true)} className={cab}>
                Fator
              </ThOrdenavel>
              <ThOrdenavel {...o.cabecalho("minutos")} alinhamento="direita" className={cab}>
                Horas
              </ThOrdenavel>
              <ThOrdenavel {...o.cabecalho("fatia")} alinhamento="direita" className={cab}>
                % do ligado
              </ThOrdenavel>
              <th className="w-1/3 py-2" aria-hidden />
            </tr>
          </thead>
          <tbody>
            {o.linhas.map((p) => (
              <tr key={p.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                <td className="py-2 pr-3" title={p.motivos.length ? p.motivos.slice(0, 6).map((m) => `${m.motivo}: ${horas(m.minutos)}`).join("\n") : undefined}>
                  <span className={p.dasSeis ? "text-slate-800 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}>{p.nome}</span>{" "}
                  {g.maior?.id === p.id && <Chip rotulo="maior perda" tom="espera" />}
                  <div className="text-xs text-slate-400">{p.explica}</div>
                </td>
                <td className="py-2 pr-3 text-xs text-slate-500 dark:text-slate-400">{p.fator}</td>
                <td className="py-2 pr-3 text-right font-mono tabular-nums">{horas(p.minutos)}</td>
                <td className="py-2 pr-3 text-right font-mono tabular-nums">{pct(p.fatia)}</td>
                <td className="py-2">
                  {p.minutos !== null && p.minutos > 0 && (
                    <div className="h-2 rounded bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-2 rounded ${g.maior?.id === p.id ? "bg-amber-500" : "bg-slate-400 dark:bg-slate-500"}`}
                        style={{ width: `${Math.max(2, (p.minutos / maiorMin) * 100)}%` }}
                      />
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">Passe o mouse no nome da perda para ver os motivos do MES que a compõem.</p>
    </div>
  );
}

const SERIES = [
  { chave: "oee", nome: "OEE", cor: CORES_TENDENCIA[0], largura: 3 },
  { chave: "disponibilidade", nome: "Disponibilidade", cor: CORES_TENDENCIA[1], largura: 2 },
  { chave: "desempenho", nome: "Desempenho", cor: CORES_TENDENCIA[2], largura: 2 },
  { chave: "qualidade", nome: "Qualidade", cor: CORES_TENDENCIA[3], largura: 2 },
] as const;

function Tendencia({ serie }: { serie: ReturnType<typeof serieDoOee> }) {
  const o = useOrdemDaTabela(serie, {
    ordemNatural: "do período mais antigo para o mais novo",
    valorDe: (s, c) =>
      c === "chave"
        ? s.chave
        : c === "disponibilidade"
          ? s.disponibilidade.valor
          : c === "desempenho"
            ? s.desempenho.valor
            : c === "qualidade"
              ? s.qualidade.valor
              : c === "cobertura"
                ? s.qualidade.cobertura
                : s.valor,
  });
  const cab = "py-1.5 pr-3";
  const pontos = serie.map((s) => ({
    rotulo: s.rotulo,
    oee: s.valor,
    disponibilidade: s.disponibilidade.valor,
    desempenho: s.desempenho.valor,
    qualidade: s.qualidade.valor,
  }));
  if (serie.length < 2) {
    return <p className="py-6 text-center text-sm text-slate-400">O recorte tem menos de dois baldes. Amplie o período para ver tendência.</p>;
  }
  return (
    <div className="space-y-3">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={pontos} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid vertical={false} strokeOpacity={0.15} />
            <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} domain={[0, 1]} tickFormatter={(v: number) => porcento(v * 100, 0)} />
            <Tooltip {...TOOLTIP} formatter={(v, nome) => [v === null || v === undefined ? "sem dado" : pct(Number(v)), String(nome)]} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {SERIES.map((s) => (
              <Line key={s.chave} type="monotone" dataKey={s.chave} name={s.nome} stroke={s.cor} strokeWidth={s.largura} dot={{ r: 3 }} connectNulls={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-400 uppercase dark:border-slate-800">
              <ThOrdenavel {...o.cabecalho("chave", true)} className={cab}>
                Período
              </ThOrdenavel>
              <ThOrdenavel {...o.cabecalho("disponibilidade")} alinhamento="direita" className={cab}>
                Disponibilidade
              </ThOrdenavel>
              <ThOrdenavel {...o.cabecalho("desempenho")} alinhamento="direita" className={cab}>
                Desempenho
              </ThOrdenavel>
              <ThOrdenavel {...o.cabecalho("qualidade")} alinhamento="direita" className={cab}>
                Qualidade
              </ThOrdenavel>
              <ThOrdenavel {...o.cabecalho("oee")} alinhamento="direita" className={cab}>
                OEE
              </ThOrdenavel>
              <ThOrdenavel {...o.cabecalho("cobertura")} alinhamento="direita" className="py-1.5">
                OPs no estoque
              </ThOrdenavel>
            </tr>
          </thead>
          <tbody>
            {o.linhas.map((s) => (
              <tr key={s.chave} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60" title={s.falta.join("\n") || undefined}>
                <td className="py-1.5 pr-3 text-slate-700 dark:text-slate-200">{s.rotulo}</td>
                <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{pct(s.disponibilidade.valor)}</td>
                <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{pct(s.desempenho.valor)}</td>
                <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{pct(s.qualidade.valor)}</td>
                <td className="py-1.5 pr-3 text-right font-mono font-semibold tabular-nums">{pct(s.valor)}</td>
                <td className="py-1.5 text-right text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {s.qualidade.opsComDado} de {s.qualidade.opsNoRecorte}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PorMaquina({ linhas }: { linhas: { maquina: string; oee: Oee; perdas: ReturnType<typeof grandesPerdas> }[] }) {
  const doMes = new Map(linhas.map((l) => [l.maquina, l]));
  const sim = <span className="text-teal-700 dark:text-teal-400">sim</span>;
  const nao = <span className="text-slate-400">não</span>;
  const comLinha = COBERTURA_DO_OEE.map((c) => ({ c, l: c.recurso ? doMes.get(c.recurso) : undefined }));
  const o = useOrdemDaTabela(comLinha, {
    ordemNatural: "das máquinas com os três fatores para as que não têm",
    valorDe: ({ c, l }, col) =>
      col === "maquina"
        ? c.maquina
        : col === "disponibilidade"
          ? (l?.oee.disponibilidade.valor ?? null)
          : col === "desempenho"
            ? (l?.oee.desempenho.valor ?? null)
            : col === "qualidade"
              ? (l?.oee.qualidade.valor ?? null)
              : (l?.oee.valor ?? null),
  });
  const cab = "py-2 pr-3";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-400 uppercase dark:border-slate-800">
            <ThOrdenavel {...o.cabecalho("maquina", true)} className={cab}>
              Máquina
            </ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("disponibilidade")} alinhamento="direita" className={cab}>
              Disponibilidade
            </ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("desempenho")} alinhamento="direita" className={cab}>
              Desempenho
            </ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("qualidade")} alinhamento="direita" className={cab}>
              Qualidade
            </ThOrdenavel>
            <ThOrdenavel {...o.cabecalho("oee")} alinhamento="direita" className={cab}>
              OEE
            </ThOrdenavel>
            <th className="py-2">Maior perda, ou o que falta</th>
          </tr>
        </thead>
        <tbody>
          {o.linhas.map(({ c, l }) => {
            if (l) {
              return (
                <tr key={c.maquina} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-100">{c.maquina}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{pct(l.oee.disponibilidade.valor)}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{pct(l.oee.desempenho.valor)}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{pct(l.oee.qualidade.valor)}</td>
                  <td className="py-2 pr-3 text-right font-mono font-semibold tabular-nums">{pct(l.oee.valor)}</td>
                  <td className="py-2 text-xs text-slate-500 dark:text-slate-400">
                    {l.oee.valor === null
                      ? `falta ${l.oee.falta.join("; ")}`
                      : l.perdas.maior
                        ? `${l.perdas.maior.nome}, ${pct(l.perdas.maior.fatia)} do tempo ligado`
                        : "-"}
                  </td>
                </tr>
              );
            }
            return (
              <tr key={c.maquina} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{c.maquina}</td>
                <td className="py-2 pr-3 text-right text-xs">{c.disponibilidade ? sim : nao}</td>
                <td className="py-2 pr-3 text-right text-xs">{c.desempenho ? sim : nao}</td>
                <td className="py-2 pr-3 text-right text-xs">{c.qualidade ? <span className="text-slate-500">pela OP</span> : nao}</td>
                <td className="py-2 pr-3 text-right text-slate-400">sem OEE</td>
                <td className="py-2 text-xs text-slate-500 dark:text-slate-400">{c.porque}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ComoSeCalcula({ perdas }: { perdas: RespostaPerdas }) {
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
      <EstadoDoErp corpo={perdas} />
      <p>
        <strong>Disponibilidade</strong> = minutos produzindo ÷ (produzindo + parada de produção), do sensor do MES. Desconexão e
        tempo desconsiderado ficam fora, como na Visão geral.
      </p>
      <p>
        <strong>Desempenho</strong> = soma de (peças limpas da OP ÷ padrão da OP) ÷ soma dos minutos produzindo. Entra a OP com 5
        min ou mais, peça e velocidade entre 5 e 17 pç/min (a régua única da velocidade); com menos de {MINIMO_OPS_DESEMPENHO} OPs
        fica sem número. O padrão é o de cadastro declarado na OP; sem ele, o padrão mediano da família; sem família, a velocidade
        dos parâmetros da máquina. A velocidade medida da família não serve de padrão: o desempenho contra ela daria perto de 100%
        por construção.
      </p>
      <p>
        <strong>Qualidade</strong> = 1 − perda, sobre as OPs que rodaram na máquina, cada uma inteira. Perda: {EXPLICACAO_DA_PERDA}.
        É a qualidade das OPs que passaram pela máquina (a perda é apontada na revisão final). Só vale com pelo menos {porcento(COBERTURA_MINIMA_DA_QUALIDADE * 100, 0)} das
        OPs do período já no estoque do ERP.
      </p>
      <p>
        <strong>OEE</strong> = disponibilidade × desempenho × qualidade, só quando os três existem. Fator que falta não vira 100%.
      </p>
    </div>
  );
}

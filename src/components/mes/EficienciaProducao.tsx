"use client";

import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  filtrar,
  resumirPeriodo,
  serieMensal,
  tabelaDeParadas,
  type Agrupamento,
  type DiaMaquina,
} from "@/lib/mes/eficiencia";
import { horas } from "@/lib/mes/paradas";
import { buscarAnalise } from "@/lib/mes/cacheAnalise";
import Frescor from "./Frescor";
import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";

const NOMES: Record<string, string> = {
  "LA-01": "Linha Alfa",
  "LB-01": "Linha Beta",
  "PT-03": "Zincagem",
};
const DUVIDOSAS = new Set(["PT-03"]);

const nomeDe = (m: string) => NOMES[m] ?? m;

const nf = (n: number, casas = 0) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

const pct = (n: number, casas = 0) => `${nf(n * 100, casas)}%`;

const CORES = {
  principal: "#14b8a6",
  comparacao: "#94a3b8",
  secundaria: "#3b82f6",
  alerta: "#f59e0b",
};

const hoje = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function Cartao({
  titulo,
  valor,
  unidade,
  nota,
  destaque,
}: {
  titulo: string;
  valor: string;
  unidade?: string;
  nota: string;
  destaque?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-4 ${
        destaque
          ? "border-teal-300 bg-teal-50 dark:border-teal-800 dark:bg-teal-950/40"
          : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
      }`}
    >
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {titulo}
      </p>
      <p
        className={`mt-1 font-mono text-2xl leading-none font-bold tabular-nums ${
          destaque ? "text-teal-800 dark:text-teal-300" : "text-slate-900 dark:text-slate-100"
        }`}
      >
        {valor}
        {unidade && <span className="ml-1 text-base font-normal">{unidade}</span>}
      </p>
      <p className="mt-2 text-xs leading-snug text-slate-500 dark:text-slate-400">{nota}</p>
    </div>
  );
}

function Botao({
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
      className={`rounded-md border px-3 py-1.5 text-sm transition ${
        ativo
          ? "border-teal-600 bg-teal-600 text-white"
          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

function Secao({
  titulo,
  descricao,
  children,
  acao,
}: {
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
  acao?: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{titulo}</h3>
          {descricao && (
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{descricao}</p>
          )}
        </div>
        {acao}
      </header>
      {children}
    </section>
  );
}

type Resposta = {
  ok: boolean;
  dias?: DiaMaquina[];
  eventos?: number;
  truncado?: boolean;
  calculadoEm?: string;
  msDeLeitura?: number;

  daMemoria?: boolean;
  ultimaColeta?: { quando: string; ok: boolean; novos: number; mensagem: string | null } | null;
  mensagem?: string;
  oQueFazer?: string;
};

export default function EficienciaProducao() {
  const [tentativa, setTentativa] = useState(0);
  const [resultado, setResultado] = useState<{ chave: number; resposta: Resposta } | null>(null);

  const carregando = resultado?.chave !== tentativa;
  const dados = resultado?.chave === tentativa ? resultado.resposta : null;

  useEffect(() => {
    let cancelado = false;
    (async () => {
      let resposta: Resposta;
      try {

        resposta = (await buscarAnalise(tentativa > 0, ["dias"])) as Resposta;
      } catch {
        resposta = {
          ok: false,
          mensagem: "Não consegui falar com a plataforma.",
          oQueFazer: "Confira a conexão e tente de novo.",
        };
      }
      if (!cancelado) setResultado({ chave: tentativa, resposta });
    })();
    return () => {
      cancelado = true;
    };
  }, [tentativa]);

  if (carregando) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-950">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Lendo o histórico do MES. São mais de 60 mil eventos, leva alguns segundos.
        </p>
      </div>
    );
  }

  if (!dados?.ok) {
    return (
      <div className="rounded-lg border border-slate-300 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-900">
        <p className="font-semibold text-slate-900 dark:text-slate-100">
          {dados?.mensagem ?? "Não consegui ler o histórico do MES."}
        </p>
        {dados?.oQueFazer && (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{dados.oQueFazer}</p>
        )}
        <button
          type="button"
          onClick={() => setTentativa((t) => t + 1)}
          className="mt-4 rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700"
        >
          Tentar de novo
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">

      <Frescor coleta={dados.ultimaColeta ?? null} />
      <Painel
        dias={dados.dias ?? []}
        eventos={dados.eventos ?? 0}
        msDeLeitura={dados.msDeLeitura ?? 0}
        daMemoria={dados.daMemoria === true}
        aoAtualizar={() => setTentativa((t) => t + 1)}
      />
    </div>
  );
}

function Painel({
  dias,
  eventos,
  msDeLeitura,
  daMemoria,
  aoAtualizar,
}: {
  dias: DiaMaquina[];
  eventos: number;
  msDeLeitura: number;
  daMemoria: boolean;
  aoAtualizar: () => void;
}) {
  const limites = useMemo(() => {
    const datas = dias.map((d) => d.dia).sort();
    return { primeiro: datas[0] ?? hoje(), ultimo: datas.at(-1) ?? hoje() };
  }, [dias]);

  const maquinas = useMemo(
    () => [...new Set(dias.map((d) => d.maquina))].sort(),
    [dias]
  );

  const [de, setDe] = useState(() => somarDias(limites.ultimo, -29));
  const [ate, setAte] = useState(limites.ultimo);
  const [maquina, setMaquina] = useState<string | null>(null);
  const [agrupamento, setAgrupamento] = useState<Agrupamento>("motivo");

  const recorte = useMemo(() => filtrar(dias, de, ate, maquina), [dias, de, ate, maquina]);
  const resumo = useMemo(() => resumirPeriodo(recorte), [recorte]);
  const tabela = useMemo(
    () => tabelaDeParadas(recorte, agrupamento, resumo.ops),
    [recorte, agrupamento, resumo.ops]
  );
  const serie = useMemo(() => serieMensal(recorte), [recorte]);

  const porMaquina = useMemo(
    () =>
      maquinas
        .map((m) => ({ maquina: m, r: resumirPeriodo(filtrar(dias, de, ate, m)) }))
        .filter((x) => x.r.dias > 0),
    [maquinas, dias, de, ate]
  );

  const producao = tabela.filter((l) => l.balde === "producao");
  const resto = tabela.filter((l) => l.balde !== "producao");

  const atalho = (n: number) => () => {
    setDe(somarDias(limites.ultimo, -(n - 1)));
    setAte(limites.ultimo);
  };
  const ehAtalho = (n: number) => de === somarDias(limites.ultimo, -(n - 1)) && ate === limites.ultimo;

  const anos = useMemo(() => {
    const s = new Set(dias.map((d) => d.dia.slice(0, 4)));
    return [...s].sort();
  }, [dias]);

  return (
    <div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
            Período
          </span>
          <Botao ativo={ehAtalho(7)} onClick={atalho(7)}>
            7 dias
          </Botao>
          <Botao ativo={ehAtalho(30)} onClick={atalho(30)}>
            30 dias
          </Botao>
          <Botao ativo={ehAtalho(90)} onClick={atalho(90)}>
            90 dias
          </Botao>
          {anos.map((a) => (
            <Botao
              key={a}
              ativo={de === `${a}-01-01` && ate === `${a}-12-31`}
              onClick={() => {
                setDe(`${a}-01-01`);
                setAte(`${a}-12-31`);
              }}
            >
              {a}
            </Botao>
          ))}
          <Botao
            ativo={de === limites.primeiro && ate === limites.ultimo}
            onClick={() => {
              setDe(limites.primeiro);
              setAte(limites.ultimo);
            }}
          >
            Tudo
          </Botao>

          <span className="ml-2 flex items-center gap-1.5 text-sm">
            <input
              type="date"
              value={de}
              min={limites.primeiro}
              max={ate}
              onChange={(e) => setDe(e.target.value)}
              className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <span className="text-slate-400">até</span>
            <input
              type="date"
              value={ate}
              min={de}
              max={limites.ultimo}
              onChange={(e) => setAte(e.target.value)}
              className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
            Máquina
          </span>
          <Botao ativo={maquina === null} onClick={() => setMaquina(null)}>
            Todas
          </Botao>
          {maquinas.map((m) => (
            <Botao key={m} ativo={maquina === m} onClick={() => setMaquina(m)}>
              {nomeDe(m)}
              {DUVIDOSAS.has(m) && <span className="ml-1 text-amber-500">!</span>}
            </Botao>
          ))}
          <button
            type="button"
            onClick={aoAtualizar}
            className="ml-auto rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Recarregar do banco
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          Histórico de {limites.primeiro.split("-").reverse().join("/")} a{" "}
          {limites.ultimo.split("-").reverse().join("/")} · {nf(eventos)} eventos ·{" "}

          {daMemoria
            ? "resumo já pronto no servidor"
            : `lidos em ${(msDeLeitura / 1000).toFixed(1)} s`}{" "}
          · o recorte tem {nf(resumo.dias)} dias com registro
          {maquina && DUVIDOSAS.has(maquina) && (
            <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
              a coleta desta máquina é falha, não use estes números
            </span>
          )}
        </p>
      </div>

      {resumo.dias === 0 && (
        <p className="mt-6 rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Nenhum evento neste período. Escolha outro intervalo.
        </p>
      )}

      {resumo.dias > 0 && (
        <>

          <Secao
            titulo="O período em números"
            descricao="Cada cartão traz o denominador junto, para dar para conferir contra a fábrica."
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Cartao
                destaque
                titulo="Parada por OP"
                valor={horas(resumo.minutosParadaPorOp)}
                nota={`${horas(resumo.minutosParadaProducao)} de parada de produção divididos por ${nf(resumo.ops)} OPs.`}
              />
              <Cartao
                destaque
                titulo="Parada de produção"
                valor={horas(resumo.minutosParadaProducao)}
                nota={`${nf(resumo.ocorrenciasProducao)} ocorrências. É o tempo que dá para atacar.`}
              />
              <Cartao
                destaque
                titulo="Tempo produzindo"
                valor={horas(resumo.minutosProduzindo)}
                nota={`${pct(resumo.ocupacao)} do tempo em que a máquina esteve ligada.`}
              />
              <Cartao
                destaque
                titulo="Velocidade bruta"
                valor={nf(resumo.velocidade, 1)}
                unidade="pç/min"
                nota="Todo peça boa ÷ todo minuto produzindo, como o MES soma. Não passa pela régua das OPs (5 min ou mais, 5 a 17 pç/min) da velocidade limpa do topo, por isso os dois números podem diferir."
              />

              <Cartao
                titulo="OPs que passaram"
                valor={nf(resumo.ops)}
                nota={`${nf(resumo.opsApontadas)} apontaram peças. As outras ${nf(resumo.ops - resumo.opsApontadas)} passaram sem lançar quantidade.`}
              />
              <Cartao
                titulo="Peças apontadas"
                valor={nf(resumo.pecas)}
                nota={`${nf(resumo.pecasPorOp)} pç por OP apontada.`}
              />
              <Cartao
                titulo="Dia típico"
                valor={nf(resumo.pecasPorDiaTipico)}
                unidade="pç"
                nota={`Mediana dos ${nf(resumo.diasComProducao)} dias com produção. Mediana, e não média, pelo motivo no rodapé.`}
              />

            </div>
          </Secao>

          {porMaquina.length > 1 && (
            <Secao
              titulo="As linhas lado a lado"
              descricao="O mesmo período, máquina por máquina."
            >
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <Ordenavel linhas={porMaquina} ordemNatural="da máquina" valorDe={({ maquina: m, r }, c) => (c === "nome" ? nomeDe(m) : (r as unknown as Record<string, unknown>)[c])}>
                  {(o) => (
                    <table className="w-full min-w-[52rem] text-sm">
                      <thead className="bg-slate-50 dark:bg-slate-900">
                        <tr className="text-left text-xs tracking-wide text-slate-500 uppercase dark:text-slate-400">
                          <ThOrdenavel {...o.cabecalho("nome", true)} className="px-3 py-2 font-medium">Máquina</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("ops")} alinhamento="direita" className="px-3 py-2 font-medium">OPs</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("minutosParadaPorOp")} alinhamento="direita" className="px-3 py-2 font-medium text-teal-700 dark:text-teal-400">Parada por OP</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("minutosParadaProducao")} alinhamento="direita" className="px-3 py-2 font-medium">Parada total</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("minutosProduzindo")} alinhamento="direita" className="px-3 py-2 font-medium">Produzindo</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("ocupacao")} alinhamento="direita" className="px-3 py-2 font-medium">% produzindo</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("velocidade")} alinhamento="direita" className="px-3 py-2 font-medium">pç/min</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("pecas")} alinhamento="direita" className="px-3 py-2 font-medium">Peças</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("pecasPorDiaTipico")} alinhamento="direita" className="px-3 py-2 font-medium">Dia típico</ThOrdenavel>
                        </tr>
                      </thead>
                      <tbody>
                        {o.linhas.map(({ maquina: m, r }) => (
                          <tr
                            key={m}
                            className="border-t border-slate-100 dark:border-slate-800/70"
                          >
                            <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                              {nomeDe(m)}
                              {DUVIDOSAS.has(m) && (
                                <span
                                  className="ml-1 text-amber-500"
                                  title="A coleta desta máquina é falha. Não use estes números."
                                >
                                  !
                                </span>
                              )}
                              <span className="block text-xs font-normal text-slate-400">{m}</span>
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">{nf(r.ops)}</td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                              {horas(r.minutosParadaPorOp)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {horas(r.minutosParadaProducao)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {horas(r.minutosProduzindo)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">{pct(r.ocupacao)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {nf(r.velocidade, 1)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">{nf(r.pecas)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {nf(r.pecasPorDiaTipico)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Ordenavel>
              </div>
            </Secao>
          )}

          <Secao
            titulo="Onde o tempo foi parar"
            descricao="Ordenado por tempo, com a parada de produção primeiro. É a ordem em que se decide o que atacar."
            acao={
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">Agrupar por</span>
                <Botao ativo={agrupamento === "motivo"} onClick={() => setAgrupamento("motivo")}>
                  Motivo
                </Botao>
                <Botao ativo={agrupamento === "tipo"} onClick={() => setAgrupamento("tipo")}>
                  Tipo
                </Botao>
              </div>
            }
          >
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <Ordenavel linhas={producao} ordemNatural="do maior tempo">
                {(o) => (
                  <table className="w-full min-w-[46rem] text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-900">
                      <tr className="text-left text-xs tracking-wide text-slate-500 uppercase dark:text-slate-400">
                        <ThOrdenavel {...o.cabecalho("chave", true)} className="px-3 py-2 font-medium">{agrupamento === "tipo" ? "Tipo" : "Motivo"}</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("minutos")} alinhamento="direita" className="px-3 py-2 font-medium">Tempo</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("minutosPorOp")} alinhamento="direita" className="px-3 py-2 font-medium text-teal-700 dark:text-teal-400">Por OP</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("ocorrencias")} alinhamento="direita" className="px-3 py-2 font-medium">Vezes</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("media")} alinhamento="direita" className="px-3 py-2 font-medium">Cada vez</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("fatia")} alinhamento="direita" className="px-3 py-2 font-medium">Fatia</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((l) => (
                        <tr key={l.chave} className="border-t border-slate-100 dark:border-slate-800/70">
                          <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                            {l.chave}
                            {agrupamento === "motivo" && l.tipo && (
                              <span className="block text-xs font-normal text-slate-400">{l.tipo}</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{horas(l.minutos)}</td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                            {horas(l.minutosPorOp)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            {nf(l.ocorrencias)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            {horas(l.media)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="inline-block h-1.5 rounded-full bg-teal-500"
                                style={{ width: `${Math.max(2, l.fatia * 60)}px` }}
                              />
                              {pct(l.fatia)}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {producao.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-3 py-3 text-slate-500 dark:text-slate-400">
                            Nenhuma parada de produção no período.
                          </td>
                        </tr>
                      )}
                    </tbody>
                    {resto.length > 0 && (
                      <tfoot>
                        <tr>
                          <td colSpan={6} className="border-t border-slate-200 px-3 pt-3 pb-1 dark:border-slate-800">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Fora da conta de parada de produção, por regra da casa:
                            </p>
                          </td>
                        </tr>
                        {resto.map((l) => (
                          <tr key={l.chave} className="text-slate-500 dark:text-slate-400">
                            <td className="px-3 py-1.5">{l.chave}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{horas(l.minutos)}</td>
                            <td className="px-3 py-1.5" />
                            <td className="px-3 py-1.5 text-right tabular-nums">{nf(l.ocorrencias)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{horas(l.media)}</td>
                            <td className="px-3 py-1.5" />
                          </tr>
                        ))}
                      </tfoot>
                    )}
                  </table>
                )}
              </Ordenavel>
            </div>
          </Secao>

          {serie.length > 1 && (
            <>
              <Secao
                titulo="Parada por OP, mês a mês"
                descricao="A barra é o tempo parado por OP. A linha é quantas OPs passaram, porque parada por OP cai sozinha quando o lote cresce."
              >
                <div className="h-72 w-full rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={serie}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                      <XAxis dataKey="mes" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <YAxis
                        yAxisId="e"
                        tick={{ fontSize: 11 }}
                        stroke="#94a3b8"
                        label={{ value: "min/OP", angle: -90, position: "insideLeft", fontSize: 11 }}
                      />
                      <YAxis
                        yAxisId="d"
                        orientation="right"
                        tick={{ fontSize: 11 }}
                        stroke="#94a3b8"
                      />
                      <Tooltip
                        formatter={(v, n) =>
                          String(n) === "Parada por OP"
                            ? [`${nf(Number(v), 0)} min`, String(n)]
                            : [nf(Number(v)), String(n)]
                        }
                        {...TOOLTIP}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        yAxisId="e"
                        dataKey="paradaPorOp"
                        name="Parada por OP"
                        fill={CORES.principal}
                        radius={[3, 3, 0, 0]}
                      />
                      <Line
                        yAxisId="d"
                        type="monotone"
                        dataKey="ops"
                        name="OPs no mês"
                        stroke={CORES.comparacao}
                        strokeWidth={2}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </Secao>

              <Secao
                titulo="Velocidade e ocupação, mês a mês"
                descricao="Velocidade é o ritmo enquanto produz. Ocupação é a fatia do tempo ligado em que a máquina produziu. As duas juntas separam máquina lenta de máquina parada."
              >
                <div className="h-72 w-full rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={serie}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                      <XAxis dataKey="mes" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <YAxis yAxisId="v" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <YAxis
                        yAxisId="o"
                        orientation="right"
                        domain={[0, 1]}
                        tickFormatter={(v: number) => pct(v)}
                        tick={{ fontSize: 11 }}
                        stroke="#94a3b8"
                      />
                      <Tooltip
                        formatter={(v, n) =>
                          String(n) === "Ocupação"
                            ? [pct(Number(v), 1), String(n)]
                            : [`${nf(Number(v), 1)} pç/min`, String(n)]
                        }
                        {...TOOLTIP}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        yAxisId="v"
                        dataKey="velocidade"
                        name="Velocidade"
                        fill={CORES.secundaria}
                        radius={[3, 3, 0, 0]}
                      />
                      <Line
                        yAxisId="o"
                        type="monotone"
                        dataKey="ocupacao"
                        name="Ocupação"
                        stroke={CORES.principal}
                        strokeWidth={2}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </Secao>

              <Secao
                titulo="Peças e horas produzindo, mês a mês"
                descricao="O volume junto com o tempo que ele custou."
              >
                <div className="h-72 w-full rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={serie}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                      <XAxis dataKey="mes" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <YAxis yAxisId="m" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <YAxis
                        yAxisId="h"
                        orientation="right"
                        tick={{ fontSize: 11 }}
                        stroke="#94a3b8"
                      />
                      <Tooltip
                        formatter={(v, n) =>
                          String(n) === "Peças"
                            ? [`${nf(Number(v))} pç`, String(n)]
                            : [`${nf(Number(v) / 60, 0)} h`, String(n)]
                        }
                        {...TOOLTIP}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        yAxisId="m"
                        dataKey="pecas"
                        name="Peças"
                        fill={CORES.principal}
                        radius={[3, 3, 0, 0]}
                      />
                      <Line
                        yAxisId="h"
                        type="monotone"
                        dataKey="minutosProduzindo"
                        name="Produzindo"
                        stroke={CORES.alerta}
                        strokeWidth={2}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </Secao>

              <Secao
                titulo="Peças por hora, mês a mês"
                descricao="Por hora trabalhada (produzindo + parada de produção) contra por hora produzindo. A distância entre as duas é o que a parada custa em peças."
              >
                <div className="h-72 w-full rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={serie.map((p) => {
                        const horasTrabalhadas =
                          (p.minutosProduzindo + p.minutosParadaProducao) / 60;
                        const horasProduzindo = p.minutosProduzindo / 60;
                        return {
                          mes: p.mes,
                          porHoraTrabalhada:
                            horasTrabalhadas > 0 ? Math.round(p.pecas / horasTrabalhadas) : 0,
                          porHoraProduzindo:
                            horasProduzindo > 0 ? Math.round(p.pecas / horasProduzindo) : 0,
                        };
                      })}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                      <XAxis dataKey="mes" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <Tooltip
                        formatter={(v, n) => [`${nf(Number(v))} pç/h`, String(n)]}
                        {...TOOLTIP}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Line
                        type="monotone"
                        dataKey="porHoraTrabalhada"
                        name="Por hora trabalhada"
                        stroke={CORES.principal}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="porHoraProduzindo"
                        name="Por hora produzindo"
                        stroke={CORES.comparacao}
                        strokeWidth={2}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </Secao>
            </>
          )}

          <div className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <strong>Aviso de qualidade do dado:</strong>{" "}
            {resumo.lancamentosDescartados > 0
              ? `${nf(resumo.lancamentosDescartados)} lançamentos (${nf(resumo.pecasDescartados)} pç) ficaram fora porque a quantidade não cabe no tempo de máquina. Vale conferir o apontamento no MES.`
              : "nenhum lançamento fora do padrão neste período. Lançamentos com quantidade impossível para o tempo de máquina são separados e avisados aqui."}
          </div>
        </>
      )}
    </div>
  );
}

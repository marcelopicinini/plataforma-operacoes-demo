"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buscarJson } from "@/lib/buscar";
import EstadoDoErp from "@/components/ui/EstadoDoErp";
import Ordenavel from "@/components/ui/Ordenavel";
import { Cartao, Secao, ThOrdenavel } from "@/components/ui/base";
import { ehDiaUtil } from "@/lib/datas/diasUteis";
import { useCalendario } from "@/components/pcp/leadTime/comum";
import { CartaoVelocidade, MAQUINAS_COM_VELOCIDADE, TamanhosDeLote } from "@/components/eficiencia/MaisDaMaquina";
import type { CorpoDasMaquinas } from "@/app/api/dw/maquinas/route";
import {
  diasDaMaquina,
  diasEntre,
  loteMedioDe,
  nomeDaMaquina,
  operacoesDoPeriodo,
  opsDaMaquina,
  pctRefugo,
  produtosDaMaquina,
  resumoPorMaquina,
  type AnoDasMaquinas,
} from "@/lib/dw/maquinasErp";

type Janela = "ultimo" | "7d" | "mes" | "mesPassado" | "30d" | "ano" | "livre";
const JANELAS: { id: Janela; rotulo: string }[] = [
  { id: "ultimo", rotulo: "Último dia" },
  { id: "7d", rotulo: "7 dias" },
  { id: "mes", rotulo: "Este mês" },
  { id: "mesPassado", rotulo: "Mês passado" },
  { id: "30d", rotulo: "30 dias" },
  { id: "ano", rotulo: "Ano" },
  { id: "livre", rotulo: "Datas livres" },
];

const m0 = (n: number) => Math.round(n).toLocaleString("pt-BR");
const pct = (x: number | null) => (x === null ? "—" : `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
const diaBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const diaBRano = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const DIAS_DA_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const semana = (iso: string) => DIAS_DA_SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()];
function somarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Miniatura({ serie, destaque }: { serie: number[]; destaque?: number | null }) {
  const pico = Math.max(1, ...serie);
  const w = Math.max(60, Math.min(160, serie.length * 4));
  const passo = w / Math.max(1, serie.length);
  return (
    <svg width={w} height={22} viewBox={`0 0 ${w} 22`} aria-hidden className="block">
      {serie.map((v, i) => (
        <rect
          key={i}
          x={i * passo}
          y={22 - Math.max(v > 0 ? 1.5 : 0, (v / pico) * 22)}
          width={Math.max(1, passo - 0.6)}
          height={Math.max(v > 0 ? 1.5 : 0, (v / pico) * 22)}
          className={i === destaque ? "fill-teal-700 dark:fill-teal-300" : "fill-teal-500/70"}
        />
      ))}
    </svg>
  );
}

export default function MaquinasErp() {
  const [anos, setAnos] = useState<Record<number, AnoDasMaquinas>>({});
  const [corpo, setCorpo] = useState<CorpoDasMaquinas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [janela, setJanela] = useState<Janela>("30d");
  const [livre, setLivre] = useState<{ de: string; ate: string }>({ de: "", ate: "" });
  const [busca, setBusca] = useState("");
  const [maquina, setMaquina] = useState<string | null>(null);
  const [dia, setDia] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    buscarJson<CorpoDasMaquinas>("/api/dw/maquinas").then((r) => {
      if (!vivo) return;
      if (!r.ok) return setErro(r.mensagem);
      setCorpo(r.dados);
      if (r.dados.ok) setAnos((a) => ({ ...a, [r.dados.ok ? r.dados.dado.ano : 0]: (r.dados as Extract<CorpoDasMaquinas, { ok: true }>).dado }));
      else setErro(r.dados.mensagem);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const hoje = corpo && corpo.ok ? corpo.hoje : new Date().toISOString().slice(0, 10);
  const corrente = Number(hoje.slice(0, 4));

  const ultimoDia = useMemo(() => {
    const a = anos[corrente];
    if (!a) return null;
    let m = "";
    for (const l of a.linhas) if (l[0] > m && l[0] <= hoje) m = l[0];
    return m || null;
  }, [anos, corrente, hoje]);

  const periodo = useMemo(() => {
    const base = ultimoDia ?? hoje;
    switch (janela) {
      case "ultimo":
        return { de: base, ate: base };
      case "7d":
        return { de: somarDias(base, -6), ate: base };
      case "mes":
        return { de: `${hoje.slice(0, 7)}-01`, ate: hoje };
      case "mesPassado": {
        const primeiro = `${hoje.slice(0, 7)}-01`;
        const fim = somarDias(primeiro, -1);
        return { de: `${fim.slice(0, 7)}-01`, ate: fim };
      }
      case "ano":
        return { de: `${hoje.slice(0, 4)}-01-01`, ate: hoje };
      case "livre":
        return { de: livre.de || somarDias(base, -6), ate: livre.ate || base };
      default:
        return { de: somarDias(base, -29), ate: base };
    }
  }, [janela, livre, ultimoDia, hoje]);

  const anosDoPeriodo = useMemo(() => {
    const de = Number(periodo.de.slice(0, 4));
    const ate = Number(periodo.ate.slice(0, 4));
    const lista: number[] = [];
    for (let a = Math.max(2024, de); a <= Math.min(corrente, ate); a++) lista.push(a);
    return lista;
  }, [periodo, corrente]);
  const pedidos = useRef(new Set<number>());
  const carregandoAno = anosDoPeriodo.find((a) => !anos[a] && a !== corrente) ?? null;
  useEffect(() => {
    const falta = carregandoAno;
    if (falta === null || pedidos.current.has(falta)) return;
    pedidos.current.add(falta);
    buscarJson<CorpoDasMaquinas>(`/api/dw/maquinas?ano=${falta}`).then((r) => {
      if (r.ok && r.dados.ok) {
        const d = r.dados.dado;
        setAnos((a) => ({ ...a, [d.ano]: d }));
      } else setErro(`O ano de ${falta} não veio: ${r.ok ? (r.dados.ok ? "" : r.dados.mensagem) : r.mensagem}`);
    });
  }, [carregandoAno]);

  const nomes = useMemo(() => Object.assign({}, ...Object.values(anos).map((a) => a.nomes)) as Record<string, string>, [anos]);

  const calendario = useCalendario();
  const feriados = useMemo(() => calendario.feriados.map((f) => f.dia), [calendario.feriados]);

  const visao = useMemo(() => {
    const presentes = anosDoPeriodo.map((a) => anos[a]).filter(Boolean) as AnoDasMaquinas[];
    let ops = operacoesDoPeriodo(presentes, periodo.de, periodo.ate);
    const alvo = semAcento(busca.trim());
    if (alvo) ops = ops.filter((o) => semAcento(`${o.descr} ${o.familia} ${o.op}`).includes(alvo));
    const dias = diasEntre(periodo.de, periodo.ate);
    const maquinas = resumoPorMaquina(ops, dias);
    const total = {
      aprovado: maquinas.reduce((s, m) => s + m.aprovado, 0),
      refugado: maquinas.reduce((s, m) => s + m.refugado, 0),
      ops: new Set(ops.map((o) => o.op)).size,
      produtos: new Set(ops.map((o) => o.descr)).size,
    };
    return { ops, dias, maquinas, total };
  }, [anos, anosDoPeriodo, periodo, busca]);

  const daMaquina = useMemo(() => {
    if (!maquina) return null;
    const resumo = visao.maquinas.find((m) => m.centro === maquina) ?? null;
    return {
      resumo,
      dias: diasDaMaquina(visao.ops, maquina),
      produtos: produtosDaMaquina(visao.ops, maquina, dia),
      ops: opsDaMaquina(visao.ops, maquina, dia),
    };
  }, [visao, maquina, dia]);

  if (erro && !anos[corrente]) {
    return (
      <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        O apontamento das máquinas não veio do ERP: {erro}. A leitura é feita pelo coletor da fábrica a cada passada; se a aba é nova, a primeira leitura aparece depois da próxima passada.
      </div>
    );
  }
  if (!anos[corrente]) return <p className="py-10 text-center text-sm text-slate-400">Lendo o apontamento do ERP…</p>;

  const nomeSel = maquina ? nomeDaMaquina(maquina, nomes) : null;
  const picoDia = Math.max(1, ...(daMaquina?.resumo?.serie ?? [0]));

  const barras = visao.dias
    .map((d, i) => {
      const v = daMaquina?.resumo?.serie[i] ?? 0;
      const util = ehDiaUtil(d, feriados) === true;
      return { dia: d, v, util, semProducao: util && v === 0 && d !== hoje, novaSemana: new Date(`${d}T12:00:00Z`).getUTCDay() === 1 };
    })
    .filter((b) => b.util || b.v > 0);
  const rotuloDaBarra = (v: number) => (v >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : m0(v));

  return (
    <div className="mt-4 space-y-4">

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {JANELAS.map((j) => (
            <button
              key={j.id}
              type="button"
              onClick={() => {
                setJanela(j.id);
                setDia(null);
                if (j.id === "livre" && !livre.de) setLivre({ de: periodo.de, ate: periodo.ate });
              }}
              className={`rounded-full border px-3 py-1 text-xs transition ${
                janela === j.id
                  ? "border-teal-600 bg-teal-600 text-white"
                  : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {j.rotulo}
            </button>
          ))}
        </div>
        {janela === "livre" && (
          <div className="flex items-center gap-1 text-xs text-slate-500">
            <input type="date" value={livre.de} min="2024-01-01" max={hoje} onChange={(e) => setLivre((l) => ({ ...l, de: e.target.value }))} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
            a
            <input type="date" value={livre.ate} min="2024-01-01" max={hoje} onChange={(e) => setLivre((l) => ({ ...l, ate: e.target.value }))} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
          </div>
        )}
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="filtrar por produto, família ou OP"
          className="min-w-56 flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <span className="text-xs text-slate-400">
          {diaBRano(periodo.de)}
          {periodo.ate !== periodo.de && ` a ${diaBRano(periodo.ate)}`}
          {carregandoAno !== null && ` · lendo ${carregandoAno}…`}
        </span>
        <EstadoDoErp corpo={corpo} />
      </div>

      <nav className="flex flex-wrap items-center gap-1 text-sm">
        <button type="button" onClick={() => { setMaquina(null); setDia(null); }} className={maquina ? "text-teal-700 hover:underline dark:text-teal-300" : "font-semibold text-slate-800 dark:text-slate-100"}>
          Todas as máquinas
        </button>
        {maquina && (
          <>
            <span className="text-slate-400">›</span>
            <button type="button" onClick={() => setDia(null)} className={dia ? "text-teal-700 hover:underline dark:text-teal-300" : "font-semibold text-slate-800 dark:text-slate-100"}>
              {nomeSel}
            </button>
          </>
        )}
        {dia && (
          <>
            <span className="text-slate-400">›</span>
            <span className="font-semibold text-slate-800 dark:text-slate-100">{semana(dia)}, {diaBRano(dia)}</span>
          </>
        )}
      </nav>

      {!maquina ? (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Cartao titulo="Peças rodadas nas máquinas" valor={m0(visao.total.aprovado)} sufixo="soma das máquinas, não é o produzido" />
            <Cartao titulo="Refugo apontado" valor={pct(pctRefugo(visao.total))} sufixo={`${m0(visao.total.refugado)} pç`} />
            <Cartao titulo="OPs" valor={m0(visao.total.ops)} sufixo={`${m0(visao.total.produtos)} produtos`} />
            <Cartao titulo="Máquinas com apontamento" valor={visao.maquinas.length} />
          </div>

          {visao.maquinas.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">Nenhum apontamento no período{busca ? " com esse filtro" : ""}.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <Ordenavel
                linhas={visao.maquinas}
                ordemNatural="das peças"
                valorDe={(m, c) =>
                  c === "nome" ? nomeDaMaquina(m.centro, nomes) : c === "pctRefugo" ? pctRefugo(m) : c === "melhor" ? m.melhorDia?.aprovado ?? null : (m as unknown as Record<string, number>)[c]
                }
              >
                {(o) => (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-900/40">
                        <ThOrdenavel {...o.cabecalho("nome", true)} className="px-3 py-2">Máquina</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("aprovado")} alinhamento="direita" className="px-3 py-2">Peças</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("mediaPorDia")} alinhamento="direita" className="px-3 py-2" title="Média dos dias com apontamento: dia parado não entra">Média/dia</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("melhor")} alinhamento="direita" className="px-3 py-2">Melhor dia</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("ops")} alinhamento="direita" className="px-3 py-2">OPs</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("loteMedio")} alinhamento="direita" className="px-3 py-2" title="Peças apontadas na máquina ÷ OPs que ela rodou no período">Lote médio</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("produtos")} alinhamento="direita" className="px-3 py-2" title="Itens diferentes (cada artigo e acabamento é um item)">Produtos</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("dias")} alinhamento="direita" className="px-3 py-2">Dias</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("pctRefugo")} alinhamento="direita" className="px-3 py-2">Refugo</ThOrdenavel>
                        <th className="px-3 py-2">Dia a dia</th>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((m) => (
                        <tr
                          key={m.centro}
                          onClick={() => { setMaquina(m.centro); setDia(null); }}
                          className="cursor-pointer border-b border-slate-100 hover:bg-teal-50/60 dark:border-slate-800/60 dark:hover:bg-teal-950/30"
                        >
                          <td className="px-3 py-2">
                            <span className="font-medium text-slate-800 dark:text-slate-100">{nomeDaMaquina(m.centro, nomes)}</span>
                            <span className="ml-1 text-xs text-slate-400">{m.centro}</span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-medium text-slate-800 dark:text-slate-100">{m0(m.aprovado)}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{m0(m.mediaPorDia)}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            {m.melhorDia ? <>{m0(m.melhorDia.aprovado)} <span className="text-xs text-slate-400">{diaBR(m.melhorDia.dia)}</span></> : "—"}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{m.ops}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{m.loteMedio === null ? "" : m0(m.loteMedio)}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{m.produtos}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{m.dias}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{pct(pctRefugo(m))}</td>
                          <td className="px-3 py-2"><Miniatura serie={m.serie} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
            </div>
          )}
        </>
      ) : daMaquina ? (
        <>
          <div className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${MAQUINAS_COM_VELOCIDADE.has(maquina) ? "lg:grid-cols-7" : "lg:grid-cols-6"}`}>
            <Cartao titulo={dia ? "Peças no dia" : "Peças no período"} valor={m0(dia ? daMaquina.dias.find((d) => d.dia === dia)?.aprovado ?? 0 : daMaquina.resumo?.aprovado ?? 0)} />
            <Cartao titulo="Média por dia com apontamento" valor={m0(daMaquina.resumo?.mediaPorDia ?? 0)} sufixo={`${daMaquina.resumo?.dias ?? 0} dias`} />
            <Cartao titulo="OPs" valor={dia ? daMaquina.ops.length : daMaquina.resumo?.ops ?? 0} />

            {(() => {
              const s = dia ? daMaquina.dias.find((d) => d.dia === dia) : daMaquina.resumo;
              const lote = s ? loteMedioDe(s) : null;
              return <Cartao titulo="Lote médio" valor={lote === null ? "" : m0(lote)} sufixo="peças por OP" />;
            })()}
            <Cartao
              titulo="Produtos"
              valor={daMaquina.produtos.length}
              sufixo={`itens diferentes · ${new Set(daMaquina.produtos.map((p) => p.familia).filter(Boolean)).size} famílias`}
            />
            <Cartao titulo="Refugo" valor={pct(dia ? pctRefugo(daMaquina.dias.find((d) => d.dia === dia) ?? { aprovado: 0, refugado: 0 }) : daMaquina.resumo ? pctRefugo(daMaquina.resumo) : null)} />
            <CartaoVelocidade maquina={maquina} de={dia ?? periodo.de} ate={dia ?? periodo.ate} />
          </div>

          <Secao titulo={`Peças por dia · ${nomeSel}`} explica="Clique num dia para ver os produtos e as OPs dele.">
            <div className="mt-2 overflow-x-auto">
              <div className="flex min-w-max items-end gap-1 sm:min-w-0">
                {barras.map((b, k) => {
                  const escolhido = dia === b.dia;
                  return (
                    <button
                      key={b.dia}
                      type="button"
                      disabled={b.v === 0}
                      onClick={() => setDia(escolhido ? null : b.dia)}
                      title={`${semana(b.dia)}, ${diaBRano(b.dia)}: ${m0(b.v)} pç${b.semProducao ? " · dia útil sem produção" : !b.util ? " · fim de semana ou feriado" : ""}`}
                      className={`flex min-w-[2.25rem] flex-1 flex-col items-center disabled:cursor-default ${b.novaSemana && k > 0 ? "ml-2" : ""}`}
                    >
                      <span className={`mb-0.5 text-[10px] tabular-nums ${b.semProducao ? "font-semibold text-rose-600 dark:text-rose-400" : escolhido ? "font-semibold text-slate-900 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}`}>
                        {b.semProducao ? "0" : rotuloDaBarra(b.v)}
                      </span>
                      <span className="flex h-28 w-full items-end">
                        <span
                          className={`block w-full rounded-t-sm ${
                            b.semProducao
                              ? "h-1 bg-rose-400/70"
                              : escolhido
                                ? "bg-teal-700 dark:bg-teal-300"
                                : !b.util
                                  ? "bg-sky-500/50 hover:bg-sky-600"
                                  : dia
                                    ? "bg-teal-500/30"
                                    : "bg-teal-500/70 hover:bg-teal-600"
                          }`}
                          style={b.semProducao ? undefined : { height: `${b.v > 0 ? Math.max(2, (b.v / picoDia) * 100) : 0}%` }}
                        />
                      </span>
                      <span className={`mt-1 text-[10px] tabular-nums ${escolhido ? "font-semibold text-slate-900 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}`}>{diaBR(b.dia)}</span>
                      <span className={`text-[9px] ${b.util ? "text-slate-400" : "text-sky-600 dark:text-sky-400"}`}>{semana(b.dia)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              Dias úteis de {diaBR(periodo.de)} a {diaBR(periodo.ate)}, com os sábados, domingos e feriados em que houve produção (em azul).{" "}
              <span className="text-rose-600 dark:text-rose-400">0 em vermelho</span> é dia útil sem produção nesta máquina.
              {calendario.fonte === "constantes" && " Feriados pela lista do código (o calendário do banco não carregou)."}
            </p>
          </Secao>

          <TamanhosDeLote ops={daMaquina.ops} titulo={`Tamanho de lote ${dia ? `em ${diaBR(dia)}` : "no período"}`} />

          <div className="grid gap-4 lg:grid-cols-2">

            <section className="rounded-lg border border-slate-200 dark:border-slate-800">
              <h3 className="border-b border-slate-200 px-3 py-2 text-sm font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">Dia a dia</h3>
              <div className="max-h-[28rem] overflow-y-auto">
                <Ordenavel linhas={daMaquina.dias} ordemNatural="do dia mais novo" valorDe={(d, c) => (c === "pctRefugo" ? pctRefugo(d) : (d as unknown as Record<string, number | string>)[c])}>
                {(o) => (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-slate-400">
                      <ThOrdenavel {...o.cabecalho("dia", true)} className="px-3 py-1.5">Dia</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("aprovado")} alinhamento="direita" className="px-3 py-1.5">Peças</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("ops")} alinhamento="direita" className="px-3 py-1.5">OPs</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("produtos")} alinhamento="direita" className="px-3 py-1.5">Produtos</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("pctRefugo")} alinhamento="direita" className="px-3 py-1.5">Refugo</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((d) => (
                      <tr
                        key={d.dia}
                        onClick={() => setDia(dia === d.dia ? null : d.dia)}
                        className={`cursor-pointer border-t border-slate-100 dark:border-slate-800/60 ${dia === d.dia ? "bg-teal-50 dark:bg-teal-950/40" : "hover:bg-slate-50 dark:hover:bg-slate-900"}`}
                      >
                        <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">
                          {diaBRano(d.dia)} <span className="text-xs text-slate-400">{semana(d.dia)}</span>
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{m0(d.aprovado)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{d.ops}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{d.produtos}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{pct(pctRefugo(d))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}
                </Ordenavel>
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 dark:border-slate-800">
              <h3 className="border-b border-slate-200 px-3 py-2 text-sm font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                Produtos {dia ? `de ${diaBR(dia)}` : "no período"} <span className="font-normal text-slate-400">({daMaquina.produtos.length})</span>
              </h3>
              <div className="max-h-[28rem] overflow-y-auto">
                <Ordenavel linhas={daMaquina.produtos} ordemNatural="das peças">
                {(o) => (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-slate-400">
                      <ThOrdenavel {...o.cabecalho("descr", true)} className="px-3 py-1.5">Produto</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("aprovado")} alinhamento="direita" className="px-3 py-1.5">Peças</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("ops")} alinhamento="direita" className="px-3 py-1.5">OPs</ThOrdenavel>
                      {!dia && <ThOrdenavel {...o.cabecalho("dias")} alinhamento="direita" className="px-3 py-1.5">Dias</ThOrdenavel>}
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((p) => (
                      <tr key={`${p.descr}|${p.familia}`} className="border-t border-slate-100 dark:border-slate-800/60">
                        <td className="px-3 py-1.5">
                          <span className="text-slate-700 dark:text-slate-200">{p.descr || "(sem descrição)"}</span>
                          {p.familia && <span className="block text-xs text-slate-400">{p.familia}</span>}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{m0(p.aprovado)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{p.ops}</td>
                        {!dia && <td className="px-3 py-1.5 text-right tabular-nums">{p.dias}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}
                </Ordenavel>
              </div>
            </section>
          </div>

          <section className="rounded-lg border border-slate-200 dark:border-slate-800">
            <h3 className="border-b border-slate-200 px-3 py-2 text-sm font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
              OPs {dia ? `de ${diaBR(dia)}` : "no período"} <span className="font-normal text-slate-400">({daMaquina.ops.length})</span>
            </h3>
            <div className="max-h-[24rem] overflow-y-auto">
              <Ordenavel linhas={daMaquina.ops} ordemNatural="das peças">
              {(t) => (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-slate-400">
                    <ThOrdenavel {...t.cabecalho("op")} className="px-3 py-1.5">OP</ThOrdenavel>
                    <ThOrdenavel {...t.cabecalho("descr", true)} className="px-3 py-1.5">Produto</ThOrdenavel>
                    <ThOrdenavel {...t.cabecalho("dia", true)} className="px-3 py-1.5">{dia ? "Dia" : "Último dia"}</ThOrdenavel>
                    <ThOrdenavel {...t.cabecalho("aprovado")} alinhamento="direita" className="px-3 py-1.5">Peças</ThOrdenavel>
                    <ThOrdenavel {...t.cabecalho("refugado")} alinhamento="direita" className="px-3 py-1.5">Refugo</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {t.linhas.map((o) => (
                    <tr key={o.op} className="border-t border-slate-100 dark:border-slate-800/60">
                      <td className="px-3 py-1.5 tabular-nums text-slate-700 dark:text-slate-200">{o.op.toLocaleString("pt-BR")}</td>
                      <td className="px-3 py-1.5 text-slate-600 dark:text-slate-300">{o.descr}</td>
                      <td className="px-3 py-1.5 tabular-nums text-slate-500">{diaBR(o.dia)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{m0(o.aprovado)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{o.refugado ? m0(o.refugado) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              )}
              </Ordenavel>
            </div>
          </section>
        </>
      ) : null}

      <p className="text-xs text-slate-400">
        Fonte: o apontamento de cada operação no ERP, no dia em que a operação terminou. É a peça rodado em cada máquina, inclusive base
        pintada e lote parcial; como a mesma OP passa por várias máquinas, a soma delas não é o produzido da fábrica (esse está na Análise de
        produção). O apontamento não tem hora: uma operação que rodou em dois dias conta inteira no dia do fim. Misturador e revisão de base
        apontam na unidade do item deles.
      </p>
    </div>
  );
}

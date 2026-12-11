"use client";

import { useEffect, useMemo, useState } from "react";
import type { CorteDoDia } from "@/lib/pcp/estimativa";
import type { ItemProgramacao, MaquinaProgramacao } from "@/lib/pcp/parse";
import type { ConfigMaquina } from "@/lib/pcp/useParametros";
import {
  duracaoCurta,
  filaComEtapa,
  fraseDoResumo,
  sugerirParaAMaquina,
  sugerirPosicoes,
  TEXTO_DA_TROCA,
  type CustoDaTroca,
  type EntradaDaSugestao,
  type PosicaoAvaliada,
  type ResultadoDaSugestao,
  type ResumoDasNovas,
  type SetupMedido,
  type SugestaoDaEtapa,
  type SugestaoDaOp,
} from "@/lib/pcp/sugestaoDePosicao";
import type { SetupMedidoLido } from "@/lib/pcp/sugestaoDePosicaoNoServidor";
import { BOTAO_SECUNDARIO, Secao, ThOrdenavel, botao } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import { usePergunta } from "@/components/ui/Pergunta";
import { NumeroDaOp } from "@/components/comercial/JanelaDaOp";

export interface EtapaGravada {
  centro: string;
  op: string;
  seq: string;
}

export interface PedidoDeAplicacao {

  filas: Record<string, ItemProgramacao[]>;

  sugeridas: EtapaGravada[];
}

const ddmm = (d: Date | null) => (d ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` : "sem data");
const min = (v: number) => `${Math.round(v)} min`;
const mesmaEtapa = (it: ItemProgramacao, op: string, seq: string) => it.op === op && String(it.seq).trim() === seq;

function textoDaTroca(c: CustoDaTroca | null): string {
  if (!c) return "";
  const tipo = c.tipo ? TEXTO_DA_TROCA[c.tipo] : "primeira da fila";
  return `${tipo}: ${min(c.minutos)} ${c.fonte === "medido" ? `(média de ${c.n} trocas medidas no MES)` : "(regra da máquina: mesma ferramenta é setup, outra é parada)"}`;
}

function deOndeParaOnde(fila: readonly ItemProgramacao[], final: readonly ItemProgramacao[], op: string, seq: string): string {
  const de = fila.findIndex((x) => mesmaEtapa(x, op, seq));
  const para = final.findIndex((x) => mesmaEtapa(x, op, seq));
  const antes = para > 0 ? final[para - 1] : null;
  return `da ${de + 1}ª para a ${para + 1}ª posição${antes ? `, depois da OP ${antes.op}` : ", no começo"}`;
}

function ContaDaEtapa({ s }: { s: SugestaoDaEtapa }) {
  const linhas = useMemo(() => {
    const todas: { rotulo: string; p: PosicaoAvaliada }[] = [
      { rotulo: "sugerida", p: s.melhor },
      ...s.alternativas.map((p, i) => ({ rotulo: `alternativa ${i + 1}`, p })),
    ];
    if (!todas.some((x) => x.p.indice === s.atual.indice)) todas.push({ rotulo: "como está", p: s.atual });
    return todas.map((x) => ({
      ...x,
      onde: x.p.depoisDe ? `depois da ${x.p.depoisDe.op}` : "no começo",
      setup: x.p.setup.aMaisMin,
      pronta: x.p.prontaEm?.getTime() ?? null,
      atraso: x.p.atrasoPropriaMin,
      outras: x.p.atrasoOutrasMin,
      espera: x.p.esperaMin,
      custo: x.p.custoMin,
    }));
  }, [s]);
  return (
    <Ordenavel linhas={linhas} ordemNatural="da sugerida para a como está" valorDe={(l, c) => (l as unknown as Record<string, unknown>)[c]}>
      {(o) => (
        <div className="mt-1 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-[10px] text-slate-500 dark:text-slate-400">
              <tr>
                <ThOrdenavel {...o.cabecalho("rotulo", true)}>Posição</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("onde", true)}>Onde</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("setup")} alinhamento="direita" title="Troca para entrar + troca para sair − a troca que deixa de existir">
                  Setup a mais
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("pronta")}>Pronta</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("atraso")} alinhamento="direita" title="Quanto a própria OP fica pronta depois do dia prometido">
                  Atraso da OP
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("outras")} alinhamento="direita" title="O que as OPs que ficam atrás passam a atrasar">
                  Atrasa outras
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("espera")} alinhamento="direita" title="Furo no roteiro: a etapa esperando a anterior da OP, mais a seguinte esperando esta">
                  Espera
                </ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("custo")} alinhamento="direita" title="Setup a mais + atraso da OP + atraso das outras + espera, tudo em minutos">
                  Custo
                </ThOrdenavel>
              </tr>
            </thead>
            <tbody>
              {o.linhas.map((l) => (
                <tr key={l.rotulo} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <td className="py-0.5 pr-2 font-medium text-slate-700 dark:text-slate-200">{l.rotulo}</td>
                  <td className="py-0.5 pr-2 text-slate-600 dark:text-slate-300">{l.p.noFim ? `no fim, ${l.onde}` : l.onde}</td>
                  <td
                    className="py-0.5 pr-2 text-right tabular-nums"
                    title={[`entra: ${textoDaTroca(l.p.setup.entra)}`, l.p.setup.sai ? `sai: ${textoDaTroca(l.p.setup.sai)}` : "", l.p.setup.desfeita ? `deixa de existir: ${textoDaTroca(l.p.setup.desfeita)}` : ""].filter(Boolean).join("\n")}
                  >
                    {Math.round(l.p.setup.entra.minutos)}
                    {l.p.setup.sai ? ` + ${Math.round(l.p.setup.sai.minutos)}` : ""}
                    {l.p.setup.desfeita ? ` − ${Math.round(l.p.setup.desfeita.minutos)}` : ""} = <strong>{min(l.setup)}</strong>
                  </td>
                  <td className="py-0.5 pr-2 tabular-nums">{ddmm(l.p.prontaEm)}</td>
                  <td className="py-0.5 pr-2 text-right tabular-nums">{l.atraso > 0 ? duracaoCurta(l.atraso) : "0"}</td>
                  <td className="py-0.5 pr-2 text-right tabular-nums" title={l.p.atrasam.map((a) => `OP ${a.op}: +${duracaoCurta(a.depoisMin - a.antesMin)}`).join("\n")}>
                    {l.outras > 0 ? `${duracaoCurta(l.outras)} (${l.p.atrasam.length} OP${l.p.atrasam.length === 1 ? "" : "s"})` : "0"}
                  </td>
                  <td className="py-0.5 pr-2 text-right tabular-nums">{l.espera >= 1 ? duracaoCurta(l.espera) : "0"}</td>
                  <td className="py-0.5 text-right font-semibold tabular-nums">{duracaoCurta(l.custo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[11px] text-slate-400">
            Custo = setup a mais + atraso da OP + o que as outras passam a atrasar + a espera do furo, em minutos (um dia de atraso são 1.440). O
            atraso conta depois do dia prometido: terminar no dia é cumprir. Testadas {s.testadas.length} posições.
          </p>
        </div>
      )}
    </Ordenavel>
  );
}

export default function SugestaoDePosicao({
  maquinas,
  configDe,
  base,
  cortes,
  novas,
  fixas,
  resumo,
  podeEditar,
  ocupado,
  bloqueadas,
  abrirOp,
  onAplicar,
  onDeixar,
}: {

  maquinas: MaquinaProgramacao[];
  configDe: (centro: string, descricao: string) => ConfigMaquina | null;
  base: Date;
  cortes?: ReadonlyMap<string, ReadonlyMap<string, CorteDoDia>>;
  novas: ReadonlySet<string>;
  fixas: ReadonlySet<string>;
  resumo: ResumoDasNovas;
  podeEditar: boolean;
  ocupado: boolean;

  bloqueadas: ReadonlySet<string>;
  abrirOp: (op: string) => void;
  onAplicar: (p: PedidoDeAplicacao) => Promise<void>;
  onDeixar: (etapas: EtapaGravada[]) => Promise<void>;
}) {
  const pergunta = usePergunta();
  const [aberto, setAberto] = useState(false);
  const [setup, setSetup] = useState<{ lido: false } | { lido: true; r: SetupMedidoLido }>({ lido: false });
  useEffect(() => {
    if (!aberto || setup.lido) return;
    let vivo = true;
    fetch("/api/pcp/setup-por-troca", { cache: "no-store" })
      .then(async (r) => (r.ok ? ((await r.json()) as SetupMedidoLido) : ({ ok: false, mensagem: `a rota respondeu ${r.status}` } as SetupMedidoLido)))
      .catch(() => ({ ok: false, mensagem: "sem conexão com a plataforma" }) as SetupMedidoLido)
      .then((r) => vivo && setSetup({ lido: true, r }));
    return () => {
      vivo = false;
    };
  }, [aberto, setup.lido]);

  const setupMedido: SetupMedido | undefined = setup.lido && setup.r.ok ? setup.r.setupMedido : undefined;
  const entrada = useMemo<EntradaDaSugestao>(
    () => ({ maquinas, configDe, base, cortes, novas, fixas, setupMedido }),
    [maquinas, configDe, base, cortes, novas, fixas, setupMedido]
  );

  const [conta, setConta] = useState<{ de: EntradaDaSugestao; r: ResultadoDaSugestao } | null>(null);
  useEffect(() => {
    if (!aberto || !setup.lido || conta?.de === entrada) return;
    const t = window.setTimeout(() => setConta({ de: entrada, r: sugerirPosicoes(entrada) }), 30);
    return () => window.clearTimeout(t);
  }, [aberto, setup.lido, entrada, conta]);
  const calculando = aberto && (!setup.lido || conta?.de !== entrada);
  const r = conta?.r ?? null;

  const porMaquina = useMemo(() => {
    const m = new Map<string, { descricao: string; n: number }>();
    for (const s of r?.sugestoes ?? []) if (s.mudaDeLugar) m.set(s.centro, { descricao: s.maquina, n: (m.get(s.centro)?.n ?? 0) + 1 });
    return [...m.entries()];
  }, [r]);

  const motivoDoBloqueio = (centros: string[]) => {
    const presas = centros.filter((c) => bloqueadas.has(c));
    if (!podeEditar) return "Sem permissão para editar o Sequenciar.";
    if (ocupado) return "Gravando…";
    if (presas.length) return "Esta máquina tem alterações não publicadas na fila: publique ou descarte antes, para a fila gravada ser a que você está vendo.";
    return null;
  };
  const filaDe = (centro: string) => maquinas.find((m) => m.centro === centro)?.itens ?? [];

  async function aplicarOp(o: SugestaoDaOp) {
    const linhas = o.etapas
      .filter((s) => s.mudaDeLugar)
      .map((s) => `• ${s.maquina}: ${deOndeParaOnde(filaDe(s.centro), o.filas[s.centro], s.op, s.seq)} (${s.melhor.setup.aMaisMin > 0.5 ? `setup de ${duracaoCurta(s.melhor.setup.aMaisMin)}` : "sem setup a mais"}${s.melhor.atrasam.length ? `; atrasa ${s.melhor.atrasam.length} OP${s.melhor.atrasam.length === 1 ? "" : "s"}` : ""})`);
    const ok = await pergunta.confirmar({
      titulo: `Aplicar a sugestão da OP ${o.op}`,
      texto:
        `${o.item}\n\n${linhas.join("\n")}\n\n` +
        `Fica pronta em ${ddmm(o.prontaSugerida)} (como está: ${ddmm(o.prontaAtual)}); entrega em ${ddmm(o.entrega)}.\n\n` +
        "A fila destas máquinas é gravada e publicada agora, como no Publicar sequência, e a OP sai da lista de novas.",
      sim: "Aplicar e publicar",
    });
    if (!ok) return;
    await onAplicar({ filas: o.filas, sugeridas: o.etapas.map((s) => ({ centro: s.centro, op: s.op, seq: s.seq })) });
  }

  async function aplicarPosicao(s: SugestaoDaEtapa, p: PosicaoAvaliada) {
    const fila = filaDe(s.centro);
    const it = fila.find((x) => mesmaEtapa(x, s.op, s.seq));
    if (!it) return;
    const final = filaComEtapa(fila, it, p.depoisDe);
    const ok = await pergunta.confirmar({
      titulo: `Posicionar a OP ${s.op} na ${s.maquina}`,
      texto: `${deOndeParaOnde(fila, final, s.op, s.seq)}.\n\n${p.frase}.\n\nA fila da ${s.maquina} é gravada e publicada agora, como no Publicar sequência.`,
      sim: "Aplicar e publicar",
    });
    if (!ok) return;
    await onAplicar({ filas: { [s.centro]: final }, sugeridas: [{ centro: s.centro, op: s.op, seq: s.seq }] });
  }

  async function aplicarMaquina(centro: string) {
    const m = sugerirParaAMaquina(entrada, centro);
    if (!m || m.colocacoes.length === 0) return;
    const d = (v: number) => duracaoCurta(v);
    const avisos = [...new Set(m.colocacoes.map((c) => c.aviso).filter(Boolean))];
    const ficam = m.ficam.length
      ? `\n\nFicam onde estão (nenhum lugar ganha delas): ${m.ficam.map((f) => `OP ${f.op}${f.aviso ? ` (${f.aviso})` : ""}`).join("; ")}.`
      : "";
    const ok = await pergunta.confirmar({
      titulo: `Aplicar as ${m.colocacoes.length} sugestões da ${m.maquina}`,
      texto:
        m.colocacoes.map((c) => `• OP ${c.op}: da ${c.de}ª para a ${c.para}ª. ${c.frase}`).join("\n") +
        `\n\nAntes → depois:\n• setup da fila: ${min(m.antes.setupMin)} → ${min(m.depois.setupMin)}\n` +
        `• OPs da fábrica prontas depois do dia prometido: ${m.antes.atrasadas} → ${m.depois.atrasadas} (atraso somado ${d(m.antes.atrasoMin)} → ${d(m.depois.atrasoMin)})` +
        (avisos.length ? `\n\nAtenção: ${avisos.join("; ")}.` : "") +
        ficam +
        `\n\nUma por vez, da entrega mais próxima para a mais longe, cada uma contando com as anteriores já no lugar. A fila da ${m.maquina} é gravada e publicada agora.`,
      sim: "Aplicar e publicar",
    });
    if (!ok) return;
    await onAplicar({ filas: { [centro]: m.fila }, sugeridas: m.colocacoes.map((c) => ({ centro, op: c.op, seq: c.seq })) });
  }

  async function deixar(o: SugestaoDaOp) {
    const ok = await pergunta.confirmar({
      titulo: `Deixar a OP ${o.op} onde está`,
      texto: `A OP sai da lista de novas e fica onde está hoje em ${o.etapas.map((s) => s.maquina).join(", ")}. Nada muda na ordem da fila.`,
      sim: "Deixar onde está",
    });
    if (!ok) return;
    await onDeixar(o.etapas.map((s) => ({ centro: s.centro, op: s.op, seq: s.seq })));
  }

  if (resumo.ops === 0) return null;

  return (
    <Secao
      titulo="OPs novas sem posição"
      explica={
        <>
          {fraseDoResumo(resumo)}. São as que entraram pela importação e ninguém posicionou ainda. A plataforma testa cada uma em todas as posições
          depois de hoje e amanhã e sugere a que custa menos: o setup a mais (medido no MES na Linha Alfa e na Linha Beta, pela regra da máquina nas outras)
          somado ao atraso que a posição causa, na própria OP e nas que ficam atrás.
        </>
      }
      acoes={
        <button type="button" onClick={() => setAberto((a) => !a)} className={BOTAO_SECUNDARIO}>
          {aberto ? "Esconder" : "Ver onde encaixar"}
        </button>
      }
    >
      {pergunta.janela}
      {aberto && (
        <div className="mt-3 space-y-3 text-sm">
          {setup.lido && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {setup.r.ok
                ? `Setup medido no MES de ${setup.r.janela.de.split("-").reverse().join("/")} a ${setup.r.janela.ate.split("-").reverse().join("/")}: ${Object.entries(setup.r.trocas)
                    .filter(([, n]) => n > 0)
                    .map(([c, n]) => `${maquinas.find((m) => m.centro === c)?.descricao ?? c} com ${n} trocas`)
                    .join(", ")}. Tipo de troca com menos de 5 medidas, e as outras máquinas, pela regra da máquina.`
                : `Sem a medida do MES (${setup.r.mensagem}): o setup sai da regra da máquina em todas.`}
            </p>
          )}
          {calculando ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">Testando as posições de cada OP nova…</p>
          ) : r ? (
            <>
              {porMaquina.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">O lote de cada máquina:</span>
                  {porMaquina.map(([centro, x]) => {
                    const bloqueio = motivoDoBloqueio([centro]);
                    return (
                      <button
                        key={centro}
                        type="button"
                        disabled={!!bloqueio}
                        onClick={() => void aplicarMaquina(centro)}
                        title={bloqueio ?? "Aplica todas as sugestões desta máquina de uma vez, com o antes e o depois na confirmação."}
                        className={botao("calmo", "pequeno")}
                      >
                        Aplicar as {x.n} da {x.descricao}
                      </button>
                    );
                  })}
                </div>
              )}
              <ul className="space-y-2">
                {r.ops.map((o) => {
                  const bloqueio = motivoDoBloqueio(o.etapas.map((s) => s.centro));
                  return (
                    <li key={o.op} className="rounded-md border border-slate-200 p-2.5 dark:border-slate-800">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="min-w-0">
                          <NumeroDaOp op={o.op} abrir={abrirOp} className="font-mono text-xs font-semibold">
                            OP {o.op}
                          </NumeroDaOp>
                          <span className="ml-2 text-slate-800 dark:text-slate-100">{o.item}</span>
                          <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                            entrega {ddmm(o.entrega)} · como está, pronta {ddmm(o.prontaAtual)}
                            {o.mudaDeLugar && <> · com a sugestão, {ddmm(o.prontaSugerida)}</>}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <button type="button" disabled={!!bloqueio} onClick={() => void deixar(o)} className={botao("calmo", "pequeno")} title={bloqueio ?? "Tira a OP da lista de novas sem mudar a fila."}>
                            Deixar onde está
                          </button>
                          {o.mudaDeLugar && (
                            <button type="button" disabled={!!bloqueio} onClick={() => void aplicarOp(o)} className={botao("firme", "pequeno")} title={bloqueio ?? "Grava e publica as posições sugeridas, com confirmação."}>
                              Aplicar
                            </button>
                          )}
                        </div>
                      </div>
                      <ul className="mt-1.5 space-y-1">
                        {o.etapas.map((s) => (
                          <li key={s.chave} className="text-xs">
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {s.maquina} · seq {s.seq}:
                            </span>{" "}
                            <span className="text-slate-700 dark:text-slate-200">{s.mudaDeLugar ? s.melhor.frase : `fica onde está, ${s.melhor.frase.replace(/^[^:]*: /, "")}`}</span>
                            {s.aviso && <span className="ml-1 text-amber-700 dark:text-amber-400">({s.aviso})</span>}
                            <details className="mt-0.5">
                              <summary className="cursor-pointer text-slate-500 dark:text-slate-400">a conta e as alternativas</summary>
                              {s.alternativas.length > 0 && (
                                <ul className="mt-1 space-y-0.5">
                                  {s.alternativas.map((p) => (
                                    <li key={p.indice} className="flex flex-wrap items-baseline gap-2">
                                      <span className="text-slate-600 dark:text-slate-300">ou {p.frase}</span>
                                      <button type="button" disabled={!!motivoDoBloqueio([s.centro])} onClick={() => void aplicarPosicao(s, p)} className={botao("calmo", "pequeno")} title={motivoDoBloqueio([s.centro]) ?? "Grava e publica esta posição, só desta etapa."}>
                                        usar esta
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              <ContaDaEtapa s={s} />
                            </details>
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
              {r.semSugestao.length > 0 && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <p className="font-medium">Sem sugestão:</p>
                  <ul className="ml-4 list-disc">
                    {r.semSugestao.map((x) => (
                      <li key={x.chave}>
                        OP {x.op} na {x.maquina}: {x.motivo}.
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}
    </Secao>
  );
}

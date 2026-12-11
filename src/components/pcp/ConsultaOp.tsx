"use client";

import { baseDoPlano } from "@/lib/pcp/plano";
import { Carregando, ThOrdenavel } from "@/components/ui/base";
import { useEffect, useMemo, useState } from "react";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { useParametros } from "@/lib/pcp/useParametros";
import { useTodosOsCortes } from "@/lib/pcp/useCortesDoDia";
import { planoDaFabrica } from "@/lib/pcp/plano";
import { prazoPeloPlano, type PrazoDaOp } from "@/lib/pcp/prazoDoPlano";
import { ehRevisaoFinal, formatarData } from "@/lib/pcp/roteiro";
import { formatarDuracao } from "@/lib/pcp/estimativa";
import { PRAZO, folgaEmPalavras, situacaoDoPrazo } from "@/lib/pcp/prazo";
import { numeroDaOp, type OpNoErp } from "@/lib/dw/opNoErp";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { AvisoFonte } from "./AvisoFonte";
import AvisoSemParametro from "@/components/pcp/AvisoSemParametro";
import Ordenavel from "@/components/ui/Ordenavel";

const soDigitos = (s: string) => String(s ?? "").replace(/\D/g, "");

const normalizar = (s: string) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const temLetra = (s: string) => /[a-zà-ú]/i.test(s);

const LIMITE_POR_NOME = 30;
const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");

const CARTAO_DA_OP = "rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950";
const dataIso = (s: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : "—");

interface OpDaProgramacao {
  op: string;
  cliente: string;
  item: string;

  referencias: string[];
  dtTermino: string;
  qtd: number;

  maquinas: { centro: string; descricao: string; seq: string }[];
}

export default function ConsultaOp({ compacta = false }: { compacta?: boolean } = {}) {
  const acesso = useAcessoDaTela("pcp.consultaOp", ["admin"]);
  const prog = useProgramacaoAtiva();
  const { configDe, carregado: paramsOk, erroLeitura } = useParametros();
  const cortes = useTodosOsCortes();
  const [busca, setBusca] = useState("");

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (compacta) return;
    const op = new URLSearchParams(window.location.search).get("op");
    if (op) setBusca(op.replace(/\D/g, ""));
  }, [compacta]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const base = useMemo(() => baseDoPlano(new Date(), prog.importadoEmIso), [prog.importadoEmIso]);

  const plano = useMemo(
    () =>
      prog.maquinas.length && paramsOk
        ? planoDaFabrica(prog.maquinas, configDe, { base, cortesPorCentro: cortes.porCentro })
        : null,
    [prog.maquinas, configDe, base, paramsOk, cortes.porCentro]
  );

  const ops = useMemo(() => {
    const m = new Map<string, OpDaProgramacao>();
    for (const maq of prog.maquinas) {
      for (const it of maq.itens) {
        const k = soDigitos(it.op) || it.op;
        const atual = m.get(k) ?? {
          op: it.op,
          cliente: it.cliente.trim(),
          item: (it.item ?? "").trim(),
          referencias: [],
          dtTermino: (it.dtTermino ?? "").trim(),
          qtd: 0,
          maquinas: [],
        };
        atual.qtd = Math.max(atual.qtd, it.qtdPrev ?? 0);
        if (!atual.cliente && it.cliente.trim()) atual.cliente = it.cliente.trim();
        const ref = (it.referencia ?? "").trim();
        if (ref && !atual.referencias.includes(ref)) atual.referencias.push(ref);
        atual.maquinas.push({ centro: maq.centro, descricao: maq.descricao, seq: it.seq });
        m.set(k, atual);
      }
    }
    return m;
  }, [prog.maquinas]);

  const porNome = temLetra(busca);
  const buscaCurta = porNome ? normalizar(busca).trim().length < 3 : soDigitos(busca).length < 2;
  const achadas = useMemo(() => {
    if (!plano || buscaCurta) return [];
    let casam: OpDaProgramacao[];
    if (porNome) {
      const palavras = normalizar(busca).split(/\s+/).filter(Boolean);
      casam = [...ops.values()].filter((o) => {
        const texto = normalizar([o.item, ...o.referencias].join(" "));
        return palavras.every((p) => texto.includes(p));
      });
    } else {
      const q = soDigitos(busca);
      casam = [...ops.entries()].filter(([k]) => k.includes(q)).map(([, o]) => o);
    }
    return casam
      .map((o) => ({ o, prazo: prazoPeloPlano(plano, o.op, configDe, base) }))
      .sort((a, b) => (a.prazo?.folgaDias ?? 9999) - (b.prazo?.folgaDias ?? 9999));
  }, [plano, ops, busca, porNome, buscaCurta, configDe, base]);

  const numero = porNome ? null : numeroDaOp(busca);
  const perguntarAoErp = !!plano && !!numero && achadas.length === 0;
  const [noErp, setNoErp] = useState<{
    numero: string;
    estado: "lendo" | "pronto" | "erro";
    op?: OpNoErp | null;
    mensagem?: string;
    avisoOperacoes?: string | null;

    doRetrato?: string | null;
  } | null>(null);
  useEffect(() => {
    if (!perguntarAoErp || !numero) return;
    const controle = new AbortController();
    const espera = setTimeout(async () => {
      setNoErp({ numero, estado: "lendo" });
      try {
        const r = await fetch(`/api/pcp/op-no-erp?op=${numero}`, { signal: controle.signal, cache: "no-store" });
        const j = await r.json();
        if (!r.ok || !j.ok) {
          setNoErp({ numero, estado: "erro", mensagem: j.mensagem ?? `O ERP não respondeu (${r.status}).` });
        } else {
          setNoErp({ numero, estado: "pronto", op: j.op, avisoOperacoes: j.avisoOperacoes, doRetrato: j.doRetrato ?? null });
        }
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setNoErp({ numero, estado: "erro", mensagem: "Não consegui falar com o ERP agora." });
        }
      }
    }, 500);
    return () => {
      clearTimeout(espera);
      controle.abort();
    };
  }, [perguntarAoErp, numero]);

  if (!acesso.carregado) {
    return compacta ? null : <Carregando />;
  }
  if (!acesso.podeVer) {
    if (compacta) return null;
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Esta tela é nova e ainda está restrita. Fale com o administrador para liberar o acesso.
      </p>
    );
  }

  const doErp = noErp && noErp.numero === numero ? noErp : null;

  return (
    <div className="space-y-4">
      {!compacta && <AvisoFonte prog={prog} />}

      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          {compacta ? "Consultar OP" : "Número da OP"}
        </label>
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="1.075.415, 415 ou o nome do material"
          autoFocus={!compacta}

          inputMode="text"
          enterKeyHint="search"
          className="mt-1 w-full rounded-md sm:max-w-xs border border-slate-300 px-3 py-2 text-lg tabular-nums text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <p className="mt-2 text-xs text-slate-400">
          O número com ponto ou sem, inteiro ou um pedaço, ou o <strong>nome do material</strong> (ou da base), em qualquer ordem: &ldquo;eixo zincado&rdquo; acha &ldquo;EIXO EX-110 ZINCADO&rdquo;. Busca na <strong>programação que está valendo</strong>; a OP que
          já saiu dela é procurada no ERP quando você digita o número inteiro.
        </p>
      </div>

      {buscaCurta ? (
        compacta ? null : (
          <p className="py-8 text-center text-sm text-slate-400">
            Digite pelo menos dois dígitos da OP, ou três letras do nome do material.
          </p>
        )
      ) : !plano ? (
        <p className="py-8 text-center text-sm text-slate-400">
          {prog.carregado ? "Nenhuma programação importada ainda." : "Lendo a programação…"}
        </p>
      ) : achadas.length === 0 ? (
        doErp && doErp.estado === "pronto" && doErp.op ? (
          <OpDoErp op={doErp.op} avisoOperacoes={doErp.avisoOperacoes ?? null} doRetrato={doErp.doRetrato ?? null} />
        ) : (
          <div className="rounded-lg border border-slate-300 bg-slate-50 px-5 py-4 text-sm dark:border-slate-700 dark:bg-slate-900">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Nenhuma OP com &ldquo;{busca.trim()}&rdquo; na programação em vigor.
            </p>
            <p className="mt-1 text-slate-600 dark:text-slate-400">
              {porNome
                ? "A busca por nome olha só a programação em vigor. Confira a grafia, ou procure pelo número da OP."
                : !numero
                ? "Para procurar no ERP uma OP que já saiu da programação, digite o número inteiro."
                : !doErp || doErp.estado === "lendo"
                  ? "Procurando no ERP…"
                  : doErp.estado === "erro"
                    ? `Não deu para perguntar ao ERP: ${doErp.mensagem}`
                    : "O ERP também não conhece esta OP. Confira o número."}
            </p>
          </div>
        )
      ) : (
        <>
          <AvisoSemParametro centros={plano.semParametro} maquinas={prog.maquinas} erroLeitura={erroLeitura} />
          {cortes.erro && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Não foi possível ler as marcas de fim de dia; as horas podem diferir da tela da máquina: {cortes.erro}
            </p>
          )}
          {achadas.length > 1 && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {achadas.length} OPs casam com &ldquo;{busca.trim()}&rdquo;, a mais apertada primeiro.
              {porNome && achadas.length > LIMITE_POR_NOME && ` Mostrando as ${LIMITE_POR_NOME} primeiras; acrescente uma palavra para estreitar.`}
            </p>
          )}
          {(porNome ? achadas.slice(0, LIMITE_POR_NOME) : achadas).map(({ o, prazo }) => (
            <ResumoDaOp key={o.op} o={o} prazo={prazo} />
          ))}
        </>
      )}
    </div>
  );
}

function ResumoDaOp({ o, prazo }: { o: OpDaProgramacao; prazo: PrazoDaOp | null }) {

  if (!prazo) {
    const soRevisao = o.maquinas.every((m) => ehRevisaoFinal(m.descricao) || ehRevisaoFinal(m.centro));
    return (
      <div className={`${CARTAO_DA_OP} px-5 py-4 text-sm`}>
        <div className="flex flex-wrap items-baseline gap-x-4">
          <h2 className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100">{o.op}</h2>
          <span className="text-slate-700 dark:text-slate-200">{o.item}</span>
          <span className="ml-auto text-xs text-slate-500">
            {fmt(o.qtd)} pç · {o.cliente || "sem cliente"} · entrega {o.dtTermino || "sem data"}
          </span>
        </div>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          {soRevisao
            ? `Produção concluída nas máquinas: falta só a revisão final (${[...new Set(o.maquinas.map((m) => m.descricao))].join(", ")}), que não tem fila sequenciada.`
            : `As máquinas desta OP estão sem parâmetro cadastrado (${[...new Set(o.maquinas.map((m) => m.descricao))].join(", ")}), então não há horário calculado.`}
        </p>
      </div>
    );
  }

  const s = situacaoDoPrazo(prazo.folgaDias);
  const ferramentas = [...new Set(prazo.etapas.map((e) => e.ferramenta).filter(Boolean))];
  const totalMin = prazo.etapas.reduce((soma, e) => soma + e.duracaoMin, 0);
  const segura = prazo.quemSegura;

  return (
    <div className={CARTAO_DA_OP}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <h2 className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100">{o.op}</h2>
        <span className="text-sm text-slate-700 dark:text-slate-200">{o.item}</span>
        <span
          className={`ml-auto rounded px-2 py-0.5 text-xs font-medium ring-1 ring-current ${PRAZO[s].classe}`}
          title={PRAZO[s].explica}
        >
          {PRAZO[s].rotulo}
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-5 py-4 text-sm sm:grid-cols-4">
        <Campo rotulo="Quantidade" valor={`${fmt(o.qtd)} pç`} />
        <Campo rotulo="Cliente" valor={o.cliente || "não informado"} />
        <Campo rotulo="Entrega prometida" valor={o.dtTermino || "sem data"} />
        <Campo rotulo="Prazo" valor={folgaEmPalavras(prazo.folgaDias)} classe={PRAZO[s].classe} />
        <Campo
          rotulo="Fica pronta"
          valor={prazo.fimComRevisao ? formatarData(prazo.fimComRevisao) : "—"}
          dica="Fim da última máquina, com as esperas, mais a revisão final."
        />
        <Campo
          rotulo="Quem define a data"
          valor={segura ? `${segura.maquina} (${segura.posicao}ª na fila)` : "—"}
          dica="Andando do fim para o começo, a primeira etapa que não espera a anterior. É a fila dela que segura a OP: é nela que mexer adianta a entrega."
        />
        <Campo
          rotulo="Ferramenta"
          valor={ferramentas.length ? ferramentas.join(" · ") : "não informada"}
        />
        <Campo
          rotulo="Tempo de máquina"
          valor={formatarDuracao(totalMin)}
          dica="Soma das etapas, com setup. Não é o tempo de travessia: entre uma máquina e outra a OP espera."
        />
      </dl>

      {prazo.furos > 0 && (
        <p className="mx-5 mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          ⚠️ Em {prazo.furos} {prazo.furos === 1 ? "etapa" : "etapas"}, a fila da máquina põe esta OP antes de a etapa
          anterior terminar (o vermelho do &ldquo;vem de&rdquo; nas telas das máquinas). A coluna &ldquo;De fato&rdquo;
          mostra quando ela acontece esperando o material, e é por ela que o prazo é calculado.
        </p>
      )}

      <div className="overflow-x-auto px-2 pb-3">
        <Ordenavel linhas={prazo.etapas} ordemNatural="do roteiro" valorDe={(e, c) => (c === "naFila" ? e.naFila.inicio : (e as unknown as Record<string, unknown>)[c])}>
          {(o) => (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                  <ThOrdenavel {...o.cabecalho("seq")} className="px-3 py-2">Seq</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("maquina", true)} className="px-3 py-2">Máquina</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("ferramenta", true)} className="px-3 py-2">Ferramenta</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("posicao")} alinhamento="direita" className="px-3 py-2">Fila</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("naFila")} className="px-3 py-2" title="Onde a programação da máquina põe a etapa: a mesma data da tela da máquina.">Na fila da máquina</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("esperaDias")} className="px-3 py-2" title="Quando ela acontece de fato: o lugar na fila, ou o fim da etapa anterior se ela ainda não tiver terminado.">De fato</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("duracaoMin")} alinhamento="direita" className="px-3 py-2">Duração</ThOrdenavel>
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((e) => (
                  <tr key={`${e.centro}|${e.seq}`} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                    <td className="px-3 py-1.5 tabular-nums text-slate-500">{e.seq}</td>
                    <td className="px-3 py-1.5 font-medium text-slate-800 dark:text-slate-100">
                      {e.maquina}
                      {segura === e && prazo.etapas.length > 1 && (
                        <span className="ml-1 text-[0.7rem] font-normal text-teal-600 dark:text-teal-400">define a data</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300">{e.ferramenta || "—"}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{e.posicao}ª</td>
                    <td
                      className={`px-3 py-1.5 whitespace-nowrap tabular-nums ${
                        e.furo ? "text-red-600 dark:text-red-400" : "text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {formatarData(e.naFila.inicio)}
                      <span className="text-slate-400"> → </span>
                      {formatarData(e.naFila.fim)}
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap tabular-nums">
                      {e.esperaDias > 0 ? (
                        <span className="text-amber-700 dark:text-amber-400">
                          {formatarData(e.inicio)} → {formatarData(e.fim)}
                          <span className="block text-[0.7rem]">
                            espera {prazo.etapas[prazo.etapas.indexOf(e) - 1]?.maquina ?? "a etapa anterior"} ({e.esperaDias.toLocaleString("pt-BR")} d)
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400">no lugar da fila</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {formatarDuracao(e.duracaoMin)}
                      {e.ajusteMin > 0 && (
                        <span
                          className="block text-[0.7rem] text-slate-400"
                          title={e.trocouFerramenta ? "Inclui a troca de ferramenta (parada maior)." : "Inclui o setup entre OPs da mesma ferramenta."}
                        >
                          {formatarDuracao(e.ajusteMin)} de {e.trocouFerramenta ? "troca" : "setup"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Ordenavel>
      </div>

      <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-400 dark:border-slate-800">

        Cada etapa fica onde a programação da máquina dela a põe; se a etapa anterior ainda não terminou, ela espera.
        Fim nas máquinas: {prazo.fimProducao ? formatarData(prazo.fimProducao) : "—"}. Somando a revisão final (
        {formatarDuracao(prazo.revisaoFinalMin)}, que não é sequenciada):{" "}
        {prazo.fimComRevisao ? formatarData(prazo.fimComRevisao) : "—"}, e é esta data que o prazo compara com a entrega.
      </p>
    </div>
  );
}

function OpDoErp({ op, avisoOperacoes, doRetrato = null }: { op: OpNoErp; avisoOperacoes: string | null; doRetrato?: string | null }) {
  const ultima = op.ultima;
  return (
    <div className={CARTAO_DA_OP}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <h2 className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100">{fmt(Number(op.op))}</h2>
        <span className="text-sm text-slate-700 dark:text-slate-200">{op.descricao || op.item}</span>
        <span className="ml-auto rounded px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-300 dark:text-slate-300 dark:ring-slate-700">
          fora da programação · {op.estado || "estado não informado"}
        </span>
      </div>
      <div className="px-5 py-4 text-sm">
        <p className="text-slate-800 dark:text-slate-100">
          {ultima ? (
            <>
              Passou pelo último processo, <strong>{ultima.maquina}</strong>, em <strong>{dataIso(ultima.fim)}</strong>.
            </>
          ) : doRetrato ? (
            "O retrato não traz as operações desta OP."
          ) : (
            "O ERP não tem nenhuma operação terminada desta OP."
          )}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {op.cliente || "sem cliente"} · {fmt(op.qtde)} pç na ordem · saldo {fmt(op.saldo)} pç · início {dataIso(op.inicio)}
        </p>
        {op.operacoes.length > 0 && (
          <table className="mt-3 text-xs">
            <tbody>
              {op.operacoes.map((o) => (
                <tr key={o.operacao}>
                  <td className="py-0.5 pr-3 tabular-nums text-slate-400">{o.operacao}</td>
                  <td className="py-0.5 pr-3 text-slate-700 dark:text-slate-200">{o.maquina}</td>
                  <td className="py-0.5 tabular-nums text-slate-600 dark:text-slate-300">
                    {o.fim ? dataIso(o.fim) : <span className="text-amber-700 dark:text-amber-400">não terminou</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {avisoOperacoes && (
          <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">As operações não vieram: {avisoOperacoes}</p>
        )}
        {doRetrato && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{doRetrato}</p>}
      </div>
    </div>
  );
}

function Campo({
  rotulo,
  valor,
  classe = "text-slate-800 dark:text-slate-100",
  dica,
}: {
  rotulo: string;
  valor: string;
  classe?: string;
  dica?: string;
}) {
  return (
    <div title={dica}>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{rotulo}</dt>
      <dd className={`mt-0.5 font-medium ${classe}`}>{valor}</dd>
    </div>
  );
}

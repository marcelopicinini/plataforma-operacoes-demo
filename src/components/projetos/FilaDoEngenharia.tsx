"use client";

import { Carregando, ThOrdenavel } from "@/components/ui/base";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useProjetos } from "@/lib/projetos/useProjetos";
import { esperandoCliente, hojeLocal, pendenciaDoPassado, COBRANCA_VALE_DESDE } from "@/lib/projetos/fila";
import { nomeDaFicha, DESFECHOS, type Ficha } from "@/lib/projetos/tipos";
import { BotaoCancelar, combina, dataBr } from "./comuns";
import Ordenavel from "@/components/ui/Ordenavel";
import FiltroDoEndereco from "./FiltroDoEndereco";
import { FAIXAS_COM_O_CLIENTE, faixaComOCliente } from "@/lib/projetos/cabecalhoDoEngenharia";
import { CAMINHO_AGUARDANDO_RETORNO } from "@/lib/projetos/inicioDoEngenharia";

function diasAte(iso: string | null, hoje: string): number | null {
  if (!iso) return null;
  const a = new Date(`${iso.slice(0, 10)}T12:00:00`).getTime();
  const b = new Date(`${hoje}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.floor((b - a) / 86_400_000);
}

export default function FilaDoEngenharia() {
  const acesso = useAcessoDaTela("projetos.fila", ["admin"]);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  const { fichas, carregado, tabelasExistem, erro, mudarEstado, novaVersao } = useProjetos("abertas");

  const hoje = hojeLocal();

  const abertas = useMemo(() => fichas.filter((f) => f.estado === "aguardando_retorno"), [fichas]);

  const recentes = useMemo(() => abertas.filter((f) => !pendenciaDoPassado(f)), [abertas]);

  const doPassado = useMemo(() => abertas.filter((f) => pendenciaDoPassado(f)), [abertas]);

  const params = useSearchParams();
  const pedida = params.get("faixa");
  const faixa = pedida === "cobrar" || pedida === "decidir" ? pedida : null;
  const todasNoEndereco = params.get("todas") === "1";
  const abrePassado = faixa !== null || todasNoEndereco;
  const [verPassado, setVerPassado] = useState(abrePassado);

  const endereco = `${faixa}|${todasNoEndereco}`;
  const [enderecoVisto, setEnderecoVisto] = useState(endereco);
  if (enderecoVisto !== endereco) {
    setEnderecoVisto(endereco);
    if (abrePassado) setVerPassado(true);
  }

  const porTempoComOCliente = (a: Ficha, b: Ficha) =>
    (a.enviada_em ?? "9999").localeCompare(b.enviada_em ?? "9999") ||
    a.entrada_em.localeCompare(b.entrada_em);

  const lista = useMemo(
    () => [...recentes].filter((f) => combina(f, busca)).sort(porTempoComOCliente),
    [recentes, busca]
  );
  const listaAntiga = useMemo(
    () => [...doPassado].filter((f) => combina(f, busca)).sort(porTempoComOCliente),
    [doPassado, busca]
  );

  const naTabela = useMemo(() => {
    const todas = verPassado ? [...lista, ...listaAntiga] : lista;
    return faixa ? todas.filter((f) => faixaComOCliente(f, hoje) === faixa) : todas;
  }, [lista, listaAntiga, verPassado, faixa, hoje]);
  const porMotivo = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of lista) m.set(f.motivo, (m.get(f.motivo) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [lista]);
  const maisDe30 = useMemo(() => lista.filter((f) => (diasAte(f.enviada_em, hoje) ?? 0) > 30).length, [lista, hoje]);

  const { cobrar, decidir: paraDecidir } = useMemo(
    () => esperandoCliente(fichas, hoje, COBRANCA_VALE_DESDE),
    [fichas, hoje]
  );

  async function cancelar(f: Ficha, motivo: string) {
    setSalvando(f.id);
    setAviso(await mudarEstado(f, "cancelado", { motivo_situacao: motivo }));
    setSalvando(null);
  }

  async function decidir(f: Ficha, d: (typeof DESFECHOS)[number]) {
    setSalvando(f.id);

    if (d.id === "reprovado_nova_versao") {
      const e = await novaVersao(f, "Redesenvolvimento");
      setAviso(
        e ?? `Ficha ${f.ficha}: reprovada, e o pedido da versão ${f.versao + 1} foi para a aba Solicitações, onde o comercial ajusta e cria.`
      );
    } else {
      setAviso(await mudarEstado(f, d.estado, { desfecho: d.id }));
    }
    setSalvando(null);
  }

  if (!acesso.carregado || !carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Esta tela é do Engenharia de Variantes e do comercial que sequencia a fila.
      </p>
    );
  }
  if (!tabelasExistem) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        As tabelas do Engenharia de Variantes ainda não existem. Rode, no SQL Editor do Supabase,{" "}
        <code className="font-mono">63-engenharia-de-variantes.sql</code>.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {(aviso || erro) && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {aviso ?? erro}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Cartao titulo="Com o cliente" valor={lista.length} tom="neutro" />
        <Cartao titulo={`A cobrar (${FAIXAS_COM_O_CLIENTE.cobrar.rotulo.replace("com o cliente há ", "")})`} valor={cobrar.length} tom={cobrar.length > 0 ? "ruim" : "neutro"} />
        <Cartao titulo="Há mais de 30 dias" valor={maisDe30} tom={maisDe30 > 0 ? "atencao" : "neutro"} />
      </div>

      {porMotivo.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {porMotivo.map(([motivo, quantas]) => `${motivo}: ${quantas}`).join(" · ")}
        </p>
      )}

      {(cobrar.length > 0 || paraDecidir.length > 0) && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-700/50 dark:bg-amber-500/10">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-300">
            {`${cobrar.length} peça piloto${cobrar.length === 1 ? "" : "s"} ${FAIXAS_COM_O_CLIENTE.cobrar.rotulo}`}
          </p>
          <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-400">
            O maior motivo de cancelamento do histórico é &quot;sem retorno&quot;. Cobrar estas é o
            trabalho de maior retorno do setor.
          </p>
          <ul className="mt-2 space-y-1">
            {cobrar.slice(0, 8).map(({ ficha: f, diasEsperando }) => (
              <li key={f.id} className="text-sm text-amber-900 dark:text-amber-200">
                <span className="font-mono">{nomeDaFicha(f)}</span> · {f.cliente} ·{" "}
                {f.variante_comercial} · <strong>{diasEsperando} dias</strong>
                {f.solicitante ? ` · falar com ${f.solicitante}` : ""}
              </li>
            ))}
          </ul>
          {cobrar.length > 8 && (
            <p className="mt-1 text-xs text-amber-800 dark:text-amber-400">
              e mais {cobrar.length - 8}.
            </p>
          )}
          {paraDecidir.length > 0 && (
            <p className="mt-1 text-xs text-amber-800 dark:text-amber-400">
              {`E ${paraDecidir.length} ${paraDecidir.length === 1 ? "está" : "estão"} ${FAIXAS_COM_O_CLIENTE.decidir.rotulo}: aí a pergunta é se cancela (filtro "decidir").`}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/desenvolvimento/nova"
          className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
        >
          Nova ficha
        </Link>
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="filtrar por ficha, cliente, variante…"
          className="w-full max-w-xs rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      {doPassado.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900/60">
          <p className="text-slate-700 dark:text-slate-300">
            Mais <strong>{doPassado.length}</strong>{" "}
            {doPassado.length === 1 ? "peça piloto continua" : "peças piloto continuam"} com o cliente,{" "}
            {doPassado.length === 1 ? "entregue" : "entregues"} antes de{" "}
            {dataBr(COBRANCA_VALE_DESDE)}.{" "}
            <button
              type="button"
              onClick={() => setVerPassado((v) => !v)}
              className="text-teal-700 underline decoration-dotted underline-offset-2 dark:text-teal-400"
            >
              {verPassado ? "ocultar" : "mostrar na lista"}
            </button>
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Elas não entram nos contadores nem na cobrança acima, que medem o mês corrente. Ficam
            aqui para nenhuma ficha sumir sem explicação.
          </p>
        </div>
      )}

      {faixa && <FiltroDoEndereco texto={`as peças piloto ${FAIXAS_COM_O_CLIENTE[faixa].rotulo} (${naTabela.length})`} limpar={CAMINHO_AGUARDANDO_RETORNO} />}

      {naTabela.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-950">
          <p className="font-medium text-slate-800 dark:text-slate-200">
            {busca
              ? `Nenhuma peça piloto com o cliente casa com “${busca}”.`
              : "Nenhuma peça piloto entregue a partir de setembro está com o cliente."}
          </p>
          {busca && listaAntiga.length > 0 && !verPassado && (
            <p className="mt-2 text-slate-500 dark:text-slate-400">
              Mas {listaAntiga.length}{" "}
              {listaAntiga.length === 1 ? "casa entre as entregues" : "casam entre as entregues"}{" "}
              antes de {dataBr(COBRANCA_VALE_DESDE)}:{" "}
              <button
                type="button"
                onClick={() => setVerPassado(true)}
                className="text-teal-700 underline decoration-dotted underline-offset-2 dark:text-teal-400"
              >
                mostrar
              </button>
              .
            </p>
          )}
          {!busca && (
            <p className="mt-2 text-slate-500 dark:text-slate-400">
              Quando o comercial der o &quot;Aprovado, enviar ao cliente&quot; na{" "}
              <strong>Validação de entrega</strong>, a ficha aparece aqui até o cliente responder.
            </p>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <Ordenavel linhas={naTabela} ordemNatural="de quem espera há mais tempo" valorDe={(f, c) => (c === "ficha" ? f.ficha * 10000 + f.versao * 100 + f.seq : c === "dias" ? diasAte(f.enviada_em, hoje) : (f as unknown as Record<string, unknown>)[c])}>
            {(o) => (
              <table className="w-full text-sm [&_td]:px-3 [&_th]:px-3">
                <thead className="bg-slate-50 text-left text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                  <tr>
                    <ThOrdenavel {...o.cabecalho("ficha")} maiusculas={false} className="py-2 font-normal">ficha</ThOrdenavel>

                    <ThOrdenavel {...o.cabecalho("entrada_em")} maiusculas={false} className="py-2 font-normal" title="Quando o pedido de desenvolvimento entrou.">entrada</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("enviada_em")} maiusculas={false} className="py-2 font-normal" title="O dia em que a variante foi aprovada na Validação de entrega e a peça piloto saiu para o cliente.">entregue ao cliente</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("dias")} maiusculas={false} className="py-2 font-normal" title="Dias corridos desde a entrega: para o cliente que não respondeu, fim de semana também é tempo passando.">com o cliente há</ThOrdenavel>

                    <ThOrdenavel {...o.cabecalho("cliente", true)} maiusculas={false} className="py-2 font-normal">cliente</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("produto", true)} maiusculas={false} className="py-2 font-normal">família / geometria</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("familia_base", true)} maiusculas={false} className="py-2 font-normal">liga</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("variante_comercial", true)} maiusculas={false} className="py-2 font-normal">variante</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("qtd_prancheta")} maiusculas={false} className="py-2 font-normal">peça piloto</ThOrdenavel>
                    <th className="py-2 font-normal">o que fazer</th>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((f) => {
                    const dias = diasAte(f.enviada_em, hoje);
                    const antiga = pendenciaDoPassado(f);
                    return (
                      <tr
                        key={f.id}
                        className={`border-t border-slate-100 dark:border-slate-800/60 ${
                          antiga ? "bg-slate-50/70 dark:bg-slate-900/40" : ""
                        }`}
                      >
                        <td className="py-2 font-mono text-slate-600 dark:text-slate-300">
                          {nomeDaFicha(f)}

                          {f.urgente && (
                            <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                              urgente
                            </span>
                          )}

                          {antiga && (
                            <span
                              className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                              title={`Entregue antes de ${dataBr(COBRANCA_VALE_DESDE)}: não entra nos contadores nem na cobrança.`}
                            >
                              antes do corte
                            </span>
                          )}
                        </td>
                        <td className="py-2 tabular-nums text-xs text-slate-500 dark:text-slate-400">{dataBr(f.entrada_em)}</td>
                        <td className="py-2 tabular-nums text-xs text-slate-700 dark:text-slate-200">{dataBr(f.enviada_em)}</td>
                        <td className="py-2 tabular-nums text-xs">
                          {dias === null ? (
                            <span className="text-slate-400">sem data</span>
                          ) : (
                            <span
                              className={
                                dias > 30
                                  ? "font-semibold text-rose-700 dark:text-rose-400"
                                  : dias >= 15
                                    ? "font-semibold text-amber-700 dark:text-amber-400"
                                    : "text-slate-600 dark:text-slate-300"
                              }
                            >
                              {dias} dia{dias === 1 ? "" : "s"}
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-slate-700 dark:text-slate-200">
                          {f.cliente}
                          {f.marca && <span className="text-slate-400"> · {f.marca}</span>}
                          {f.solicitante && (
                            <span className="block text-xs text-slate-400">falar com {f.solicitante}</span>
                          )}
                        </td>
                        <td className="py-2 text-slate-700 dark:text-slate-200">
                          {f.produto}
                          {f.geometria && <span className="text-slate-400"> · {f.geometria}</span>}
                        </td>
                        <td className="py-2 text-xs text-slate-500">
                          {f.familia_base || <span className="text-slate-400">a engenharia define</span>}
                        </td>

                        <td className="py-2 font-medium text-slate-800 dark:text-slate-100">
                          {f.variante_comercial}
                        </td>
                        <td className="py-2 text-xs text-slate-500">
                          {f.qtd_prancheta ? `${f.qtd_prancheta} pranch.` : ""}
                          {f.qtd_prancheta && f.qtd_provas ? " · " : ""}
                          {f.qtd_provas ? `${f.qtd_provas} peças ${f.tamanho_provas ?? ""}` : ""}
                          {f.qtd_pecas ? `${f.qtd_prancheta || f.qtd_provas ? " · " : ""}${String(f.qtd_pecas).replace(".", ",")} pç` : ""}
                        </td>
                        <td className="py-2">
                          <span className="flex flex-wrap gap-1">
                            {DESFECHOS.map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                disabled={salvando !== null || !acesso.podeEditar}
                                title={d.explica}
                                onClick={() => decidir(f, d)}
                                className={`rounded border px-2 py-0.5 text-xs transition disabled:opacity-40 ${
                                  d.tom === "bom"
                                    ? "border-slate-300 text-slate-600 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300"
                                    : "border-slate-300 text-slate-600 hover:border-rose-400 hover:text-rose-700 dark:border-slate-700 dark:text-slate-300"
                                }`}
                              >
                                {d.rotulo}
                              </button>
                            ))}

                            <BotaoCancelar
                              ficha={f}
                              desabilitado={!acesso.podeEditar}
                              salvando={salvando === f.id}
                              aoCancelar={(motivo) => cancelar(f, motivo)}
                            />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      )}

      <p className="text-xs text-slate-400">
        A lista está na ordem de <strong>quem está com o cliente há mais tempo</strong>. As quatro saídas
        gravam o veredito do cliente; &quot;fazer nova versão&quot; cria a versão seguinte da ficha e a
        manda de volta à Programação comercial. O padrão são as peças piloto entregues a partir de{" "}
        {dataBr(COBRANCA_VALE_DESDE)}; as de antes continuam existindo e entram na lista pelo
        &quot;mostrar&quot; acima.
      </p>
    </div>
  );
}

function Cartao({
  titulo,
  valor,
  tom,
}: {
  titulo: string;
  valor: number;
  tom: "ruim" | "atencao" | "neutro";
}) {
  const cor =
    tom === "ruim"
      ? "text-rose-700 dark:text-rose-400"
      : tom === "atencao"
        ? "text-amber-700 dark:text-amber-400"
        : "text-slate-900 dark:text-slate-100";
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
      <div className="text-xs text-slate-500 dark:text-slate-400">{titulo}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${cor}`}>{valor}</div>
    </div>
  );
}

"use client";

import { Carregando, ThOrdenavel } from "@/components/ui/base";
import { useEffect, useMemo, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useSolicitacoes } from "@/lib/projetos/useSolicitacoes";
import { useClientesComMarcas } from "@/lib/projetos/useClientesComMarcas";
import {
  CANAIS_DO_REPRESENTANTE,
  ESTADO_DA_SOLICITACAO,
  marcasParaEscolher,
  validarCabecalho,
  ENG_DEFINIR,
  ehEngDefinir,
  validarItem,
  type CabecalhoDaSolicitacao,
  type ItemDaSolicitacao,
  type TipoDoItem,
} from "@/lib/projetos/solicitacao";
import { TAMANHOS_PROVA, nomeDaFicha } from "@/lib/projetos/tipos";
import { useCadastro } from "@/lib/projetos/useCadastro";
import { criarClienteNavegador } from "@/lib/supabase/client";
import CampoComSugestao from "@/components/ui/CampoComSugestao";
import ComboBox from "@/components/ui/ComboBox";
import Contador from "@/components/ui/Contador";
import { dataBr, dataHoraBr } from "./comuns";
import Ordenavel from "@/components/ui/Ordenavel";

const INPUT =
  "w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-900/40";

function Campo({ rotulo, ajuda, obrigatorio, children }: { rotulo: string; ajuda?: string; obrigatorio?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
        {rotulo}
        {obrigatorio && <span className="text-rose-500"> *</span>}
        {ajuda && <span className="text-slate-400"> · {ajuda}</span>}
      </span>
      {children}
    </label>
  );
}

interface ItemEditavel {
  chave: string;
  tipo: TipoDoItem;
  busca: string;
  ficha: string;
  seq: string;
  versao: string;
  fichaBaseId: string | null;
  produto: string;
  geometria: string;
  varianteBase: string;
  varianteComercial: string;
  dp: string;
  pranchetas: string;
  provas: string;
  tamanho: string;
  pecas: string;
  observacoes: string;
}

interface LinhaAchada {
  id: string;
  ficha: number;
  versao: number;
  seq: number;
  cliente: string;
  produto: string | null;
  geometria: string | null;
  familia_base: string | null;
  variante_base: string | null;
  variante_comercial: string;
}

let contador = 0;
const itemVazio = (): ItemEditavel => ({
  chave: `item-${++contador}`,
  tipo: "novo",
  busca: "",
  ficha: "",
  seq: "",
  versao: "",
  fichaBaseId: null,
  produto: "",
  geometria: "",
  varianteBase: "",
  varianteComercial: "",
  dp: "",
  pranchetas: "3",
  provas: "",
  tamanho: "30x45",
  pecas: "",
  observacoes: "",
});

const numeroOuNulo = (v: string): number | null => (v.trim() === "" ? null : Number(v.replace(",", ".")));

function paraItem(e: ItemEditavel): ItemDaSolicitacao {
  const provas = numeroOuNulo(e.provas);
  return {
    tipo: e.tipo,
    ficha: numeroOuNulo(e.ficha),
    versao: numeroOuNulo(e.versao),
    seq: numeroOuNulo(e.seq),
    fichaBaseId: e.fichaBaseId,
    produto: e.produto,
    geometria: e.geometria,
    varianteBase: e.varianteBase,
    varianteComercial: e.varianteComercial,
    dp: e.dp,
    qtdPrancheta: numeroOuNulo(e.pranchetas),
    qtdProvas: provas,
    tamanhoProvas: provas ? e.tamanho : null,
    qtdPecas: numeroOuNulo(e.pecas),
    observacoes: e.observacoes,
  };
}

const CABECALHO_VAZIO: CabecalhoDaSolicitacao = { cliente: "", marca: "", solicitante: "", canalVenda: "", dataDesejada: null };

export default function SolicitarFicha() {
  const acesso = useAcessoDaTela("projetos.solicitar", []);
  const dados = useSolicitacoes("minhas");
  const cad = useCadastro();
  const { marcasDe, desativado } = useClientesComMarcas();
  const [cab, setCab] = useState<CabecalhoDaSolicitacao>(CABECALHO_VAZIO);
  const [itens, setItens] = useState<ItemEditavel[]>(() => [itemVazio()]);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviada, setEnviada] = useState<string | null>(null);

  const clientes = useMemo(
    () => (dados.meuVinculo?.clientes ?? []).filter((c) => !desativado(c)),
    [dados.meuVinculo, desativado]
  );
  const marcas = useMemo(
    () => marcasParaEscolher(cab.cliente, marcasDe(cab.cliente)),
    [cab.cliente, marcasDe]
  );
  const familias = cad.listas.get("familia") ?? [];
  const geometrias = cad.listas.get("geometria") ?? [];

  const projetosDeBase = useMemo(
    () => [ENG_DEFINIR, ...(cad.listas.get("variante_base") ?? []).filter((c) => !ehEngDefinir(c))],
    [cad.listas]
  );

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (marcas.length === 1 && cab.marca !== marcas[0]) setCab((c) => ({ ...c, marca: marcas[0] }));
    else if (cab.marca && marcas.length > 1 && !marcas.includes(cab.marca)) setCab((c) => ({ ...c, marca: "" }));
  }, [marcas, cab.marca]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const faltaCabecalho = validarCabecalho(cab, clientes, marcas);
  const faltaItens = itens.map((i) => validarItem(paraItem(i)));
  const algumaFalta = faltaCabecalho.length > 0 || faltaItens.some((f) => f.length > 0);

  if (!acesso.carregado || !dados.carregado) return <Carregando />;
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Esta tela é dos representantes. Se você é representante e caiu aqui, peça ao comercial para liberar o seu grupo de acesso.
      </p>
    );
  }
  if (!dados.existeTabela) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        A solicitação de ficha ainda não existe no banco: rode <code className="font-mono">121-variantes-solicitacao-de-representante.sql</code>.
      </p>
    );
  }

  const mudarItem = (chave: string, mudanca: Partial<ItemEditavel>) =>
    setItens((xs) => xs.map((x) => (x.chave === chave ? { ...x, ...mudanca } : x)));

  async function enviar() {
    setEnviando(true);
    setAviso(null);
    const erro = await dados.criar(cab, itens.map(paraItem));
    setEnviando(false);
    if (erro) return setAviso(erro);
    setEnviada(`${itens.length} ${itens.length === 1 ? "item" : "itens"} para ${cab.cliente.trim()}`);

    setItens([itemVazio()]);
  }

  return (
    <div className="space-y-5">
      {dados.erro && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">{dados.erro}</p>}

      <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
        {dados.meuVinculo ? (
          <>
            <strong className="text-slate-800 dark:text-slate-100">{dados.meuVinculo.nome ?? dados.meuEmail}</strong> · {dados.meuEmail}
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {clientes.length === 0
                ? "O comercial ainda não vinculou os seus clientes: você pode pedir para qualquer cliente, e a analista confere."
                : `Seus clientes: ${clientes.join(", ")}.`}
            </span>
          </>
        ) : (
          <>
            <strong className="text-slate-800 dark:text-slate-100">{dados.meuEmail}</strong>
            <span className="block text-xs text-amber-700 dark:text-amber-400">
              O comercial ainda não cadastrou o seu vínculo (quais clientes você atende). Dá para pedir mesmo assim; a analista confere o cliente.
            </span>
          </>
        )}
      </div>

      {enviada && (
        <p className="rounded-md bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:bg-teal-500/10 dark:text-teal-300">
          Solicitação enviada: <strong>{enviada}</strong>. O comercial vai conferir e criar as fichas; acompanhe embaixo.
        </p>
      )}
      {aviso && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{aviso}</p>}

      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <h2 className="mb-3 text-sm font-medium text-slate-700 dark:text-slate-300">O pedido <span className="font-normal text-slate-400">· vale para todos os itens</span></h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Campo rotulo="Cliente" obrigatorio ajuda="quem pediu a variante">
            {clientes.length > 0 ? (
              <ComboBox
                opcoes={clientes.map((c) => ({ value: c, label: c }))}
                valor={cab.cliente}
                onChange={(v) => setCab({ ...cab, cliente: v })}
                placeholder="comece a digitar o cliente"
              />
            ) : (
              <input value={cab.cliente} onChange={(e) => setCab({ ...cab, cliente: e.target.value })} placeholder="o nome do cliente" className={INPUT} />
            )}
          </Campo>
          <Campo rotulo="Marca" obrigatorio ajuda="as marcas do cliente">
            <select
              value={cab.marca}
              onChange={(e) => setCab({ ...cab, marca: e.target.value })}
              disabled={!cab.cliente.trim()}
              className={INPUT}
            >
              <option value="">{cab.cliente.trim() ? "escolha a marca" : "escolha o cliente primeiro"}</option>
              {marcas.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Solicitante" obrigatorio ajuda="quem, no cliente, pediu">
            <input value={cab.solicitante} onChange={(e) => setCab({ ...cab, solicitante: e.target.value })} placeholder="nome da pessoa no cliente" className={INPUT} />
          </Campo>
          <Campo rotulo="Canal de venda" obrigatorio>
            <select value={cab.canalVenda} onChange={(e) => setCab({ ...cab, canalVenda: e.target.value })} className={INPUT}>
              <option value="">escolha o canal</option>
              {CANAIS_DO_REPRESENTANTE.map((c) => (
                <option key={c.valor} value={c.valor}>
                  {c.rotulo}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="O cliente quer em" obrigatorio ajuda="a data da peça piloto">
            <input type="date" value={cab.dataDesejada ?? ""} onChange={(e) => setCab({ ...cab, dataDesejada: e.target.value || null })} className={INPUT} />
          </Campo>
        </div>
        {faltaCabecalho.length > 0 && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">falta no pedido: {faltaCabecalho.join(", ")}</p>}
      </section>

      {itens.map((item, n) => (
        <ItemDoPedido
          key={item.chave}
          numero={n + 1}
          item={item}
          falta={faltaItens[n]}
          familias={familias}
          geometrias={geometrias}
          projetosDeBase={projetosDeBase}
          podeTirar={itens.length > 1}
          onMudar={(m) => mudarItem(item.chave, m)}
          onTirar={() => setItens((xs) => xs.filter((x) => x.chave !== item.chave))}
        />
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setItens((xs) => [...xs, itemVazio()])}
          className="rounded-md border border-teal-600 px-4 py-2 text-sm font-medium text-teal-700 transition hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-500/10"
        >
          + Adicionar item
        </button>
        <button
          type="button"
          disabled={enviando || algumaFalta || !acesso.podeEditar}
          onClick={enviar}
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
          title={!acesso.podeEditar ? "Seu grupo só pode ver esta tela." : undefined}
        >
          {enviando ? "Enviando…" : itens.length === 1 ? "Enviar a solicitação" : `Enviar a solicitação (${itens.length} itens)`}
        </button>
        {algumaFalta && <span className="text-sm text-slate-500 dark:text-slate-400">preencha os campos com * para enviar</span>}
      </div>

      <section className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
          <h2 className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Minhas solicitações <span className="font-normal text-slate-400">· {dados.solicitacoes.length}</span>
          </h2>
        </div>
        {dados.solicitacoes.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-slate-400">Você ainda não pediu nenhuma ficha.</p>
        ) : (
          <div className="overflow-x-auto">
            <Ordenavel linhas={dados.solicitacoes} ordemNatural="da mais recente">
              {(o) => (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                      <ThOrdenavel {...o.cabecalho("criadoEm")} className="px-4 py-2">Pedida em</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("cliente", true)} className="px-3 py-2">Cliente</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("produto", true)} className="px-3 py-2">Família · geometria · liga</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("varianteComercial", true)} className="px-3 py-2">Variante</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("qtdPrancheta")} className="px-3 py-2">Peça piloto</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("dataDesejada")} className="px-3 py-2">Para quando</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("estado", true)} className="px-3 py-2">Situação</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((x) => {
                      const e = ESTADO_DA_SOLICITACAO[x.estado];
                      return (
                        <tr key={x.id} className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                          <td className="px-4 py-1.5 text-xs whitespace-nowrap text-slate-500">{dataHoraBr(x.criadoEm)}</td>
                          <td className="px-3 py-1.5">
                            {x.cliente}
                            {x.marca && <span className="block text-xs text-slate-400">{x.marca}</span>}
                          </td>
                          <td className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400">
                            {x.tipo === "repeticao" && x.fichaBase && (
                              <span className="mr-1 rounded bg-sky-100 px-1 py-0.5 text-[11px] font-semibold text-sky-800 dark:bg-sky-500/15 dark:text-sky-300">
                                repetição da {nomeDaFicha(x.fichaBase)}
                              </span>
                            )}
                            {[x.produto, x.geometria, x.varianteBase ?? x.familiaBase].map((v) => (v ?? "").trim()).filter(Boolean).join(" · ") || "-"}
                          </td>
                          <td className="px-3 py-1.5 font-medium text-slate-800 dark:text-slate-100">{x.varianteComercial}</td>
                          <td className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300">
                            {x.qtdPrancheta ?? 0} fichas{x.qtdProvas ? ` · ${x.qtdProvas} peças ${x.tamanhoProvas ?? ""}` : ""}
                            {x.qtdPecas ? ` · ${x.qtdPecas} pç` : ""}
                          </td>
                          <td className="px-3 py-1.5 text-xs tabular-nums">{x.dataDesejada ? dataBr(x.dataDesejada) : "—"}</td>
                          <td className="px-3 py-1.5">
                            <span className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold ${e.classe}`} title={e.explica}>
                              {e.rotulo}
                            </span>
                            {x.resposta && <span className="block text-xs text-slate-500 dark:text-slate-400">{x.resposta}</span>}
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
      </section>
    </div>
  );
}

function ItemDoPedido({
  numero,
  item,
  falta,
  familias,
  geometrias,
  projetosDeBase,
  podeTirar,
  onMudar,
  onTirar,
}: {
  numero: number;
  item: ItemEditavel;
  falta: string[];
  familias: string[];
  geometrias: string[];
  projetosDeBase: string[];
  podeTirar: boolean;
  onMudar: (m: Partial<ItemEditavel>) => void;
  onTirar: () => void;
}) {
  const [buscando, setBuscando] = useState(false);
  const [achadas, setAchadas] = useState<LinhaAchada[] | null>(null);
  const [avisoBusca, setAvisoBusca] = useState<string | null>(null);
  const repete = item.tipo === "repeticao";

  async function buscar() {
    const termo = item.busca.trim();
    setAvisoBusca(null);
    setAchadas(null);
    const numeroDaFicha = /^\d+$/.test(termo) ? Number(termo) : null;
    if (numeroDaFicha === null && termo.length < 3) return setAvisoBusca("Digite o número da ficha, ou pelo menos 3 letras do nome da variante.");
    setBuscando(true);
    const sb = criarClienteNavegador();
    let q = sb
      .from("projetos_ficha")
      .select("id, ficha, versao, seq, cliente, produto, geometria, familia_base, variante_base, variante_comercial")
      .order("ficha", { ascending: false })
      .order("seq")
      .order("versao")
      .limit(60);
    q = numeroDaFicha !== null ? q.eq("ficha", numeroDaFicha) : q.ilike("variante_comercial", `%${termo}%`);
    const { data, error } = await q;
    setBuscando(false);
    if (error) return setAvisoBusca(`Não consegui buscar: ${error.message}`);
    const linhas = (data ?? []) as LinhaAchada[];
    if (linhas.length === 0) {
      return setAvisoBusca("Nenhuma ficha dos seus clientes com isso. Se você sabe a ficha, a sequência e a versão, preencha à mão.");
    }
    if (linhas.length === 1) return escolher(linhas[0]);
    setAchadas(linhas);
  }

  function escolher(l: LinhaAchada) {
    setAchadas(null);
    onMudar({
      ficha: String(l.ficha),
      seq: String(l.seq),
      versao: String(l.versao),
      fichaBaseId: l.id,
      produto: l.produto ?? "",
      geometria: l.geometria ?? "",
      varianteBase: l.variante_base ?? "",
      varianteComercial: l.variante_comercial,
    });
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-medium text-slate-700 dark:text-slate-300">Item {numero}</h2>

        <div className="flex gap-1" role="group" aria-label={`Tipo do item ${numero}`}>
          {(["novo", "repeticao"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setAchadas(null);
                setAvisoBusca(null);
                onMudar(t === "novo" ? { tipo: t, ficha: "", seq: "", versao: "", fichaBaseId: null, busca: "" } : { tipo: t });
              }}
              aria-pressed={item.tipo === t}
              className={`rounded-md border px-3 py-1 text-sm transition ${
                item.tipo === t
                  ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                  : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {t === "novo" ? "Novo" : "Repetição"}
            </button>
          ))}
        </div>
        {podeTirar && (
          <button type="button" onClick={onTirar} className="ml-auto text-xs text-slate-400 underline hover:text-rose-600">
            tirar este item
          </button>
        )}
      </div>

      {repete && (
        <div className="mb-3 rounded-md border border-sky-200 bg-sky-50/50 p-3 dark:border-sky-900 dark:bg-sky-500/5">
          <div className="flex flex-wrap items-end gap-2">
            <label className="block min-w-[14rem] flex-1">
              <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Buscar a ficha anterior · número da ficha ou nome da variante</span>
              <input
                value={item.busca}
                onChange={(e) => onMudar({ busca: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void buscar();
                  }
                }}
                placeholder="número da ficha ou parte do nome da variante"
                className={INPUT}
              />
            </label>
            <button type="button" onClick={() => void buscar()} disabled={buscando} className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-40">
              {buscando ? "Buscando…" : "Buscar"}
            </button>
          </div>
          {avisoBusca && <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">{avisoBusca}</p>}
          {achadas && (
            <ul className="mt-2 max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200 bg-white text-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950">
              {achadas.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => escolher(l)} className="w-full px-3 py-1.5 text-left hover:bg-sky-50 dark:hover:bg-sky-500/10">
                    <span className="font-mono text-xs text-slate-500">{nomeDaFicha(l)}</span>{" "}
                    <strong className="text-slate-800 dark:text-slate-100">{l.variante_comercial}</strong>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {[l.cliente, l.produto, l.geometria, l.variante_base ?? l.familia_base].map((v) => (v ?? "").trim()).filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 grid grid-cols-3 gap-3 sm:max-w-md">
            <Campo rotulo="Ficha" obrigatorio>
              <input inputMode="numeric" value={item.ficha} onChange={(e) => onMudar({ ficha: e.target.value.replace(/\D/g, ""), fichaBaseId: null })} className={INPUT} />
            </Campo>
            <Campo rotulo="Sequência" obrigatorio>
              <input inputMode="numeric" value={item.seq} onChange={(e) => onMudar({ seq: e.target.value.replace(/\D/g, ""), fichaBaseId: null })} className={INPUT} />
            </Campo>
            <Campo rotulo="Versão" obrigatorio>
              <input inputMode="numeric" value={item.versao} onChange={(e) => onMudar({ versao: e.target.value.replace(/\D/g, ""), fichaBaseId: null })} className={INPUT} />
            </Campo>
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

        <Campo rotulo="Família" obrigatorio={!repete} ajuda={repete ? "a da ficha anterior" : "o produto"}>
          <CampoComSugestao valor={item.produto} onChange={(v) => onMudar({ produto: v })} opcoes={familias} placeholder="escolha ou escreva" vazio="Pode escrever; a analista confere." />
        </Campo>
        <Campo rotulo="Geometria" obrigatorio={!repete} ajuda="perfil ou nenhuma">
          <CampoComSugestao valor={item.geometria} onChange={(v) => onMudar({ geometria: v })} opcoes={geometrias} placeholder="escolha ou escreva" vazio="Pode escrever; a analista confere." />
        </Campo>
        <Campo rotulo="Variante de base" obrigatorio={!repete} ajuda="a variante da base">
          <CampoComSugestao valor={item.varianteBase} onChange={(v) => onMudar({ varianteBase: v })} opcoes={projetosDeBase} placeholder="escolha ou escreva" vazio="Pode escrever; a analista confere." />
        </Campo>
        <Campo rotulo="Variante comercial" obrigatorio ajuda="o nome que vai na ficha e no pedido">
          <input value={item.varianteComercial} onChange={(e) => onMudar({ varianteComercial: e.target.value })} placeholder="o nome comercial da variante" className={INPUT} />
        </Campo>
        <Campo rotulo="DP" ajuda="se o cliente tiver">
          <input value={item.dp} onChange={(e) => onMudar({ dp: e.target.value })} placeholder="o código do DP, se houver" className={INPUT} />
        </Campo>
        <Campo rotulo="Pranchetas" obrigatorio ajuda="normal 3">
          <Contador valor={item.pranchetas} onChange={(v) => onMudar({ pranchetas: v })} min={0} max={20} />
        </Campo>
        <Campo rotulo="Peças" ajuda="só se o cliente pediu">
          <Contador valor={item.provas} onChange={(v) => onMudar({ provas: v })} min={0} max={50} />
        </Campo>
        <Campo rotulo="Tamanho das peças" ajuda="vale quando há peças">
          <div className={`flex gap-2 ${Number(item.provas) > 0 ? "" : "opacity-50"}`}>
            {TAMANHOS_PROVA.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onMudar({ tamanho: t })}
                className={`rounded-md border px-3 py-1.5 text-sm transition ${
                  item.tamanho === t
                    ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                    : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {t} cm
              </button>
            ))}
          </div>
        </Campo>

        <div className="sm:col-span-2 lg:col-span-3">
          <Campo rotulo="Observações" ajuda="requisito do cliente, informação técnica">
            <textarea value={item.observacoes} onChange={(e) => onMudar({ observacoes: e.target.value })} rows={2} className={INPUT} />
          </Campo>
        </div>
      </div>
      {falta.length > 0 && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">falta neste item: {falta.join(", ")}</p>}
    </section>
  );
}

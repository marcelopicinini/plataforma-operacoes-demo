"use client";

import { Carregando } from "@/components/ui/base";
import { useMemo, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useProjetos } from "@/lib/projetos/useProjetos";
import { useSolicitacoes } from "@/lib/projetos/useSolicitacoes";
import { useRepeticoes } from "@/lib/projetos/useRepeticoes";
import { filaComRepeticoes, type LinhaDaFila } from "@/lib/projetos/filaComRepeticoes";
import { ESTADOS, type Estado } from "@/lib/projetos/tipos";
import { hojeLocal, pendenciaDoPassado } from "@/lib/projetos/fila";
import { baixarPlanilha } from "@/lib/pcp/exportarPlanilha";
import { copiarTabela } from "@/lib/ui/tabelaParaColar";
import {
  COLUNAS_DO_REPRESENTANTE,
  ESTADOS_EM_ANDAMENTO,
  chave,
  combinaAcompanhamento,
  dataDeEntrega,
  naoProgramada,
  situacoesDaLista,
  valorDaColunaDoRepresentante,
  linhaDoRepresentante,
  ordenarPorEntrega,
  passouDaData,
  recortar,
  tabelaParaColarDoRepresentante,
  representantesDasFichas,
} from "@/lib/projetos/acompanhamento";
import ComboBox from "@/components/ui/ComboBox";
import { Cartao, MarcaUrgente } from "./comuns";
import { ThOrdenavel } from "@/components/ui/base";
import { ordenarPor, proximaOrdem, type Ordem } from "@/lib/tabela/ordem";

const rotuloDoEstado = (e: Estado) => ESTADOS[e]?.rotulo ?? e;

const TOM_DO_ESTADO: Record<string, string> = {
  aguardando: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  desenvolvendo: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  aguardando_envio: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
  aguardando_retorno: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  aprovado: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  reprovado: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
  eng_reprovou: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
  cancelado: "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
};

const TOM_NAO_PROGRAMADA = "bg-purple-100 text-purple-800 dark:bg-purple-500/15 dark:text-purple-300";

export default function Acompanhamento() {
  const acesso = useAcessoDaTela("projetos.acompanhamento", []);
  const { fichas: soFichas, carregado: fichasCarregadas, tabelasExistem, erro } = useProjetos("abertas");

  const reps = useRepeticoes();
  const fichas = useMemo<LinhaDaFila[]>(() => {
    const { fila } = filaComRepeticoes([], reps.repeticoes, [...soFichas, ...reps.maes]);
    return [...soFichas.map((f) => ({ ...f, deOnde: "ficha" as const, idReal: f.id, repeticao: null })), ...fila];
  }, [soFichas, reps.repeticoes, reps.maes]);
  const carregado = fichasCarregadas && reps.carregado;

  const vinculos = useSolicitacoes("minhas");

  const [busca, setBusca] = useState("");

  const [ordem, setOrdem] = useState<Ordem | null>(null);

  const [situacoesMarcadas, setSituacoesMarcadas] = useState<string[]>([]);

  const [dataPor, setDataPor] = useState<"entrega" | "entrada">("entrega");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [representante, setRepresentante] = useState("");
  const [verEncerradas, setVerEncerradas] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const hoje = hojeLocal();

  const recorte = useMemo(() => recortar(fichas, vinculos.meuVinculo), [fichas, vinculos.meuVinculo]);

  const porEstado = useMemo(
    () => recorte.visiveis.filter((f) => (verEncerradas ? true : ESTADOS_EM_ANDAMENTO.includes(f.estado))),
    [recorte.visiveis, verEncerradas]
  );

  const naJanela = useMemo(() => porEstado.filter((f) => !pendenciaDoPassado(f)), [porEstado]);

  const naData = useMemo(() => {
    if (!de && !ate) return naJanela;
    return naJanela.filter((f) => {
      const dia = dataPor === "entrada" ? (f.entrada_em ?? "").slice(0, 10) : (dataDeEntrega(f).dia ?? "");
      if (!dia) return false;
      return (!de || dia >= de) && (!ate || dia <= ate);
    });
  }, [naJanela, dataPor, de, ate]);

  const nomes = useMemo(() => representantesDasFichas(recorte.visiveis), [recorte.visiveis]);

  const lista = useMemo(() => {
    const alvo = chave(representante);
    const base = naData
      .filter((f) => (alvo === "" ? true : chave(f.representante) === alvo))
      .filter((f) => combinaAcompanhamento(f, busca))
      .filter((f) => situacoesMarcadas.length === 0 || situacoesMarcadas.includes(linhaDoRepresentante(f, rotuloDoEstado).situacao));

    const naOrdemDaEntrega = ordenarPorEntrega(base);
    return ordenarPor(naOrdemDaEntrega, ordem, (f, coluna) =>
      valorDaColunaDoRepresentante(f, coluna, rotuloDoEstado)
    );
  }, [naData, representante, busca, situacoesMarcadas, ordem]);

  const situacoes = useMemo(() => situacoesDaLista(naData, rotuloDoEstado), [naData]);
  const alternarSituacao = (s: string) => setSituacoesMarcadas((m) => (m.includes(s) ? m.filter((x) => x !== s) : [...m, s]));

  const resumo = useMemo(
    () => ({
      total: lista.length,
      atrasadas: lista.filter((f) => passouDaData(f, hoje)).length,
      comCliente: lista.filter((f) => f.estado === "aguardando_retorno").length,
      semData: lista.filter((f) => dataDeEntrega(f).fonte === "sem_data").length,
      naoProgramadas: lista.filter((f) => naoProgramada(f)).length,
    }),
    [lista, hoje]
  );

  async function copiar() {
    const ok = await copiarTabela(tabelaParaColarDoRepresentante(lista, rotuloDoEstado, hoje));
    setCopiado(ok);
    if (ok) setTimeout(() => setCopiado(false), 2500);
  }

  if (!acesso.carregado || !carregado || !vinculos.carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Esta tela mostra a programação por representante. Se você é representante e caiu aqui, peça ao comercial para liberar o seu grupo de acesso.
      </p>
    );
  }
  if (!tabelasExistem) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        Rode <code className="font-mono">63-engenharia-de-variantes.sql</code> no SQL Editor do Supabase.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {erro && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">{erro}</p>}

      {recorte.recortado ? (
        <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
          <strong className="text-slate-800 dark:text-slate-100">{vinculos.meuVinculo?.nome ?? vinculos.meuEmail}</strong> · você está vendo{" "}
          <strong>apenas as suas</strong> fichas.
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            {(vinculos.meuVinculo?.clientes?.length ?? 0) > 0
              ? `Seus clientes: ${vinculos.meuVinculo?.clientes.join(", ")}.`
              : "O seu vínculo não tem clientes cadastrados: o que aparece é o que está no seu nome nas fichas. Se faltar algum cliente, peça ao comercial para incluí-lo no seu vínculo."}
          </span>
        </div>
      ) : (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Você vê <strong>todos</strong> os representantes. Use o filtro para separar um e mandar a lista dele. Quem entra com um login de{" "}
          <strong>representante</strong> (vínculo cadastrado em <em>Solicitações</em>) vê apenas as fichas dele — o recorte é do banco, não da tela.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Cartao titulo="Na lista" valor={resumo.total} sufixo="fichas" />
        <Cartao titulo="Passaram da data" valor={resumo.atrasadas} sufixo="ainda em andamento" tom={resumo.atrasadas > 0 ? "ruim" : "neutro"} />
        <Cartao titulo="Com o cliente" valor={resumo.comCliente} sufixo="esperando resposta" tom={resumo.comCliente > 0 ? "atencao" : "neutro"} />
        <Cartao titulo="Sem data" valor={resumo.semData} sufixo="nada prometido ainda" tom={resumo.semData > 0 ? "atencao" : "neutro"} />

        <Cartao
          titulo="Não programadas"
          valor={resumo.naoProgramadas}
          sufixo="esperando a sequência do comercial"
          tom={resumo.naoProgramadas > 0 ? "atencao" : "neutro"}
        />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        {!recorte.recortado && (
          <label className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
            Representante
            <div className="w-56">
              <ComboBox
                opcoes={[
                  { value: "", label: `todos (${nomes.length} representantes)` },
                  ...nomes.map((n) => ({ value: n.nome, label: `${n.nome} · ${n.quantas}` })),
                ]}
                valor={representante}
                onChange={setRepresentante}
                placeholder="todos"
              />
            </div>
          </label>
        )}
        <div className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
          Data
          <div className="flex flex-wrap items-center gap-1">
            {(["entrega", "entrada"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setDataPor(k)}
                className={`rounded border px-2 py-1 text-xs transition ${dataPor === k ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400" : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"}`}
              >
                pela {k}
              </button>
            ))}
            <input type="date" value={de} onChange={(e) => setDe(e.target.value)} aria-label="de" className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <span>até</span>
            <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} aria-label="até" className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900" />
            {(de || ate) && (
              <button type="button" onClick={() => { setDe(""); setAte(""); }} className="text-xs text-slate-400 underline decoration-dotted hover:text-slate-600">
                limpar
              </button>
            )}
          </div>
        </div>
        <label className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
          Buscar
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="cliente, marca, família, variante"
            className="w-60 rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={verEncerradas} onChange={(e) => setVerEncerradas(e.target.checked)} className="h-4 w-4 accent-teal-600" />
          incluir as encerradas (aprovadas, reprovadas, canceladas)
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
        <span className="mr-1">Situação</span>
        <button
          type="button"
          onClick={() => setSituacoesMarcadas([])}
          className={`rounded border px-2 py-1 transition ${situacoesMarcadas.length === 0 ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400" : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"}`}
        >
          todas · {naData.length}
        </button>
        {situacoes.map((s) => (
          <button
            key={s.situacao}
            type="button"
            onClick={() => alternarSituacao(s.situacao)}
            className={`rounded border px-2 py-1 transition ${situacoesMarcadas.includes(s.situacao) ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400" : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"}`}
          >
            {s.situacao} · {s.quantas}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={lista.length === 0}
          onClick={copiar}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 transition hover:border-teal-500 hover:text-teal-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
          title="Copia a tabela inteira. No e-mail (Outlook, Gmail) cola JÁ COMO TABELA, com bordas; no Excel cola em colunas; no bloco de notas, como texto."
        >
          {copiado ? "copiado ✓" : "copiar a tabela"}
        </button>
        <button
          type="button"
          disabled={lista.length === 0}
          onClick={() =>
            baixarPlanilha(
              `programacao-${chave(representante) === "" ? "todos" : chave(representante).toLowerCase().replace(/\s+/g, "-")}`,
              COLUNAS_DO_REPRESENTANTE.map((c) => c.rotulo),
              lista.map((f) => {
                const l = linhaDoRepresentante(f, rotuloDoEstado);
                return COLUNAS_DO_REPRESENTANTE.map((c) => l[c.id]);
              })
            )
          }
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 transition hover:border-teal-500 hover:text-teal-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
        >
          exportar para Excel
        </button>
        <span className="text-xs text-slate-400">
          as mesmas colunas do e-mail que vocês mandam hoje, na mesma ordem
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800">

              {COLUNAS_DO_REPRESENTANTE.map((c) => (
                <ThOrdenavel
                  key={c.id}
                  coluna={c.id}
                  ordem={ordem}
                  ordenar={(coluna, texto) => setOrdem((o) => proximaOrdem(o, coluna, texto))}
                  ordemNatural="da entrega"
                  texto={!["entrada", "entrega", "ficha", "versao", "pranchetas", "provas", "situacao"].includes(c.id)}
                  className="px-2 py-1.5 font-medium whitespace-nowrap"
                >
                  {c.rotulo}
                </ThOrdenavel>
              ))}
            </tr>
          </thead>
          <tbody>
            {lista.map((f) => {
              const l = linhaDoRepresentante(f, rotuloDoEstado);
              const entrega = dataDeEntrega(f);
              const atrasada = passouDaData(f, hoje);
              return (
                <tr key={f.id} className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                  <td className="px-2 py-1 tabular-nums whitespace-nowrap text-slate-500">{l.entrada}</td>
                  <td
                    className={`px-2 py-1 tabular-nums whitespace-nowrap ${atrasada ? "font-semibold text-rose-700 dark:text-rose-400" : "text-slate-700 dark:text-slate-300"}`}
                    title={
                      entrega.fonte === "nao_programada"
                        ? "Esta ficha ainda não entrou numa sequência publicada pelo comercial. Não há data prometida: a previsão pelo prazo do cliente existe, mas ninguém se comprometeu com ela."
                        : entrega.fonte === "programada"
                        ? "O dia e a hora em que a peça piloto fica pronta para sair, pela fila da engenharia. É o compromisso publicado pelo comercial."
                        : entrega.fonte === "prevista"
                          ? "A previsão pelo prazo do cliente. A engenharia ainda não programou o dia."
                          : entrega.fonte === "pedida"
                            ? "A data que o cliente pediu. Não é promessa nossa: ninguém programou nem calculou ainda."
                            : "Sem data."
                    }
                  >
                    {entrega.fonte === "nao_programada" ? (
                      <span className="text-[0.7rem] text-purple-700 italic dark:text-purple-300">{l.entrega}</span>
                    ) : (
                      l.entrega || "—"
                    )}
                    {entrega.fonte === "pedida" && <span className="ml-1 text-[0.65rem] text-amber-700 dark:text-amber-400">(pedida)</span>}
                  </td>
                  <td className="px-2 py-1 font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                    {f.ficha}
                    {(f as LinhaDaFila).repeticao && (
                      <span
                        className="ml-1.5 rounded bg-violet-100 px-1.5 py-0.5 text-[0.65rem] font-bold tracking-wide text-violet-800 uppercase dark:bg-violet-500/20 dark:text-violet-300"
                        title="A mesma variante pedida de novo."
                      >
                        {(f as LinhaDaFila).repeticao}ª repetição
                      </span>
                    )}
                    <MarcaUrgente urgente={f.urgente} />
                  </td>
                  <td className="px-2 py-1 tabular-nums text-slate-500">{l.versao}</td>
                  <td className="px-2 py-1 text-slate-700 dark:text-slate-300">{l.cliente}</td>
                  <td className="px-2 py-1 text-slate-500">{l.marca || "—"}</td>
                  <td className="px-2 py-1 text-slate-600 dark:text-slate-400">{l.familia || "—"}</td>
                  <td className="px-2 py-1 font-medium text-slate-800 dark:text-slate-100">{l.cor}</td>
                  <td className="px-2 py-1 tabular-nums text-slate-500">{l.pranchetas || "—"}</td>
                  <td className="px-2 py-1 tabular-nums text-slate-500">{l.provas || "—"}</td>
                  <td className="px-2 py-1 text-slate-500">{l.tamanho || "—"}</td>
                  <td className="px-2 py-1">
                    <span
                      className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                        naoProgramada(f) ? TOM_NAO_PROGRAMADA : (TOM_DO_ESTADO[f.estado] ?? TOM_DO_ESTADO.aguardando)
                      }`}
                      title={
                        naoProgramada(f)
                          ? `Ainda não sequenciada pelo comercial. Na ficha, a situação é "${ESTADOS[f.estado]?.rotulo}".`
                          : ESTADOS[f.estado]?.explica
                      }
                    >
                      {l.situacao}
                    </span>
                  </td>
                </tr>
              );
            })}
            {lista.length === 0 && (
              <tr>
                <td colSpan={COLUNAS_DO_REPRESENTANTE.length} className="px-4 py-8 text-center text-sm text-slate-400">
                  {recorte.recortado && recorte.deFora > 0
                    ? "Nenhuma ficha sua nesta janela. As demais fichas da engenharia não aparecem para o seu login, e isso é intencional."
                    : recorte.recortado
                      ? "Você ainda não tem ficha nenhuma na engenharia."
                      : fichas.length === 0
                        ? "Nenhuma ficha aberta."
                        : "Nenhuma ficha casa com o filtro. Tente limpar a busca ou incluir as encerradas."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {ordem && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Ordenado por <strong>{COLUNAS_DO_REPRESENTANTE.find((c) => c.id === ordem.coluna)?.rotulo ?? ordem.coluna}</strong>,{" "}
          {ordem.direcao === "desc" ? "do maior ao menor" : "do menor ao maior"}.{" "}
          <button type="button" onClick={() => setOrdem(null)} className="underline decoration-dotted">
            voltar à ordem da entrega
          </button>
        </p>
      )}

      <p className="text-xs leading-relaxed text-slate-400">
        <strong>Dt Entrega</strong> é o dia programado pela engenharia quando ele já existe; enquanto não existe, é a{" "}
        <strong>previsão pelo prazo do cliente</strong> — passe o mouse na data para saber qual das duas está vendo. A ficha que ainda
        não entrou numa sequência publicada pelo comercial aparece como{" "}
        <span className="text-purple-700 italic dark:text-purple-300">ainda não programado</span>, e não com a previsão: a data
        calculada existe, mas ninguém se comprometeu com ela.
        {!recorte.recortado && (
          <>
            {" "}A lista respeita o filtro e a busca: o que está na tela é o que vai para o Excel e para a cópia.
          </>
        )}
      </p>
    </div>
  );
}

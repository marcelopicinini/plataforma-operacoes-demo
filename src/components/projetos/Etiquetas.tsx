"use client";

import { useMemo, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useProjetos } from "@/lib/projetos/useProjetos";
import { useBuscaNoHistorico } from "@/lib/projetos/useBuscaNoHistorico";
import { useRegrasEtiqueta } from "@/lib/projetos/useRegrasEtiqueta";
import { ESTADOS, nomeDaFicha, type Estado, type Ficha } from "@/lib/projetos/tipos";
import { useRepeticoes } from "@/lib/projetos/useRepeticoes";
import { filaComRepeticoes } from "@/lib/projetos/filaComRepeticoes";
import { hojeLocal, pendenciaDoPassado } from "@/lib/projetos/fila";
import {
  quantasEtiquetas,
  dataDeEnvioDaEtiqueta,
  listaParaImprimir,
  mostraGeometria,
  folhas,
  sanearPulo,
  POR_FOLHA,
  PULAR_MAXIMO,
  MAXIMO_POR_FICHA,
} from "@/lib/projetos/etiqueta";

import { textoDoMaterialSemVariante } from "@/lib/projetos/material";
import { combina, MarcaUrgente } from "./comuns";
import Ordenavel from "@/components/ui/Ordenavel";
import { Carregando, ThOrdenavel } from "@/components/ui/base";
import ComboBox from "@/components/ui/ComboBox";

const ESTADOS_PADRAO: Estado[] = ["desenvolvendo"];

const ESTADOS_ENTREGUES: Estado[] = [
  "aguardando_envio",
  "aguardando_retorno",
  "aprovado",

  "reprovado",
  "cancelado",
  "eng_reprovou",
];

export default function Etiquetas() {
  const acesso = useAcessoDaTela("projetos.etiquetas", ["admin"]);

  const [verEntregues, setVerEntregues] = useState(false);

  const { fichas: soFichas, carregado: fichasCarregadas, tabelasExistem } = useProjetos("abertas");

  const reps = useRepeticoes();
  const fichas = useMemo<Ficha[]>(() => {
    const { fila } = filaComRepeticoes([], reps.repeticoes, [...soFichas, ...reps.maes]);
    return [...soFichas, ...fila];
  }, [soFichas, reps.repeticoes, reps.maes]);
  const carregado = fichasCarregadas && reps.carregado;
  const { paraCalculo, existeTabela: existeRegra, carregado: regrasCarregadas } =
    useRegrasEtiqueta();

  const [busca, setBusca] = useState("");

  const historico = useBuscaNoHistorico(busca, { estados: ESTADOS_ENTREGUES, ligado: verEntregues, tela: "projetos.etiquetas" });

  const [escolhidas, setEscolhidas] = useState<Set<string>>(new Set());

  const [forcado, setForcado] = useState<Record<string, number>>({});

  const [pular, setPular] = useState(0);

  const [geometria, setGeometria] = useState<Record<string, boolean>>({});

  const hoje = hojeLocal();

  const candidatas = useMemo(() => {
    const aceitos = verEntregues ? [...ESTADOS_PADRAO, ...ESTADOS_ENTREGUES] : ESTADOS_PADRAO;

    const doHistorico = verEntregues ? historico.resultado?.fichas ?? [] : [];
    const jaTem = new Set(fichas.map((f) => f.id));
    return [...fichas, ...doHistorico.filter((f) => !jaTem.has(f.id))]
      .filter((f) => aceitos.includes(f.estado))

      .filter((f) => verEntregues || !pendenciaDoPassado(f))
      .filter((f) => combina(f, busca))

      .sort((a, b) => a.ficha - b.ficha || a.versao - b.versao || a.seq - b.seq);
  }, [fichas, verEntregues, busca, historico.resultado]);

  const selecionadas = useMemo(
    () => candidatas.filter((f) => escolhidas.has(f.id)),
    [candidatas, escolhidas]
  );

  const lista = useMemo(
    () => listaParaImprimir(selecionadas, paraCalculo, hoje, forcado, geometria),
    [selecionadas, paraCalculo, hoje, forcado, geometria]
  );

  const semGeometria = useMemo(
    () => selecionadas.filter((f) => !mostraGeometria(f, paraCalculo, geometria)).length,
    [selecionadas, paraCalculo, geometria]
  );

  function alternar(id: string) {
    setEscolhidas((s) => {
      const novo = new Set(s);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function todas() {
    setEscolhidas(new Set(candidatas.map((f) => f.id)));
  }

  function geometriaEmTodas(mostrar: boolean) {
    setGeometria(Object.fromEntries(candidatas.map((f) => [f.id, mostrar])));
  }

  if (!acesso.carregado || !carregado || !regrasCarregadas) {
    return <Carregando oQue="as etiquetas" />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        Esta tela é do Engenharia de Variantes. Fale com o administrador para liberar o acesso.
      </p>
    );
  }
  if (!tabelasExistem) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        O Engenharia de Variantes ainda não foi criado no banco.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {!existeRegra && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/25 dark:text-amber-300">
          A regra de quantidade por cliente ainda não existe no banco (migração
          81). Até rodar, vale <strong>uma etiqueta por prancheta pedida</strong>,
          que é o padrão, e a quantidade continua editável linha por linha.
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
          Buscar
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="ficha, cliente, variante, material"
            className="w-64 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={verEntregues}
            onChange={(e) => setVerEntregues(e.target.checked)}
            className="h-4 w-4 accent-teal-600"
          />
          buscar no histórico, para reimprimir
        </label>

        <label
          className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400"
          title="Se a folha já teve etiquetas arrancadas, diga em qual posição começar. As posições contam da esquerda para a direita, de cima para baixo."
        >
          começar na etiqueta nº
          <div className="w-40">
            <ComboBox
              opcoes={Array.from({ length: PULAR_MAXIMO + 1 }, (_, i) => ({ value: String(i), label: `${i + 1}${i === 0 ? " (folha nova)" : ""}` }))}
              valor={String(pular)}
              onChange={(v) => setPular(sanearPulo(Number(v)))}
            />
          </div>
        </label>
        <button
          onClick={todas}
          disabled={candidatas.length === 0}
          className="rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          selecionar todas ({candidatas.length})
        </button>

        <span className="flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          geometria:
          <button
            onClick={() => geometriaEmTodas(true)}
            disabled={candidatas.length === 0}
            className="rounded px-1.5 py-0.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Todas as fichas da lista saem COM a linha GEOMETRIA."
          >
            em todas
          </button>
          <button
            onClick={() => geometriaEmTodas(false)}
            disabled={candidatas.length === 0}
            className="rounded px-1.5 py-0.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Nenhuma ficha da lista mostra a geometria."
          >
            em nenhuma
          </button>
          <button
            onClick={() => setGeometria({})}
            disabled={Object.keys(geometria).length === 0}
            className="rounded px-1.5 py-0.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Volta cada ficha ao que a regra do cliente manda."
          >
            pela regra
          </button>
        </span>
        {escolhidas.size > 0 && (
          <button
            onClick={() => {
              setEscolhidas(new Set());
              setForcado({});
              setGeometria({});
            }}
            className="rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            limpar
          </button>
        )}
      </div>

      <p className="text-xs text-slate-400">
        {verEntregues ? (
          historico.procurando ? (
            <strong className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-teal-500" aria-hidden />
              Procurando &ldquo;{busca.trim()}&rdquo; no histórico…
            </strong>
          ) : !historico.ativa ? (
            <>
              Digite a <strong>ficha, o cliente ou a variante</strong> para procurar no histórico: a busca vai ao banco e
              traz só o que casa. Enquanto isso, a lista mostra o que está em desenvolvimento.
            </>
          ) : historico.faltaMigracao ? (
            <span className="text-amber-700 dark:text-amber-400">
              A busca rápida do histórico precisa da migração 154 (supabase/154-variantes-historico-que-carrega.sql); sem
              ela a procura é lenta e pode não voltar.
            </span>
          ) : historico.erro ? (
            <span className="text-rose-700 dark:text-rose-400">Não consegui procurar no histórico: {historico.erro}</span>
          ) : (
            <>
              {historico.resultado?.total === Number.POSITIVE_INFINITY ? (
                <strong className="text-amber-700 dark:text-amber-400">
                  Mais de {historico.resultado.fichas.length.toLocaleString("pt-BR")} fichas do histórico casam; mostrando
                  as mais recentes. Refine a busca.
                </strong>
              ) : (
                <>
                  <strong>{historico.resultado?.fichas.length ?? 0}</strong>
                  {` ficha(s) do histórico casam com “${busca.trim()}”, mais o que está em desenvolvimento.`}
                </>
              )}
            </>
          )
        ) : (
          <>
            Mostrando só o que está <strong>em desenvolvimento na engenharia</strong>: a
            etiqueta precisa estar impressa <strong>antes</strong> de a variante ser
            entregue. Marque a caixa acima para achar uma ficha já entregue.
          </>
        )}
      </p>

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <Ordenavel linhas={candidatas} ordemNatural="da ficha mais antiga" valorDe={(f, c) => (c === "ficha" ? f.ficha * 10000 + f.versao * 100 + f.seq : c === "material" ? textoDoMaterialSemVariante(f) : c === "estado" ? ESTADOS[f.estado]?.rotulo ?? f.estado : (f as unknown as Record<string, unknown>)[c])}>
          {(o) => (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                  <th className="px-3 py-2"></th>
                  <ThOrdenavel {...o.cabecalho("ficha")} className="px-3 py-2">Ficha</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("cliente", true)} className="px-3 py-2">Cliente</ThOrdenavel>

                  <ThOrdenavel {...o.cabecalho("material", true)} className="px-3 py-2">Família · geometria · liga</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("variante_comercial", true)} className="px-3 py-2">Variante</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("qtd_prancheta")} alinhamento="direita" className="px-3 py-2">Pranch.</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("qtd_provas")} alinhamento="direita" className="px-3 py-2">Peças</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("estado", true)} className="px-3 py-2">Estado</ThOrdenavel>
                  <th className="px-3 py-2 text-center" title="Marcado = a etiqueta sai com a linha GEOMETRIA. Vem da regra do cliente e aceita correção.">
                    Geometria
                  </th>
                  <th className="px-3 py-2 text-right">Etiquetas</th>
                  <th className="px-3 py-2">Pela regra</th>
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((f) => {
                  const conta = quantasEtiquetas(f, paraCalculo);
                  const escolhida = escolhidas.has(f.id);
                  const valor = forcado[f.id] ?? conta.total;
                  const comGeometria = mostraGeometria(f, paraCalculo, geometria);

                  const temGeometria = !!f.geometria?.trim();
                  return (
                    <tr
                      key={f.id}
                      className={
                        "border-b border-slate-100 dark:border-slate-800/60 " +
                        (escolhida ? "bg-teal-50/60 dark:bg-teal-950/20" : "")
                      }
                    >
                      <td className="px-3 py-1.5">
                        <input
                          type="checkbox"
                          checked={escolhida}
                          onChange={() => alternar(f.id)}
                          className="h-4 w-4 accent-teal-600"
                        />
                      </td>
                      <td className="px-3 py-1.5 font-mono text-xs text-slate-700 dark:text-slate-200">
                        {nomeDaFicha(f)} <MarcaUrgente urgente={f.urgente} />
                        {(f as { repeticao?: number | null }).repeticao ? (
                          <span className="ml-1 font-sans text-amber-700 dark:text-amber-400">
                            {(f as { repeticao?: number | null }).repeticao}ª rep.
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">{f.cliente}</td>
                      <td className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300">
                        {textoDoMaterialSemVariante(f) || "—"}
                      </td>
                      <td className="px-3 py-1.5 text-slate-800 dark:text-slate-100">
                        {f.variante_comercial}
                      </td>
                      <td className="px-3 py-1.5 text-right text-slate-600 dark:text-slate-300">
                        {f.qtd_prancheta ?? 0}
                      </td>
                      <td className="px-3 py-1.5 text-right text-slate-600 dark:text-slate-300">
                        {f.qtd_provas ?? 0}
                      </td>
                      <td className="px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {ESTADOS[f.estado]?.rotulo ?? f.estado}
                        <span
                          className="ml-1 text-slate-400"
                          title="A data que sai no campo DATA ENVIO: a data de entrega da programação; sem ela, a data em que a peça piloto saiu; sem nenhuma, hoje."
                        >
                          · etiqueta com {dataDeEnvioDaEtiqueta(f, hoje)}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-center">
                        {temGeometria ? (
                          <input
                            type="checkbox"
                            checked={comGeometria}
                            onChange={(e) => setGeometria((m) => ({ ...m, [f.id]: e.target.checked }))}
                            className="h-4 w-4 accent-teal-600"
                            title={
                              comGeometria
                                ? `A etiqueta sai com "${f.geometria}". Desmarque para a linha GEOMETRIA não aparecer.`
                                : `A linha GEOMETRIA não vai sair. Marque para mostrar "${f.geometria}".`
                            }
                          />
                        ) : (
                          <span className="text-xs text-slate-300 dark:text-slate-600" title="Esta ficha não tem geometria cadastrada: a linha sairia vazia de qualquer jeito.">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <input
                          type="number"
                          min={0}
                          max={MAXIMO_POR_FICHA}
                          value={valor}
                          onChange={(e) =>
                            setForcado((f0) => ({ ...f0, [f.id]: Number(e.target.value) || 0 }))
                          }
                          className="w-16 rounded border border-slate-300 px-1.5 py-0.5 text-right text-sm dark:border-slate-700 dark:bg-slate-900"
                          title="Quantas etiquetas desta ficha. Vem da regra e aceita correção."
                        />
                      </td>
                      <td className="px-3 py-1.5 text-xs text-slate-400">
                        {conta.regra.cliente ? (
                          <span title="Esta ficha usa a regra cadastrada para o cliente.">
                            regra de {conta.regra.cliente}
                          </span>
                        ) : (
                          "padrão"
                        )}
                        {(conta.deProvas > 0 || conta.extras > 0) && (
                          <span className="ml-1">
                            ({conta.dePranchetas} pranch.
                            {conta.deProvas > 0 ? ` + ${conta.deProvas} peças` : ""}
                            {conta.extras > 0 ? ` + ${conta.extras} fixas` : ""})
                          </span>
                        )}
                        {conta.limitado && (
                          <span className="ml-1 font-medium text-amber-600 dark:text-amber-500">
                            cortado no teto de {MAXIMO_POR_FICHA}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {candidatas.length === 0 && (
                  <tr>
                    <td colSpan={11} className="px-4 py-6 text-center text-sm text-slate-400">
                      {verEntregues && historico.procurando
                        ? "Procurando no histórico…"
                        : verEntregues && historico.ativa
                          ? "Nenhuma ficha do histórico casa com essa busca."
                          : !carregado
                            ? "Lendo as fichas em desenvolvimento…"
                            : "Nenhuma variante em desenvolvimento na engenharia agora."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Ordenavel>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="text-sm text-slate-600 dark:text-slate-300">
          {lista.length === 0 ? (
            "Nenhuma etiqueta selecionada."
          ) : (
            <>
              <strong>{lista.length}</strong> etiqueta{lista.length > 1 ? "s" : ""} de{" "}
              {selecionadas.length} ficha{selecionadas.length > 1 ? "s" : ""} ·{" "}
              <strong>
                {folhas(lista.length, pular)} folha{folhas(lista.length, pular) > 1 ? "s" : ""}
              </strong>{" "}
              <span className="text-xs text-slate-400">({POR_FOLHA} por folha A4)</span>
              {pular > 0 && (
                <span className="ml-1 text-xs text-slate-400">
                  · a primeira começa na posição {pular + 1}
                </span>
              )}
              {(pular + lista.length) % POR_FOLHA !== 0 && (
                <span className="ml-1 text-xs text-slate-400">
                  · a última folha sai com {(pular + lista.length) % POR_FOLHA} de {POR_FOLHA}
                </span>
              )}
              {semGeometria > 0 && (
                <span className="ml-1 text-xs font-medium text-amber-600 dark:text-amber-500">
                  · {semGeometria} ficha{semGeometria > 1 ? "s" : ""} sai{semGeometria > 1 ? "em" : ""} sem a geometria
                </span>
              )}
            </>
          )}
        </div>
        <button
          onClick={async () => {
            const { imprimirEtiquetas } = await import("@/lib/projetos/imprimirEtiquetas");
            imprimirEtiquetas(lista, pular);
          }}
          disabled={lista.length === 0}
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
        >
          Gerar PDF das etiquetas
        </button>

        <button
          onClick={async () => {
            const { montarFolhaDeCalibracao } = await import(
              "@/lib/projetos/calibrarEtiquetas"
            );
            montarFolhaDeCalibracao().save("calibracao-etiqueta.pdf");
          }}
          className="rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-600 transition hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
          title="Folha com a grade e uma régua em milímetros, para conferir se o desenho cai sobre o recorte do perfil"
        >
          folha de calibração
        </button>
      </div>

      <p className="text-xs leading-relaxed text-slate-400">
        A etiqueta sai com material, variante, ficha, versão, data de envio e marca já
        preenchidos. <strong>APROVADO POR e a DATA da assinatura saem em branco</strong>,
        para assinar à mão. A <strong>data de envio é a data de entrega</strong> da
        programação, inclusive nas repetições, que saem com a entrega delas; sem
        entrega, sai a data em que a peça piloto saiu e, por último, a de hoje. O material é o nome do material; o DP só entra se o material estiver
        vazio. A <strong>geometria</strong> sai conforme a coluna acima: desmarcada, a
        linha inteira some da etiqueta, e os outros campos ficam no mesmo lugar. O
        que a coluna já vem marcando é a regra do cliente, cadastrada na aba Cadastro.
      </p>
    </div>
  );
}

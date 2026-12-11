"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Ordenavel from "@/components/ui/Ordenavel";
import { Aviso, Carregando, Cartao, INPUT, Secao, ThOrdenavel, botaoMiudo } from "@/components/ui/base";
import ReclamacoesApresentacao from "./ReclamacoesApresentacao";
import ReclamacoesDoMes from "./ReclamacoesDoMes";
import { PROCEDE, TabelaSimples, dataCurta, mesBr, n0, reais } from "./reclamacoesComuns";
import {
  DIAS_DE_RNC_PARADA,
  chaveDoCliente,
  contarRncs,
  ehNevoa,
  idadeEmDias,
  indicadorPorMes,
  porRnc,
  reclamadoSobreFaturado,
  reincidencias,
  resumoDasReclamacoes,
  type Cruzamento,
  type Grupo,
  type Reclamacao,
  type Reincidencia,
  type ResumoDasReclamacoes,
} from "@/lib/qualidade/reclamacoes";

type Resposta =
  | {
      ok: true;
      hoje: string;
      lidoEm: string | null;
      reclamacoes: Reclamacao[];
      resumo: ResumoDasReclamacoes;
      reincidencias: Reincidencia[];
      cruzamentos: Cruzamento[];
      reclamadoSobreFaturado: { cliente: string; reclamacoes: number; qtdReclamada: number; faturado: number | null; pct: number | null }[];
      faturadoDesde: string;
      faturadoPorMes?: { cliente: string; mes: string; qtd: number }[];
      erp: { ok: true; avisos: string[] } | { ok: false; mensagem: string };
      avisoDosLaudos: string | null;

      opsPorMes?: { mes: string; ops: number }[];
    }
  | { ok: false; mensagem: string; oQueFazer?: string };

type Aba = "mes" | "diretoria" | "analises" | "lista";
const ABAS: [Aba, string][] = [
  ["mes", "Acompanhamento do mês"],
  ["diretoria", "Diretoria"],
  ["analises", "Análises"],
  ["lista", "Lista das RNCs"],
];

export default function Reclamacoes() {
  const [d, setD] = useState<Resposta | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [so, setSo] = useState<"todas" | "abertas" | "paradas">("abertas");
  const [aberta, setAberta] = useState<string | null>(null);

  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [unidade, setUnidade] = useState("");
  const [procede, setProcede] = useState<"" | Reclamacao["procede"]>("");
  const [aba, setAba] = useState<Aba>("mes");
  const detalhe = aba === "analises" || aba === "lista";

  const carregar = useCallback(async (recalcular = false) => {
    setCarregando(true);
    try {
      const r = await fetch(`/api/qualidade/reclamacoes${recalcular ? "?recalcular=1" : ""}`, { cache: "no-store" });
      setD((await r.json()) as Resposta);
    } catch (e) {
      setD({ ok: false, mensagem: e instanceof Error ? e.message : String(e) });
    } finally {
      setCarregando(false);
    }
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void carregar();
  }, [carregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const cruzamentoDe = useMemo(() => new Map((d?.ok ? d.cruzamentos : []).map((c) => [c.reclamacao, c])), [d]);

  const filtradas = useMemo(() => {
    if (!d?.ok) return [];
    return d.reclamacoes.filter((x) => {
      const dia = x.ocorrencia ?? x.abertaEm ?? "";
      if (de && (!dia || dia < de)) return false;
      if (ate && (!dia || dia > ate)) return false;
      if (unidade && x.unidade !== unidade) return false;
      if (procede && x.procede !== procede) return false;
      return true;
    });
  }, [d, de, ate, unidade, procede]);

  const daUnidade = useMemo(() => (d?.ok ? d.reclamacoes.filter((x) => !unidade || x.unidade === unidade) : []), [d, unidade]);
  const indicador = useMemo(() => (d?.ok ? indicadorPorMes(daUnidade, d.opsPorMes ?? [], d.hoje) : []), [d, daUnidade]);
  const unidades = useMemo(() => [...new Set((d?.ok ? d.reclamacoes : []).map((x) => x.unidade).filter(Boolean))].sort(), [d]);
  const resumo = useMemo(() => (d?.ok ? resumoDasReclamacoes(filtradas, d.hoje) : null), [d, filtradas]);
  const repetem = useMemo(() => reincidencias(filtradas), [filtradas]);
  const reclamado = useMemo(() => {
    if (!d?.ok) return [];

    if (!d.faturadoPorMes?.length) return d.reclamadoSobreFaturado;
    const mesDe = de ? de.slice(0, 7) : "";
    const mesAte = ate ? ate.slice(0, 7) : "";
    const fat = new Map<string, number>();
    for (const f of d.faturadoPorMes) {
      if ((mesDe && f.mes < mesDe) || (mesAte && f.mes > mesAte)) continue;
      fat.set(f.cliente, (fat.get(f.cliente) ?? 0) + f.qtd);
    }
    return reclamadoSobreFaturado(filtradas, d.cruzamentos, fat);
  }, [d, filtradas, de, ate]);
  const lista = useMemo(() => {
    if (!d?.ok) return [];
    const b = busca.trim().toLowerCase();

    return porRnc(filtradas)
      .map((r) => ({
        ...r,
        idade: idadeEmDias(r, d.hoje),
        clienteErp: cruzamentoDe.get(r.id)?.nota?.cliente ?? "",
        notas: r.itens.map((i) => `${i.item} ${i.nf}`).join(" "),
      }))
      .filter((r) => (so === "todas" ? true : so === "abertas" ? r.aberta : r.aberta && (r.idade ?? 0) > DIAS_DE_RNC_PARADA))
      .filter(
        (r) =>
          !b ||
          [r.id, r.cliente, r.clienteErp, r.notas, r.descricaoItem, r.op, r.problema, r.etapa, r.processo, r.titulo].some((x) =>
            String(x ?? "")
              .toLowerCase()
              .includes(b),
          ),
      );
  }, [d, filtradas, busca, so, cruzamentoDe]);

  if (carregando && !d) return <Carregando oQue="as reclamações do sistema da qualidade" />;
  if (!d) return null;
  if (!d.ok) return <Aviso tom="ruim" texto={`${d.mensagem}${d.oQueFazer ? ` ${d.oQueFazer}` : ""}`} />;

  const r = resumo ?? d.resumo;
  const laudoBomEProcedeu = porRnc(filtradas).filter((x) => cruzamentoDe.get(x.id)?.laudoAprovouEProcedeu);
  const nevoas = porRnc(filtradas).filter((x) => ehNevoa(x) && x.op);
  const filtrando = !!(unidade || (detalhe && (de || ate || procede)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>sistema da qualidade lido em {d.lidoEm ? new Date(d.lidoEm).toLocaleString("pt-BR") : "?"} · relê sozinho a cada 2 horas.</span>
        <button type="button" className={botaoMiudo(false)} onClick={() => void carregar(true)} disabled={carregando}>
          {carregando ? "lendo..." : "reler agora"}
        </button>
      </div>
      {!d.erp.ok && <Aviso tom="atencao" texto={`Os cruzamentos com o ERP ainda não estão disponíveis: ${d.erp.mensagem}`} />}
      {d.erp.ok && d.erp.avisos.length > 0 && <Aviso tom="atencao" texto={d.erp.avisos.join("; ")} />}
      {d.avisoDosLaudos && <Aviso tom="atencao" texto={d.avisoDosLaudos} />}

      <nav className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {ABAS.map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            onClick={() => setAba(id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${
              aba === id
                ? "border-teal-500 text-teal-700 dark:text-teal-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {rotulo}
          </button>
        ))}
      </nav>

      <div className="flex flex-wrap items-end gap-3 rounded-md border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
        {detalhe && (
          <>
            <label className="text-slate-600 dark:text-slate-300">
              De
              <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className={`${INPUT} mt-1 block`} />
            </label>
            <label className="text-slate-600 dark:text-slate-300">
              Até
              <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className={`${INPUT} mt-1 block`} />
            </label>
          </>
        )}
        <div className="text-slate-600 dark:text-slate-300">
          Unidade
          <div className="mt-1 flex gap-1">
            {["", ...unidades].map((u) => (
              <button key={u || "todas"} type="button" className={botaoMiudo(unidade === u)} onClick={() => setUnidade(u)}>
                {u || "todas"}
              </button>
            ))}
          </div>
        </div>
        {detalhe && (
          <div className="text-slate-600 dark:text-slate-300">
            Procede
            <div className="mt-1 flex gap-1">
              {(["", "sim", "nao", "analise"] as const).map((p) => (
                <button key={p || "todas"} type="button" className={botaoMiudo(procede === p)} onClick={() => setProcede(p)}>
                  {p ? PROCEDE[p] : "todas"}
                </button>
              ))}
            </div>
          </div>
        )}
        {filtrando && (
          <button
            type="button"
            className={botaoMiudo(false)}
            onClick={() => {
              setDe("");
              setAte("");
              setUnidade("");
              setProcede("");
            }}
          >
            limpar os filtros
          </button>
        )}
        <span className="ml-auto text-slate-500">
          {contarRncs(detalhe ? filtradas : daUnidade)} de {contarRncs(d.reclamacoes)} reclamações{detalhe && (de || ate) ? " · pela data da ocorrência" : ""}
        </span>
      </div>

      {aba === "mes" && <ReclamacoesDoMes rs={daUnidade} indicador={indicador} hoje={d.hoje} />}
      {aba === "diretoria" && <ReclamacoesApresentacao rs={daUnidade} indicador={indicador} hoje={d.hoje} />}
      {unidade && !detalhe && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Com o filtro de unidade, o indicador divide só as procedentes da unidade {unidade} pelas OPs da fábrica inteira.
        </p>
      )}

      {aba === "analises" && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <Cartao titulo="Reclamações" valor={r.total} sufixo={`desde ${mesBr(r.porMes[0]?.mes ?? d.hoje.slice(0, 7))}`} />
            <Cartao titulo="Abertas" valor={r.abertas} tom={r.abertas ? "atencao" : "bom"} />
            <Cartao titulo={`Abertas há +${DIAS_DE_RNC_PARADA} dias`} valor={r.paradas} tom={r.paradas ? "ruim" : "bom"} />
            <Cartao titulo="Procedem" valor={r.procedentes} sufixo={`${r.naoProcedem} não · ${r.emAnalise} em análise`} />
            <Cartao titulo="Com devolução" valor={r.devolucoes} />
            <Cartao titulo="Peças procedentes" valor={n0(r.qtdProcedente)} sufixo="soma dos itens das procedentes" />
            <Cartao titulo="Despesa direta" valor={reais(r.despesa)} />
          </div>

          <Secao titulo="Por mês" explica="Pela data da ocorrência.">
            <TabelaSimples
              linhas={r.porMes.map((m) => ({ ...m, chave: mesBr(m.mes) }))}
              colunas={[
                ["chave", "mês", false],
                ["total", "reclamações", true],
                ["procedentes", "procedem", true],
                ["devolucoes", "com devolução", true],
              ]}
            />
          </Secao>

          <div className="grid gap-6 lg:grid-cols-2">
            <Secao titulo="Por problema">
              <TabelaDeGrupos grupos={r.porProblema} rotulo="problema" />
            </Secao>
            <Secao titulo="Por processo afetado">
              <TabelaDeGrupos grupos={r.porProcesso} rotulo="processo" />
            </Secao>
            <Secao titulo="Por cliente" explica='Como foi digitado no sistema da qualidade, juntando maiúscula e minúscula ("Bombas Caldera" e "BOMBAS CALDERA").'>
              <TabelaDeGrupos grupos={r.porCliente} rotulo="cliente" />
            </Secao>
            <Secao titulo="Por produto">
              <TabelaDeGrupos grupos={r.porItem.map((g) => ({ ...g, chave: `${g.descricao} (${g.chave})` }))} rotulo="produto" />
            </Secao>
            <Secao titulo="Abertas por idade" explica="Dias desde a abertura no sistema da qualidade.">
              <TabelaSimples
                linhas={r.porIdade.map((x) => ({ chave: x.rotulo, abertas: x.abertas }))}
                colunas={[
                  ["chave", "idade", false],
                  ["abertas", "abertas", true],
                ]}
              />
            </Secao>
            <Secao titulo="Abertas por etapa" explica="Onde cada RNC aberta está no fluxo do sistema da qualidade: é a quem cobrar.">
              <TabelaSimples
                linhas={r.porEtapa.map((x) => ({ chave: x.etapa, abertas: x.abertas }))}
                colunas={[
                  ["chave", "etapa", false],
                  ["abertas", "abertas", true],
                ]}
              />
            </Secao>
          </div>

          <Secao
            titulo="O que se repete"
            explica="O mesmo produto com duas ou mais reclamações, e o mesmo cliente com o mesmo problema duas ou mais vezes. A reclamação que não procede fica de fora."
          >
            {repetem.length === 0 ? (
              <p className="text-xs text-slate-500">Nada se repete.</p>
            ) : (
              <TabelaSimples
                linhas={repetem.map((x) => ({
                  chave: x.descricao,
                  tipo: x.tipo === "item" ? "produto" : "cliente e problema",
                  vezes: x.reclamacoes.length,
                  dias: x.dias,
                  rncs: x.reclamacoes.join(", "),
                }))}
                colunas={[
                  ["chave", "o que", false],
                  ["tipo", "tipo", false],
                  ["vezes", "vezes", true],
                  ["dias", "em quantos dias", true],
                  ["rncs", "RNCs", false],
                ]}
              />
            )}
          </Secao>

          <Secao
            titulo="O laudo aprovou e o cliente reclamou"
            explica="A reclamação procedente cuja OP tem laudo do CQ aprovado (ou aprovado com restrição): o defeito passou pelo laboratório. O último laudo da OP vale."
          >
            {laudoBomEProcedeu.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhuma reclamação procedente com laudo aprovado.</p>
            ) : (
              <TabelaSimples
                linhas={laudoBomEProcedeu.map((x) => {
                  const c = cruzamentoDe.get(x.id)!;
                  return {
                    chave: x.id,
                    cliente: x.cliente,
                    produto: x.descricaoItem,
                    op: x.op,
                    problema: x.problema,
                    laudo: `${c.laudo?.numero ?? ""} · ${c.laudo?.resultado ?? ""}`,
                  };
                })}
                colunas={[
                  ["chave", "RNC", false],
                  ["cliente", "cliente", false],
                  ["produto", "produto", false],
                  ["op", "OP", false],
                  ["problema", "problema", false],
                  ["laudo", "laudo", false],
                ]}
              />
            )}
          </Secao>


          <Secao
            titulo="Quanto do faturado voltou como reclamação"
            explica={`Por cliente do ERP (o da nota da reclamação): a quantidade das reclamações procedentes sobre o faturado de produto ${de || ate ? "nos meses do período escolhido" : `desde ${dataCurta(d.faturadoDesde)}`}.`}
          >
            {reclamado.length === 0 ? (
              <p className="text-xs text-slate-500">
                {d.erp.ok ? "Nenhuma reclamação procedente com a nota encontrada no ERP." : "Depende da leitura do ERP."}
              </p>
            ) : (
              <TabelaSimples
                linhas={reclamado.map((x) => ({
                  chave: x.cliente,
                  reclamacoes: x.reclamacoes,
                  qtdReclamada: x.qtdReclamada,
                  faturado: x.faturado,
                  pct: x.pct,
                }))}
                colunas={[
                  ["chave", "cliente (ERP)", false],
                  ["reclamacoes", "reclamações", true],
                  ["qtdReclamada", "peças reclamados", true],
                  ["faturado", "peças faturadas", true],
                  ["pct", "% reclamado", true],
                ]}
              />
            )}
          </Secao>
        </>
      )}

      {aba === "lista" && (
        <Secao titulo="As reclamações" explica="Clique na linha para ver a tratativa, o laudo da OP e as máquinas em que ela rodou.">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar RNC, cliente, produto, OP, nota, problema..."
              className={`${INPUT} max-w-sm`}
            />
            {(["abertas", "paradas", "todas"] as const).map((k) => (
              <button key={k} type="button" className={botaoMiudo(so === k)} onClick={() => setSo(k)}>
                {k === "abertas" ? "abertas" : k === "paradas" ? `abertas há +${DIAS_DE_RNC_PARADA} dias` : "todas"}
              </button>
            ))}
            <span className="text-xs text-slate-500">{lista.length} RNCs</span>
          </div>
          <div className="overflow-x-auto">
            <Ordenavel linhas={lista} ordemNatural="da mais velha aberta">
              {(o) => (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <ThOrdenavel {...o.cabecalho("id", true)} maiusculas={false} className="pb-1 font-normal">
                        RNC
                      </ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("cliente", true)} maiusculas={false} className="pb-1 font-normal">
                        cliente
                      </ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("descricaoItem", true)} maiusculas={false} className="pb-1 font-normal">
                        produto
                      </ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("problema", true)} maiusculas={false} className="pb-1 font-normal">
                        problema
                      </ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("procede", true)} maiusculas={false} className="pb-1 font-normal">
                        procede
                      </ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("qtdProblema")} alinhamento="direita" maiusculas={false} className="pb-1 font-normal">
                        peças
                      </ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("etapa", true)} maiusculas={false} className="pb-1 font-normal">
                        etapa
                      </ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("idade")} alinhamento="direita" maiusculas={false} className="pb-1 font-normal">
                        dias
                      </ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((x) => {
                      const c = cruzamentoDe.get(x.id);
                      const abre = aberta === x.id;
                      return (
                        <FragmentoDaLinha key={x.id}>
                          <tr
                            className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-900/40"
                            onClick={() => setAberta(abre ? null : x.id)}
                          >
                            <td className="py-1.5 pr-2 font-mono text-xs text-slate-500">{x.id}</td>
                            <td className="py-1.5 pr-2 text-slate-800 dark:text-slate-200">
                              {x.cliente}
                              {x.clienteErp && chaveDoCliente(x.clienteErp) !== chaveDoCliente(x.cliente) && (
                                <span className="block text-[11px] text-slate-400">{x.clienteErp}</span>
                              )}
                            </td>
                            <td className="py-1.5 pr-2">{x.descricaoItem}</td>
                            <td className="py-1.5 pr-2">{x.problema}</td>
                            <td className={`py-1.5 pr-2 ${x.procede === "sim" ? "text-rose-700 dark:text-rose-400" : "text-slate-500"}`}>
                              {PROCEDE[x.procede]}
                            </td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{n0(x.qtdProblema)}</td>
                            <td className="py-1.5 pr-2 text-xs">{x.historico ? "plataforma anterior" : x.aberta ? x.etapa : `encerrada ${dataCurta(x.encerradaEm)}`}</td>
                            <td
                              className={`py-1.5 text-right tabular-nums ${x.aberta && (x.idade ?? 0) > DIAS_DE_RNC_PARADA ? "font-semibold text-rose-700 dark:text-rose-400" : "text-slate-500"}`}
                            >
                              {x.aberta ? x.idade : ""}
                            </td>
                          </tr>
                          {abre && (
                            <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/40">
                              <td colSpan={8} className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300">
                                <div className="grid gap-3 lg:grid-cols-2">
                                  <div className="space-y-1">
                                    <p>
                                      <strong>Ocorrência</strong> {dataCurta(x.ocorrencia)} · aberta {dataCurta(x.abertaEm)} por {x.iniciador} · {x.unidade} ·
                                      processo: {x.processo}
                                    </p>
                                    {x.itens.length > 1 && (
                                      <p>
                                        <strong>Itens ({x.itens.length})</strong>{" "}
                                        {x.itens
                                          .map((i) => `${i.descricaoItem || i.item}: ${n0(i.qtdProblema)} de ${n0(i.qtdPedido)} pç (nota ${i.nf || "?"})`)
                                          .join("; ")}
                                      </p>
                                    )}
                                    <p>
                                      <strong>OP</strong> {x.op || "não informada"} · <strong>nota</strong> {x.nf || "não informada"}
                                      {c?.nota
                                        ? ` (${c.nota.cliente}, ${dataCurta(c.nota.emissao)}${c.nota.qtd !== null ? `, ${n0(c.nota.qtd)} faturados` : ""}${c.nota.valor !== null ? `, ${reais(c.nota.valor)}` : ""})`
                                        : ""}
                                    </p>
                                    <p>
                                      <strong>Devolução</strong> {x.devolucao ? "sim" : "não"} · <strong>amostra</strong> {x.possuiAmostra ? "sim" : "não"}
                                      {x.despesa ? ` · despesa ${reais(x.despesa)}` : ""}
                                    </p>
                                    {x.descricao && (
                                      <p className="whitespace-pre-line">
                                        <strong>Registro</strong> {x.descricao}
                                      </p>
                                    )}
                                    {x.resumo && (
                                      <p className="whitespace-pre-line">
                                        <strong>Tratativa</strong> {x.resumo}
                                      </p>
                                    )}
                                  </div>
                                  <div className="space-y-1">
                                    <p>
                                      <strong>Laudo do CQ da OP</strong>{" "}
                                      {c?.laudo ? (
                                        <a className="underline" href={`/qualidade/consulta?ensaio=${encodeURIComponent(c.laudo.id)}`}>
                                          {c.laudo.numero} · {c.laudo.resultado ?? "sem veredito"} ({c.laudo.data})
                                        </a>
                                      ) : x.op ? (
                                        "nenhum laudo com esta OP"
                                      ) : (
                                        "sem OP na reclamação"
                                      )}
                                    </p>
                                    <p>
                                      <strong>Máquinas da OP</strong> {c?.maquinas.length ? c.maquinas.join(", ") : x.op ? "sem apontamento no ERP" : ""}
                                    </p>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </FragmentoDaLinha>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
        </Secao>
      )}
    </div>
  );
}

function FragmentoDaLinha({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function TabelaDeGrupos({ grupos, rotulo }: { grupos: readonly Grupo[]; rotulo: string }) {
  return (
    <TabelaSimples
      linhas={grupos.map((g) => ({ ...g }))}
      colunas={[
        ["chave", rotulo, false],
        ["total", "reclamações", true],
        ["procedentes", "procedem", true],
        ["devolucoes", "devolução", true],
        ["qtd", "peças procedentes", true],
      ]}
    />
  );
}

"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Aviso, Campo, INPUT, Secao, SemTabela, ThOrdenavel, botao } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import { usePergunta } from "@/components/ui/Pergunta";
import { usePapel } from "@/lib/perfil/usePapel";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";
import { REGRA_PADRAO, REGUA_DE_ENTREGA_PADRAO } from "@/lib/comercial/tolerancia";
import { OPCOES_DO_CLIENTE } from "@/lib/leadTime/cliente";
import { OPCOES_DA_REGUA_CORRIGIDA } from "@/lib/leadTime/controladoria";
import { CENTROS_PARA_PARADA_GERAL } from "@/lib/leadTime/tela";
import { PLANILHA_COBRE_ATE, type OrigemDoFeriado } from "@/lib/datas/feriados";
import { dataHoraBr } from "@/lib/formato";
import { MIGRACAO_DOS_DESCONSIDERADOS, TABELA_DOS_DESCONSIDERADOS, type ClienteDesconsiderado } from "@/lib/leadTime/desconsiderados";
import type { RespostaDaProducao, RespostaDoCliente } from "@/lib/leadTime/contrato";
import { AvisosDoDado, Escolha, dataCurta, esquecer, int, urlDaProducao, urlDoCliente, useCalendario, useRota, type CorpoDaProducao, type DesconsideradosNaTela } from "./comum";
import type { PropsDaSubAba } from "./AbaLeadTime";

const ORIGEM: Record<OrigemDoFeriado, string> = {
  planilha_controladoria: "aba Feriados da planilha",
  nacional: "nacional",
  estadual_rs: "estadual (RS)",
  facultativo: "facultativo",
  admin: "cadastrado aqui",
};

function Definicao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{titulo}</h3>
      <div className="space-y-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{children}</div>
    </div>
  );
}

export default function RegrasDoLeadTime({ producao, cliente, hoje, desconsiderados }: PropsDaSubAba) {
  const o = OPCOES_DA_REGUA_CORRIGIDA;
  const rp = REGUA_DE_ENTREGA_PADRAO;
  return (
    <div className="space-y-4">
      <Secao titulo="As duas réguas, em português" explica="Nunca somadas: uma julga o item de pedido do cliente, a outra a OP da fábrica. Uma OP atrasada pode não atrasar cliente nenhum (havia estoque), e um cliente pode receber atrasado com a OP no prazo (o material ficou parado esperando nota).">
        <div className="grid gap-4 lg:grid-cols-2">
          <Definicao titulo="Cumprimento ao cliente (item de pedido 700 e 711)">
            <p><strong>Universo:</strong> todo item de pedido 700 ou 711 com data comprometida nos últimos 12 meses, inclusive o que ainda não saiu. O 700 e o 711 têm números separados.</p>
            <p><strong>Data comprometida:</strong> a [Data Entrega Item] do pedido, a que vale hoje (renegociação incluída). A Data Entrada Origem pode ser a original: a Qualidade do dado mostra se ela se comporta como uma, e os Ajustes das réguas deixam julgar contra ela.</p>
            <p><strong>Limite:</strong> a data comprometida mais a folga do cliente, em dias úteis (padrão: {rp.folgaDataDiasUteis === 1 ? "1 dia útil" : `${rp.folgaDataDiasUteis} dias úteis`}).</p>
            <p>
              <strong>No prazo (OT):</strong>{" "}
              {OPCOES_DO_CLIENTE.nota === "ultima"
                ? "a nota que completou o item (a que fez o faturado alcançar o mínimo aceito) saiu até o limite. Uma nota de complemento ou reposição que sai depois de o item já estar completo não o atrasa. Se o item foi dado como saído sem alcançar o mínimo (situação TOTAL ou saldo zerado), vale a última nota."
                : "a primeira nota saiu até o limite."}{" "}
              O vencido que ainda não saiu conta como atrasado, no mês em que venceu.
            </p>
            <p><strong>Só nota de venda:</strong> conta como entrega a nota com CFOP de venda (51xx, 61xx ou 71xx). Remessa de amostra, bonificação e outras saídas (59xx e 69xx) ficam fora da primeira nota, da que completou, do faturado e do lead time. O item que só tem nota assim é remessa ou amostra: fica fora da conta, como o cancelado. Nota sem natureza fica na conta, e a Qualidade do dado as conta.</p>
            <p><strong>Completo (IF):</strong> o faturado até o limite ficou entre o mínimo (pedido menos a tolerância abaixo do cliente; padrão {rp.aceitaAbaixoPct}%) e o máximo (o teto da OP do cadastro do cliente; padrão {REGRA_PADRAO.fixoM} pç + {REGRA_PADRAO.percentual}%).</p>
            <p><strong>OTIF:</strong> os dois ao mesmo tempo. <strong>Eficácia 50/50:</strong> (no prazo + completo) ÷ 2, a lógica do indicador oficial aplicada ao pedido.</p>
            <p><strong>Fora da conta (e sempre contado):</strong> o que vence depois de hoje, o sem data, o cancelado, o de remessa ou amostra (sem nota de venda) e o que o ERP dá como saído sem nota casada.</p>
            <p><strong>Atraso:</strong> em dias úteis (sexta para segunda é 1) e corridos.</p>
          </Definicao>
          <Definicao titulo="Cumprimento da produção (OP de produto acabado)">
            <p><strong>Réplica do indicador oficial</strong>, as fórmulas da planilha, exatamente:</p>
            <ul className="list-disc pl-4">
              <li>exigido = OP × 0,95 − 20 pç; se der negativo (OP até 21 pç), a OP inteira;</li>
              <li>no prazo = fim real (a última entrada no estoque) até a Dt. Reneg (a última data do PCP); sem data, nunca no prazo;</li>
              <li>eficácia da OP = 1 (as duas), 0,5 (uma) ou 0; a do mês = soma ÷ OPs = (% no prazo + % na quantidade) ÷ 2;</li>
              <li>lead time = dias úteis da emissão à véspera do fim, com a aba Feriados da planilha; mês = o da emissão.</li>
            </ul>
            <p><strong>Corrigida</strong>, o que muda: no prazo contra a {o.dataPcp === "primeira" ? "PRIMEIRA" : "última"} data do PCP (as duas saem calculadas); OP sem data fica fora do no prazo em vez de levar 0,5; exigido sem degrau, máx(OP × {100 - o.toleranciaPct}% − {o.toleranciaM} pç; {o.pisoFracao * 100}% da OP); lotes parciais e OP abaixo de {o.limitePequenaM} pç entram (com chave para tirar); número por OP e por peça; o mês só fecha quando nenhuma OP dele está aberta; lead time em dias úteis com o calendário completo.</p>
            <p><strong>Universo:</strong> toda OP de produto acabado do retrato. A planilha recebe um recorte do relatório dela (quase todo lote parcial e OP pequena ficam de fora), por isso o número da plataforma não é o da planilha: a comparação justa é OP a OP, na Reconciliação.</p>
          </Definicao>
        </div>
      </Secao>

      <Secao titulo="Os padrões em vigor, a confirmar" explica="O que a plataforma usa hoje enquanto a decisão não vem. Cada um muda número na tela; os Ajustes das réguas deixam ver o efeito antes de decidir.">
        <TabelaDePadroes />
      </Secao>

      <ClientesDesconsiderados d={desconsiderados} />
      <ReguasDosClientes cliente={cliente} />
      <Calendario producao={producao} hoje={hoje} />
    </div>
  );
}

function TabelaDePadroes() {
  const o = OPCOES_DA_REGUA_CORRIGIDA;
  const rp = REGUA_DE_ENTREGA_PADRAO;
  const linhas = [
    { id: "data", regua: "cliente", padrao: OPCOES_DO_CLIENTE.data === "atual" ? "a data atual do pedido" : "a Data Entrada Origem", pergunta: "Julgar contra a data atual (renegociada) até a Data Entrada Origem ser confirmada como a original?" },
    { id: "nota", regua: "cliente", padrao: OPCOES_DO_CLIENTE.nota === "ultima" ? "no prazo pela nota que completou o item" : "pela primeira nota", pergunta: "No prazo é quando terminou de sair (a nota que completou o item) ou quando começou (primeira)?" },
    { id: "maximo", regua: "cliente", padrao: OPCOES_DO_CLIENTE.checarMaximo ? "faturar acima do máximo reprova o completo" : "acima do máximo não reprova", pergunta: "Entregar mais do que o cliente aceita também é fora da quantidade?" },
    { id: "abaixo", regua: "cliente", padrao: `sem cadastro, aceita ${rp.aceitaAbaixoPct}% a menos`, pergunta: "Quanto o cliente sem cadastro aceita a menos? E os clientes com contrato (sem perda e refugo para cima), quanto aceitam a menos?" },
    { id: "folga", regua: "cliente", padrao: rp.folgaDataDiasUteis ? `folga de ${rp.folgaDataDiasUteis} ${rp.folgaDataDiasUteis === 1 ? "dia útil" : "dias úteis"}` : "sem folga na data", pergunta: "O +1 dia útil é regra da casa (prometer D+1 do PCP) ou de cada cliente?" },
    { id: "bsc", regua: "as duas", padrao: "as duas lado a lado", pergunta: "A eficácia oficial do BSC fica sendo a da OP (indicador oficial) ou passa a ser a do pedido (cliente)?" },
    { id: "feriados", regua: "calendário", padrao: "a planilha + nacionais + RS + facultativos", pergunta: "15/11/2024, 20/11/2024 e 19/06/2025 são feriado e não estão na aba Feriados: a fábrica trabalhou? Carnaval e Corpus Christi entram sempre?" },
    { id: "parada", regua: "calendário", padrao: `parada geral = ${CENTROS_PARA_PARADA_GERAL} ou mais centros parados no dia (só quando ligada)`, pergunta: "A parada geral da fábrica vira dia não útil a partir de quantas máquinas paradas?" },
    { id: "recorte", regua: "produção", padrao: "toda OP de produto acabado terminada", pergunta: "Qual é o filtro do relatório que alimenta a aba BD da planilha? E a Dt. Real é a data em que a OP foi terminada ou a última entrada no estoque?" },
    { id: "corrigida", regua: "produção", padrao: `primeira data do PCP; exigido máx(OP × ${100 - o.toleranciaPct}% − ${o.toleranciaM} pç; ${o.pisoFracao * 100}%)`, pergunta: "Na corrigida, julgar pela primeira data do PCP e o exigido sem degrau com piso de 50% estão bons?" },
  ];
  return (
    <div className="overflow-x-auto">
      <Ordenavel linhas={linhas} ordemNatural="da régua">
        {(t) => (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <ThOrdenavel {...t.cabecalho("regua", true)} className="py-1.5 pr-2">Régua</ThOrdenavel>
                <ThOrdenavel {...t.cabecalho("padrao", true)} className="py-1.5 pr-2">Padrão em vigor</ThOrdenavel>
                <ThOrdenavel {...t.cabecalho("pergunta", true)} className="py-1.5">A confirmar</ThOrdenavel>
              </tr>
            </thead>
            <tbody>
              {t.linhas.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800/60">
                  <td className="py-1.5 pr-2 text-xs text-slate-500">{l.regua}</td>
                  <td className="py-1.5 pr-2 text-xs font-medium text-slate-800 dark:text-slate-100">{l.padrao}</td>
                  <td className="py-1.5 text-xs text-slate-600 dark:text-slate-300">{l.pergunta}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Ordenavel>
    </div>
  );
}

function ClientesDesconsiderados({ d }: { d: DesconsideradosNaTela }) {
  const { papel } = usePapel();
  const pergunta = usePergunta();
  const [aviso, setAviso] = useState<{ texto: string; tom: "ok" | "ruim" } | null>(null);
  const [gravando, setGravando] = useState(false);
  const linhas = useMemo(() => d.clientes.map((c) => ({ ...c, motivoTexto: c.motivo ?? "", quem: c.criado_por ?? "", quando: c.criado_em })), [d.clientes]);

  async function voltar(c: ClienteDesconsiderado) {
    if (
      !(await pergunta.confirmar({
        titulo: "Voltar a considerar",
        texto: `Voltar a contar ${c.cliente} em todos os números do lead time do cliente?`,
        sim: "Voltar a considerar",
      }))
    )
      return;
    setGravando(true);
    const r = await criarClienteNavegador().from(TABELA_DOS_DESCONSIDERADOS).delete().eq("id", c.id).select("id");
    setGravando(false);
    const problema = conferirEscrita(r, "voltar a considerar o cliente");
    if (problema) return setAviso({ texto: problema, tom: "ruim" });
    setAviso({ texto: `${c.cliente} voltou para a conta. Os números recalculam na próxima abertura.`, tom: "ok" });
    d.recarregar();
  }

  return (
    <Secao titulo="Clientes desconsiderados" explica="Os clientes que ficam fora da análise do lead time do cliente. Para desconsiderar um, abra-o na sub-aba Clientes.">
      {pergunta.janela}
      <div className="space-y-2">
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <strong>Desconsiderar</strong> tira o cliente de todos os números do lado do cliente desta aba: Visão geral, Clientes, Pedidos, Distribuição, Qualidade do dado e o mês a mês
          (contagens, medianas, médias e faixas). <strong>Nada muda no ERP</strong>, e a memória das datas de entrega continua gravando os pedidos dele, para quando ele voltar a ser
          considerado. As contas da OP (OPs, Reconciliação e a régua da produção) continuam com todos, porque a OP do ERP não carrega o cliente; e as telas que vieram do Comercial (a
          carteira do cliente, o lead time × carteira e o atendimento) leem outra fonte e também não mudam.
        </p>
        {d.semTabela ? (
          papel === "admin" ? (
            <SemTabela migracao={MIGRACAO_DOS_DESCONSIDERADOS} />
          ) : (
            <p className="text-sm text-slate-400">Ainda não dá para desconsiderar clientes: todos entram na conta.</p>
          )
        ) : (
          <>
            <AvisosDoDado avisos={[d.aviso]} />
            {aviso && <Aviso texto={aviso.texto} tom={aviso.tom} />}
            {!d.carregado ? (
              <p className="text-sm text-slate-400">Lendo a lista…</p>
            ) : linhas.length === 0 ? (
              <p className="text-sm text-slate-400">Nenhum cliente desconsiderado: todos entram na conta.</p>
            ) : (
              <div className="overflow-x-auto">
                <Ordenavel linhas={linhas} ordemNatural="do cliente">
                  {(t) => (
                    <table className="w-full min-w-[640px] text-sm">
                      <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <tr>
                          <ThOrdenavel {...t.cabecalho("cliente", true)} className="py-1.5 pr-2">Cliente</ThOrdenavel>
                          <ThOrdenavel {...t.cabecalho("motivoTexto", true)} className="py-1.5 pr-2">Motivo</ThOrdenavel>
                          <ThOrdenavel {...t.cabecalho("quem", true)} className="py-1.5 pr-2">Quem</ThOrdenavel>
                          <ThOrdenavel {...t.cabecalho("quando")} className="py-1.5 pr-2">Quando</ThOrdenavel>
                          {d.podeEditar && <th className="py-1.5" />}
                        </tr>
                      </thead>
                      <tbody>
                        {t.linhas.map((c) => (
                          <tr key={c.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                            <td className="py-1.5 pr-2 font-medium">{c.cliente}</td>
                            <td className="py-1.5 pr-2 text-xs text-slate-600 dark:text-slate-300">{c.motivoTexto || <span className="text-slate-400">sem motivo</span>}</td>
                            <td className="py-1.5 pr-2 text-xs text-slate-500">{c.quem}</td>
                            <td className="py-1.5 pr-2 text-xs tabular-nums text-slate-500">{dataHoraBr(c.quando, "")}</td>
                            {d.podeEditar && (
                              <td className="py-1.5 text-right">
                                <button type="button" className="text-xs text-slate-400 underline hover:text-teal-600" disabled={gravando} onClick={() => voltar(c)}>
                                  voltar a considerar
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Ordenavel>
              </div>
            )}
          </>
        )}
      </div>
    </Secao>
  );
}

function ReguasDosClientes({ cliente }: { cliente: PropsDaSubAba["cliente"] }) {
  const cli = useRota<RespostaDoCliente>(urlDoCliente(cliente));
  const dados = cli.r?.ok ? cli.r.dados : null;
  const cadastros = useMemo(() => {
    const por = new Map<string, { cadastro: string; regua: string; clientes: string[] }>();
    for (const c of dados?.clientes ?? []) {
      if (!c.cadastro) continue;
      const x = por.get(c.cadastro) ?? { cadastro: c.cadastro, regua: c.regua, clientes: [] };
      x.clientes.push(c.cliente);
      por.set(c.cadastro, x);
    }
    return [...por.values()].map((x) => ({ ...x, quantos: x.clientes.length }));
  }, [dados]);
  return (
    <Secao titulo="A régua de cada cliente" explica="Os cadastros que valem para algum cliente dos 12 meses. O nome do grupo vale para as unidades (IMPLEMENTOS VALE VERDE cobre IMPLEMENTOS VALE VERDE SC e IMPLEMENTOS VALE VERDE RS). Para mudar, abra o cliente na sub-aba Clientes.">
      {!dados ? (
        <p className="text-sm text-slate-400">{cli.carregando ? "Lendo os clientes…" : "Os cadastros aparecem com o retrato do cliente."}</p>
      ) : (
        <div className="space-y-2">
          <AvisosDoDado avisos={[dados.cadastro.aviso]} />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {int(dados.cadastro.clientes)} cadastros no banco; sem cadastro, vale o padrão da casa: aceita {REGUA_DE_ENTREGA_PADRAO.aceitaAbaixoPct}% a menos, sem folga, julgado pela nota, teto da OP {REGRA_PADRAO.fixoM} pç + {REGRA_PADRAO.percentual}%.
          </p>
          {cadastros.length === 0 ? (
            <p className="text-sm text-slate-400">Nenhum cadastro alcança cliente dos 12 meses: todos seguem o padrão da casa.</p>
          ) : (
            <div className="overflow-x-auto">
              <Ordenavel linhas={cadastros} ordemNatural="do cadastro">
                {(t) => (
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <tr>
                        <ThOrdenavel {...t.cabecalho("cadastro", true)} className="py-1.5 pr-2">Cadastro</ThOrdenavel>
                        <ThOrdenavel {...t.cabecalho("regua", true)} className="py-1.5 pr-2">Régua de entrega</ThOrdenavel>
                        <ThOrdenavel {...t.cabecalho("quantos")} alinhamento="direita" className="py-1.5">Clientes que alcança</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {t.linhas.map((l) => (
                        <tr key={l.cadastro} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                          <td className="py-1.5 pr-2 font-medium">{l.cadastro}</td>
                          <td className="py-1.5 pr-2 text-xs text-slate-600 dark:text-slate-300">{l.regua}</td>
                          <td className="py-1.5 text-right text-xs text-slate-500" title={l.clientes.join(", ")}>
                            {l.quantos}: {l.clientes.slice(0, 3).join(", ")}
                            {l.quantos > 3 ? "…" : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
            </div>
          )}
        </div>
      )}
    </Secao>
  );
}

function Calendario({ producao, hoje }: { producao: PropsDaSubAba["producao"]; hoje: string }) {
  const calendario = useCalendario();
  const { papel } = usePapel();
  const admin = papel === "admin";
  const [ano, setAno] = useState(hoje.slice(0, 4));
  const [novo, setNovo] = useState({ dia: "", nome: "" });
  const [aviso, setAviso] = useState<{ texto: string; tom: "ok" | "atencao" | "ruim" } | null>(null);
  const [gravando, setGravando] = useState(false);

  const pergunta = usePergunta();
  const prod = useRota<CorpoDaProducao>(urlDaProducao(producao));
  const p = prod.r?.ok && prod.r.dados.ok ? (prod.r.dados as RespostaDaProducao) : null;
  const anos = useMemo(() => [...new Set(calendario.feriados.map((f) => f.dia.slice(0, 4)))].sort().reverse(), [calendario.feriados]);
  const doAno = useMemo(() => calendario.feriados.filter((f) => f.dia.startsWith(ano)).map((f, i) => ({ ...f, chave: f.id ?? `${f.dia}-${f.origem}-${i}`, origemTexto: ORIGEM[f.origem] ?? f.origem })), [calendario.feriados, ano]);
  const paradas = (p?.calendario.paradas ?? []).filter((x) => x.centros >= CENTROS_PARA_PARADA_GERAL);

  const depoisDeGravar = (texto: string) => {
    setAviso({ texto, tom: "ok" });

    esquecer("/api/pcp/lead-time/");
    calendario.recarregar();
  };

  async function incluir() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(novo.dia)) return setAviso({ texto: "Escolha o dia.", tom: "atencao" });
    if (!novo.nome.trim()) return setAviso({ texto: "Dê um nome (Feriado municipal, Parada de manutenção…).", tom: "atencao" });
    setGravando(true);
    const r = await criarClienteNavegador().from("calendario_feriado").insert({ dia: novo.dia, nome: novo.nome.trim(), origem: "admin" }).select("id");
    setGravando(false);
    const problema = conferirEscrita(r, "incluir o dia no calendário");
    if (problema) return setAviso({ texto: problema, tom: "ruim" });
    setNovo({ dia: "", nome: "" });
    depoisDeGravar(`Incluído ${dataCurta(novo.dia)}. Os números recalculam na próxima abertura.`);
  }

  async function tirar(id: string | undefined, dia: string, nome: string) {
    if (!id) return;
    if (
      !(await pergunta.confirmar({
        titulo: "Tirar do calendário",
        texto: `Tirar ${dataCurta(dia)} (${nome}) do calendário? Esse dia passa a contar como dia útil no lead time.`,
        sim: "Tirar",
        perigo: true,
      }))
    )
      return;
    setGravando(true);
    const r = await criarClienteNavegador().from("calendario_feriado").delete().eq("id", id).select("id");
    setGravando(false);
    const problema = conferirEscrita(r, "tirar o dia do calendário");
    if (problema) return setAviso({ texto: problema, tom: "ruim" });
    depoisDeGravar(`Tirado ${dataCurta(dia)}.`);
  }

  return (
    <Secao titulo="O calendário de feriados e paradas" explica="Os dias que não contam como dia útil no lead time. A réplica do indicador oficial usa só os da aba Feriados da planilha (como ela); a corrigida e o cliente usam todos.">
      {pergunta.janela}
      <div className="space-y-2">
        <AvisosDoDado avisos={[calendario.aviso]} />
        {calendario.fonte === "constantes" && calendario.carregado && <SemTabela migracao="supabase/205-calendario-de-feriados-e-regua-do-cliente.sql" />}
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {int(calendario.feriados.length)} dias no calendário. A aba Feriados da planilha do indicador oficial cobre até {dataCurta(PLANILHA_COBRE_ATE)}: depois disso, a réplica não desconta feriado nenhum, como a planilha.
        </p>
        <Escolha rotulo="ano" valor={ano} mudar={setAno} opcoes={anos.map((a) => ({ id: a, rotulo: a }))} />
        {admin && calendario.fonte === "tabela" && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-40">
              <Campo rotulo="dia">
                <input type="date" value={novo.dia} onChange={(e) => setNovo((x) => ({ ...x, dia: e.target.value }))} className={INPUT} />
              </Campo>
            </div>
            <div className="min-w-56 flex-1">
              <Campo rotulo="nome">
                <input value={novo.nome} onChange={(e) => setNovo((x) => ({ ...x, nome: e.target.value }))} placeholder="Feriado municipal" className={INPUT} />
              </Campo>
            </div>
            <button type="button" onClick={incluir} disabled={gravando} className={botao("firme", "medio")}>
              incluir
            </button>
          </div>
        )}
        {aviso && <Aviso texto={aviso.texto} tom={aviso.tom} />}
        <div className="overflow-x-auto">
          <Ordenavel linhas={doAno} ordemNatural="do dia">
            {(t) => (
              <table className="w-full min-w-[560px] text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <ThOrdenavel {...t.cabecalho("dia")} className="py-1.5 pr-2">Dia</ThOrdenavel>
                    <ThOrdenavel {...t.cabecalho("nome", true)} className="py-1.5 pr-2">Nome</ThOrdenavel>
                    <ThOrdenavel {...t.cabecalho("origemTexto", true)} className="py-1.5 pr-2">Origem</ThOrdenavel>
                    {admin && calendario.fonte === "tabela" && <th className="py-1.5" />}
                  </tr>
                </thead>
                <tbody>
                  {t.linhas.map((f) => (
                    <tr key={f.chave} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                      <td className="py-1 pr-2 tabular-nums">{dataCurta(f.dia)}</td>
                      <td className="py-1 pr-2 text-xs">{f.nome}</td>
                      <td className="py-1 pr-2 text-xs text-slate-500">{f.origemTexto}</td>
                      {admin && calendario.fonte === "tabela" && (
                        <td className="py-1 text-right">
                          {f.id ? (
                            <button type="button" className="text-xs text-slate-400 underline hover:text-rose-600" disabled={gravando} onClick={() => tirar(f.id, f.dia, f.nome)}>
                              tirar
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400" title="Feriado nacional calculado pela Páscoa e pelas datas fixas da lei. Para mudar este ano, cadastre os feriados dele aqui: o ano que tem algum nacional cadastrado passa a valer como está no cadastro.">
                              calculado
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
        <p className="pt-2 text-xs text-slate-600 dark:text-slate-300">
          <strong>Paradas gerais da fábrica</strong> ({CENTROS_PARA_PARADA_GERAL} ou mais centros parados no mesmo dia, pela marcação de paradas do PCP): {p ? (paradas.length ? paradas.map((x) => `${dataCurta(x.dia)} (${x.centros})`).join(", ") : "nenhuma") : "aparecem com o retrato da produção"}. Só contam
          como dia não útil quando ligadas nos Ajustes das réguas.
        </p>
      </div>
    </Secao>
  );
}

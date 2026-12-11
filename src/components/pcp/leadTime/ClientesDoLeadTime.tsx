"use client";

import { useEffect, useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Aviso, Campo, Chip, INPUT, Secao, SemTabela, ThOrdenavel, botao } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import VisaoPorCliente from "@/components/comercial/VisaoPorCliente";
import { usePergunta } from "@/components/ui/Pergunta";
import { useMeuNome } from "@/lib/perfil/useMeuNome";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita, faltaColuna } from "@/lib/supabase/erros";
import { REGUA_DE_ENTREGA_PADRAO } from "@/lib/comercial/tolerancia";
import type { RespostaDoCliente } from "@/lib/leadTime/contrato";
import { TABELA_DOS_DESCONSIDERADOS } from "@/lib/leadTime/desconsiderados";
import { NOME_DO_NO_PRAZO, regraDoNoPrazo } from "@/lib/leadTime/cliente";
import { FAIXAS_DE_LEAD_TIME, LEAD_TIME_DE_ESTOQUE, faixaDoLeadTime, type ClienteNoResumo, type LeadTimeDoCliente, type LinhaDoCumprimento, type MesDoCliente } from "@/lib/leadTime/cumprimentoAoCliente";
import {
  AvisosDoDado,
  dataCurta,
  Escolha,
  extraDoCliente,
  familiasDoEscopo,
  mesBr,
  rotuloDoEscopo,
  EstadoDaLeitura,
  IdadeDoRetrato,
  Indicador,
  LegendaDoPeriodo,
  MaisLinhas,
  SemRetrato,
  dec,
  esquecer,
  int,
  pct,
  temPeriodo,
  tomDoPercentual,
  urlDoCliente,
  useAcessoAoLeadTime,
  usePodeEditarReguaDoCliente,
  useRota,
  type DesconsideradosNaTela,
  type EscopoDoLeadTime,
} from "./comum";
import type { PropsDaSubAba } from "./AbaLeadTime";

const BASE_CURTA = 30;

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

type ExtraDoCliente = ReturnType<typeof extraDoCliente>;

export default function ClientesDoLeadTime({ cliente, navegar, filtro, periodo, escopo, desconsiderados }: PropsDaSubAba) {
  const extra = extraDoCliente(periodo, escopo);
  const cli = useRota<RespostaDoCliente>(urlDoCliente(cliente, extra));
  const acesso = useAcessoAoLeadTime();
  const podeEditar = usePodeEditarReguaDoCliente();
  const [busca, setBusca] = useState(filtro.cliente ?? "");
  const [soComBase, setSoComBase] = useState(false);
  const [aberto, setAberto] = useState<string | null>(filtro.cliente ?? null);
  const [quantos, setQuantos] = useState(500);

  const dados = cli.r?.ok ? cli.r.dados : null;
  const linhas = useMemo(() => {
    const q = semAcento(busca.trim());
    return (dados?.clientes ?? [])

      .map((c) => ({ c, k: c.contagem, x: c.pct, lt: c.leadTime ?? null }))
      .filter((l) => l.k.itens > 0)

      .filter((l) => (aberto ? l.c.cliente === aberto : true))
      .filter((l) => aberto || !q || semAcento(l.c.cliente).includes(q) || semAcento(l.c.cadastro ?? "").includes(q))
      .filter((l) => aberto || !soComBase || l.k.julgados >= BASE_CURTA);
  }, [dados, busca, soComBase, aberto]);
  const doAberto = aberto ? dados?.clientes.find((c) => c.cliente === aberto) ?? null : null;

  return (
    <div className="space-y-4">
      <LegendaDoPeriodo periodo={periodo} lado="cliente" escopo={escopo} />
      <Secao titulo="Os clientes pela régua do cumprimento" explica="Cada cliente do ERP, do maior volume (peças julgados) para o menor. No prazo, completo e OTIF com a folga e a tolerância DELE; clique para ver o detalhe e a régua.">
        {!dados ? (
          <EstadoDaLeitura leitura={cli} oQue={escopo === "tudo" ? "os clientes (700 e 711)" : "os clientes (itens 700)"} titulo="Clientes" />
        ) : !dados.ok ? (
          <div className="space-y-2">
            {dados.familias.map((f) => (f.ok ? null : <SemRetrato key={f.familia} titulo={`Item ${f.familia}: sem retrato ainda`} mensagem={f.mensagem} oQueFazer={f.oQueFazer} corpo={f} recarregar={cli.recarregar} />))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col gap-0.5">
              {dados.familias.map((f) => (
                <IdadeDoRetrato key={f.familia} rotulo={`Itens ${f.familia}`} lidoEm={f.ok ? f.lidoEm : null} corpo={f} recarregar={cli.recarregar} />
              ))}
            </div>
            <AvisosDoDado avisos={[dados.cadastro.aviso]} />
            <div className="flex flex-wrap items-center gap-3">
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="filtrar por cliente ou cadastro…" className={`${INPUT} max-w-xs`} />
              <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <input type="checkbox" checked={soComBase} onChange={(e) => setSoComBase(e.target.checked)} /> só com {BASE_CURTA} ou mais julgados
              </label>
              {aberto ? (
                <button type="button" className={`${botao("firme", "pequeno")} ml-auto`} onClick={() => setAberto(null)}>
                  ver todos os clientes
                </button>
              ) : (
                <span className="ml-auto text-xs text-slate-400">
                  {int(linhas.length)} de {int(dados.clientes.length)} clientes
                </span>
              )}
            </div>
            {escopo === "tudo" && (
              <p className="text-[11px] text-slate-400">Com produção e distribuição, o percentual do cliente junta o 700 e o 711 (é o que ele recebeu); o detalhe separa as duas famílias, e os da empresa, na Visão geral, nunca juntam.</p>
            )}
            <div className="overflow-x-auto">
              <Ordenavel
                linhas={linhas}
                ordemNatural="do maior volume"
                valorDe={(l, k) =>
                  k === "cliente" ? l.c.cliente : k === "regua" ? l.c.regua : k === "ltMediana" ? l.lt?.medianaUteis ?? null : k === "ltMedia" ? l.lt?.mediaUteis ?? null : k === "ltP90" ? l.lt?.p90Uteis ?? null : k in l.x ? (l.x as unknown as Record<string, unknown>)[k] : (l.k as unknown as Record<string, unknown>)[k]
                }
              >
                {(o) => (
                  <table className="w-full min-w-[1080px] text-sm">
                    <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <tr>
                        <ThOrdenavel {...o.cabecalho("cliente", true)} className="py-1.5 pr-2">Cliente</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("regua", true)} className="py-1.5 pr-2" title="A régua de entrega que vale para ele: o cadastro, ou o padrão da casa.">Régua</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("pecas")} alinhamento="direita" className="py-1.5 pr-2">Peças julgados</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("julgados")} alinhamento="direita" className="py-1.5 pr-2">Julgados</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("noPrazo")} alinhamento="direita" className="py-1.5 pr-2" title={`${NOME_DO_NO_PRAZO}: ${regraDoNoPrazo(cliente)}`}>No prazo</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("completo")} alinhamento="direita" className="py-1.5 pr-2">Completo</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("otif")} alinhamento="direita" className="py-1.5 pr-2">OTIF</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("atrasoMedioUteis")} alinhamento="direita" className="py-1.5 pr-2" title="Média dos atrasados, em dias úteis com o calendário.">Atraso médio</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("atrasoDeUmDiaUtil")} alinhamento="direita" className="py-1.5 pr-2" title="Atrasados por exatamente 1 dia útil: o '+1 dia'.">1 dia útil</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("emAbertoVencidos")} alinhamento="direita" className="py-1.5 pr-2">Vencidos abertos</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("ltMediana")} alinhamento="direita" className="py-1.5 pr-2" title="Lead time de entrega: da implantação do item de pedido à primeira nota, em dias úteis. Mediana: metade dos itens de pedido sai em até isso. O mesmo trecho da Distribuição.">Lead time</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("ltMedia")} alinhamento="direita" className="py-1.5 pr-2" title="A média do lead time em dias úteis (pedido à primeira nota). Abaixo da mediana: muitos itens saindo em 0 ou 1 dia (estoque) puxam para baixo. Acima: poucos itens muito demorados puxam para cima.">Média</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.slice(0, quantos).map(({ c, k, x, lt }) => {
                        const curta = k.julgados > 0 && k.julgados < BASE_CURTA;
                        const ativo = aberto === c.cliente;
                        return (
                          <tr
                            key={c.cliente}
                            onClick={() => setAberto(ativo ? null : c.cliente)}
                            className={`cursor-pointer border-b border-slate-100 last:border-0 dark:border-slate-800/60 ${ativo ? "bg-teal-50 dark:bg-teal-500/10" : "hover:bg-slate-50 dark:hover:bg-slate-900"}`}
                          >
                            <td className="py-1.5 pr-2 font-medium text-slate-900 dark:text-slate-100">
                              {c.cliente}
                              {c.cadastro && c.cadastro !== c.cliente && <span className="ml-1 text-[11px] font-normal text-slate-400">(cadastro {c.cadastro})</span>}
                            </td>
                            <td className="max-w-[16rem] truncate py-1.5 pr-2 text-xs text-slate-500 dark:text-slate-400" title={c.regua}>{c.regua}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{int(k.pecas)}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums" title={curta ? `base curta: ${k.julgados} itens julgados` : undefined}>
                              {int(k.julgados)}
                              {curta && <span className="ml-1 text-[10px] text-amber-600">curta</span>}
                            </td>
                            <td className={`py-1.5 pr-2 text-right font-semibold tabular-nums ${curta ? "text-slate-500" : corDe(x.noPrazo)}`}>{pct(x.noPrazo)}</td>
                            <td className={`py-1.5 pr-2 text-right tabular-nums ${curta ? "text-slate-500" : corDe(x.completo)}`}>{pct(x.completo)}</td>
                            <td className={`py-1.5 pr-2 text-right font-semibold tabular-nums ${curta ? "text-slate-500" : corDe(x.otif)}`}>{pct(x.otif)}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{x.atrasoMedioUteis === null ? "sem atraso" : `${dec(x.atrasoMedioUteis)} du`}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{k.atrasoDeUmDiaUtil || ""}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{k.emAbertoVencidos ? <Chip rotulo={String(k.emAbertoVencidos)} tom="ruim" /> : ""}</td>
                            <td className="py-1.5 pr-2 text-right font-semibold tabular-nums" title={lt ? `${int(lt.n)} itens com nota · mediana ${dec(lt.medianaCorridos ?? 0)} dias corridos` : "sem item com nota"}>
                              {lt?.medianaUteis === null || lt?.medianaUteis === undefined ? "" : `${dec(lt.medianaUteis)} du`}
                            </td>
                            <td className="py-1.5 pr-2 text-right tabular-nums" title={lt?.mediaCorridos == null ? undefined : `média de ${dec(lt.mediaCorridos)} dias corridos`}>
                              {lt?.mediaUteis == null ? "" : `${dec(lt.mediaUteis)} du`}
                            </td>
                          </tr>
                        );
                      })}
                      {linhas.length === 0 && (
                        <tr>
                          <td colSpan={12} className="py-6 text-center text-sm text-slate-400">Nenhum cliente com esse filtro.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
            </div>
            <MaisLinhas mostrando={quantos} total={linhas.length} mais={() => setQuantos((q) => q + 500)} />
          </div>
        )}
      </Secao>

      {doAberto && dados && (
        <DetalheDoCliente
          c={doAberto}
          dados={dados}
          podeEditar={podeEditar}
          desconsiderados={desconsiderados}
          opcoes={cliente}
          extra={extra}
          escopo={escopo}
          fechar={() => setAberto(null)}
          aoGravar={() => {
            esquecer("/api/pcp/lead-time/cliente");
            cli.recarregar();
          }}
          navegar={navegar}
        />
      )}

      <Secao titulo="Carteira do cliente: pendente, vencidos e o que atrasou" explica={`A tela que morava no Comercial (prometido x cumprido), inteira: o que cada cliente tem pendente, a próxima entrega e as entregas que atrasaram nos últimos 12 meses.${temPeriodo(periodo) ? " Ela tem as próprias datas e não segue o período da barra de cima." : ""}${escopo === "producao" ? " Ela lê outra fonte, com 700 e 711, e não segue a escolha dos itens da barra de cima." : ""}`}>
        <VisaoPorCliente acessoDeFora={acesso} foco={aberto} />
      </Secao>
    </div>
  );
}

const ltTexto = (lt: LeadTimeDoCliente | undefined | null) =>
  !lt || lt.medianaUteis === null ? "sem base" : `${dec(lt.medianaUteis)} du${lt.medianaCorridos === null ? "" : ` (${dec(lt.medianaCorridos)} dias)`}`;

const corDe = (n: number | null) => {
  const t = tomDoPercentual(n);
  return t === "bom" ? "text-emerald-700 dark:text-emerald-400" : t === "atencao" ? "text-amber-700 dark:text-amber-400" : t === "ruim" ? "text-rose-700 dark:text-rose-400" : "text-slate-400";
};

function DetalheDoCliente({
  c,
  dados,
  opcoes,
  extra,
  escopo,
  podeEditar,
  desconsiderados,
  fechar,
  aoGravar,
  navegar,
}: {
  c: ClienteNoResumo;
  dados: RespostaDoCliente;
  opcoes: PropsDaSubAba["cliente"];

  extra: ExtraDoCliente;
  escopo: EscopoDoLeadTime;
  podeEditar: boolean;
  desconsiderados: DesconsideradosNaTela;
  fechar: () => void;
  aoGravar: () => void;
  navegar: PropsDaSubAba["navegar"];
}) {
  const pergunta = usePergunta();
  const { nome: meuNome } = useMeuNome();
  const [gravando, setGravando] = useState(false);
  const [problema, setProblema] = useState<string | null>(null);

  async function desconsiderar() {
    const motivo = await pergunta.pedirTexto({
      titulo: "Desconsiderar cliente",
      texto: `Tirar ${c.cliente} de todos os números do lead time do cliente (Visão geral, Clientes, Pedidos, Distribuição e Qualidade do dado)? Nada muda no ERP, e a memória das datas de entrega continua gravando os pedidos dele. Para voltar atrás, use as Regras.`,
      rotulo: "Motivo (opcional)",
      placeholder: "ex.: cliente de amostra, venda única",
      sim: "Desconsiderar",
      perigo: true,
    });
    if (motivo === null) return;
    setGravando(true);
    setProblema(null);
    const r = await criarClienteNavegador()
      .from(TABELA_DOS_DESCONSIDERADOS)
      .insert({ cliente: c.cliente, motivo: motivo || null, criado_por: meuNome ?? null })
      .select("id");
    setGravando(false);
    const erro = conferirEscrita(r, "desconsiderar o cliente");
    if (erro) return setProblema(erro);
    desconsiderados.recarregar();
    fechar();
    aoGravar();
  }

  return (
    <Secao
      titulo={c.cliente}
      explica={c.cadastro ? `A régua vem do cadastro ${c.cadastro}${c.grupoErp ? ` (grupo no ERP: ${c.grupoErp})` : ""}.` : "Sem cadastro: vale o padrão da casa."}
      acoes={
        <div className="flex flex-wrap gap-2">

          <button type="button" className={botao("calmo", "pequeno")} onClick={() => navegar("pedidos", { cliente: c.cliente })}>
            ver os pedidos
          </button>
          <button type="button" className={botao("calmo", "pequeno")} onClick={() => navegar("pedidos", { cliente: c.cliente, estado: "atrasados" })}>
            ver os atrasados
          </button>
          {desconsiderados.podeEditar && !desconsiderados.semTabela && (
            <button type="button" className={botao("calmo", "pequeno")} disabled={gravando} onClick={desconsiderar} title="Tira este cliente de todos os números do lead time do cliente. Volta pelas Regras.">
              {gravando ? "gravando…" : "desconsiderar"}
            </button>
          )}
          <button type="button" className={botao("calmo", "pequeno")} onClick={fechar}>
            fechar
          </button>
        </div>
      }
    >
      {pergunta.janela}
      <div className="space-y-3">
        {problema && <Aviso texto={problema} tom="ruim" />}
        <p className="text-sm text-slate-700 dark:text-slate-200">
          <strong>Régua:</strong> {c.regua}
        </p>
        <div className={`grid gap-3 ${escopo === "tudo" ? "lg:grid-cols-2" : ""}`}>
          {familiasDoEscopo(escopo).map((fam) => {
            const f = c.porFamilia[fam];
            if (!f) return <p key={fam} className="text-xs text-slate-400">Sem item {fam} {"de" in extra ? "no período" : "nos 12 meses"}.</p>;
            return (
              <div key={fam} className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Item {fam}</h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <Indicador
                    titulo="Lead time (mediana)"
                    valor={ltTexto(f.leadTime)}
                    base={f.leadTime ? `${int(f.leadTime.n)} itens` : undefined}
                    significa="Do pedido à primeira nota, mediana em dias úteis."
                  />

                  <Indicador
                    titulo="Lead time (média)"
                    valor={f.leadTime?.mediaUteis == null ? "sem base" : `${dec(f.leadTime.mediaUteis)} du${f.leadTime.mediaCorridos == null ? "" : ` (${dec(f.leadTime.mediaCorridos)} dias)`}`}
                    base={f.leadTime?.foraPorEstoque ? `sem ${int(f.leadTime.foraPorEstoque)} itens de estoque` : undefined}
                    significa="Do pedido à primeira nota, média em dias úteis. Abaixo da mediana: itens de estoque puxando para baixo."
                  />
                  <Indicador titulo={NOME_DO_NO_PRAZO} valor={pct(f.pct.noPrazo)} tom={tomDoPercentual(f.pct.noPrazo)} base={`${int(f.contagem.noPrazo)} de ${int(f.contagem.julgados)}`} significa={regraDoNoPrazo(opcoes)} />
                  <Indicador titulo="Completo" valor={pct(f.pct.completo)} tom={tomDoPercentual(f.pct.completo)} base={`${int(f.contagem.completos)} de ${int(f.contagem.comQuantidade)}`} significa="Dentro do mínimo e do máximo dele." />
                  <Indicador titulo="OTIF" valor={pct(f.pct.otif)} tom={tomDoPercentual(f.pct.otif)} base={`${int(f.contagem.otif)} de ${int(f.contagem.comQuantidade)}`} significa="Os dois juntos." />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {int(f.contagem.atrasados)} atrasados ({int(f.contagem.atrasoDeUmDiaUtil)} por 1 dia útil), {int(f.contagem.emAbertoVencidos)} vencidos em aberto, {int(f.contagem.pedidaAjustada)} com a pedida igualada à atendida.
                  Começou a receber até a data: {pct(f.pct.primeiraNotaAteAData)}.
                </p>
              </div>
            );
          })}
        </div>
        <MesAMesDoCliente c={c} opcoes={opcoes} extra={extra} escopo={escopo} />
        <FaixasDoLeadTime c={c} opcoes={opcoes} extra={extra} escopo={escopo} />
        <ReguaDoCliente clienteErp={c.cliente} cadastro={c.cadastro} podeEditar={podeEditar} comColunas={dados.cadastro.comReguaDeEntrega} aoGravar={aoGravar} />
      </div>
    </Secao>
  );
}

const COR_DO_MES = { pecas: "#0d9488", mediana: "#4f46e5", media: "#d97706" } as const;

type LinhaDoMes = MesDoCliente & { rotulo: string };

function MesAMesDoCliente({ c, opcoes, extra, escopo }: { c: ClienteNoResumo; opcoes: PropsDaSubAba["cliente"]; extra: ExtraDoCliente; escopo: EscopoDoLeadTime }) {
  const lido = useRota<RespostaDoCliente>(urlDoCliente(opcoes, { ...extra, mensal: c.cliente }));
  const serie = useMemo<LinhaDoMes[]>(
    () => (lido.r?.ok ? (lido.r.dados.clientes.find((x) => x.cliente === c.cliente)?.porMes ?? []).map((m) => ({ ...m, rotulo: mesBr(m.mes) })) : []),
    [lido.r, c.cliente]
  );
  return (
    <div className="space-y-2 rounded-md border border-slate-200 p-3 dark:border-slate-800">
      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Volume faturado e lead time, mês a mês</h3>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Colunas: peças faturadas no mês (as notas emitidas nele, dos itens que entraram na conta: período e itens da barra de cima, {rotuloDoEscopo(escopo)}). Linha: a mediana do lead
        time em dias úteis (do pedido à primeira nota, com o calendário de feriados) dos itens cuja <strong>primeira nota saiu no mês</strong>; a pontilhada é a média.
        {opcoes.estoque === false && " Sem os itens que saíram em até 1 dia útil (estoque), pela opção da aba."} Os meses das pontas
        podem vir incompletos: só entram as notas dos itens do período. Mês marcado <strong>recesso</strong>: tem itens que atravessaram as férias coletivas ou outra parada
        longa; o dia útil desconta a parada, o dia corrido não, e por isso os dois se afastam.
      </p>
      {!lido.r || !lido.r.ok || lido.carregando ? (
        <EstadoDaLeitura leitura={lido} oQue="a série mês a mês do cliente" titulo="Mês a mês" />
      ) : serie.length === 0 ? (
        <p className="text-xs text-slate-400">Nenhuma nota deste cliente nos itens da conta.</p>
      ) : (
        <>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={serie} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} vertical={false} />
                <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} />
                <YAxis
                  yAxisId="m"
                  tick={{ fontSize: 11 }}
                  width={64}
                  tickFormatter={(v: number) => int(v)}
                  label={{ value: "pecas", angle: -90, position: "insideLeft", fontSize: 11, fill: "#94a3b8" }}
                />
                <YAxis
                  yAxisId="d"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fontSize: 11 }}
                  width={52}
                  label={{ value: "dias úteis", angle: 90, position: "insideRight", fontSize: 11, fill: "#94a3b8" }}
                />
                <Tooltip
                  {...TOOLTIP}
                  formatter={(v, nome, item) => {
                    const m = item?.payload as LinhaDoMes | undefined;
                    const n = typeof v === "number" ? v : null;
                    if (item?.dataKey === "pecasFaturados") {

                      const aviso = m && m.itensNoRecesso > 0 ? ` · ⚠ ${int(m.itensNoRecesso)} ${m.itensNoRecesso === 1 ? "item atravessou" : "itens atravessaram"} o recesso (até ${int(m.maiorParada)} dias de semana parados): os dias corridos incluem esse tempo` : "";
                      return [`${pecasTexto(n)}${aviso}`, nome];
                    }
                    if (item?.dataKey === "medianaUteis") return [`${dec(n)} du (${dec(m?.medianaCorridos)} dias corridos), ${int(m?.itens)} itens${m?.foraPorEstoque ? `; ${int(m.foraPorEstoque)} de estoque fora` : ""}`, nome];
                    if (item?.dataKey === "mediaUteis") return [`${dec(n)} du (${dec(m?.mediaCorridos)} dias corridos)`, nome];
                    return [`${dec(n)} du`, nome];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="m" dataKey="pecasFaturados" name="pecas faturados" fill={COR_DO_MES.pecas} fillOpacity={0.45} radius={[3, 3, 0, 0]} maxBarSize={40} />
                <Line yAxisId="d" type="monotone" dataKey="medianaUteis" name="mediana do lead time" stroke={COR_DO_MES.mediana} strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
                <Line yAxisId="d" type="monotone" dataKey="mediaUteis" name="média do lead time" stroke={COR_DO_MES.media} strokeWidth={1.5} strokeDasharray="1 3" dot={{ r: 2 }} connectNulls={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <Ordenavel linhas={serie} ordemNatural="do mês">
              {(o) => (
                <table className="w-full min-w-[760px] text-xs">
                  <thead className="text-slate-500">
                    <tr>
                      <ThOrdenavel {...o.cabecalho("mes", true)} className="py-1 pr-2">Mês</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("pecasFaturados")} alinhamento="direita" className="py-1 pr-2">Peças faturadas</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("itens")} alinhamento="direita" className="py-1 pr-2" title="Itens de pedido com a primeira nota no mês: a amostra da mediana.">Itens</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("medianaUteis")} alinhamento="direita" className="py-1 pr-2">Mediana (du)</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("medianaCorridos")} alinhamento="direita" className="py-1 pr-2">Mediana (corridos)</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("mediaUteis")} alinhamento="direita" className="py-1 pr-2">Média (du)</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("mediaCorridos")} alinhamento="direita" className="py-1 pr-2">Média (corridos)</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((m) => (
                      <tr key={m.mes} className="border-t border-slate-100 dark:border-slate-800/60">
                        <td className="py-1 pr-2 font-medium text-slate-700 dark:text-slate-200">
                          {m.rotulo}
                          {m.itensNoRecesso > 0 && (
                            <span
                              className="ml-1.5 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                              title={`${m.itensNoRecesso} item(ns) atravessaram uma parada longa da fábrica (até ${m.maiorParada} dias de semana sem trabalho, pelo calendário). Em dias úteis não pesa; em dias corridos, sim.`}
                            >
                              recesso
                            </span>
                          )}
                        </td>
                        <td className="py-1 pr-2 text-right tabular-nums">{int(m.pecasFaturados)}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{m.itens ? int(m.itens) : ""}</td>
                        <td className="py-1 pr-2 text-right font-semibold tabular-nums">{m.medianaUteis === null ? "" : dec(m.medianaUteis)}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{m.medianaCorridos === null ? "" : dec(m.medianaCorridos)}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{m.mediaUteis === null ? "" : dec(m.mediaUteis)}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{m.mediaCorridos === null ? "" : dec(m.mediaCorridos)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
        </>
      )}
    </div>
  );
}

const pecasTexto = (n: number | null) => (n === null ? "sem dado" : `${int(n)} pç`);

function FaixasDoLeadTime({ c, opcoes, extra, escopo }: { c: ClienteNoResumo; opcoes: PropsDaSubAba["cliente"]; extra: ExtraDoCliente; escopo: EscopoDoLeadTime }) {
  const lt = c.leadTime;
  const [faixa, setFaixa] = useState<number | null>(null);
  const itens = useRota<RespostaDoCliente>(faixa === null ? null : urlDoCliente(opcoes, { ...extra, visao: "itens", cliente: c.cliente, limite: 5000 }));
  const daFaixa = useMemo(() => {
    if (faixa === null || !itens.r?.ok) return [];
    return ((itens.r.dados.itens ?? []) as LinhaDoCumprimento[])
      .filter((l) => l.cliente === c.cliente && l.leadTime && faixaDoLeadTime(l.leadTime.uteis) === faixa)
      .filter((l) => opcoes.estoque !== false || (l.leadTime?.uteis ?? 0) > LEAD_TIME_DE_ESTOQUE)
      .sort((a, b) => (b.leadTime?.uteis ?? 0) - (a.leadTime?.uteis ?? 0) || (b.leadTime?.corridos ?? 0) - (a.leadTime?.corridos ?? 0));
  }, [faixa, itens.r, c.cliente, opcoes.estoque]);
  if (!lt?.faixas || !lt.n) return null;
  const maior = Math.max(...lt.faixas, 1);
  return (
    <div className="space-y-2 rounded-md border border-slate-200 p-3 dark:border-slate-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Lead time de entrega, pedido a pedido</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {int(lt.n)} itens de pedido com nota ({escopo === "tudo" ? "700 e 711" : "700"}) · média <strong>{lt.mediaUteis == null ? "sem base" : `${dec(lt.mediaUteis)} du`}</strong> ({lt.mediaCorridos == null ? "" : `${dec(lt.mediaCorridos)} dias`}) · mediana {ltTexto(lt)}
          {lt.foraPorEstoque ? ` · ${int(lt.foraPorEstoque)} itens de estoque (até 1 dia útil) fora da conta` : ""}
        </p>
      </div>
      <div className="space-y-1">
        {FAIXAS_DE_LEAD_TIME.map((f, i) => {
          const n = lt.faixas![i] ?? 0;
          const ativa = faixa === i;
          return (
            <button
              key={f.rotulo}
              type="button"
              disabled={n === 0}
              onClick={() => setFaixa(ativa ? null : i)}
              className={`flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-xs disabled:opacity-50 ${ativa ? "bg-teal-50 dark:bg-teal-500/10" : "hover:bg-slate-50 dark:hover:bg-slate-900"}`}
              title={n ? "clique para ver estes itens, do mais demorado para o menos" : undefined}
            >
              <span className="w-24 shrink-0 text-slate-600 dark:text-slate-300">{f.rotulo}</span>
              <span className="h-3 flex-1 overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                <span className={`block h-full ${i <= 0 ? "bg-emerald-500" : i <= 3 ? "bg-teal-500" : i <= 5 ? "bg-amber-500" : "bg-rose-500"}`} style={{ width: `${(n / maior) * 100}%` }} />
              </span>
              <span className="w-28 shrink-0 text-right tabular-nums text-slate-700 dark:text-slate-200">
                {int(n)} <span className="text-slate-400">({pct((n / lt.n) * 100)})</span>
              </span>

              <span className="w-20 shrink-0 text-right tabular-nums font-medium text-slate-600 dark:text-slate-300" title="Itens até esta faixa, sobre o total: somado linha a linha.">
                {pct((lt.faixas!.slice(0, i + 1).reduce((a, x) => a + x, 0) / lt.n) * 100)}
              </span>
            </button>
          );
        })}
      </div>
      {faixa !== null && (
        <div className="mt-2">
          {!itens.r ? (
            <p className="text-xs text-slate-400">lendo os pedidos…</p>
          ) : !itens.r.ok ? (
            <p className="text-xs text-rose-600">{itens.r.mensagem}</p>
          ) : (
            <div className="max-h-80 overflow-auto">
              <Ordenavel linhas={daFaixa} ordemNatural="do mais demorado" valorDe={(l, k) => (k === "lt" ? l.leadTime?.uteis ?? null : k === "ltc" ? l.leadTime?.corridos ?? null : k === "comprometida" ? l.veredito.dataComprometida : k === "nota" ? l.veredito.primeiraNota : (l as unknown as Record<string, unknown>)[k])}>
                {(o) => (
                  <table className="w-full text-xs">
                    <thead className="text-slate-500">
                      <tr>
                        <ThOrdenavel {...o.cabecalho("pedido", true)} className="py-1 pr-2">Pedido</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("item", true)} className="py-1 pr-2">Item</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("implantacao")} className="py-1 pr-2">Implantação</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("nota")} className="py-1 pr-2">1ª nota</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("comprometida")} className="py-1 pr-2">Comprometida</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("lt")} alinhamento="direita" className="py-1 pr-2">Dias úteis</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("ltc")} alinhamento="direita" className="py-1">Dias corridos</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.slice(0, 300).map((l) => (
                        <tr key={`${l.familia}|${l.pedido}|${l.sequencia}|${l.item}`} className="border-t border-slate-100 dark:border-slate-800/60">
                          <td className="py-1 pr-2 font-mono">{l.pedido}<span className="text-slate-400">/{l.sequencia}</span></td>
                          <td className="max-w-[16rem] truncate py-1 pr-2" title={l.descricao ?? undefined}>{l.descricao ?? l.item}</td>
                          <td className="py-1 pr-2 tabular-nums">{dataCurta(l.implantacao)}</td>
                          <td className="py-1 pr-2 tabular-nums">{dataCurta(l.veredito.primeiraNota)}</td>
                          <td className="py-1 pr-2 tabular-nums">{dataCurta(l.veredito.dataComprometida, "sem data")}</td>
                          <td className="py-1 pr-2 text-right font-semibold tabular-nums">{l.leadTime?.uteis}</td>
                          <td className="py-1 text-right tabular-nums">{l.leadTime?.corridos}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
              {daFaixa.length > 300 && <p className="mt-1 text-[11px] text-slate-400">mostrando os 300 mais demorados de {int(daFaixa.length)}.</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface LinhaDaRegua {
  id: string;
  cliente: string;
  aceita_abaixo_pct: number | string | null;
  aceita_abaixo_m: number | string | null;
  folga_data_dias_uteis: number | string | null;
  julga_por: string | null;
  observacao_da_regra: string | null;
  prazo_entrega_dias_corridos?: number | string | null;
}

const texto = (v: unknown) => (v === null || v === undefined ? "" : String(v).replace(".", ","));
const numeroOuNulo = (s: string): number | null | "erro" => {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : "erro";
};

function ReguaDoCliente({ clienteErp, cadastro, podeEditar, comColunas, aoGravar }: { clienteErp: string; cadastro: string | null; podeEditar: boolean; comColunas: boolean; aoGravar: () => void }) {
  const [linha, setLinha] = useState<LinhaDaRegua | null | undefined>(undefined);
  const [nome, setNome] = useState(cadastro ?? clienteErp);
  const [f, setF] = useState({ pct: "", m: "", folga: "", julga: "", obs: "", prazo: "" });

  const [temPrazo, setTemPrazo] = useState(true);
  const [aviso, setAviso] = useState<{ texto: string; tom: "ok" | "atencao" | "ruim" } | null>(null);
  const [gravando, setGravando] = useState(false);
  const [semColuna, setSemColuna] = useState(!comColunas);

  useEffect(() => {
    if (!podeEditar || !cadastro || !comColunas) return;
    let vivo = true;
    criarClienteNavegador()
      .from("comercial_cliente")
      .select("*")
      .eq("cliente", cadastro)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!vivo) return;
        if (error) {
          if (faltaColuna(error.code)) setSemColuna(true);
          else setAviso({ texto: `Não consegui ler o cadastro: ${error.message}`, tom: "ruim" });
          setLinha(null);
          return;
        }
        const l = (data as LinhaDaRegua | null) ?? null;
        setLinha(l);
        if (l) {
          setTemPrazo("prazo_entrega_dias_corridos" in l);
          setF({ pct: texto(l.aceita_abaixo_pct), m: texto(l.aceita_abaixo_m), folga: texto(l.folga_data_dias_uteis), julga: l.julga_por ?? "", obs: l.observacao_da_regra ?? "", prazo: texto(l.prazo_entrega_dias_corridos) });
        }
      });
    return () => {
      vivo = false;
    };
  }, [podeEditar, cadastro, comColunas]);

  if (!podeEditar) {
    return <p className="text-[11px] text-slate-400">A régua deste cliente é gravada por quem edita a Entrada de pedidos ou os Pedidos do comercial do PCP.</p>;
  }
  if (semColuna) return <SemTabela migracao="supabase/205-calendario-de-feriados-e-regua-do-cliente.sql" />;

  async function gravar() {
    const pctV = numeroOuNulo(f.pct);
    const mV = numeroOuNulo(f.m);
    const folgaV = numeroOuNulo(f.folga);
    if (pctV === "erro" || (pctV !== null && (pctV < 0 || pctV > 100))) return setAviso({ texto: "O % abaixo precisa ficar entre 0 e 100 (vazio = padrão da casa).", tom: "atencao" });
    if (mV === "erro" || (mV !== null && mV < 0)) return setAviso({ texto: "As peças abaixo não podem ser negativos (vazio = padrão).", tom: "atencao" });
    if (folgaV === "erro" || (folgaV !== null && (folgaV < 0 || folgaV > 30 || !Number.isInteger(folgaV)))) return setAviso({ texto: "A folga é um número inteiro de dias úteis, de 0 a 30 (vazio = sem folga).", tom: "atencao" });
    const prazoV = numeroOuNulo(f.prazo);
    if (prazoV === "erro" || (prazoV !== null && (prazoV < 1 || prazoV > 365 || !Number.isInteger(prazoV)))) return setAviso({ texto: "O prazo do cliente é um número inteiro de dias corridos, de 1 a 365 (vazio = sem prazo próprio).", tom: "atencao" });
    if (prazoV !== null && !temPrazo) return setAviso({ texto: "Para gravar o prazo do cliente, falta rodar a migração 218 (supabase/218-prazo-de-entrega-do-cliente.sql).", tom: "atencao" });
    const alvo = nome.trim().toUpperCase();
    if (!alvo) return setAviso({ texto: "Diga o nome do cadastro (o grupo vale para as unidades: IMPLEMENTOS VALE VERDE cobre IMPLEMENTOS VALE VERDE SC).", tom: "atencao" });
    const valores = {
      aceita_abaixo_pct: pctV,
      aceita_abaixo_m: mV,
      folga_data_dias_uteis: folgaV,
      julga_por: f.julga === "nota" || f.julga === "entrega" ? f.julga : null,
      observacao_da_regra: f.obs.trim() || null,
      ...(temPrazo ? { prazo_entrega_dias_corridos: prazoV } : {}),
    };
    setGravando(true);
    setAviso(null);
    const sb = criarClienteNavegador();

    const atualizar = linha && linha.cliente.trim().toUpperCase() === alvo;
    const r = atualizar
      ? await sb.from("comercial_cliente").update(valores).eq("id", linha.id).select("id")
      : await sb.from("comercial_cliente").insert({ cliente: alvo, ...valores }).select("id");
    setGravando(false);
    if (r.error && faltaColuna(r.error.code)) return setSemColuna(true);
    const problema = conferirEscrita(r, "gravar a régua do cliente");
    if (problema) return setAviso({ texto: problema, tom: "ruim" });
    setAviso({ texto: `Gravado em ${alvo}. Os números recalculam na próxima abertura (agora mesmo, ao recarregar).`, tom: "ok" });
    aoGravar();
  }

  const padrao = REGUA_DE_ENTREGA_PADRAO;
  return (
    <div className="space-y-2 rounded-md border border-slate-200 p-3 dark:border-slate-800">
      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
        A régua de entrega deste cliente {linha === undefined && cadastro ? "(lendo o cadastro…)" : ""}
      </p>
      <p className="text-[11px] text-slate-400">
        Vazio = padrão da casa: aceita até {padrao.aceitaAbaixoPct}% a menos, {padrao.folgaDataDiasUteis ? `${padrao.folgaDataDiasUteis} dia útil de folga` : "sem folga na data"}, julgado pela nota. O teto acima (quanto a OP pode passar do pedido) continua
        no cadastro da Entrada de pedidos e vale como o máximo aceito.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-48">
          <Campo rotulo="cadastro" ajuda="o grupo vale para as unidades">
            <input value={nome} onChange={(e) => setNome(e.target.value)} className={`${INPUT} uppercase`} />
          </Campo>
        </div>
        <div className="w-28">
          <Campo rotulo="% a menos">
            <input value={f.pct} onChange={(e) => setF((x) => ({ ...x, pct: e.target.value }))} inputMode="decimal" placeholder={String(padrao.aceitaAbaixoPct)} className={INPUT} />
          </Campo>
        </div>
        <div className="w-28">
          <Campo rotulo="ou peças a menos">
            <input value={f.m} onChange={(e) => setF((x) => ({ ...x, m: e.target.value }))} inputMode="decimal" placeholder="0" className={INPUT} />
          </Campo>
        </div>
        <div className="w-40">
          <Campo rotulo="quer receber em" ajuda="dias corridos do pedido">
            <input value={f.prazo} onChange={(e) => setF((x) => ({ ...x, prazo: e.target.value }))} inputMode="numeric" placeholder="ex.: 10" disabled={!temPrazo} className={INPUT} />
          </Campo>
        </div>
        <div className="w-32">
          <Campo rotulo="folga (dias úteis)">
            <input value={f.folga} onChange={(e) => setF((x) => ({ ...x, folga: e.target.value }))} inputMode="numeric" placeholder="0" className={INPUT} />
          </Campo>
        </div>
        <div>
          <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">julga por</span>
            <Escolha
              valor={f.julga}
              mudar={(v) => setF((x) => ({ ...x, julga: v }))}
              opcoes={[
                { id: "", rotulo: "padrão (a nota)" },
                { id: "nota", rotulo: "a nota fiscal" },
                { id: "entrega", rotulo: "o recebimento" },
              ]}
            />
        </div>
        <div className="min-w-48 flex-1">
          <Campo rotulo="de onde veio a regra" ajuda="e-mail, contrato">
            <input value={f.obs} onChange={(e) => setF((x) => ({ ...x, obs: e.target.value }))} className={INPUT} />
          </Campo>
        </div>
        <button type="button" onClick={gravar} disabled={gravando || (!!cadastro && linha === undefined)} className={botao("firme", "medio")}>
          {gravando ? "gravando…" : "gravar"}
        </button>
      </div>
      {f.julga === "entrega" && <p className="text-[11px] text-amber-700 dark:text-amber-400">A plataforma ainda não tem a data de recebimento: o item continua julgado pela nota, com o aviso.</p>}
      {aviso && <Aviso texto={aviso.texto} tom={aviso.tom} />}
    </div>
  );
}

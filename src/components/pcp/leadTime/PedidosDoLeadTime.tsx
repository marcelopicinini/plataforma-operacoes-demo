"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Chip, INPUT, Secao, ThOrdenavel, botao } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import ComboBox from "@/components/ui/ComboBox";
import AtendimentoDoCliente from "@/components/pcp/AtendimentoDoCliente";
import { baixarPlanilha, type Celula } from "@/lib/pcp/exportarPlanilha";
import { buscarJson } from "@/lib/buscar";
import type { RespostaDoCliente } from "@/lib/leadTime/contrato";
import type { LinhaDoCumprimento } from "@/lib/leadTime/cumprimentoAoCliente";
import { ehNotaDeVenda } from "@/lib/dw/notaDeVenda";
import { leadTimeDoPedido, mesesAte, quemFicouComOTempo, ROTULO_DE_QUEM, type QuemFicouComOTempo } from "@/lib/leadTime/tela";
import { dataCurta, dec, Escolha, EstadoDaLeitura, extraDoPeriodo, hojeLocal, int, LegendaDoPeriodo, mesBr, SemRetrato, temPeriodo, urlDoCliente, useRota } from "./comum";
import type { PropsDaSubAba } from "./AbaLeadTime";

export const ESTADOS_DO_ITEM = [
  { id: "todos", rotulo: "todos" },
  { id: "julgados", rotulo: "julgados" },
  { id: "atrasados", rotulo: "atrasados" },
  { id: "em_aberto_vencidos", rotulo: "vencidos em aberto" },
  { id: "incompletos", rotulo: "incompletos" },
  { id: "a_vencer", rotulo: "a vencer" },
  { id: "sem_data", rotulo: "sem data" },
  { id: "sem_nota", rotulo: "saídos sem nota" },
  { id: "remessa", rotulo: "remessa ou amostra" },
  { id: "cancelados", rotulo: "cancelados" },
  { id: "sem_elo", rotulo: "700 sem elo com OP" },
  { id: "com_elo", rotulo: "700 com elo" },
  { id: "pedida_ajustada", rotulo: "pedida igualada à atendida" },
  { id: "data_empurrada", rotulo: "data empurrada" },
] as const;

const PAGINA = 500;
const PAGINA_DO_EXCEL = 5000;

const FONTE_DO_ELO: Record<string, string> = { pedido_op: "vínculo confirmado", expedicao: "confirmação da Expedição", automatico: "vínculo automático do Rastrear" };

const TOM_DE_QUEM: Record<QuemFicouComOTempo, "bom" | "ruim" | "espera" | "neutro" | "cliente"> = {
  no_prazo: "bom",
  industria: "ruim",
  faturamento: "espera",
  revenda: "cliente",
  sem_elo: "neutro",
  op_fora_do_retrato: "neutro",
  nao_julgado: "neutro",
};

function chipDoVeredito(l: LinhaDoCumprimento) {
  const v = l.veredito;
  if (v.estado === "cancelado") return <Chip rotulo="cancelado" tom="neutro" />;
  if (v.estado === "remessa") return <Chip rotulo="remessa ou amostra" tom="neutro" title={v.frase} />;
  if (v.estado === "sem_data") return <Chip rotulo="sem data" tom="neutro" title={v.frase} />;
  if (v.estado === "sem_nota") return <Chip rotulo="saiu sem nota" tom="neutro" title={v.frase} />;
  if (v.estado === "a_vencer") return <Chip rotulo="a vencer" tom="fila" title={v.frase} />;
  if (v.emAbertoVencido) return <Chip rotulo={`vencido, ${v.atrasoUteis ?? 0} du`} tom="ruim" title={v.frase} />;
  if (v.noPrazo) return <Chip rotulo="no prazo" tom="bom" title={v.frase} />;
  return <Chip rotulo={`atrasou ${v.atrasoUteis ?? 0} du`} tom="ruim" title={v.frase} />;
}

const dataXlsx = (iso: string | null | undefined): Celula => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const simNao = (b: boolean | null | undefined) => (b === null || b === undefined ? null : b ? "sim" : "não");

function linhaDoExcel(l: LinhaDoCumprimento): Celula[] {
  const v = l.veredito;
  const lt = leadTimeDoPedido(l, hojeLocal());
  const quem = quemFicouComOTempo(l);
  const ops = l.opsDoElo.map((o) => ("fora" in o ? `${o.op} (fora do retrato)` : `${o.op} ${o.estado}${o.pronto ? `, pronto ${o.pronto}` : ""}`)).join("; ");
  return [
    l.cliente, l.canal === "venda_direta" ? "venda direta" : "distribuidora", l.familia, l.pedido, l.sequencia, l.ordemCompra, l.item, l.descricao ?? null,
    dataXlsx(l.implantacao), dataXlsx(l.entrega), dataXlsx(l.entradaOrigem), dataXlsx(v.dataComprometida), v.fonteDaData, dataXlsx(v.limite), v.mes, l.situacao,
    l.pedida, l.atendida, l.saldo, v.base, v.fonteDaQuantidade, simNao(v.pedidaAjustada), v.minimo, v.maximo, v.faturadoAteLimite, v.faturadoTotal,
    l.notas.length - v.notasForaDaConta, v.notasForaDaConta, dataXlsx(v.primeiraNota), dataXlsx(v.ultimaNota), dataXlsx(v.notaDoPrazo),
    l.notas.map((n) => `${n.nota} ${n.emissao} ${n.qtd ?? "?"}${n.natureza ? ` ${n.natureza}` : ""}${ehNotaDeVenda(n.natureza) ? "" : " (não é venda, fora da conta)"}`).join("; "),
    l.leadTime?.uteis ?? null, lt && !lt.aberto ? lt.dias : null, lt && !lt.aberto ? (lt.ateUltima ?? lt.dias) : null, lt?.aberto ? lt.dias : null,
    v.estado, simNao(v.noPrazo), simNao(v.completo), simNao(v.otif), v.nota5050, v.atrasoUteis, v.atrasoCorridos, v.dataEmpurradaDias,
    ops, l.elos.map((e) => FONTE_DO_ELO[e.fonte] ?? e.fonte).join("; "), l.regua, ROTULO_DE_QUEM[quem.quem], v.frase,
  ];
}
const COLUNAS_DO_EXCEL = [
  "Cliente", "Canal", "Família", "Pedido", "Sequência", "OC", "Item", "Descrição",
  "Implantação", "Data Entrega Item (atual)", "Data Entrada Origem", "Data comprometida", "Fonte da data", "Limite (com folga)", "Mês", "Situação",
  "Pedida", "Atendida", "Saldo", "Base do completo", "Fonte da quantidade", "Pedida igualada à atendida", "Mínimo aceito", "Máximo aceito", "Faturado até o limite", "Faturado total",
  "Notas de venda", "Notas fora da conta (não venda)", "Primeira nota", "Última nota", "Nota que julgou o prazo", "Notas (número, data, quantidade, natureza)",
  "Lead time pedido → 1ª nota (dias úteis)", "Lead time pedido → 1ª nota (dias corridos)", "Lead time pedido → última nota (dias corridos)", "Em aberto há (dias corridos)",
  "Estado", "No prazo", "Completo", "OTIF", "Nota 50/50", "Atraso (dias úteis)", "Atraso (dias corridos)", "Data empurrada (dias)",
  "OPs do elo", "Como o elo foi achado", "Régua do cliente", "Quem ficou com o tempo", "Frase do veredito",
];

export default function PedidosDoLeadTime({ cliente: opcoes, filtro, hoje, periodo, escopo }: PropsDaSubAba) {
  const [modo, setModo] = useState<"itens" | "acompanhados">("itens");
  const [f, setF] = useState({
    familia: filtro.familia ?? "",
    canal: filtro.canal ?? "",
    estado: filtro.estado ?? "todos",
    mes: filtro.mes ?? "",
    cliente: filtro.cliente ?? "",
    busca: filtro.busca ?? "",
  });
  const [texto, setTexto] = useState({ cliente: f.cliente, busca: f.busca });
  const [quantos, setQuantos] = useState(PAGINA);
  const [aberto, setAberto] = useState<string | null>(null);
  const [exportando, setExportando] = useState<string | null>(null);

  const familia = escopo === "producao" ? "700" : f.familia;
  const extra = { visao: "itens", familia, canal: f.canal, estado: f.estado === "todos" ? "" : f.estado, mes: f.mes, cliente: f.cliente, busca: f.busca, ...extraDoPeriodo(periodo) };
  const url = urlDoCliente(opcoes, { ...extra, limite: quantos });
  const lido = useRota<RespostaDoCliente>(url);
  const dados = lido.r?.ok ? lido.r.dados : null;
  const itens = useMemo(() => dados?.itens ?? [], [dados]);
  const meses = useMemo(() => [...mesesAte(hoje, 13)].reverse(), [hoje]);

  function aplicarTexto(e: FormEvent) {
    e.preventDefault();
    setF((x) => ({ ...x, cliente: texto.cliente.trim(), busca: texto.busca.trim() }));
    setQuantos(PAGINA);
  }
  const mudar = (k: keyof typeof f) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setQuantos(PAGINA);
  };

  async function exportar() {
    const total = dados?.totalItens ?? 0;
    const linhas: Celula[][] = [];
    for (let desde = 0; desde < Math.max(total, 1); desde += PAGINA_DO_EXCEL) {
      setExportando(`lendo ${int(Math.min(desde + PAGINA_DO_EXCEL, total))} de ${int(total)}…`);
      const r = await buscarJson<RespostaDoCliente>(urlDoCliente(opcoes, { ...extra, limite: PAGINA_DO_EXCEL, desde }));
      if (!r.ok) {
        setExportando(`O Excel parou: ${r.mensagem}`);
        return;
      }
      for (const l of r.dados.itens ?? []) linhas.push(linhaDoExcel(l));
    }
    await baixarPlanilha(`lead-time-pedidos-${hoje}`, COLUNAS_DO_EXCEL, linhas, "Pedidos");
    setExportando(null);
  }

  if (modo === "acompanhados") {
    return (
      <div className="space-y-3">
        <Escolha valor={modo} mudar={setModo} opcoes={[{ id: "itens", rotulo: "todos os itens (régua do cumprimento)" }, { id: "acompanhados", rotulo: "clientes acompanhados (atendimento do pedido à nota)" }]} />
        {(temPeriodo(periodo) || escopo === "producao") && (
          <p className="text-xs text-slate-500 dark:text-slate-400">Os clientes acompanhados leem outra fonte, com a própria janela: não seguem o período nem a escolha dos itens da barra de cima.</p>
        )}
        <AtendimentoDoCliente />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Escolha valor={modo} mudar={setModo} opcoes={[{ id: "itens", rotulo: "todos os itens (régua do cumprimento)" }, { id: "acompanhados", rotulo: "clientes acompanhados (atendimento do pedido à nota)" }]} />
      <LegendaDoPeriodo periodo={periodo} lado="cliente" escopo={escopo} />
      <Secao
        titulo="Os itens de pedido, um a um"
        explica="Toda data do item, as notas, a OP do elo e como ele foi achado, e quem ficou com o tempo quando atrasou. Clique numa linha para abrir as notas e as OPs."
        acoes={
          <button type="button" className={botao("calmo", "pequeno")} onClick={exportar} disabled={!dados?.ok || !!exportando}>
            {exportando ?? `Excel (${int(dados?.totalItens ?? 0)} itens)`}
          </button>
        }
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            {escopo === "tudo" && (
              <Escolha rotulo="família" valor={f.familia} mudar={mudar("familia")} opcoes={[{ id: "", rotulo: "700 e 711" }, { id: "700", rotulo: "só 700" }, { id: "711", rotulo: "só 711" }]} />
            )}
            <Escolha rotulo="canal" valor={f.canal} mudar={mudar("canal")} opcoes={[{ id: "", rotulo: "todos" }, { id: "venda_direta", rotulo: "venda direta" }, { id: "distribuidora", rotulo: "distribuidora" }]} />
            <label className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              mês da data comprometida{" "}
              <div className="w-48">
                <ComboBox
                  opcoes={[{ value: "", label: "todos" }, ...meses.map((m) => ({ value: m, label: mesBr(m) }))]}
                  valor={f.mes}
                  onChange={(v) => mudar("mes")(v)}
                />
              </div>
            </label>
          </div>
          <Escolha rotulo="estado" valor={f.estado} mudar={mudar("estado")} opcoes={ESTADOS_DO_ITEM.map((e) => ({ id: e.id, rotulo: e.rotulo }))} />
          <form onSubmit={aplicarTexto} className="flex flex-wrap items-center gap-2">
            <input value={texto.cliente} onChange={(e) => setTexto((x) => ({ ...x, cliente: e.target.value }))} placeholder="cliente (trecho)" className={`${INPUT} max-w-[14rem]`} />
            <input value={texto.busca} onChange={(e) => setTexto((x) => ({ ...x, busca: e.target.value }))} placeholder="pedido, OC, item, nota ou OP" className={`${INPUT} max-w-[18rem]`} />
            <button type="submit" className={botao("calmo", "medio")}>
              buscar
            </button>
          </form>
        </div>

        <div className="mt-3">
          {!dados ? (
            <EstadoDaLeitura leitura={lido} oQue="os itens (a primeira leitura monta os 12 meses e pode levar alguns segundos)" titulo="Pedidos" />
          ) : !dados.ok ? (
            <div className="space-y-2">
              {dados.familias.map((x) => (x.ok ? null : <SemRetrato key={x.familia} titulo={`Item ${x.familia}: sem retrato ainda`} mensagem={x.mensagem} oQueFazer={x.oQueFazer} corpo={x} recarregar={lido.recarregar} />))}
            </div>
          ) : (
            <TabelaDeItens itens={itens} total={dados.totalItens ?? itens.length} aberto={aberto} abrir={setAberto} mais={() => setQuantos((q) => q + PAGINA)} familias={dados.familias} />
          )}
        </div>
      </Secao>
    </div>
  );
}

function TabelaDeItens({
  itens,
  total,
  aberto,
  abrir,
  mais,
  familias,
}: {
  itens: LinhaDoCumprimento[];
  total: number;
  aberto: string | null;
  abrir: (k: string | null) => void;
  mais: () => void;
  familias: RespostaDoCliente["familias"];
}) {
  const semFamilia = familias.filter((x) => !x.ok).map((x) => x.familia);
  return (
    <div className="space-y-1">
      {semFamilia.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-400">Sem retrato ainda do item {semFamilia.join(" e ")}: a lista mostra só o que já foi coletado.</p>}
      <div className="overflow-x-auto">
        <Ordenavel
          linhas={itens}
          ordemNatural="do cliente de maior volume"
          valorDe={(l, k) => {
            const v = l.veredito;
            switch (k) {
              case "comprometida": return v.dataComprometida;
              case "limite": return v.limite;
              case "notas": return l.notas.length - v.notasForaDaConta;
              case "primeiraNota": return v.primeiraNota;
              case "lt": {
                const lt = leadTimeDoPedido(l, hojeLocal());
                return lt && !lt.aberto ? lt.dias : null;
              }
              case "faturado": return v.faturadoAteLimite;
              case "atraso": return v.atrasoUteis;
              case "completo": return v.completo;
              case "op": return l.elos[0]?.op ?? null;
              case "quem": return ROTULO_DE_QUEM[quemFicouComOTempo(l).quem];
              case "estado": return v.noPrazo === true ? "a" : v.estado;
              default: return (l as unknown as Record<string, unknown>)[k];
            }
          }}
        >
          {(o) => (
            <table className="w-full min-w-[1500px] text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <ThOrdenavel {...o.cabecalho("cliente", true)} className="py-1.5 pr-2">Cliente</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("pedido", true)} className="py-1.5 pr-2">Pedido · OC</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("item", true)} className="py-1.5 pr-2">Item</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("implantacao")} className="py-1.5 pr-2">Implantação</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("comprometida")} className="py-1.5 pr-2" title="A data julgada, e de onde veio.">Comprometida</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("entradaOrigem")} className="py-1.5 pr-2" title="[Data Entrada Origem]: a candidata a data original da promessa.">Entrada Origem</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("limite")} className="py-1.5 pr-2" title="A comprometida mais a folga do cliente, em dias úteis.">Limite</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("notas")} alinhamento="direita" className="py-1.5 pr-2" title="Notas de venda do item. Embaixo, as que não são venda (remessa, amostra, bonificação), fora da conta.">Notas</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("primeiraNota")} className="py-1.5 pr-2">1ª e última nota</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("lt")} alinhamento="direita" className="py-1.5 pr-2" title="Da implantação do pedido (quando ele entrou no ERP) à primeira nota, em dias úteis e corridos (o mesmo trecho da Distribuição). Embaixo, até a última nota, quando saiu em mais de um dia. Sem nota: há quantos dias está em aberto.">Lead time</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("pedida")} alinhamento="direita" className="py-1.5 pr-2">Pedida</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("faturado")} alinhamento="direita" className="py-1.5 pr-2" title="Faturado até o limite, e o mínimo aceito.">Faturado até o limite</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("op")} className="py-1.5 pr-2">OP do elo</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("estado", true)} className="py-1.5 pr-2">Prazo</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("completo")} alinhamento="direita" className="py-1.5 pr-2">Completo</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("quem", true)} className="py-1.5">Quem ficou com o tempo</ThOrdenavel>
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((l) => {
                  const chave = `${l.familia}|${l.cliente}|${l.pedido}|${l.sequencia}|${l.item}`;
                  const v = l.veredito;
                  const quem = quemFicouComOTempo(l);
                  const ativo = aberto === chave;
                  return [
                    <tr
                      key={chave}
                      onClick={() => abrir(ativo ? null : chave)}
                      className={`cursor-pointer border-b border-slate-100 align-top dark:border-slate-800/60 ${ativo ? "bg-teal-50 dark:bg-teal-500/10" : "hover:bg-slate-50 dark:hover:bg-slate-900"}`}
                    >
                      <td className="py-1.5 pr-2">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{l.cliente}</div>
                        <div className="text-[11px] text-slate-400">{l.canal === "venda_direta" ? "venda direta" : "distribuidora"}</div>
                      </td>
                      <td className="py-1.5 pr-2 font-mono text-xs">
                        {l.pedido}
                        <span className="text-slate-400">/{l.sequencia}</span>
                        {l.ordemCompra && <div className="text-[11px] text-slate-400">OC {l.ordemCompra}</div>}
                      </td>
                      <td className="max-w-[14rem] py-1.5 pr-2">
                        <div className="font-mono text-xs text-slate-600 dark:text-slate-300">{l.item}</div>
                        <div className="truncate text-[11px] text-slate-400" title={l.descricao ?? undefined}>{l.descricao ?? "sem descrição no cadastro"}</div>
                      </td>
                      <td className="py-1.5 pr-2 tabular-nums">{dataCurta(l.implantacao)}</td>
                      <td className="py-1.5 pr-2 tabular-nums">
                        {dataCurta(v.dataComprometida, "sem data")}
                        <div className="text-[10px] text-slate-400">{v.fonteDaData === "original" ? "Entrada Origem" : v.fonteDaData === "atual" ? "a atual" : v.fonteDaData === "prazo_cliente" ? "prazo do cliente" : ""}</div>
                      </td>
                      <td className="py-1.5 pr-2 tabular-nums">
                        {dataCurta(l.entradaOrigem)}
                        {(v.dataEmpurradaDias ?? 0) !== 0 && v.dataEmpurradaDias !== null && (
                          <div className="text-[10px] text-amber-600">{v.dataEmpurradaDias > 0 ? `+${v.dataEmpurradaDias}` : v.dataEmpurradaDias} d até a atual</div>
                        )}
                      </td>
                      <td className="py-1.5 pr-2 tabular-nums">{dataCurta(v.limite)}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {l.notas.length - v.notasForaDaConta || ""}
                        {v.notasForaDaConta > 0 && <div className="text-[10px] text-slate-400" title="Notas que não são de venda (remessa, amostra, bonificação): fora da conta.">+{v.notasForaDaConta} fora</div>}
                      </td>
                      <td className="py-1.5 pr-2 tabular-nums">
                        {dataCurta(v.primeiraNota)}
                        {v.ultimaNota && v.ultimaNota !== v.primeiraNota && <div className="text-[11px] text-slate-400">{dataCurta(v.ultimaNota)}</div>}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {(() => {
                          const lt = leadTimeDoPedido(l, hojeLocal());
                          if (!lt) return null;
                          if (lt.aberto) return <span className="text-xs text-amber-700 dark:text-amber-400">aberto há {lt.dias} d</span>;

                          return (
                            <>
                              <span className="font-semibold">{l.leadTime ? `${l.leadTime.uteis} du` : ""}</span>
                              <div className="text-[11px] text-slate-500">{lt.dias} dias corridos</div>
                              {lt.ateUltima !== null && <div className="text-[10px] text-slate-400">até a última: {lt.ateUltima} d</div>}
                            </>
                          );
                        })()}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {dec(l.pedida)}
                        {v.pedidaAjustada && <div className="text-[10px] text-amber-600" title="O ERP igualou a pedida à atendida ao fechar: o completo contra ela não mede nada.">ajustada</div>}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {dec(v.faturadoAteLimite)}
                        {v.minimo !== null && <div className="text-[10px] text-slate-400">mín. {dec(v.minimo)}</div>}
                      </td>
                      <td className="py-1.5 pr-2 font-mono text-xs">
                        {l.familia === "711" ? <span className="text-slate-400">revenda</span> : l.elos.length ? l.elos.map((e) => <div key={e.op} title={FONTE_DO_ELO[e.fonte]}>{e.op}</div>) : <span className="text-slate-400">sem elo</span>}
                      </td>
                      <td className="py-1.5 pr-2">{chipDoVeredito(l)}</td>
                      <td className="py-1.5 pr-2 text-right">{v.completo === null ? <span className="text-xs text-slate-400">não julgado</span> : v.completo ? <Chip rotulo="completo" tom="bom" /> : <Chip rotulo="incompleto" tom="ruim" />}</td>
                      <td className="py-1.5">
                        <Chip rotulo={ROTULO_DE_QUEM[quem.quem]} tom={TOM_DE_QUEM[quem.quem]} title={quem.frase} />
                      </td>
                    </tr>,
                    ativo ? (
                      <tr key={`${chave}-detalhe`} className="border-b border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40">
                        <td colSpan={16} className="px-3 py-3">
                          <DetalheDoItem l={l} frase={quem.frase} />
                        </td>
                      </tr>
                    ) : null,
                  ];
                })}
                {itens.length === 0 && (
                  <tr>
                    <td colSpan={16} className="py-6 text-center text-sm text-slate-400">Nenhum item com esse filtro.</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Ordenavel>
      </div>
      <p className="text-[11px] text-slate-400">A ordem dos cliques vale para as linhas já carregadas; o Excel leva todas na ordem da rota.</p>
      <MaisDaRota mostrando={itens.length} total={total} mais={mais} />
    </div>
  );
}

function MaisDaRota({ mostrando, total, mais }: { mostrando: number; total: number; mais: () => void }) {
  if (!total) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
      <span>
        mostrando {int(mostrando)} de {int(total)} itens
      </span>
      {mostrando < total && (
        <button type="button" onClick={mais} className={botao("calmo", "pequeno")}>
          mostrar mais {int(Math.min(PAGINA, total - mostrando))}
        </button>
      )}
    </div>
  );
}

function DetalheDoItem({ l, frase }: { l: LinhaDoCumprimento; frase: string }) {
  const v = l.veredito;

  const notas = [...l.notas].sort((a, b) => a.emissao.localeCompare(b.emissao));
  const acumulados = notas.reduce<number[]>((acc, n) => [...acc, (acc[acc.length - 1] ?? 0) + (ehNotaDeVenda(n.natureza) ? n.qtd ?? 0 : 0)], []);
  return (
    <div className="grid gap-3 text-xs text-slate-700 lg:grid-cols-3 dark:text-slate-200">
      <div className="space-y-1">
        <p className="font-semibold">O veredito</p>
        <p>{v.frase}</p>
        <p className="text-slate-500 dark:text-slate-400">{frase}</p>
        <p className="text-slate-500 dark:text-slate-400">
          Régua: {l.regua}. Situação no ERP: {l.situacao.toLowerCase()}; pedida {dec(l.pedida)}, atendida {dec(l.atendida)}, saldo {dec(l.saldo)}; base do completo {v.base === null ? "nenhuma" : dec(v.base)} (
          {v.fonteDaQuantidade === "original" ? "a quantidade original" : v.fonteDaQuantidade === "pedida_erp" ? "a pedida do ERP" : "sem quantidade"}), máximo aceito {v.maximo === null ? "sem teto" : dec(v.maximo)}.
        </p>
      </div>
      <div className="space-y-1">
        <p className="font-semibold">
          As notas ({l.notas.length - v.notasForaDaConta}
          {v.notasForaDaConta > 0 ? ` de venda, mais ${v.notasForaDaConta} fora da conta` : ""})
        </p>
        {l.notas.length === 0 ? (
          <p className="text-slate-400">Nenhuma nota casou com este item.</p>
        ) : (
          <ul className="space-y-0.5 font-mono">
            {notas.map((n, i) => {
                const acumulado = acumulados[i];
                const venda = ehNotaDeVenda(n.natureza);
                return (
                  <li key={`${n.nota}-${n.serie}-${n.emissao}`} className={venda ? undefined : "text-slate-400"}>
                    {dataCurta(n.emissao)} · NF {n.nota}
                    {n.serie ? `/${n.serie}` : ""} · {n.qtd === null ? "quantidade ilegível" : dec(n.qtd)}{venda ? ` (acum. ${dec(acumulado)})` : ""}
                    {n.natureza ? ` · ${n.natureza}` : ""}
                    {n.embarque ? ` · emb. ${n.embarque}` : ""}
                    {!venda ? <span className="text-amber-700 dark:text-amber-400"> não é venda (remessa, amostra, bonificação): fora da conta</span> : null}
                    {venda && v.notaDoPrazo === n.emissao && v.notaDoPrazo !== v.primeiraNota ? <span className="text-teal-700 dark:text-teal-400"> julgou o prazo</span> : null}
                    {venda && v.limite && n.emissao > v.limite ? <span className="text-rose-600"> depois do limite</span> : null}
                  </li>
                );
              })}
          </ul>
        )}
      </div>
      <div className="space-y-1">
        <p className="font-semibold">A OP do elo</p>
        {l.familia === "711" ? (
          <p className="text-slate-400">Revenda: o 711 não vira ordem de produção.</p>
        ) : !l.elos.length ? (
          <p className="text-slate-400">Sem elo: ninguém vinculou este item a uma OP na Carteira ou na Expedição, e o Rastrear não o achou (o ERP não liga pedido a OP desde 2025).</p>
        ) : (
          <ul className="space-y-1">
            {l.elos.map((e) => {
              const op = l.opsDoElo.find((x) => x.op === e.op);
              return (
                <li key={e.op}>
                  <span className="font-mono">OP {e.op}</span>, pelo {FONTE_DO_ELO[e.fonte] ?? e.fonte}
                  {e.pecas !== null ? ` (${dec(e.pecas)} pç)` : ""}
                  {e.forca ? ` (força ${e.forca})` : ""}
                  {!op || "fora" in op ? (
                    <div className="text-slate-400">Fora do retrato da produção (400 dias de OPs de produto acabado).</div>
                  ) : (
                    <div className="text-slate-500 dark:text-slate-400">
                      {op.estado || "sem estado"}; início {dataCurta(op.inicio, "sem dado")}; pronto (1ª entrada fora do CQ) {dataCurta(op.pronto, "sem dado")}; fim real {dataCurta(op.fimReal, "sem dado")}; prazo do ERP {dataCurta(op.prazoErp, "sem dado")}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

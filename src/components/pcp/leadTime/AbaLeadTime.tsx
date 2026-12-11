"use client";

import { useCallback, useState } from "react";
import { Carregando, SemAcesso, botao } from "@/components/ui/base";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { usePapel } from "@/lib/perfil/usePapel";
import { MIGRACAO_DOS_DESCONSIDERADOS } from "@/lib/leadTime/desconsiderados";
import {
  BarraDoPeriodo,
  CLIENTE_PADRAO,
  Escolha,
  PRODUCAO_PADRAO,
  escopoValido,
  hojeLocal,
  periodoValido,
  useClientesDesconsiderados,
  type DesconsideradosNaTela,
  type EscopoDoLeadTime,
  type OpcoesDaProducaoNaTela,
  type OpcoesDoClienteNaTela,
  type PeriodoDoLeadTime,
} from "./comum";
import VisaoGeral from "./VisaoGeral";
import ClientesDoLeadTime from "./ClientesDoLeadTime";
import PedidosDoLeadTime from "./PedidosDoLeadTime";
import OpsDoLeadTime from "./OpsDoLeadTime";
import DistribuicaoDoLeadTime from "./DistribuicaoDoLeadTime";
import QualidadeDoDado from "./QualidadeDoDado";
import ReconciliacaoComAControladoria from "./ReconciliacaoComAControladoria";
import RegrasDoLeadTime from "./RegrasDoLeadTime";

export const ABAS_DO_LEAD_TIME = [
  { id: "clientes", rotulo: "Por cliente", explica: "Cada cliente separado: quanto foi entregue no prazo e quanto atrasou, o histórico e o tempo médio de cada item. É aqui que se vê qual cliente precisa de atenção, em vez de uma média única que mistura todos." },
  { id: "geral", rotulo: "Visão geral", explica: "A entrega ao cliente e o cumprimento da produção lado a lado, com a tendência dos últimos 12 meses." },
  { id: "pedidos", rotulo: "Pedidos", explica: "Item a item: as datas prometidas e realizadas, a nota fiscal e a OP de cada um." },
  { id: "ops", rotulo: "OPs", explica: "OP a OP: as datas do PCP, as renegociações, o fim real, as quantidades e as duas réguas." },
  { id: "distribuicao", rotulo: "Distribuição", explica: "Os trechos do lead time em dias corridos e úteis, e o lead time × carteira." },
  { id: "qualidade", rotulo: "Qualidade do dado", explica: "O que faz o número não merecer confiança, quanto pesa e o que muda." },
  { id: "reconciliacao", rotulo: "Reconciliação", explica: "A planilha do indicador oficial do mês, OP a OP, contra a réplica da plataforma." },
  { id: "regras", rotulo: "Regras", explica: "As definições de cada régua, os padrões a confirmar e o calendário de feriados." },
] as const;
export type AbaDoLeadTime = (typeof ABAS_DO_LEAD_TIME)[number]["id"];

export const abaValida = (v: string | null | undefined): AbaDoLeadTime =>
  (ABAS_DO_LEAD_TIME.find((a) => a.id === v)?.id ?? "clientes") as AbaDoLeadTime;

export type Navegar = (aba: AbaDoLeadTime, filtro?: Record<string, string>) => void;

export interface PropsDaSubAba {
  producao: OpcoesDaProducaoNaTela;
  cliente: OpcoesDoClienteNaTela;
  navegar: Navegar;

  filtro: Record<string, string>;
  hoje: string;

  periodo: PeriodoDoLeadTime;

  escopo: EscopoDoLeadTime;

  desconsiderados: DesconsideradosNaTela;
}

export default function AbaLeadTime({
  abaInicial,
  periodoInicial,
  escopoInicial,
}: {
  abaInicial?: string;
  periodoInicial?: { de?: string; ate?: string; periodo?: string };
  escopoInicial?: string;
}) {

  const doPcp = useAcessoDaTela("pcp.leadTime", ["admin", "gestor", "pcp"]);
  const doComercial = useAcessoDaTela("comercial.leadTime", ["admin", "gestor", "pcp"]);
  const acesso = { carregado: doPcp.carregado && doComercial.carregado, podeVer: doPcp.podeVer || doComercial.podeVer };
  const [aba, setAba] = useState<AbaDoLeadTime>(abaValida(abaInicial));
  const [filtro, setFiltro] = useState<{ chave: number; valores: Record<string, string> }>({ chave: 0, valores: {} });
  const [producao, setProducao] = useState<OpcoesDaProducaoNaTela>(PRODUCAO_PADRAO);
  const [cliente, setCliente] = useState<OpcoesDoClienteNaTela>(CLIENTE_PADRAO);
  const [hoje] = useState(hojeLocal);
  const [periodo, setPeriodo] = useState<PeriodoDoLeadTime>(() => periodoValido(periodoInicial));
  const [escopo, setEscopo] = useState<EscopoDoLeadTime>(() => escopoValido(escopoInicial));

  const desconsiderados = useClientesDesconsiderados(doPcp.podeEditar);
  const { papel } = usePapel();

  const mudarPeriodo = useCallback((p: PeriodoDoLeadTime) => {
    setPeriodo(p);
    try {
      const u = new URL(window.location.href);
      const pares: [string, string][] = [["de", p.de], ["ate", p.ate], ["periodo", (p.de || p.ate) && p.por !== "pedido" ? p.por : ""]];
      for (const [k, v] of pares) {
        if (v) u.searchParams.set(k, v);
        else u.searchParams.delete(k);
      }
      window.history.replaceState(null, "", u.toString());
    } catch {

    }
  }, []);

  const mudarEscopo = useCallback((e: EscopoDoLeadTime) => {
    setEscopo(e);
    try {
      const u = new URL(window.location.href);
      if (e === "tudo") u.searchParams.set("escopo", e);
      else u.searchParams.delete("escopo");
      window.history.replaceState(null, "", u.toString());
    } catch {

    }
  }, []);

  const navegar = useCallback<Navegar>((destino, valores) => {
    setAba(destino);
    setFiltro((f) => ({ chave: f.chave + 1, valores: valores ?? {} }));

    try {
      const u = new URL(window.location.href);
      u.searchParams.set("aba", destino);
      window.history.replaceState(null, "", u.toString());
    } catch {

    }
    window.scrollTo?.({ top: 0 });
  }, []);

  if (!acesso.carregado) return <Carregando oQue="o seu acesso" />;
  if (!acesso.podeVer) return <SemAcesso deQuem="do PCP (lead time), e o Comercial também a vê" />;

  const props: PropsDaSubAba = { producao, cliente, navegar, filtro: filtro.valores, hoje, periodo, escopo, desconsiderados };
  const quantosFora = desconsiderados.clientes.length;
  const ajustados =
    JSON.stringify(producao) !== JSON.stringify(PRODUCAO_PADRAO) || JSON.stringify(cliente) !== JSON.stringify(CLIENTE_PADRAO);
  const comAjustes = false as boolean;

  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-1.5" aria-label="Sub-abas do lead time">
        {ABAS_DO_LEAD_TIME.filter((a) => a.id === "clientes" || a.id === "geral" || a.id === "pedidos").map((a) => (
          <button
            key={a.id}
            type="button"
            title={a.explica}
            onClick={() => navegar(a.id)}
            className={`rounded-md border px-3 py-1.5 text-sm transition ${
              aba === a.id
                ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {a.rotulo}
          </button>
        ))}
      </nav>
      <p className="text-xs text-slate-500 dark:text-slate-400">{ABAS_DO_LEAD_TIME.find((a) => a.id === aba)?.explica}</p>

      {false && quantosFora > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          <button type="button" className="font-medium underline" onClick={() => navegar("regras")}>
            {quantosFora} {quantosFora === 1 ? "cliente desconsiderado" : "clientes desconsiderados"} (ver Regras)
          </button>
          : fora de todas as contas do cliente. As contas da OP continuam com todos, porque a OP do ERP não carrega o cliente.
        </p>
      )}
      {papel === "admin" && desconsiderados.semTabela && (aba === "clientes" || aba === "regras") && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Falta rodar a migração <code className="font-mono">{MIGRACAO_DOS_DESCONSIDERADOS}</code>: até lá, nenhum cliente pode ser desconsiderado.
        </p>
      )}

      {aba !== "regras" && (
        <BarraDoPeriodo periodo={periodo} mudar={mudarPeriodo} hoje={hoje} escopo={escopo} mudarEscopo={mudarEscopo} escopoVale={aba !== "ops" && aba !== "reconciliacao"} />
      )}

      {comAjustes && (
        <details className="rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800" open={ajustados}>
          <summary className="cursor-pointer select-none text-xs font-medium text-slate-600 dark:text-slate-300">
            Ajustes das réguas {ajustados ? "(fora do padrão: os números abaixo usam estes ajustes)" : "(no padrão)"}
          </summary>
          <div className="mt-2 grid gap-3 lg:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Produção (OP), régua corrigida</p>
              <Escolha rotulo="no prazo contra a" valor={producao.dataPcp} mudar={(v) => setProducao((o) => ({ ...o, dataPcp: v }))} opcoes={[
                { id: "primeira", rotulo: "primeira data do PCP", title: "A data que o PCP deu antes de qualquer troca: mede o compromisso original." },
                { id: "ultima", rotulo: "última data do PCP", title: "A data reescrita até o fim, a mesma da planilha do indicador oficial." },
              ]} />
              <Escolha rotulo="lote parcial" valor={producao.loteParcial ? "sim" : "nao"} mudar={(v) => setProducao((o) => ({ ...o, loteParcial: v === "sim" }))} opcoes={[{ id: "sim", rotulo: "entra" }, { id: "nao", rotulo: "fica fora" }]} />
              <Escolha rotulo="OP abaixo de 50 pç" valor={producao.pequenas ? "sim" : "nao"} mudar={(v) => setProducao((o) => ({ ...o, pequenas: v === "sim" }))} opcoes={[{ id: "sim", rotulo: "entra" }, { id: "nao", rotulo: "fica fora" }]} />
              <Escolha rotulo="aprovada" valor={producao.aprovadaPor} mudar={(v) => setProducao((o) => ({ ...o, aprovadaPor: v }))} opcoes={[
                { id: "ti", rotulo: "produzida − refugada (ERP)", title: "ti_ord-prod: produzida menos refugada. A candidata principal à Qtd. Prod Ap da planilha." },
                { id: "refugo_operacao", rotulo: "produzida − refugo das operações" },
                { id: "estoque", rotulo: "aprovada pelo estoque" },
                { id: "produzida", rotulo: "produzida (com refugo)" },
              ]} />
              <Escolha rotulo="parada geral da fábrica" valor={producao.paradas ? "sim" : "nao"} mudar={(v) => setProducao((o) => ({ ...o, paradas: v === "sim" }))} opcoes={[{ id: "nao", rotulo: "conta como dia útil" }, { id: "sim", rotulo: "não conta" }]} />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Cliente (item de pedido)</p>
              <Escolha rotulo="data comprometida" valor={cliente.data} mudar={(v) => setCliente((o) => ({ ...o, data: v }))} opcoes={[
                { id: "atual", rotulo: "a atual do pedido", title: "[Data Entrega Item], renegociação incluída." },
                { id: "original", rotulo: "Data Entrada Origem (a confirmar)", title: "A candidata a data original da promessa: a Qualidade do dado mostra se ela se comporta como uma." },
                { id: "prazo_cliente", rotulo: "o prazo do cliente", title: "A implantação do pedido mais os dias corridos que o cliente quer (o cadastro dele, na sub-aba Clientes). Cliente sem prazo cadastrado fica na data do pedido." },
              ]} />
              <Escolha rotulo="no prazo pela" valor={cliente.nota} mudar={(v) => setCliente((o) => ({ ...o, nota: v }))} opcoes={[
                { id: "ultima", rotulo: "nota que completou o item (terminou de sair)", title: "A nota que fez o faturado alcançar o mínimo aceito. A nota de complemento ou reposição que sai depois de o item estar completo não atrasa o item. Sem essa nota (o ERP deu o item como saído sem alcançar o mínimo), vale a última nota. Só nota de venda conta." },
                { id: "primeira", rotulo: "primeira nota (começou a sair)", title: "A primeira nota de venda do item: começou a receber. É o número das telas antigas." },
              ]} />
              <Escolha rotulo="faturar acima do máximo" valor={cliente.maximo ? "sim" : "nao"} mudar={(v) => setCliente((o) => ({ ...o, maximo: v === "sim" }))} opcoes={[{ id: "sim", rotulo: "reprova o completo" }, { id: "nao", rotulo: "não reprova" }]} />
              <Escolha rotulo="parada geral da fábrica" valor={cliente.paradas ? "sim" : "nao"} mudar={(v) => setCliente((o) => ({ ...o, paradas: v === "sim" }))} opcoes={[{ id: "nao", rotulo: "conta como dia útil" }, { id: "sim", rotulo: "não conta" }]} />

              <Escolha
                rotulo="item que saiu em até 1 dia útil (estoque)"
                valor={cliente.estoque ? "conta" : "fora"}
                mudar={(v) => setCliente((o) => ({ ...o, estoque: v === "conta" }))}
                opcoes={[
                  { id: "conta", rotulo: "conta no lead time" },
                  { id: "fora", rotulo: "fica fora do lead time", title: "Quase certamente já estava pronto. Fora, o lead time mede o tempo de produzir para o pedido. Só o lead time muda; prazo, completo e OTIF continuam contando o item." },
                ]}
              />
            </div>
          </div>
          {ajustados && (
            <button type="button" onClick={() => { setProducao(PRODUCAO_PADRAO); setCliente(CLIENTE_PADRAO); }} className={`mt-2 ${botao("calmo", "pequeno")}`}>
              voltar ao padrão
            </button>
          )}
        </details>
      )}

      <div key={`${aba}-${filtro.chave}`}>
        {aba === "geral" && <VisaoGeral {...props} />}
        {aba === "clientes" && <ClientesDoLeadTime {...props} />}
        {aba === "pedidos" && <PedidosDoLeadTime {...props} />}
        {aba === "ops" && <OpsDoLeadTime {...props} />}
        {aba === "distribuicao" && <DistribuicaoDoLeadTime {...props} />}
        {aba === "qualidade" && <QualidadeDoDado {...props} />}
        {aba === "reconciliacao" && <ReconciliacaoComAControladoria {...props} />}
        {aba === "regras" && <RegrasDoLeadTime {...props} />}
      </div>
    </div>
  );
}

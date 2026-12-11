"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CorpoEntregasProximas } from "@/app/api/pcp/entregas-proximas/route";
import type { DiaDaEntrega, EntregaProxima, OpDaEntrega, TipoDaAcao } from "@/lib/pcp/entregasProximas";
import { baixarPlanilha } from "@/lib/pcp/exportarPlanilha";
import { useOrdemDasColunas } from "@/lib/ui/ordemDasColunas";
import { Aviso, Carregando, ThOrdenavel } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import JanelaDaOp, { NumeroDaOp } from "@/components/comercial/JanelaDaOp";
import { ChipsDoComercial } from "@/components/comercial/ComercialDoItem";
import { useDoComercial } from "@/lib/comercial/useDoComercial";
import type { DoComercial } from "@/lib/comercial/anotacoes";
import { BotaoTirar, ListaDosTirados } from "@/components/pcp/TirarDaLista";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useMeuNome } from "@/lib/perfil/useMeuNome";

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
const m = (n: number) => `${fmt(n)} pç`;
const brDia = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");
const comSemana = (iso: string) => `${SEMANA[new Date(`${iso.slice(0, 10)}T12:00:00`).getDay()]} ${brDia(iso)}`;
const brQuando = (q: string | null | undefined) => (!q ? "—" : q.length > 10 ? `${comSemana(q)} ${q.slice(11, 16)}` : comSemana(q));

const local = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const NOME_DO_DIA: Record<DiaDaEntrega, string> = { atrasada: "Atrasadas", hoje: "Hoje", d1: "Próximo dia útil", d2: "Dia útil seguinte", cliente_antes: "Cliente espera antes" };
const ORDEM_DO_DIA: Record<DiaDaEntrega, number> = { atrasada: 0, hoje: 1, d1: 2, d2: 3, cliente_antes: 4 };
const ROTULO_DA_ACAO: Record<TipoDaAcao, string> = {
  faturar: "no estoque",
  no_prazo: "no prazo",
  apertado: "apertado",
  vai_atrasar: "vai atrasar",
  sequenciar: "sem previsão",
  abrir_op: "sem OP",
  falta_pouco: "falta pouco",
  conferir: "conferir OP",
  depois_do_cliente: "depois do cliente",
};

const COR_DA_ACAO: Record<TipoDaAcao, string> = {
  faturar: "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300",
  no_prazo: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  apertado: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
  vai_atrasar: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300",
  sequenciar: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300",
  abrir_op: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300",
  falta_pouco: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
  conferir: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
  depois_do_cliente: "bg-violet-50 text-violet-800 dark:bg-violet-500/10 dark:text-violet-300",
};

const URGENCIA: Record<TipoDaAcao, number> = { abrir_op: 0, sequenciar: 1, vai_atrasar: 2, conferir: 3, depois_do_cliente: 4, falta_pouco: 5, apertado: 6, no_prazo: 7, faturar: 8 };

type Filtro = "todas" | "acao" | "cliente" | "conferir" | "falta_pouco" | "apertado" | "no_prazo" | "faturar";
const FILTROS: { id: Filtro; nome: string; tipos: TipoDaAcao[] | null; explica: string }[] = [
  { id: "todas", nome: "tudo", tipos: null, explica: "" },
  { id: "acao", nome: "precisam de ação", tipos: ["abrir_op", "sequenciar", "vai_atrasar"], explica: "Sem OP, OP sem previsão, ou fica pronto depois do compromisso da produção." },
  { id: "cliente", nome: "depois do que o cliente espera", tipos: ["depois_do_cliente"], explica: "Dentro do compromisso da produção, mas depois do faturamento que o cliente espera: antecipar se a programação permitir." },
  { id: "conferir", nome: "conferir OP", tipos: ["conferir"], explica: "A OP já devia estar pronta e segue aberta no ERP, fora da programação." },
  { id: "falta_pouco", nome: "falta pouco", tipos: ["falta_pouco"], explica: "Falta peça sem OP nem estoque, mas dentro do que o cliente aceita receber a menos (o cadastro de tolerância; sem cadastro, 5%)." },
  { id: "apertado", nome: "apertadas", tipos: ["apertado"], explica: "Ficam prontas no próprio dia do compromisso da produção." },
  { id: "no_prazo", nome: "no prazo", tipos: ["no_prazo"], explica: "Ficam prontas antes do compromisso e do faturamento." },
];

type Linha = EntregaProxima & {
  ordemDoDia: number;
  urgencia: number;

  dataDaOp: string | null;

  prontaEm: string | null;
  opPrincipal: string;
};

function paraLinha(e: EntregaProxima): Linha {
  const datas = e.ops.map((o) => o.prometidaPelaProducao).filter((d): d is string => !!d).sort();
  const prontas = e.ops.map((o) => o.prontaEm).filter((d): d is string => !!d).sort();
  return {
    ...e,
    ordemDoDia: ORDEM_DO_DIA[e.dia],
    urgencia: URGENCIA[e.acao.tipo],
    dataDaOp: datas[0] ?? null,
    prontaEm: prontas[prontas.length - 1] ?? null,
    opPrincipal: e.ops[0]?.op ?? "",
  };
}

function OndeEsta({ o }: { o: OpDaEntrega }) {
  const w = o.onde;
  if (w.tipo === "em_maquina") return <span className="font-medium text-sky-700 dark:text-sky-300">na {w.maquina} até {brQuando(w.ate)}</span>;
  if (w.tipo === "proxima") return <span>próxima: {w.maquina}, {brQuando(w.quando)}</span>;
  if (w.tipo === "revisao") return <span>só revisão, até {brQuando(w.ate)}</span>;
  if (w.tipo === "plano_ja_terminou") return <span className="text-amber-700 dark:text-amber-400" title="O plano dá a OP como terminada, mas ela segue aberta no ERP: falta apontar ou revisar.">plano terminou: conferir apontamento</span>;
  return <span className="text-slate-400" title="A OP não está na programação importada: a data vem do término no ERP.">fora da programação</span>;
}

function Cartao({ titulo, pecas, itens, pedidos, nota, alerta, tom, ativo, aoClicar }: { titulo: string; pecas: number; itens: number; pedidos: number; nota?: string; alerta?: string; tom: "neutro" | "vermelho" | "violeta"; ativo: boolean; aoClicar: () => void }) {
  const cor = { neutro: "text-slate-900 dark:text-slate-100", vermelho: "text-rose-700 dark:text-rose-400", violeta: "text-violet-700 dark:text-violet-300" }[tom];
  return (
    <button
      type="button"
      onClick={aoClicar}
      aria-pressed={ativo}
      title={ativo ? "Clique de novo para ver todos os dias" : "Mostrar só este dia"}
      className={`rounded-lg border bg-white px-4 py-3 text-left shadow-sm transition dark:bg-slate-950 ${
        ativo ? "border-teal-500 ring-2 ring-teal-500/30" : "border-slate-200 hover:border-slate-400 dark:border-slate-800 dark:hover:border-slate-600"
      }`}
    >
      <p className="text-xs uppercase tracking-wide text-slate-400">{titulo}</p>
      <p className={`mt-0.5 text-2xl font-semibold ${itens ? cor : "text-slate-900 dark:text-slate-100"}`}>
        {fmt(pecas)} <span className="text-sm font-normal text-slate-400">pç</span>
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {itens} {itens === 1 ? "item" : "itens"} · {pedidos} {pedidos === 1 ? "pedido" : "pedidos"}
        {nota ? ` · ${nota}` : ""}
      </p>
      {alerta && <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{alerta}</p>}
    </button>
  );
}

type Coluna = { id: string; rotulo: string; titulo?: string; direita?: boolean; texto?: boolean; valor: (l: Linha) => string | number | null; celula: (l: Linha, ctx: { abrirOp: (op: string) => void; dc: DoComercial | null }) => ReactNode };

const COLUNAS: Coluna[] = [
  {
    id: "dia",
    rotulo: "Dia",
    titulo: "Atrasada, hoje, os dois próximos dias úteis, ou o cliente espera antes do compromisso.",
    valor: (l) => l.ordemDoDia,
    celula: (l) => (
      <span className={l.dia === "atrasada" ? "font-medium text-rose-600 dark:text-rose-400" : l.dia === "cliente_antes" ? "text-violet-700 dark:text-violet-300" : "text-slate-600 dark:text-slate-300"}>
        {l.dia === "atrasada" ? "atrasada" : l.dia === "cliente_antes" ? "cliente antes" : comSemana(l.compromisso)}
      </span>
    ),
  },
  {
    id: "situacao",
    rotulo: "Situação",
    titulo: "Do mais urgente (sem OP) ao mais tranquilo (no estoque). Passe o mouse para ler o que fazer.",
    valor: (l) => l.urgencia,
    celula: (l) => (
      <span className={`whitespace-nowrap rounded px-1.5 py-0.5 font-medium ${COR_DA_ACAO[l.acao.tipo]}`} title={l.acao.texto}>
        {ROTULO_DA_ACAO[l.acao.tipo]}
      </span>
    ),
  },
  {
    id: "compromisso",
    rotulo: "Compromisso",
    titulo: "A data que a produção prometeu: a mais tarde das OPs que cobrem o item (a da programação, senão o término no ERP). Decide o dia e a urgência.",
    valor: (l) => l.compromisso,
    celula: (l) => (
      <span className={l.dia === "atrasada" ? "font-medium text-rose-600 dark:text-rose-400" : "text-slate-700 dark:text-slate-200"} title={l.origemDoCompromisso === "faturamento" ? "sem OP: vale o faturamento" : undefined}>
        {comSemana(l.compromisso)}
        {l.origemDoCompromisso === "faturamento" && <span className="text-slate-400">*</span>}
      </span>
    ),
  },
  {
    id: "faturamento",
    rotulo: "Faturamento",
    titulo: "Quando o cliente espera a nota: a entrega do item do pedido no ERP. O alvo para ajustar a programação.",
    valor: (l) => l.faturamento,
    celula: (l) => (
      <span className={l.faturamento < l.compromisso ? "font-medium text-violet-700 dark:text-violet-300" : "text-slate-600 dark:text-slate-300"} title={l.faturamento < l.compromisso ? "o cliente espera antes do compromisso da produção" : undefined}>
        {comSemana(l.faturamento)}
      </span>
    ),
  },
  {
    id: "cliente",
    rotulo: "Cliente",
    texto: true,
    valor: (l) => l.cliente,
    celula: (l, { dc }) => (
      <>
        <span className="text-slate-700 dark:text-slate-200">{l.cliente}</span>
        <ChipsDoComercial chave={l.chave} entrega={l.faturamento} dc={dc} compacto />
      </>
    ),
  },
  {
    id: "pedido",
    rotulo: "Pedido",
    texto: true,
    valor: (l) => `${l.pedido}/${String(l.sequencia).padStart(4, "0")}`,
    celula: (l) => (
      <span className="font-mono text-slate-600 dark:text-slate-300">
        {l.pedido}/{l.sequencia}
      </span>
    ),
  },
  {
    id: "item",
    rotulo: "Item",
    texto: true,
    valor: (l) => l.descricao || l.item,
    celula: (l) => (
      <span className="block max-w-[18rem] truncate text-sm text-slate-800 dark:text-slate-100" title={`${l.item} · ${l.descricao}`}>
        {l.descricao || l.item}
        <span className="ml-1 font-mono text-[10px] text-slate-400">{l.item}</span>
      </span>
    ),
  },
  {
    id: "pendente",
    rotulo: "Pendente",
    direita: true,
    titulo: "O que falta faturar do item. Embaixo: quanto já está no estoque e quanto não tem OP nem estoque.",
    valor: (l) => l.pendente,
    celula: (l) => (
      <span className="whitespace-nowrap text-sm tabular-nums text-slate-800 dark:text-slate-100">
        {fmt(l.pendente)}
        {(l.emEstoque > 0 || l.descoberto > 0) && (
          <span className="block text-[11px]">
            {l.emEstoque > 0 && <span className="text-emerald-700 dark:text-emerald-400">{fmt(l.emEstoque)} estoque</span>}
            {l.emEstoque > 0 && l.descoberto > 0 && " · "}
            {l.descoberto > 0 && <span className="font-medium text-rose-700 dark:text-rose-400">{fmt(l.descoberto)} sem OP</span>}
          </span>
        )}
      </span>
    ),
  },
  {
    id: "op",
    rotulo: "OP",
    titulo: "As OPs que cobrem o item, com as peças para este pedido.",
    valor: (l) => l.opPrincipal || null,
    celula: (l, { abrirOp }) =>
      l.ops.length === 0 ? (
        <span className="text-slate-400">{l.emEstoque >= l.pendente ? "estoque" : "nenhuma"}</span>
      ) : (
        <span className="flex flex-col gap-0.5">
          {l.ops.map((o) => (
            <span key={o.op} className="whitespace-nowrap font-mono" title={`${m(o.pecas)} para este pedido${o.saldoDaOp !== null ? ` · saldo da OP ${m(o.saldoDaOp)}` : ""}${o.origem === "estimativa" ? " · vínculo estimado (a OP que termina primeiro atende o pedido que entrou primeiro)" : ""}`}>
              <NumeroDaOp op={o.op} abrir={abrirOp}>{o.op}</NumeroDaOp>
              {l.ops.length > 1 && <span className="ml-1 font-sans text-slate-400">{fmt(o.pecas)}</span>}
              {o.origem === "estimativa" && <span className="ml-0.5 font-sans text-slate-400">~</span>}
            </span>
          ))}
        </span>
      ),
  },
  {
    id: "dataDaOp",
    rotulo: "Data da OP",
    titulo: "A data da OP na programação (a que o PCP renegocia), ou o término dela no ERP quando não está programada.",
    valor: (l) => l.dataDaOp,
    celula: (l) => (
      <span className="flex flex-col gap-0.5">
        {l.ops.map((o) => (
          <span key={o.op} className={o.prometidaDepoisDoFaturamento ? "font-medium text-violet-700 dark:text-violet-300" : "text-slate-600 dark:text-slate-300"} title={o.prometidaDepoisDoFaturamento ? "depois do faturamento que o cliente espera" : undefined}>
            {o.prometidaPelaProducao ? comSemana(o.prometidaPelaProducao) : "—"}
          </span>
        ))}
      </span>
    ),
  },
  {
    id: "onde",
    rotulo: "Onde está",
    texto: true,
    valor: (l) => (l.ops[0] ? l.ops[0].onde.tipo : null),
    celula: (l) => (
      <span className="flex flex-col gap-0.5 text-slate-600 dark:text-slate-300">
        {l.ops.map((o) => (
          <span key={o.op} title={o.etapas.length ? o.etapas.map((x) => `${x.maquina}: ${brQuando(x.inicio)} a ${brQuando(x.fim)}`).join("\n") : undefined}>
            <OndeEsta o={o} />
          </span>
        ))}
      </span>
    ),
  },
  {
    id: "pronta",
    rotulo: "Pronta",
    titulo: "Saída da revisão final pelo plano das máquinas (a mais tarde das OPs do item).",
    valor: (l) => l.prontaEm,
    celula: (l) => (
      <span className="flex flex-col gap-0.5">
        {l.ops.map((o) => (
          <span
            key={o.op}
            className={`whitespace-nowrap tabular-nums ${o.atrasaCompromisso ? "font-medium text-rose-700 dark:text-rose-400" : o.depoisDoFaturamento ? "font-medium text-violet-700 dark:text-violet-300" : "text-slate-600 dark:text-slate-300"}`}
            title={o.fonte === "erp" ? "término do ERP (a OP não está no plano)" : undefined}
          >
            {brQuando(o.prontaEm)}
            {o.fonte === "erp" && <span className="text-slate-400">*</span>}
          </span>
        ))}
      </span>
    ),
  },
  {
    id: "fazer",
    rotulo: "O que fazer",
    texto: true,
    valor: (l) => l.acao.texto,
    celula: (l) => (
      <span className="block max-w-[22rem] truncate text-slate-500 dark:text-slate-400" title={l.acao.texto}>
        {l.acao.texto}
      </span>
    ),
  },
];

export default function EntregasProximas() {
  const [dado, setDado] = useState<CorpoEntregasProximas | null>(null);
  const [lendo, setLendo] = useState(false);
  const [dia, setDia] = useState<DiaDaEntrega | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [opAberta, setOpAberta] = useState<string | null>(null);
  const [arrumando, setArrumando] = useState(false);
  const colunas = useOrdemDasColunas("pcp.entregas-proximas", COLUNAS.map((c) => c.id));
  const naOrdem = useMemo(() => colunas.ordem.map((id) => COLUNAS.find((c) => c.id === id)).filter((c): c is Coluna => !!c), [colunas.ordem]);

  const { dc } = useDoComercial();

  const acesso = useAcessoDaTela("pcp.carteira", []);
  const { nome } = useMeuNome();

  const carregar = useCallback(async () => {
    setLendo(true);
    try {
      const r = await fetch("/api/pcp/entregas-proximas", { cache: "no-store" });
      const j = (await r.json()) as CorpoEntregasProximas & { erro?: string };
      setDado(r.ok ? j : { ok: false, mensagem: j.erro ?? `A rota respondeu ${r.status}.` });
    } catch (e) {
      setDado({ ok: false, mensagem: `Não consegui falar com a rota: ${(e as Error).message}` });
    }
    setLendo(false);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void carregar();
  }, [carregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const linhas = useMemo(() => (dado?.ok ? dado.entregas.map(paraLinha) : []), [dado]);
  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const tipos = FILTROS.find((f) => f.id === filtro)?.tipos ?? null;
    return linhas.filter(
      (e) =>
        (!dia || e.dia === dia) &&
        (!tipos || tipos.includes(e.acao.tipo)) &&
        (!q || [e.cliente, e.pedido, e.item, e.descricao, ...e.ops.map((o) => o.op), ...e.ops.flatMap((o) => o.etapas.map((x) => x.maquina))].join(" ").toLowerCase().includes(q))
    );
  }, [linhas, dia, filtro, busca]);

  if (!dado) return <Carregando oQue="as entregas dos próximos dias" />;
  if (!dado.ok) return <Aviso tom="ruim" texto={dado.mensagem} />;
  const podeTirar = acesso.podeEditar && dado.podeTirar === true;

  async function exportar() {
    await baixarPlanilha(
      `Entregas hoje + 2 dias ${dado?.ok ? dado.dias.hoje : ""}`,
      ["Dia", "Compromisso da produção", "Faturamento (cliente)", "Cliente", "Pedido", "Seq", "Item", "Descrição", "Pendente (pç)", "No estoque (pç)", "Em OP (pç)", "Sem OP (pç)", "OP", "Peças da OP", "Prometida pela produção", "Onde está", "Pronta (plano)", "Situação", "O que fazer"],
      visiveis.flatMap((e) =>
        (e.ops.length ? e.ops : [null]).map((o) => [
          NOME_DO_DIA[e.dia],
          new Date(`${e.compromisso}T12:00:00`),
          new Date(`${e.faturamento}T12:00:00`),
          e.cliente,
          e.pedido,
          e.sequencia,
          e.item,
          e.descricao,
          Math.round(e.pendente),
          Math.round(e.emEstoque),
          Math.round(e.emProducao),
          Math.round(e.descoberto),
          o?.op ?? "",
          o ? Math.round(o.pecas) : null,
          o?.prometidaPelaProducao ? new Date(`${o.prometidaPelaProducao}T12:00:00`) : null,
          o ? (o.onde.tipo === "em_maquina" ? `na ${o.onde.maquina}` : o.onde.tipo === "proxima" ? `próxima: ${o.onde.maquina}` : o.onde.tipo === "revisao" ? "revisão" : o.onde.tipo === "plano_ja_terminou" ? "plano terminou" : "fora da programação") : "",
          o?.prontaEm ? brQuando(o.prontaEm) : "",
          ROTULO_DA_ACAO[e.acao.tipo],
          e.acao.texto,
        ])
      ),
      "Entregas"
    );
  }

  const contagem = (f: (typeof FILTROS)[number]) => linhas.filter((e) => (!dia || e.dia === dia) && (!f.tipos || f.tipos.includes(e.acao.tipo))).length;

  return (
    <div className="space-y-5">
      <p className="text-xs text-slate-400">
        Só a venda direta. <strong>Compromisso</strong> é a data que a produção prometeu (decide o dia e a urgência); <strong>faturamento</strong> é quando o
        cliente espera a nota (o alvo para ajustar a programação). Pronta = saída da revisão final pelo plano das máquinas. Carteira lida{" "}
        {brQuando(local(dado.lidoEm))}
        {dado.carteiraVencida ? " (leitura antiga)" : ""} · programação importada {brQuando(local(dado.planoImportadoEm))}.{" "}
        <button type="button" onClick={() => void carregar()} disabled={lendo} className="font-medium text-teal-700 hover:underline disabled:opacity-50 dark:text-teal-400">
          {lendo ? "relendo…" : "reler"}
        </button>
      </p>
      {dado.semPlano && <Aviso tom="atencao" texto="Sem programação importada: as previsões vêm só do término do ERP, e a tela não sabe em que máquina cada OP está." />}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-5">
        {dado.resumo.map((r) => {
          const problemas = [r.vaoAtrasar ? `${r.vaoAtrasar} vão atrasar` : "", r.semCobertura ? `${r.semCobertura} sem OP` : "", r.conferir ? `${r.conferir} conferir OP` : ""].filter(Boolean).join(" · ");
          return (
            <Cartao
              key={r.dia}
              titulo={`${NOME_DO_DIA[r.dia]}${r.data ? ` · ${comSemana(r.data)}` : ""}`}
              pecas={r.pecas}
              itens={r.itens}
              pedidos={r.pedidos}
              alerta={problemas || (r.depoisDoCliente ? `${r.depoisDoCliente} depois do cliente` : undefined)}
              tom={r.dia === "atrasada" ? "vermelho" : r.dia === "cliente_antes" ? "violeta" : "neutro"}
              ativo={dia === r.dia}
              aoClicar={() => setDia(dia === r.dia ? null : r.dia)}
            />
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="filtrar por cliente, pedido, OP, item, máquina…"
          className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <div className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              type="button"
              title={f.explica}
              onClick={() => setFiltro(f.id)}
              className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition ${
                filtro === f.id
                  ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                  : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {f.nome} <span className="text-slate-400">({contagem(f)})</span>
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-slate-400">
          {visiveis.length === linhas.length ? `${visiveis.length} itens` : `${visiveis.length} de ${linhas.length} itens`} · {m(visiveis.reduce((s, e) => s + e.pendente, 0))}
          {dia && (
            <>
              {" · só "}
              {NOME_DO_DIA[dia].toLowerCase()}{" "}
              <button type="button" onClick={() => setDia(null)} className="font-medium text-teal-700 hover:underline dark:text-teal-400">
                (todos)
              </button>
            </>
          )}
        </span>
        <button
          type="button"
          onClick={() => setArrumando((v) => !v)}
          title="Mudar a ordem das colunas desta tabela. A escolha é sua e fica neste navegador."
          className={`rounded-md border px-2.5 py-1 text-xs transition ${arrumando ? "border-teal-500 text-teal-700 dark:text-teal-400" : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"}`}
        >
          colunas{colunas.personalizada ? " ✓" : ""}
        </button>
        <button
          type="button"
          onClick={() => void exportar()}
          disabled={!visiveis.length}
          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 transition hover:border-slate-400 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Exportar para Excel
        </button>
      </div>

      {arrumando && (
        <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
            A ordem das colunas é <strong>sua</strong>: fica gravada neste navegador e não muda a tela de mais ninguém.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {naOrdem.map((c, i) => (
              <span key={c.id} className="inline-flex items-center gap-1 rounded border border-slate-300 px-1.5 py-0.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
                <button type="button" disabled={i === 0} onClick={() => colunas.mudar(c.id, -1)} title={`Mover "${c.rotulo}" para a esquerda`} className="px-0.5 text-slate-400 transition hover:text-teal-700 disabled:opacity-30 dark:hover:text-teal-400">
                  ←
                </button>
                {c.rotulo}
                <button type="button" disabled={i === naOrdem.length - 1} onClick={() => colunas.mudar(c.id, 1)} title={`Mover "${c.rotulo}" para a direita`} className="px-0.5 text-slate-400 transition hover:text-teal-700 disabled:opacity-30 dark:hover:text-teal-400">
                  →
                </button>
              </span>
            ))}
          </div>
          {colunas.personalizada && (
            <button type="button" onClick={colunas.reiniciar} className="mt-2 text-xs text-teal-700 underline decoration-dotted dark:text-teal-400">
              voltar à ordem padrão
            </button>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <Ordenavel linhas={visiveis} ordemNatural="por dia e urgência" valorDe={(l, c) => COLUNAS.find((x) => x.id === c)?.valor(l) ?? null}>
          {(o) => (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                  {naOrdem.map((c) => (
                    <ThOrdenavel key={c.id} {...o.cabecalho(c.id, !!c.texto)} alinhamento={c.direita ? "direita" : "esquerda"} className="px-3 py-2" title={c.titulo}>
                      {c.rotulo}
                    </ThOrdenavel>
                  ))}
                  {podeTirar && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((l) => (
                  <tr key={l.chave} className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800/60">
                    {naOrdem.map((c) => (
                      <td key={c.id} className={`px-3 py-1.5 text-xs ${c.direita ? "text-right" : ""}`}>
                        {c.celula(l, { abrirOp: setOpAberta, dc })}
                      </td>
                    ))}
                    {podeTirar && (
                      <td className="px-3 py-1.5">
                        <BotaoTirar linha={l} nome={nome} aoGravar={() => void carregar()} />
                      </td>
                    )}
                  </tr>
                ))}
                {o.linhas.length === 0 && (
                  <tr>
                    <td colSpan={naOrdem.length + (podeTirar ? 1 : 0)} className="px-4 py-6 text-center text-sm text-slate-400">
                      {linhas.length === 0 ? `Nenhum compromisso da venda direta de hoje a ${comSemana(dado.dias.d2)}, nem atrasado.` : "Nenhum item com esse filtro."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Ordenavel>
      </div>
      <p className="text-xs text-slate-400">
        * no compromisso: sem OP, vale o faturamento. * na pronta: término do ERP (a OP não está no plano). ~ na OP: vínculo estimado (a OP que termina
        primeiro atende o pedido que entrou primeiro; o vínculo se grava na Carteira).
        {dado.semData > 0 && ` ${dado.semData} ${dado.semData === 1 ? "item de pedido aberto está" : "itens de pedido abertos estão"} sem data de entrega no ERP e não ${dado.semData === 1 ? "aparece" : "aparecem"} aqui.`}
        {dado.noEstoque && dado.noEstoque.itens > 0 &&
          ` ${dado.noEstoque.itens} ${dado.noEstoque.itens === 1 ? "item já está inteiro" : "itens já estão inteiros"} no estoque ou separados para faturar (DOC/EXP), ${fmt(dado.noEstoque.pecas)} pç nestes dias: esses são acompanhados pela Expedição e pelo Comercial, e não aparecem aqui.`}
      </p>
      {dado.revendaSemOp && dado.revendaSemOp.itens > 0 && (
        <p className="text-xs text-slate-400">
          {dado.revendaSemOp.itens} {dado.revendaSemOp.itens === 1 ? "item de revenda sem OP ficou" : "itens de revenda sem OP ficaram"} fora, {fmt(dado.revendaSemOp.pecas)} pç: revenda sai do estoque e não é do PCP. Item 711 com OP aparece marcado para conferir.
        </p>
      )}
      <ListaDosTirados retiradas={dado.retiradas ?? []} podeEditar={podeTirar} aoMudar={() => void carregar()} />
      {opAberta && <JanelaDaOp key={opAberta} op={opAberta} aoFechar={() => setOpAberta(null)} />}
    </div>
  );
}

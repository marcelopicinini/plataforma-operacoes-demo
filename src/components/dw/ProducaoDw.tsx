"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  chaveEntrega,
  juntarSeries,
  mediaMovel,
  tendencia,
  diasParaZerar,
  saldoPorDepositoEmTexto,
  type DiaES,
} from "@/lib/dw/producao";
import { calcularCarteira, comForaDaProgramacao } from "@/lib/pcp/carteira";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import Ordenavel from "@/components/ui/Ordenavel";
import DetalheDoDia from "@/components/dw/DetalheDoDia";
import { ThOrdenavel } from "@/components/ui/base";
import JanelaDaOp, { NumeroDaOp, type ContextoDaOp } from "@/components/comercial/JanelaDaOp";
import {
  aplicarConfirmacoesDaExpedicao,
  confirmacoesDaTabela,
  confirmacoesDasLinhas,
  linhaSemConfirmacao,
  type SemConfirmacao,
} from "@/lib/comercial/vinculoDaExpedicao";

export type Resposta = {
  ok: boolean;
  geradoEm?: string;
  saiu?: { dia: string; pecas: number }[];
  entrou?: { dia: string; pecas: number; itens: number }[];
  carteira?: {
    programada: { ops: number; saldo: number };
    aSequenciar: { ops: number; saldo: number };
    bases: { ops: number; saldo: number };
    zumbis: { ops: number; saldo: number };
    zumbisLista?: { op: string; descricao: string; inicio: string; saldo: number }[];
  } | null;

  saldos?: { op: string; estado: string; qtdOrdem: number; produzida: number; saldo: number; item?: string | null }[];

  foraDaProgramacao?: { op: string; item: string; descricao: string; cliente: string; qtdOrdem: number; saldo: number; prazo: string; base?: string }[];
  semProgramacao?: boolean;
  opsNovas?: {
    op: string; inicio: string; item: string; descricao: string; qtd: number; estado: string;
  }[];
  expedicao?: {
    entrega: string; cliente: string; item: string; descricao: string;
    qtde: number; parcelas: number;

    vinculo: "confirmada" | "automatica" | "alta" | "ambigua" | "fraca" | "nenhuma" | "estoque";
    candidatas: { op: string; qtdOrdem: number; produzida: number }[];
    pronta: boolean;
    estoquePro: number | null;

    estoquePorDeposito: Record<string, number> | null;
    pedida: number;
    atendida: number;
    pedido: string;
    pedidos: number;
    opConfirmada?: string;

    confirmadaPor?: "expedicao" | "carteira";

    semConfirmacao?: SemConfirmacao;
  }[];

  vinculoAutomatico?: { ok: boolean; motivo?: string };
  liberacoes?: {
    dia: string; usuario: string; cliente: string; item: string;
    descricao: string; qtde: number; entrega: string;
  }[];
  centros?: { dia: string; centro: string; aprovado: number; refugado: number; ops: number }[];

  motivosDeRefugo?: {
    motivo: string;
    refugado: number;
    retrabalho: number;
    apontamentos: number;
    semAnotacao: number;
  }[];
  mensagem?: string;
  oQueFazer?: string;
};

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");

function Cartao({ titulo, valor, nota, tom }: { titulo: string; valor: string; nota: string; tom?: "bom" | "ruim" }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{titulo}</p>
      <p className={`mt-1 text-2xl font-semibold ${
        tom === "ruim" ? "text-red-700 dark:text-red-400"
        : tom === "bom" ? "text-teal-700 dark:text-teal-400"
        : "text-slate-900 dark:text-slate-100"}`}>{valor}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{nota}</p>
    </div>
  );
}

const PRESETS_PERIODO = [
  { rotulo: "7 dias", dias: 7 },
  { rotulo: "15 dias", dias: 15 },
  { rotulo: "30 dias", dias: 30 },
  { rotulo: "90 dias", dias: 90 },
] as const;

function diaISO(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

function FiltroPeriodo({
  de,
  ate,
  setDe,
  setAte,
}: {
  de: string;
  ate: string;
  setDe: (v: string) => void;
  setAte: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
      <label className="text-xs text-slate-500 dark:text-slate-400">
        de
        <input
          type="date"
          value={de}
          max={ate}
          onChange={(ev) => setDe(ev.target.value)}
          className="ml-1 rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </label>
      <label className="text-xs text-slate-500 dark:text-slate-400">
        até
        <input
          type="date"
          value={ate}
          min={de}
          onChange={(ev) => setAte(ev.target.value)}
          className="ml-1 rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </label>
      <span className="mx-1 text-xs text-slate-300 dark:text-slate-700">|</span>
      {PRESETS_PERIODO.map((p) => (
        <button
          key={p.dias}
          type="button"
          onClick={() => {
            setDe(diaISO(-p.dias + 1));
            setAte(diaISO(0));
          }}
          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-teal-500"
        >
          {p.rotulo}
        </button>
      ))}
      <span className="ml-auto text-xs text-slate-400">
        a rota traz 120 dias; o recorte é aqui
      </span>
    </div>
  );
}

export function EntradaSaida({ d }: { d: Resposta }) {

  const [diaAberto, setDiaAberto] = useState<string | null>(null);
  const [de, setDe] = useState(() => diaISO(-29));
  const [ate, setAte] = useState(() => diaISO(0));

  const entrou = new Map((d.entrou ?? []).map((x) => [x.dia, x.pecas]));
  const saiu = new Map((d.saiu ?? []).map((x) => [x.dia, x.pecas]));

  const serie: DiaES[] = juntarSeries(entrou, saiu).filter(
    (x) => x.dia >= de && x.dia <= ate
  );

  const mEntrou = mediaMovel(serie, "entrou", serie.length);
  const mSaiu = mediaMovel(serie, "saiu", serie.length);
  const tend = tendencia(serie, serie.length);

  const { maquinas } = useProgramacaoAtiva();
  const saldos = useMemo(() => d.saldos ?? [], [d.saldos]);
  const fora = useMemo(() => d.foraDaProgramacao ?? [], [d.foraDaProgramacao]);
  const carteiraUnica = useMemo(
    () => (maquinas.length ? calcularCarteira(comForaDaProgramacao(maquinas, fora), undefined, saldos) : null),
    [maquinas, fora, saldos]
  );
  const carteiraTotal = carteiraUnica ? carteiraUnica.saldo : 0;
  const zerar = diasParaZerar(carteiraTotal, tend);

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500 dark:text-slate-400">Entrou = pedidos implantados no ERP; saiu = o que a produção terminou; carteira = OPs abertas. Tudo lido do ERP, sem planilha.</p>

      <FiltroPeriodo de={de} ate={ate} setDe={setDe} setAte={setAte} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao titulo="Média entrou" valor={`${n0(mEntrou)}/dia`} nota={`pedidos implantados, ${serie.filter((x) => x.entrou > 0 || x.saiu > 0).length} dias úteis no período`} />
        <Cartao titulo="Média saiu" valor={`${n0(mSaiu)}/dia`} nota={`revisado com as regras, ${serie.filter((x) => x.entrou > 0 || x.saiu > 0).length} dias úteis no período`} />

        <Cartao
          titulo="Tendência da carteira"
          valor={`${tend >= 0 ? "+" : ""}${n0(tend)}/dia`}
          nota="⚠ herda o «entrou», que não validou"
          tom={tend >= 0 ? "bom" : "ruim"}
        />
        <Cartao
          titulo="Carteira agora"
          valor={carteiraUnica ? n0(carteiraTotal) : "—"}
          nota={
            !carteiraUnica
              ? "precisa da programação importada no PCP"
              : zerar

                ? `saldo da carteira, a mesma da aba Carteira · zera em ~${zerar} dias úteis (⚠ pela tendência)`
                : "saldo da carteira, a mesma da aba Carteira"
          }
        />
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
          Entrada vs Saída, por dia
        </h3>
        {serie.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-400">
            Nenhum dia no período escolhido. A rota traz 120 dias: escolha uma
            data dentro dessa janela.
          </p>
        )}
        <div className={serie.length === 0 ? "hidden" : "h-72"}>
          <ResponsiveContainer>
            <BarChart
              data={serie}
              margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
              onClick={(e) => {
                if (e?.activeLabel) setDiaAberto(String(e.activeLabel));
              }}
              className="cursor-pointer"
            >
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.3} />
              <XAxis dataKey="dia" tickFormatter={(v: string) => v.slice(8) + "/" + v.slice(5, 7)} fontSize={11} />
              <YAxis fontSize={11} tickFormatter={(v: number) => n0(v)} width={52} />
              <Tooltip formatter={(v) => n0(Number(v ?? 0))} labelFormatter={(v) => String(v)} />
              <Legend />
              <Bar dataKey="entrou" name="Entrou (pedidos)" fill="#0d9488" radius={[3, 3, 0, 0]} />
              <Bar dataKey="saiu" name="Saiu (revisado)" fill="#f59e0b" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        {serie.length > 0 && !diaAberto && (
          <p className="mt-1 text-center text-[0.7rem] text-slate-400">Clique num dia para ver o que entrou e o que saiu.</p>
        )}
        {diaAberto && <DetalheDoDia key={diaAberto} dia={diaAberto} fechar={() => setDiaAberto(null)} />}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
          As OPs abertas no ERP, por situação
        </h3>
        {d.carteira ? (
          <table className="w-full text-sm">
            <tbody>
              {(
                [
                  ["Na programação do PCP", d.carteira.programada, "é carteira"],
                  ["Recém-liberadas, aguardando sequência", d.carteira.aSequenciar, "é carteira"],
                  ["Bases e intermediários (código fora do 7)", d.carteira.bases, "não é carteira"],
                  ["Velhas sem programação", d.carteira.zumbis, "candidatas a cancelar no ERP"],
                ] as const
              ).map(([nome, v, nota]) => (
                <tr key={nome} className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                  <td className="py-1.5 text-slate-700 dark:text-slate-300">{nome}</td>
                  <td className="py-1.5 text-right text-xs text-slate-400">{nota}</td>
                  <td className="py-1.5 text-right tabular-nums text-slate-500">{v.ops} OPs</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-slate-800 dark:text-slate-200">
                    {n0(v.saldo)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-slate-500">
            Sem a programação importada no PCP não dá para separar carteira de OP
            abandonada — importe o TXT e recarregue.
          </p>
        )}
        <p className="mt-2 text-xs text-slate-400">
          Esta tabela separa as OPs abertas do ERP; o número da carteira é o do
          cartão acima, a mesma conta da aba Carteira. Fora dela: bases e outros
          itens que não começam com 7 (intermediário) e OPs velhas sem programação:
          o ERP não tem estado &quot;Cancelada&quot;, então OP abandonada fica
          &quot;Liberada&quot; para sempre (havia 1.833 desde 2019, 219 mil
          peças, todas com produção zero). OP Terminada nunca entra.
        </p>
      </div>
    </div>
  );
}

const ROTULO_VINCULO: Record<string, { texto: string; classe: string; explica?: string }> = {
  confirmada: { texto: "vínculo CONFIRMADO", classe: "text-teal-700 font-semibold dark:text-teal-400" },
  automatica: {
    texto: "vínculo automático",
    classe: "text-teal-700 dark:text-teal-400",
    explica:
      "a mesma conta da Carteira, das Entregas pendentes e do Rastrear: no mesmo item, o pedido que entrou primeiro fica com a OP que termina primeiro. Confirmar uma OP aqui, ou vincular na Carteira, substitui.",
  },
  alta: { texto: "OP identificada", classe: "text-teal-700 dark:text-teal-400" },
  estoque: { texto: "de estoque · separar direto", classe: "text-sky-700 dark:text-sky-400" },
  ambigua: { texto: "mais de uma OP no tamanho", classe: "text-amber-700 dark:text-amber-400" },
  fraca: { texto: "OP do item, tamanho não bate", classe: "text-amber-700 dark:text-amber-400" },
  nenhuma: { texto: "SEM OP aberta", classe: "text-red-600 dark:text-red-400" },
};

function diasDeHojeEAmanha(): { hojeIso: string; amanhaIso: string } {
  const agora = Date.now() - 3 * 3_600_000;
  return {
    hojeIso: new Date(agora).toISOString().slice(0, 10),
    amanhaIso: new Date(agora + 86_400_000).toISOString().slice(0, 10),
  };
}

type LinhaExpedicao = NonNullable<Resposta["expedicao"]>[number];

function opEscolhida(l: LinhaExpedicao): LinhaExpedicao["candidatas"][number] | null {
  if (l.vinculo === "confirmada" || l.vinculo === "automatica") {
    return l.candidatas.find((c) => c.op === l.opConfirmada) ?? null;
  }
  return l.vinculo === "alta" ? (l.candidatas[0] ?? null) : null;
}

export function Expedicao({ d }: { d: Resposta }) {

  const [salvando, setSalvando] = useState<ReadonlySet<string>>(() => new Set());
  const [avisoVinculo, setAvisoVinculo] = useState<string | null>(null);

  const [opAberta, setOpAberta] = useState<{ op: string; contexto?: ContextoDaOp } | null>(null);

  const [diaFiltro, setDiaFiltro] = useState<string>("todas");

  const bases = useMemo(() => (d.expedicao ?? []).map((l) => linhaSemConfirmacao(l)), [d]);
  const doServidor = useMemo(() => confirmacoesDasLinhas(d.expedicao ?? []), [d]);
  const [local, setLocal] = useState<{ de: Resposta; mapa: ReadonlyMap<string, string> } | null>(null);
  const confirmadas = local && local.de === d ? local.mapa : doServidor;

  const emCurso = useRef(0);
  const linhas = useMemo(
    () => aplicarConfirmacoesDaExpedicao(bases, confirmadas).sort((a, b) => a.entrega.localeCompare(b.entrega)),
    [bases, confirmadas]
  );

  function trocar(chave: string, op: string | null) {
    setLocal((antes) => {
      const m = new Map(antes && antes.de === d ? antes.mapa : doServidor);
      if (op) m.set(chave, op);
      else m.delete(chave);
      return { de: d, mapa: m };
    });
  }

  async function conferirVinculos() {
    try {
      const r = await fetch("/api/dw/vinculo", { cache: "no-store" });
      const j = (await r.json()) as { ok?: boolean; vinculos?: { entrega: string; cliente: string; item: string; op: string }[] };
      if (!r.ok || !j.ok || !j.vinculos || emCurso.current > 0) return;
      setLocal({ de: d, mapa: confirmacoesDaTabela(j.vinculos) });
    } catch {

    }
  }

  async function vincular(l: { entrega: string; cliente: string; item: string }, op: string | null) {
    const chave = chaveEntrega(l);
    const antes = confirmadas.get(chave) ?? null;
    trocar(chave, op);
    setSalvando((s) => new Set(s).add(chave));
    setAvisoVinculo(null);
    emCurso.current++;
    try {
      const r = await fetch("/api/dw/vinculo", {
        method: op ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entrega: l.entrega, cliente: l.cliente, item: l.item, op: op ?? undefined }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; erro?: string };
      if (!r.ok || !j.ok) {
        trocar(chave, antes);
        setAvisoVinculo(`O vínculo voltou como estava: ${j.erro ?? `não consegui gravar (a plataforma respondeu ${r.status})`}`);
      }
    } catch {
      trocar(chave, antes);
      setAvisoVinculo("O vínculo voltou como estava: sem conexão com a plataforma.");
    } finally {
      emCurso.current--;
      setSalvando((s) => {
        const n = new Set(s);
        n.delete(chave);
        return n;
      });
    }
    void conferirVinculos();
  }

  const abrirOp = (l: LinhaExpedicao) => (op: string) => {
    const c = l.candidatas.find((x) => x.op === op);
    setOpAberta({ op, contexto: { item: l.item, descricao: l.descricao, qtdOrdem: c?.qtdOrdem ?? null, produzida: c?.produzida ?? null } });
  };
  const prontas = linhas.filter((l) => l.pronta && l.entrega > new Date().toISOString().slice(0, 10));
  const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

  const { hojeIso, amanhaIso } = useMemo(() => diasDeHojeEAmanha(), []);
  const diasComEntrega = [...new Set(linhas.map((l) => l.entrega))].sort();
  const rotuloDoDia = (iso: string) =>
    iso === hojeIso ? `hoje · ${dataBr(iso)}` : iso === amanhaIso ? `amanhã · ${dataBr(iso)}` : dataBr(iso);
  const visiveis = diaFiltro === "todas" ? linhas : linhas.filter((l) => l.entrega === diaFiltro);

  return (
    <div className="space-y-4">
      {prontas.length > 0 && (
        <div className="rounded-lg border border-teal-300 bg-teal-50 p-3 text-xs text-teal-900 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
          <p className="font-semibold">
            {prontas.length} entrega(s) futura(s) já têm a produção PRONTA — dá para
            antecipar e agradar o cliente:
          </p>
          <ul className="mt-1 space-y-0.5">
            {prontas.slice(0, 8).map((l) => (
              <li key={l.cliente + l.item + l.entrega}>
                {dataBr(l.entrega)} · {l.cliente} · {l.item} {l.descricao} · {n0(l.qtde)} pç
                {l.candidatas[0] ? (
                  <> (<NumeroDaOp op={l.candidatas[0].op} abrir={abrirOp(l)} /> já produziu {n0(l.candidatas[0].produzida)})</>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {avisoVinculo && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
          {avisoVinculo}
        </div>
      )}
      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
          Entregas dos próximos 14 dias
        </h3>

        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setDiaFiltro("todas")}
            className={`rounded-md border px-2.5 py-1 text-xs transition ${
              diaFiltro === "todas"
                ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
            }`}
          >
            todas ({linhas.length})
          </button>
          {diasComEntrega.map((dia) => {
            const quantas = linhas.filter((l) => l.entrega === dia).length;
            return (
              <button
                key={dia}
                onClick={() => setDiaFiltro(diaFiltro === dia ? "todas" : dia)}
                className={`rounded-md border px-2.5 py-1 text-xs whitespace-nowrap transition ${
                  diaFiltro === dia
                    ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                    : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                {rotuloDoDia(dia)} <span className="text-slate-400">({quantas})</span>
              </button>
            );
          })}
        </div>
        <p className="mb-3 text-xs text-slate-400">

          Direto do pedido no ERP, sem depender da folha impressa.{" "}
          <strong>Todos os pedidos</strong> que embarcam nos próximos 14 dias: o fabricado com a
          OP que deve atendê-lo, e o de estoque marcado para separar direto.
          <br />
          <strong>Peças = o que FALTA embarcar.</strong> Cancelado e já atendido
          saem da lista, e parcela parcial mostra quanto já saiu.
          <br />O vínculo com a OP é inferência (o ERP não guarda qual OP atende cada pedido). O
          &quot;vínculo automático&quot; é a mesma conta da Carteira, das Entregas
          pendentes e do Rastrear (no mesmo item, o pedido que entrou primeiro fica
          com a OP que termina primeiro), então as quatro telas dão a mesma OP.
          Trate &quot;OP identificada&quot; e o automático como fortes e o resto
          como pista; a confirmação aqui ou na Carteira vale por cima de tudo.
        </p>

        {d.vinculoAutomatico && !d.vinculoAutomatico.ok && (
          <p className="mb-3 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
            O vínculo automático não entrou nesta leitura, e a OP de cada linha
            sai só da régua de tamanho (pode não bater com a da Carteira).
            {d.vinculoAutomatico.motivo && ` Motivo: ${d.vinculoAutomatico.motivo}`}
          </p>
        )}

        <div className="overflow-x-auto">
          <Ordenavel linhas={visiveis} ordemNatural="da entrega" valorDe={(l, c) => (c === "vinculo" ? ROTULO_VINCULO[l.vinculo].texto : c === "produzido" ? (opEscolhida(l)?.produzida ?? null) : (l as unknown as Record<string, unknown>)[c])}>
            {(o) => (
              <table className="w-full text-sm [&_td]:pr-4 [&_td:last-child]:pr-0 [&_th]:pr-4 [&_th:last-child]:pr-0">
                <thead>
                  <tr className="text-left text-xs text-slate-400">
                    <ThOrdenavel {...o.cabecalho("entrega")} maiusculas={false} className="pb-1 font-normal">entrega</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("pedido")} maiusculas={false} className="pb-1 font-normal">pedido</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("cliente", true)} maiusculas={false} className="pb-1 font-normal">cliente</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("item", true)} maiusculas={false} className="pb-1 font-normal">código · item</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("qtde")} alinhamento="direita" maiusculas={false} className="pb-1 font-normal">peças</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("parcelas")} alinhamento="direita" maiusculas={false} className="pb-1 font-normal">parcelas</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("vinculo", true)} maiusculas={false} className="pb-1 font-normal">vínculo com OP</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("estoquePro")} alinhamento="direita" maiusculas={false} className="pb-1 font-normal">estoque pronto</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("produzido")} alinhamento="direita" maiusculas={false} className="pb-1 font-normal">produzido</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((l, i) => {
                    const r = ROTULO_VINCULO[l.vinculo];
                    const melhor = l.candidatas[0];
                    const escolhida = opEscolhida(l);

                    const daCarteira = l.vinculo === "confirmada" && l.confirmadaPor === "carteira";

                    const botoes: { op: string; qtdOrdem: number | null }[] = l.candidatas.slice(0, 3);
                    if (l.vinculo === "automatica" && l.opConfirmada && !botoes.some((c) => c.op === l.opConfirmada)) {
                      botoes.unshift({ op: l.opConfirmada, qtdOrdem: null });
                    }
                    return (
                      <tr key={i} className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                        <td className="py-1.5 tabular-nums text-slate-700 dark:text-slate-300">{dataBr(l.entrega)}</td>

                        <td className="py-1.5 tabular-nums text-slate-600 dark:text-slate-400">
                          {l.pedido || "—"}
                          {l.pedidos > 1 && (
                            <span className="text-slate-400" title={`${l.pedidos} pedidos nesta linha`}>
                              {" "}+{l.pedidos - 1}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 text-slate-700 dark:text-slate-300">{l.cliente}</td>

                        <td className="py-1.5 text-slate-500">
                          <span className="mr-1.5 font-medium tabular-nums text-slate-700 dark:text-slate-300">
                            {l.item}
                          </span>
                          {l.descricao}
                        </td>

                        <td className="py-1.5 text-right tabular-nums font-medium text-slate-800 dark:text-slate-200">
                          {n0(l.qtde)}
                          {l.atendida > 0 && (
                            <span
                              className="block text-[11px] font-normal text-teal-700 dark:text-teal-500"
                              title={`pedido de ${n0(l.pedida)} pç, ${n0(l.atendida)} pç já embarcados`}
                            >
                              já saiu {n0(l.atendida)}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 text-right tabular-nums text-slate-500">{l.parcelas}</td>
                        <td className={`py-1.5 text-xs ${r.classe}`}>
                          <span
                            title={
                              daCarteira
                                ? "vinculado na Carteira de produção, pedido a pedido. Desfaz-se lá."
                                : r.explica
                            }
                          >
                            {r.texto}
                            {daCarteira && " na Carteira"}
                          </span>

                          {(l.vinculo === "confirmada" || l.vinculo === "automatica") && l.opConfirmada && (
                            <> · <NumeroDaOp op={l.opConfirmada} abrir={abrirOp(l)} /></>
                          )}
                          {l.vinculo === "alta" && melhor && (
                            <> · <NumeroDaOp op={melhor.op} abrir={abrirOp(l)} /></>
                          )}
                          {l.pronta && " · PRONTA ✓"}
                          {salvando.has(chaveEntrega(l)) && <span className="ml-1 text-[11px] font-normal text-slate-400">gravando…</span>}

                          <span className="mt-0.5 flex flex-wrap items-center gap-1">

                            {l.vinculo !== "confirmada" &&
                              botoes.map((c) => (
                                <span
                                  key={c.op}
                                  className="inline-flex items-stretch overflow-hidden rounded border border-slate-300 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300"
                                >
                                  <NumeroDaOp op={c.op} abrir={abrirOp(l)} className="px-1.5 py-0.5">
                                    OP {c.op}{c.qtdOrdem !== null && ` · ${n0(c.qtdOrdem)} pç`}
                                  </NumeroDaOp>
                                  <button
                                    type="button"
                                    disabled={salvando.has(chaveEntrega(l))}
                                    onClick={() => vincular(l, c.op)}
                                    title={`confirmar que esta entrega sai da OP ${c.op}`}
                                    aria-label={`confirmar a OP ${c.op}`}
                                    className="border-l border-slate-300 px-1.5 py-0.5 transition hover:bg-teal-50 hover:text-teal-700 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-teal-500/10"
                                  >
                                    ✓
                                  </button>
                                </span>
                              ))}
                            {l.vinculo === "confirmada" && !daCarteira && (
                              <button
                                type="button"
                                disabled={salvando.has(chaveEntrega(l))}
                                onClick={() => vincular(l, null)}
                                className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-500 transition hover:border-red-400 hover:text-red-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
                              >
                                desfazer
                              </button>
                            )}
                          </span>
                        </td>
                        <td className="py-1.5 text-right tabular-nums">

                          {l.estoquePro === null || l.estoquePro === 0 ? (
                            <span className="text-slate-400">0</span>
                          ) : (
                            <>
                              <span
                                className={
                                  l.estoquePro >= l.qtde
                                    ? "font-medium text-teal-700 dark:text-teal-400"
                                    : "text-slate-600 dark:text-slate-300"
                                }
                                title="peças do ITEM prontos nos depósitos PRO, FAB e DST. É por item: o mesmo saldo pode servir a mais de uma entrega"
                              >
                                {n0(l.estoquePro)}
                                {l.estoquePro >= l.qtde && " ✓"}
                              </span>
                              {l.estoquePorDeposito && (
                                <span className="block text-[11px] font-normal text-slate-400">
                                  {saldoPorDepositoEmTexto(l.estoquePorDeposito, n0)}
                                </span>
                              )}
                            </>
                          )}
                        </td>
                        <td className="py-1.5 text-right tabular-nums text-slate-500">
                          {escolhida ? `${n0(escolhida.produzida)} de ${n0(l.qtde)}` : "—"}
                        </td>
                      </tr>
                    );
                  })}
                  {linhas.length > 0 && visiveis.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-4 text-center text-xs text-slate-400">
                        Nenhuma entrega no dia escolhido.
                      </td>
                    </tr>
                  )}
                  {linhas.length === 0 && (
                    <tr><td colSpan={8} className="py-6 text-center text-sm text-slate-400">
                      Nenhuma entrega com data nos próximos 14 dias.
                    </td></tr>
                  )}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>

        <p className="mt-2 text-xs text-slate-400">
          Confirmar um vínculo grava a escolha (migração 49) e ela passa por cima
          da inferência daqui em diante. A coluna de estoque é por ITEM: o mesmo
          saldo pode servir a mais de uma entrega, então ✓ quer dizer &quot;tem
          peça no estoque&quot;, não &quot;reservado para este pedido&quot;.
        </p>
        <p className="mt-1 text-xs text-amber-700 dark:text-amber-500">
          A coluna soma os depósitos de produto disponível para venda (<strong>PRO + FAB + DST</strong>).
        </p>
      </div>
      {opAberta && <JanelaDaOp key={opAberta.op} op={opAberta.op} contexto={opAberta.contexto} aoFechar={() => setOpAberta(null)} />}
    </div>
  );
}

export function OpsNovas({ d }: { d: Resposta }) {
  const porDia = new Map<string, NonNullable<Resposta["opsNovas"]>>();
  for (const o of d.opsNovas ?? []) {
    if (!porDia.has(o.inicio)) porDia.set(o.inicio, []);
    porDia.get(o.inicio)!.push(o);
  }
  const dias = [...porDia.keys()].sort().reverse();
  if (dias.length === 0) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
      <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
        Novas OPs (últimos 7 dias)
      </h3>
      <p className="mb-3 text-xs text-slate-400">
        O que o PCP já transformou em produção. Liberação sem OP aqui é pedido
        ainda não programado; OP sem liberação é reposição ou base.
      </p>
      {dias.map((dia) => {
        const ops = porDia.get(dia)!;
        const total = ops.reduce((s, o) => s + o.qtd, 0);
        return (
          <details key={dia} className="border-b border-slate-100 py-1.5 last:border-0 dark:border-slate-900">
            <summary className="cursor-pointer text-sm text-slate-700 dark:text-slate-300">
              {dia.slice(8, 10)}/{dia.slice(5, 7)} · {ops.length} OPs ·{" "}
              <span className="font-medium">{n0(total)} pç</span>
            </summary>
            <table className="mt-2 w-full text-xs">
              <tbody>
                {ops.sort((a, b) => b.qtd - a.qtd).map((o) => (
                  <tr key={o.op} className="border-b border-slate-50 last:border-0 dark:border-slate-900/50">
                    <td className="py-1 tabular-nums text-slate-500">{o.op}</td>
                    <td className="py-1 text-slate-700 dark:text-slate-300">{o.descricao || o.item}</td>
                    <td className="py-1 text-right tabular-nums text-slate-800 dark:text-slate-200">{n0(o.qtd)}</td>
                    <td className="py-1 pl-3 text-slate-400">{o.estado}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        );
      })}
    </div>
  );
}

export function Liberacoes({ d }: { d: Resposta }) {
  const porDia = new Map<string, NonNullable<Resposta["liberacoes"]>>();
  for (const l of d.liberacoes ?? []) {
    if (!porDia.has(l.dia)) porDia.set(l.dia, []);
    porDia.get(l.dia)!.push(l);
  }
  const dias = [...porDia.keys()].sort().reverse();

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Cada liberação lançada no ERP pelo comercial aparece aqui sozinha, por dia:
        cliente, item, quantidade e data solicitada. Pedidos cancelados ficam de fora.
      </div>
      {dias.map((dia) => {
        const itens = porDia.get(dia)!;
        const total = itens.reduce((s, x) => s + x.qtde, 0);
        return (
          <div key={dia} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
              {dia.slice(8)}/{dia.slice(5, 7)} · {itens.length} itens · {n0(total)} peças
            </h3>
            <div className="overflow-x-auto">
              <Ordenavel linhas={itens.sort((a, b) => b.qtde - a.qtde)} ordemNatural="da maior quantidade" valorDe={(x, c) => (c === "item" ? x.descricao || x.item : (x as unknown as Record<string, unknown>)[c])}>
                {(o) => (
                  <table className="w-full min-w-[44rem] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500 dark:border-slate-800">
                        <ThOrdenavel {...o.cabecalho("usuario", true)} className="py-1.5 pr-3 font-medium">Quem</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("cliente", true)} className="py-1.5 pr-3 font-medium">Cliente</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("item", true)} className="py-1.5 pr-3 font-medium">Item</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("qtde")} alinhamento="direita" className="py-1.5 pr-3 font-medium">Qtde</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("entrega")} className="py-1.5 font-medium">Entrega</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((x, i) => (
                        <tr key={i} className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                          <td className="py-1.5 pr-3 text-slate-500">{x.usuario}</td>
                          <td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300">{x.cliente}</td>
                          <td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300">
                            {x.descricao || x.item}
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums font-medium text-slate-800 dark:text-slate-200">
                            {n0(x.qtde)}
                          </td>
                          <td className="py-1.5 tabular-nums text-slate-500">
                            {x.entrega ? `${x.entrega.slice(8)}/${x.entrega.slice(5, 7)}` : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function useDadosDw(opcoes?: {

  vinculoAutomatico?: boolean;
}) {
  const [dados, setDados] = useState<Resposta | null>(null);

  const [versao, setVersao] = useState(0);
  const url = opcoes?.vinculoAutomatico ? "/api/dw/producao?vinculo=automatico" : "/api/dw/producao";
  useEffect(() => {
    let vivo = true;
    fetch(url, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: Resposta) => { if (vivo) setDados(d); })
      .catch(() => { if (vivo) setDados({ ok: false, mensagem: "Não consegui falar com a plataforma." }); });
    return () => { vivo = false; };
  }, [versao, url]);
  return { dados, recarregar: () => setVersao((v) => v + 1) };
}

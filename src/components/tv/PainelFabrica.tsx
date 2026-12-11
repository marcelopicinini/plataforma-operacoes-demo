"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useDadosDw } from "@/components/dw/ProducaoDw";
import { buscarJson } from "@/lib/buscar";
import { resumirPerdas, type LinhaDaAbaPerdas, type PerdaDaOp } from "@/lib/dw/perdas";
import type { MotivoDeOp } from "@/lib/dw/reuniao";
import { EXPLICACAO_DA_PERDA, ROTULO_DA_PERDA } from "@/lib/producao/perda";
import { useRevisaoDoDia } from "@/lib/producao/useRevisaoDoDia";
import { usePrometidoDoDia } from "@/lib/producao/usePrometidoDoDia";
import { acompanharPrometido } from "@/lib/producao/prometidoDoDia";
import { pecasEmMil } from "@/lib/dw/revisaoDoDia";
import { itemEhLoteParcial } from "@/lib/loteParcial";

function diaDeHoje(): string {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
}

const nf = (n: number) => Math.round(n).toLocaleString("pt-BR");
const pct = (n: number) => `${n.toFixed(1).replace(".", ",")}%`;

function LinhaDeOp({ o }: { o: PerdaDaOp }) {
  const p = o.perda === null ? null : o.perda * 100;
  return (
    <div data-linha-op className="flex items-baseline justify-between gap-3 border-b border-slate-800 py-2 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-3xl font-semibold leading-tight">
          {o.item || "sem item no cadastro"}
        </p>
        <p className="text-lg text-slate-400">
          OP {o.op} · {nf(o.perdido)} pç de perda em {nf(o.geral)} pç{o.fora > 0 ? ` (${nf(o.fora)} pç fora de especificação)` : ""}
        </p>

        {o.motivos.length > 0 && (
          <p className="text-lg leading-snug text-amber-200/90">
            {o.motivos.map((m) => `${m.motivo} ${nf(m.pecas)} pç`).join(" · ")}
          </p>
        )}
      </div>
      <span
        className={`w-28 shrink-0 text-right text-3xl font-black tabular-nums ${
          p === null
            ? "text-slate-500"
            : p >= 5
              ? "text-red-400"
              : p >= 3
                ? "text-amber-300"
                : "text-teal-300"
        }`}
        title={o.motivos.map((m) => `${m.motivo}: ${nf(m.pecas)} pç`).join(" · ")}
      >
        {p === null ? "—" : pct(p)}
      </span>
    </div>
  );
}

function Cartao({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-slate-800 bg-slate-900/70 ${className}`}>
      {children}
    </section>
  );
}

function Rotulo({ children }: { children: React.ReactNode }) {
  return <p className="text-xl font-bold tracking-widest text-white uppercase">{children}</p>;
}

const MAX_OPS_NA_LISTA = 10;

function useLinhasQueCabem(dados: unknown, naTela: boolean) {
  const caixa = useRef<HTMLDivElement>(null);
  const [cabem, setCabem] = useState(8);
  useEffect(() => {
    const el = caixa.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let maiorLinha = 0;
    const RODAPE = 44;
    const medir = () => {
      const linhas = el.querySelectorAll<HTMLElement>("[data-linha-op]");
      for (const l of linhas) maiorLinha = Math.max(maiorLinha, l.offsetHeight);
      if (!maiorLinha) return;
      const porColuna = Math.max(1, Math.floor((el.clientHeight - RODAPE) / maiorLinha));
      const n = Math.min(MAX_OPS_NA_LISTA, porColuna * 2);
      setCabem((c) => (c === n ? c : n));
    };
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    for (const filho of el.children) ro.observe(filho);
    return () => ro.disconnect();
  }, [dados, naTela]);
  return { caixa, cabem };
}

const ops = (n: number) => `${n} OP${n === 1 ? "" : "s"}`;
const dataCurta = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

function FaixaDoPrometido({
  estado,
  acompanhamento: a,
}: {
  estado: ReturnType<typeof usePrometidoDoDia>;
  acompanhamento: ReturnType<typeof acompanharPrometido> | null;
}) {
  const base = estado.tipo === "ok" ? estado.base : null;
  const semFoto = base?.fonte === "nenhuma";
  const aviso =
    estado.tipo === "esperando"
      ? estado.mensagem
      : !base
        ? "lendo a programação…"
        : semFoto
          ? "aguardando a primeira importação do dia"
          : base.fonte === "anterior"
            ? `pela programação de ${dataCurta(base.referenciaAnterior)} (hoje ainda sem importação)`
            : null;
  const pctPecas = a?.pctPecas ?? null;
  const largura = pctPecas === null ? 0 : Math.min(100, Math.round(pctPecas * 100));
  const semPrometido = a !== null && a.prometido.ops === 0;
  return (
    <Cartao className="shrink-0 px-6 py-3">

      <div className="grid grid-cols-[1fr_1.5fr_1fr] items-start gap-8">
        <div>
          <Rotulo>Prometido para hoje</Rotulo>
          <p className="mt-1 text-5xl font-black tabular-nums text-white">
            {a && !semFoto ? (semPrometido ? "nenhuma OP" : `${pecasEmMil(a.prometido.pecas)} · ${ops(a.prometido.ops)}`) : "-"}
          </p>
          {aviso && <p className="mt-1 text-xl leading-snug text-slate-400">{aviso}</p>}
        </div>
        <div>
          <Rotulo>Entregue</Rotulo>
          <p className="mt-1 text-5xl font-black tabular-nums text-teal-300">
            {a?.entregue && !semFoto && !semPrometido ? `${pecasEmMil(a.entregue.pecas)} · ${ops(a.entregue.ops)}` : "-"}
          </p>
          {a?.entregue && !semFoto && !semPrometido ? (
            <>
              <div className="mt-2 h-4 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-teal-400" style={{ width: `${largura}%` }} />
              </div>
              <p className="mt-1 text-xl text-slate-400">
                {largura}% das peças · {a.entregue.ops} de {ops(a.prometido.ops)} ({Math.round((a.pctOps ?? 0) * 100)}%)
              </p>
            </>
          ) : (
            a && !semFoto && !semPrometido && <p className="mt-1 text-xl text-slate-400">aguardando a próxima leitura do ERP</p>
          )}
        </div>
        <div>
          <Rotulo>Faltam</Rotulo>
          <p className="mt-1 text-5xl font-black tabular-nums text-amber-300">
            {a?.faltam && !semFoto && !semPrometido ? (a.faltam.ops === 0 ? "nada" : `${pecasEmMil(a.faltam.pecas)} · ${ops(a.faltam.ops)}`) : "-"}
          </p>
          {a && a.atrasadas.ops > 0 && (
            <p className="mt-1 text-xl font-semibold leading-snug text-red-300">
              atrasadas ainda em aberto: {ops(a.atrasadas.ops)} · {pecasEmMil(a.atrasadas.pecas)}
            </p>
          )}
        </div>
      </div>
    </Cartao>
  );
}

export default function PainelFabrica() {
  const { dados } = useDadosDw();

  const [perdas, setPerdas] = useState<{
    linhas: LinhaDaAbaPerdas[];
    motivos: MotivoDeOp[];
  } | null>(null);
  useEffect(() => {
    let vivo = true;
    async function ler() {
      const r = await buscarJson<{
        ok: boolean;
        linhas?: LinhaDaAbaPerdas[];
        motivos?: MotivoDeOp[];
      }>("/api/dw/perdas");
      if (!vivo || !r.ok || !r.dados.ok) return;
      setPerdas({ linhas: r.dados.linhas ?? [], motivos: r.dados.motivos ?? [] });
    }
    ler();

    const t = setInterval(ler, 30 * 60_000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, []);

  const revisao = useRevisaoDoDia();

  const prometido = usePrometidoDoDia();
  const acompanhamento = useMemo(() => {
    if (prometido.tipo !== "ok") return null;

    const revisadas =
      revisao.tipo === "ok" && revisao.corpo.porOp && revisao.corpo.dia === prometido.base.hoje ? revisao.corpo.porOp : null;
    return acompanharPrometido(prometido.base, revisadas);
  }, [prometido, revisao]);

  const [hoje, setHoje] = useState(diaDeHoje);
  useEffect(() => {
    const t = setInterval(() => setHoje(diaDeHoje()), 60_000);
    return () => clearInterval(t);
  }, []);

  const perdasDoDia = useMemo(() => {
    if (!perdas) return null;
    return resumirPerdas(perdas.linhas, perdas.motivos, hoje, hoje);
  }, [perdas, hoje]);

  const { opsPorPct, foraDaLista } = useMemo(() => {
    if (!perdasDoDia) return { opsPorPct: null, foraDaLista: 0 };
    const semItem = (o: PerdaDaOp) => !o.item || o.item === "(item não encontrado)";
    const lista = perdasDoDia.ops.filter((o) => !itemEhLoteParcial(o.item));
    const boas = lista.filter((o) => !semItem(o) && o.realizado > 0).sort((x, y) => (y.perda ?? -1) - (x.perda ?? -1));
    return { opsPorPct: boas, foraDaLista: lista.length - boas.length };
  }, [perdasDoDia]);

  const visao = useMemo(() => {
    if (!dados?.ok) return null;

    const doDia = (dados.centros ?? []).filter((c) => c.dia === hoje);
    return { temDadoDoDia: doDia.length > 0 };
  }, [dados, hoje]);

  const { caixa: caixaDaLista, cabem: opsQueCabem } = useLinhasQueCabem(opsPorPct, Boolean(dados?.ok && visao));

  if (!dados) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-950 text-3xl text-slate-500">
        Lendo o ERP…
      </div>
    );
  }
  if (!dados.ok || !visao) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-950 px-10 text-center text-2xl text-slate-400">
        Não consegui ler o ERP agora. A tela da máquina segue funcionando.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 bg-slate-950 p-5 text-slate-100">
      <header className="flex shrink-0 items-baseline justify-between">
        <h1 className="text-5xl font-black tracking-tight">DADOS DA REVISÃO FINAL DE HOJE</h1>
        <p className="text-2xl text-slate-400">
          {new Date().toLocaleDateString("pt-BR")} · medido no ERP
        </p>
      </header>

      {!visao.temDadoDoDia && (
        <p className="shrink-0 rounded-xl bg-amber-500/15 px-5 py-3 text-2xl font-semibold text-amber-300">
          Ainda não há operação apontada hoje no ERP. As perdas ficam em branco
          até o primeiro apontamento.
        </p>
      )}

      <div className="grid shrink-0 grid-cols-2 gap-4">
        <Cartao className="p-6">
          <Rotulo>Total revisado</Rotulo>
          <p className="mt-2 text-8xl font-black tabular-nums text-teal-300">
            {revisao.tipo === "ok" ? pecasEmMil(revisao.corpo.pecas) : "—"}
          </p>
          <p className="mt-1 text-xl text-slate-400">
            {revisao.tipo === "ok"
              ? `${revisao.corpo.ops} OPs revisadas hoje nas inspetores de produto${revisao.lidoEm ? `, lido às ${new Date(revisao.lidoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : ""}`
              : revisao.tipo === "esperando"
                ? revisao.mensagem
                : "lendo a revisão do dia…"}
          </p>
        </Cartao>

        <Cartao className="p-6">
          <Rotulo>{ROTULO_DA_PERDA}</Rotulo>
          {(() => {
            const p = perdasDoDia && perdasDoDia.perda !== null ? perdasDoDia.perda * 100 : null;
            return (
              <>
                <p title={EXPLICACAO_DA_PERDA} className={`mt-2 text-8xl font-black tabular-nums ${p === null ? "text-slate-500" : p >= 5 ? "text-red-400" : p >= 3 ? "text-amber-300" : "text-teal-300"}`}>
                  {p === null ? "—" : pct(p)}
                </p>
                <p className="mt-1 text-xl text-slate-400">
                  {perdasDoDia
                    ? `${nf(perdasDoDia.refugo)} pç de refugo + ${nf(perdasDoDia.fora)} pç fora de especificação, na produção de hoje`
                    : "aguardando a próxima leitura do ERP"}
                </p>
              </>
            );
          })()}
        </Cartao>
      </div>

      <FaixaDoPrometido estado={prometido} acompanhamento={acompanhamento} />

      <div className="flex min-h-56 flex-1 flex-col">

        <Cartao className="flex min-h-0 flex-1 flex-col overflow-hidden p-6">
          <Rotulo>{ROTULO_DA_PERDA} por OP</Rotulo>
          <div ref={caixaDaLista} className="mt-3 min-h-0 flex-1 overflow-hidden">
            {!opsPorPct ? (
              <p className="text-2xl text-slate-500">lendo a perda do dia…</p>
            ) : opsPorPct.length === 0 ? (
              <p className="text-2xl text-slate-500">nenhuma perda na produção de hoje</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-x-8">
                  {opsPorPct.slice(0, opsQueCabem).map((o) => (
                    <LinhaDeOp key={o.op} o={o} />
                  ))}
                </div>
                {(opsPorPct.length > opsQueCabem || foraDaLista > 0) && (
                  <p className="pt-2 text-xl text-slate-500">
                    {opsPorPct.length > opsQueCabem && `+ ${opsPorPct.length - opsQueCabem} OP${opsPorPct.length - opsQueCabem === 1 ? "" : "s"} com % menor`}
                    {opsPorPct.length > opsQueCabem && foraDaLista > 0 && " · "}
                    {foraDaLista > 0 && `${foraDaLista} OP${foraDaLista === 1 ? "" : "s"} fora da lista: sem item no cadastro ou sem peça aprovado`}
                  </p>
                )}
              </>
            )}
          </div>
        </Cartao>
      </div>

      <p className="shrink-0 border-t border-slate-800 pt-2 text-center text-lg text-slate-500">
        total revisado = o que as inspetores de produto apontaram hoje, lote parcial pela metade · {ROTULO_DA_PERDA.toLowerCase()} (do dia e por OP) =
        {" "}{EXPLICACAO_DA_PERDA}, na produção de hoje; a lista sem as meias larguras · prometido = OPs com entrega hoje na
        programação com que o dia começou · entregue = revisada hoje ou já fora da programação
      </p>
    </div>
  );
}

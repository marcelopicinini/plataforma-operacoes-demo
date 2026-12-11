"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import Janela from "@/components/ui/Janela";
import { Carregando, Chip, botao } from "@/components/ui/base";
import { dataBr } from "@/lib/formato";
import type { PrevisaoDaOp } from "@/lib/comercial/previsaoDaOp";

const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");

const diaEHora = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "sem horário";

const horas = (min: number) => (min >= 60 ? `${(min / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h` : `${Math.round(min)} min`);

export interface ContextoDaOp {
  item?: string;
  descricao?: string;
  qtdOrdem?: number | null;
  produzida?: number | null;
}

type Resposta = PrevisaoDaOp & {
  ok: true;
  importadoEm: string | null;
  planoLido: boolean;
  motivoSemPlano: string | null;
  calculadoEm: string;
  erpLidoEm: string | null;
};

export function NumeroDaOp({ op, abrir, children, className = "" }: { op: string; abrir: (op: string) => void; children?: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        abrir(op);
      }}
      title="Ver a previsão desta OP pela programação do PCP"
      className={`underline decoration-dotted underline-offset-2 transition hover:text-teal-700 dark:hover:text-teal-300 ${className}`}
    >
      {children ?? `OP ${op}`}
    </button>
  );
}

export default function JanelaDaOp({ op, contexto, aoFechar }: { op: string; contexto?: ContextoDaOp; aoFechar: () => void }) {
  const [estado, setEstado] = useState<{ lendo: true } | { lendo: false; dado?: Resposta; erro?: string }>({ lendo: true });

  useEffect(() => {
    const controle = new AbortController();
    fetch(`/api/comercial/previsao-das-ops?op=${encodeURIComponent(op.replace(/\D/g, ""))}`, { cache: "no-store", signal: controle.signal })
      .then(async (r) => {
        const j = (await r.json()) as Resposta | { ok: false; mensagem?: string; erro?: string };
        if (!r.ok || !j.ok) {
          const f = j as { mensagem?: string; erro?: string };
          setEstado({ lendo: false, erro: f.mensagem ?? f.erro ?? `A rota respondeu ${r.status}.` });
        } else setEstado({ lendo: false, dado: j });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setEstado({ lendo: false, erro: "Sem conexão com a plataforma." });
      });
    return () => controle.abort();
  }, [op]);

  const numero = op.replace(/\D/g, "");
  return (
    <Janela
      titulo={`OP ${op} · previsão pela programação do PCP`}
      aoFechar={aoFechar}
      largura="max-w-3xl"
      acoes={
        <Link href={`/pcp/op?op=${numero}`} className={botao("calmo", "pequeno")} title="Abrir na Consultar OP do PCP, com as máquinas e os horários da tela de cada máquina">
          Consultar OP
        </Link>
      }
    >
      {estado.lendo ? (
        <Carregando oQue="a previsão da OP" />
      ) : estado.erro || !estado.dado ? (
        <p className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-700/50 dark:bg-rose-500/10 dark:text-rose-300">
          Não consegui ler a previsão desta OP: {estado.erro ?? "resposta vazia"}
        </p>
      ) : (
        <Conteudo d={estado.dado} contexto={contexto} />
      )}
    </Janela>
  );
}

function Conteudo({ d, contexto }: { d: Resposta; contexto?: ContextoDaOp }) {
  const t = d.erp;
  const qtdOrdem = t?.qtdOrdem ?? contexto?.qtdOrdem ?? null;
  const produzida = t?.produzida ?? contexto?.produzida ?? null;
  const item = t?.item || contexto?.item || "";
  const descricao = t?.descricao || contexto?.descricao || "";
  const p = d.plano;

  return (
    <div className="space-y-4 text-sm">

      <div className="rounded-md border border-slate-200 p-3 dark:border-slate-800">
        <p className="text-xs text-slate-500 dark:text-slate-400">Previsão de término (com a revisão final)</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-900 dark:text-slate-100">
          {d.previsao.data ? dataBr(d.previsao.data) : "sem data"}
          {d.previsao.fonte === "plano" && (
            <Chip rotulo="pelo plano do PCP" tom="bom" title="A sequência publicada pelo PCP, máquina a máquina, mais o tempo da revisão final: a mesma data da Carteira, das Entregas pendentes e do Rastrear." />
          )}
          {d.previsao.fonte === "erp" && (
            <Chip rotulo="término do ERP" tom="espera" title="A OP não está no plano sequenciado, então vale a data de término cadastrada na OP no ERP." />
          )}
        </p>
        {p?.terminaEm && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Termina {diaEHora(p.terminaEm)}{p.promessa ? `; a programação promete ${p.promessa}` : ""}{p.folgaDias !== null ? ` (${p.folgaDias >= 0 ? "folga de" : "atraso de"} ${Math.abs(p.folgaDias).toLocaleString("pt-BR")} dia${Math.abs(p.folgaDias) === 1 ? "" : "s"})` : ""}.</p>}
        {!p && (
          <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
            {d.planoLido
              ? "A OP não está na programação do PCP (já passou por todas as máquinas, ainda não foi programada ou não existe mais)."
              : `A programação do PCP não foi lida${d.motivoSemPlano ? `: ${d.motivoSemPlano}` : "."}`}
            {d.previsao.fonte === "erp" ? " Por isso a data é o término do ERP." : d.previsao.data ? "" : " E o ERP não tem término para ela."}
          </p>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <div className="col-span-2">
          <dt className="text-xs text-slate-500 dark:text-slate-400">Item</dt>
          <dd className="text-slate-800 dark:text-slate-200">
            {item && <span className="mr-1.5 font-medium tabular-nums">{item}</span>}
            {descricao || (!item ? "não veio do ERP" : "")}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Quantidade da ordem</dt>
          <dd className="tabular-nums text-slate-800 dark:text-slate-200">{qtdOrdem !== null ? `${fmt(qtdOrdem)} pç` : "sem dado"}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400" title="O que já entrou no estoque por esta OP (a ordem menos o saldo da OP no ERP).">Produzido até agora</dt>
          <dd className="tabular-nums text-slate-800 dark:text-slate-200">{produzida !== null ? `${fmt(produzida)} pç` : "sem dado"}</dd>
        </div>
        {t && (t.estado || t.rodandoEm) && (
          <div className="col-span-2 sm:col-span-4 text-xs text-slate-500 dark:text-slate-400">
            {t.estado && <>Situação no ERP: {t.estado}. </>}
            {t.rodandoEm && <>Rodando agora em {t.rodandoEm}. </>}
            {t.termino && d.previsao.fonte === "plano" && <>Término cadastrado no ERP: {dataBr(t.termino)} (o plano vale por cima).</>}
          </div>
        )}
      </dl>

      {p && (
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Máquinas que ainda faltam, pelo plano do PCP</h3>
          {p.etapas.length === 0 ? (
            <p className="text-xs text-slate-500">O plano não posicionou nenhuma máquina desta OP.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-400">
                    <th className="pb-1 pr-3 font-normal">máquina</th>
                    <th className="pb-1 pr-3 font-normal">começa</th>
                    <th className="pb-1 pr-3 font-normal">termina</th>
                    <th className="pb-1 text-right font-normal">peças</th>
                  </tr>
                </thead>
                <tbody>
                  {p.etapas.map((e) => (
                    <tr key={`${e.centro}|${e.seq}`} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-1.5 pr-3">
                        <Link href={`/producao?centro=${encodeURIComponent(e.centro)}`} className="text-slate-800 underline decoration-dotted underline-offset-2 hover:text-teal-700 dark:text-slate-200" title="Abrir na Programação da máquina">
                          {e.maquina}
                        </Link>
                        {e.furouFila && (
                          <span className="ml-1.5">
                            <Chip rotulo="furou a fila" tom="espera" title="A fila desta máquina põe a OP antes de a etapa anterior terminar. O horário desta linha é o da fila; a previsão final já conta a espera pela etapa anterior." />
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">{diaEHora(e.inicio)}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums text-slate-800 dark:text-slate-200">{diaEHora(e.fim)}</td>
                      <td className="py-1.5 text-right tabular-nums text-slate-500">{fmt(e.qtd)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1.5 pr-3 text-slate-800 dark:text-slate-200">
                      Revisão final
                      <span className="ml-1 text-xs text-slate-400">(+{horas(p.revisaoFinalMin)}, somada no fim)</span>
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300" title="Quando a OP sai da última máquina e chega na revisão.">chega {diaEHora(p.fimDasMaquinas)}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap font-medium tabular-nums text-slate-900 dark:text-slate-100">{diaEHora(p.terminaEm)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          {p.semParametro.length > 0 && (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
              Também está na fila de {p.semParametro.join(", ")}, que fica fora da previsão por não ter parâmetro salvo: a data pode sair antes do real.
            </p>
          )}
          <p className="mt-1 text-xs text-slate-400">
            As máquinas que a OP já passou saíram da programação e não aparecem aqui. Clique numa máquina para abrir a fila dela.
          </p>
        </div>
      )}

      <div>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Pedidos que esta OP atende</h3>
        {d.pedidos.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhum pedido aberto conta com esta OP (ou a carteira do ERP ainda não foi lida).</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-400">
                  <th className="pb-1 pr-3 font-normal">entrega</th>
                  <th className="pb-1 pr-3 font-normal">cliente</th>
                  <th className="pb-1 pr-3 font-normal">pedido</th>
                  <th className="pb-1 pr-3 text-right font-normal">peças desta OP</th>
                  <th className="pb-1 font-normal">como</th>
                </tr>
              </thead>
              <tbody>
                {d.pedidos.map((x) => {
                  const atrasa = !!d.previsao.data && !!x.entrega && d.previsao.data > x.entrega;
                  return (
                    <tr key={`${x.pedido}|${x.sequencia}`} className="border-t border-slate-100 dark:border-slate-800">
                      <td className={`py-1.5 pr-3 whitespace-nowrap tabular-nums ${atrasa ? "font-medium text-amber-700 dark:text-amber-400" : "text-slate-700 dark:text-slate-300"}`} title={atrasa ? "A previsão desta OP cai depois desta entrega." : undefined}>
                        {dataBr(x.entrega, "sem data")}
                      </td>
                      <td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300">{x.cliente}</td>
                      <td className="py-1.5 pr-3 font-mono text-xs text-slate-600 dark:text-slate-400">{x.pedido}/{x.sequencia}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-slate-700 dark:text-slate-300">{fmt(x.pecas)}</td>
                      <td className="py-1.5 text-xs text-slate-500">
                        {x.origem === "vinculo" ? "vínculo da Carteira" : <span title="Sem vínculo gravado: no mesmo item, o pedido que entrou primeiro fica com a OP que termina primeiro.">estimativa</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {d.confirmadaNaExpedicao.length > 0 && (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Confirmada na Expedição para: {d.confirmadaNaExpedicao.map((c) => `${dataBr(c.entrega)} ${c.cliente}`).join("; ")}.
          </p>
        )}
      </div>

      <p className="border-t border-slate-100 pt-2 text-xs text-slate-400 dark:border-slate-800">
        {d.planoLido
          ? `Plano: programação importada ${d.importadoEm ? new Date(d.importadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "sem data"}, com a sequência publicada, calculado agora. `
          : ""}
        {d.erpLidoEm
          ? `ERP: retrato de ${new Date(d.erpLidoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.`
          : "ERP: sem retrato guardado."}
      </p>
    </div>
  );
}

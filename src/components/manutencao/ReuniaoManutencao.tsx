"use client";

import { Carregando, ThOrdenavel } from "@/components/ui/base";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useChamadosVivos } from "@/lib/manutencao/useChamadosVivos";
import AtaDaReuniao from "./AtaDaReuniao";
import AcoesDaReuniao from "@/components/reuniao/AcoesDaReuniao";
import { ROTULO_ESTADO, pesoUrgencia } from "@/lib/manutencao/chamadoVivo";
import { montarPauta, cargaPorTecnico, resumoPreventivas } from "@/lib/manutencao/reuniao";
import { ROTULO_PRESUMIDA } from "@/lib/manutencao/preventivaPresumida";
import { ehPreventiva } from "@/lib/manutencao/tipo";
import {
  contarPorNatureza,
  grafiasPorNatureza,
  ROTULO_NATUREZA,
  type Natureza,
} from "@/lib/manutencao/natureza";
import Ordenavel from "@/components/ui/Ordenavel";

const dataBr = (d: Date | null) =>
  d ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` : "—";

const COR_NATUREZA: Record<Natureza, string> = {
  industrial: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
  predial: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  melhoria: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
  preventiva: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  outra: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
};

function Etiqueta({ natureza }: { natureza: Natureza }) {
  return (
    <span
      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${COR_NATUREZA[natureza]}`}
    >
      {ROTULO_NATUREZA[natureza]}
    </span>
  );
}

function Urgencia({ u }: { u: string }) {
  const peso = pesoUrgencia(u);
  const forte = peso >= pesoUrgencia("Máquina parada");
  const alta = peso >= pesoUrgencia("Alta");
  if (!alta) return <span className="text-xs text-slate-400">{u}</span>;
  return (
    <span
      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
        forte
          ? "bg-rose-600 text-white"
          : "bg-amber-500/20 text-amber-800 dark:text-amber-300"
      }`}
    >
      {u}
    </span>
  );
}

export default function ReuniaoManutencao() {

  const { chamados, carregado, erro } = useChamadosVivos();

  const [agora] = useState(() => new Date());
  const [soNatureza, setSoNatureza] = useState<Natureza | null>(null);

  const pauta = useMemo(() => montarPauta(chamados, agora), [chamados, agora]);
  const carga = useMemo(() => cargaPorTecnico(chamados), [chamados]);

  const naturezas = useMemo(
    () =>
      contarPorNatureza(
        chamados.filter((c) => c.estado !== "concluido" && !ehPreventiva(c.tipo))
      ),
    [chamados]
  );
  const preventivas = useMemo(() => resumoPreventivas(chamados, agora), [chamados, agora]);
  const grafias = useMemo(() => grafiasPorNatureza(chamados), [chamados]);

  if (!carregado) {
    return <Carregando />;
  }
  if (erro) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        {erro}
      </p>
    );
  }

  const naPauta = pauta.blocos.reduce((s, b) => s + b.itens.length, 0);

  return (
    <div className="space-y-5">

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {pauta.blocos.map((b) => (
          <a
            key={b.bloco}
            href={`#${b.bloco}`}
            className="rounded-lg border border-slate-200 bg-white p-4 transition hover:border-teal-400 dark:border-slate-800 dark:bg-slate-950"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {b.rotulo}
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {b.itens.length}
            </p>
          </a>
        ))}
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Em dia
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-teal-700 dark:text-teal-400">
            {pauta.emDia}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            de {pauta.total} chamados vivos. Têm dono, não são urgentes e são recentes — não
            entram na pauta de propósito. <strong>Preventiva não conta aqui</strong>, está logo
            abaixo.
          </p>
        </div>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Preventivas do mês
          </p>
          <p className="text-xs text-slate-400">
            fora da pauta de propósito — é progresso, não cobrança
          </p>
        </div>

        {preventivas.doMes === 0 ? (
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Nenhuma preventiva criada neste mês. O agendador roda todo dia às 6h a partir do plano
            anual.
          </p>
        ) : (
          <>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {preventivas.feitas}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                de {preventivas.doMes} feitas
                {preventivas.percentual !== null && (
                  <> · {Math.round(preventivas.percentual * 100)}%</>
                )}
              </span>

              <span className="text-sm text-slate-500 dark:text-slate-400">
                · faltam {preventivas.diasRestantes} dia
                {preventivas.diasRestantes === 1 ? "" : "s"} no mês
              </span>
            </div>

            <div className="mt-2 h-2 overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded bg-teal-500 transition-all"
                style={{ width: `${Math.round((preventivas.percentual ?? 0) * 100)}%` }}
              />
            </div>
          </>
        )}

        {preventivas.atrasadasDeMesesAnteriores.length > 0 && (
          <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-700/50 dark:bg-amber-500/10">
            <p className="text-sm text-amber-900 dark:text-amber-200">
              <strong>
                {preventivas.atrasadasDeMesesAnteriores.length} preventiva
                {preventivas.atrasadasDeMesesAnteriores.length === 1 ? "" : "s"} de meses
                anteriores
              </strong>{" "}
              ainda aberta{preventivas.atrasadasDeMesesAnteriores.length === 1 ? "" : "s"}. Esta
              sim é cobrança: a equipe teve o mês inteiro e o plano não fechou.
            </p>
            <ul className="mt-1.5 space-y-1">
              {preventivas.atrasadasDeMesesAnteriores.slice(0, 8).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="w-12 shrink-0 text-amber-800 dark:text-amber-300">
                    {dataBr(c.abertoEm)}
                  </span>
                  <span className="font-medium text-amber-900 dark:text-amber-200">
                    {c.local || "sem local"}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-amber-800/80 dark:text-amber-300/80">
                    {c.descricao}
                  </span>
                  <span className="shrink-0 text-amber-700 dark:text-amber-400">
                    {c.tecnico || "sem dono"}
                  </span>
                </li>
              ))}
            </ul>
            {preventivas.atrasadasDeMesesAnteriores.length > 8 && (
              <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                e mais {preventivas.atrasadasDeMesesAnteriores.length - 8}. A lista inteira está no{" "}
                <Link href="/manutencao/tecnico" className="underline">
                  Controle de atividades
                </Link>
                , aba Preventivas.
              </p>
            )}
          </div>
        )}

        {preventivas.retroagidasNaImportacao.length > 0 && (
          <div className="mt-3 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900/60">
            <p className="text-sm text-slate-700 dark:text-slate-300">
              <strong>
                {preventivas.retroagidasNaImportacao.length} preventiva
                {preventivas.retroagidasNaImportacao.length === 1 ? "" : "s"} de meses anteriores
              </strong>{" "}
              que <strong>não são atraso da equipe</strong>: a linha entrou na plataforma depois de
              o mês dela já ter acabado, quando o plano anual foi carregado. Ninguém podia tê-las
              feito no prazo — elas não existiam aqui.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Continuam sendo trabalho pendente e alguém precisa decidir o que fazer com elas:
              executar, reprogramar para um mês à frente, ou cancelar o que não faz mais sentido.
              Isso se resolve no{" "}
              <Link href="/manutencao/tecnico" className="underline">
                Controle de atividades
              </Link>
              .
            </p>
          </div>
        )}

        {preventivas.anterioresAoRegistro.length > 0 && (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            {preventivas.anterioresAoRegistro.length} preventiva
            {preventivas.anterioresAoRegistro.length === 1 ? "" : "s"} de antes de a plataforma ser o registro
            {preventivas.anterioresAoRegistro.length === 1 ? " continua aberta" : " continuam abertas"} aqui. Contam como feitas (
            {ROTULO_PRESUMIDA}); dá para concluí-las no{" "}
            <Link href="/manutencao/tecnico" className="underline">
              Controle de atividades
            </Link>
            .
          </p>
        )}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Os chamados abertos, por natureza
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {naturezas.map((n) => (
            <button
              key={n.natureza}
              onClick={() => setSoNatureza(soNatureza === n.natureza ? null : n.natureza)}
              className={`rounded-md border px-2.5 py-1 text-sm transition ${
                soNatureza === n.natureza
                  ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                  : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {n.rotulo} <span className="tabular-nums">{n.quantos}</span>
            </button>
          ))}
        </div>

        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Agrupado por palavra-chave do tipo, porque o mesmo conceito chega escrito de vários
          jeitos:{" "}
          {[...grafias.entries()]
            .filter(([, g]) => g.length > 1)
            .map(([n, g]) => `${ROTULO_NATUREZA[n]} = ${g.join(" + ")}`)
            .join(" · ") || "hoje todas as naturezas têm grafia única."}
        </p>
      </section>

      {pauta.blocos.map((b) => {
        const itens = soNatureza ? b.itens.filter((i) => i.natureza === soNatureza) : b.itens;
        return (
          <section
            key={b.bloco}
            id={b.bloco}
            className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
          >
            <header className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {b.rotulo}{" "}
                <span className="font-normal text-slate-400">
                  · {itens.length}
                  {soNatureza && itens.length !== b.itens.length ? ` de ${b.itens.length}` : ""}
                </span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{b.porque}</p>
            </header>
            {itens.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-400">
                {b.itens.length === 0
                  ? "Nada aqui — e isso é o estado bom."
                  : "Nada desta natureza. Limpe o filtro acima para ver os outros."}
              </p>
            ) : (
              <ul className="divide-y divide-slate-50 dark:divide-slate-900">
                {itens.map((i) => (
                  <li key={i.chamado.id} className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Etiqueta natureza={i.natureza} />
                      <Urgencia u={i.chamado.urgencia} />
                      <span className="text-sm text-slate-800 dark:text-slate-100">
                        {i.chamado.local}
                      </span>
                      <span className="ml-auto text-xs tabular-nums text-slate-400">
                        {i.dias === null ? "sem data" : `${i.dias} d`} · aberto{" "}
                        {dataBr(i.chamado.abertoEm)} · {ROTULO_ESTADO[i.chamado.estado]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                      {i.chamado.descricao}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {i.chamado.solicitante} · {i.chamado.setor}
                      {i.chamado.tecnico ? ` · com ${i.chamado.tecnico}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <section className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <header className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Quem está com o quê
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Só o que está vivo. Chamado com mais de um nome conta para todos eles — atribuir a
            carga inteira ao primeiro faria a lista mentir sobre quem está livre.
          </p>
        </header>
        {carga.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-slate-400">
            Ninguém com chamado vivo.
          </p>
        ) : (
          <Ordenavel linhas={carga} ordemNatural="da carga">
            {(o) => (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <ThOrdenavel {...o.cabecalho("tecnico", true)} className="px-4 py-2">Técnico</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("abertos")} alinhamento="direita" className="px-4 py-2">Abertos</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("emAndamento")} alinhamento="direita" className="px-4 py-2">Em andamento</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("urgentes")} alinhamento="direita" className="px-4 py-2">Urgentes</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((c) => (
                    <tr key={c.tecnico} className="border-b border-slate-50 last:border-0 dark:border-slate-900">
                      <td className="px-4 py-2 text-slate-800 dark:text-slate-100">{c.tecnico}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{c.abertos}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-500 dark:text-slate-400">
                        {c.emAndamento}
                      </td>
                      <td
                        className={`px-4 py-2 text-right tabular-nums ${
                          c.urgentes > 0 ? "font-semibold text-rose-700 dark:text-rose-400" : "text-slate-400"
                        }`}
                      >
                        {c.urgentes}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        )}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Ata da reunião
        </h2>
        <p className="mb-3 mt-0.5 text-xs text-slate-400">
          O que foi combinado, quem ficou com o quê e o que depende de terceiro. Uma anotação por
          dia de reunião — a da vez passada fica logo abaixo, que é o que dá para cobrar hoje.
        </p>
        <AtaDaReuniao />
      </section>

      <AcoesDaReuniao
        origem="manutencao"
        soDaOrigem
        setores={["Manutenção"]}
        setorPadrao="Manutenção"
        explica="O combinado que não é chamado (comprar, cobrar fornecedor, treinar, conferir), com dono e prazo. Serviço em máquina vira chamado no Controle de atividades, onde já tem técnico e data."
      />

      <p className="text-xs text-slate-400">
        {naPauta === 0
          ? "Pauta vazia: nada sem dono, nada urgente parado, nada envelhecendo."
          : `${naPauta} itens na pauta.`}{" "}
        Para designar técnico, dar data ou cancelar, a ação está no{" "}
        <Link href="/manutencao/tecnico" className="text-teal-700 underline dark:text-teal-400">
          Controle de atividades
        </Link>{" "}
        — aqui a reunião decide, lá a decisão é gravada. Os números vêm da fila viva, a mesma que
        a equipe usa: o que for feito agora aparece no próximo F5.
      </p>
    </div>
  );
}

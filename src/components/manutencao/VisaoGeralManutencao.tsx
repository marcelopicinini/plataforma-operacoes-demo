"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  diasAberto,
  estaVivo,
  nomesDoChamado,
  pesoUrgencia,
  ROTULO_ESTADO,
  type ChamadoVivo,
} from "@/lib/manutencao/chamadoVivo";
import { situacaoPeloPrazo, type Estado } from "@/lib/manutencao/prazo";
import { ehPreventiva } from "@/lib/manutencao/tipo";
import { entregaMensal, procedencia, diasAteEntregar } from "@/lib/manutencao/periodo";
import { chaveEquipamento, EQUIPAMENTO_OUTROS } from "@/lib/manutencao/equipamentos";
import QuemEntregou from "./QuemEntregou";
import Ordenavel from "@/components/ui/Ordenavel";
import { ThOrdenavel } from "@/components/ui/base";

const CORES_SITUACAO: Record<Estado, string> = {
  atrasado: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
  atencao: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  no_prazo: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
};
const ROTULO_SITUACAO: Record<Estado, string> = {
  atrasado: "atrasada",
  atencao: "atenção",
  no_prazo: "no prazo",
};

const dias = (n: number | null) => (n === null ? "—" : `${n}d`);

function Secao({
  titulo,
  pergunta,
  recorte,
  children,
}: {
  titulo: string;

  pergunta: string;

  recorte: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo}</h2>
        <span className="text-xs text-slate-400">{recorte}</span>
      </div>
      <p className="mt-0.5 mb-3 text-xs text-slate-500 dark:text-slate-400">{pergunta}</p>
      {children}
    </section>
  );
}

export default function VisaoGeralManutencao({
  chamados,
  agora,
  preventiva,
}: {
  chamados: ChamadoVivo[];
  agora: Date;

  preventiva: boolean;
}) {
  const proc = useMemo(() => procedencia(chamados), [chamados]);

  const lead = useMemo(
    () => diasAteEntregar(chamados.filter((c) => !ehPreventiva(c.tipo))),
    [chamados]
  );

  const fila = useMemo(() => {
    const daAba = chamados.filter((c) => estaVivo(c) && ehPreventiva(c.tipo) === preventiva);
    return daAba
      .map((c) => ({
        c,
        situacao: situacaoPeloPrazo(
          { tipo: c.tipo, urgencia: c.urgencia, abertura: c.abertoEm },
          agora
        ),
        idade: diasAberto(c, agora),
        assumidoHa:
          c.iniciadoEm === null
            ? null
            : Math.floor((agora.getTime() - c.iniciadoEm.getTime()) / 86_400_000),
      }))
      .sort((a, b) => {
        const peso = (e: Estado | undefined) => (e === "atrasado" ? 3 : e === "atencao" ? 2 : 1);
        const d = peso(b.situacao?.estado) - peso(a.situacao?.estado);
        if (d !== 0) return d;
        return (b.idade ?? -1) - (a.idade ?? -1);
      });
  }, [chamados, agora, preventiva]);

  const [chip, setChip] = useState<"todos" | "atrasada" | "urgente" | "velha" | "semDono">("todos");
  const [busca, setBusca] = useState("");

  const contagem = useMemo(
    () => ({
      atrasada: fila.filter((f) => f.situacao?.estado === "atrasado").length,
      urgente: fila.filter((f) => pesoUrgencia(f.c.urgencia) >= 3).length,
      velha: fila.filter((f) => (f.idade ?? 0) > 30).length,
      semDono: fila.filter((f) => nomesDoChamado(f.c).length === 0).length,
    }),
    [fila]
  );

  const listada = useMemo(() => {
    const t = busca
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
    return fila.filter((f) => {
      if (chip === "atrasada" && f.situacao?.estado !== "atrasado") return false;
      if (chip === "urgente" && pesoUrgencia(f.c.urgencia) < 3) return false;
      if (chip === "velha" && (f.idade ?? 0) <= 30) return false;
      if (chip === "semDono" && nomesDoChamado(f.c).length > 0) return false;
      if (!t) return true;
      const alvo = [f.c.local, f.c.descricao, f.c.solicitante, f.c.tecnico ?? ""]
        .join(" ")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "");
      return alvo.includes(t);
    });
  }, [fila, chip, busca]);

  const meses = useMemo(() => entregaMensal(chamados, 4, agora), [chamados, agora]);
  const maiorMes = Math.max(1, ...meses.map((m) => Math.max(m.entrou, m.saiu)));

  const equipamentos = useMemo(() => {
    const m = new Map<string, { nome: string; corretivas: number; abertos: number }>();
    for (const c of chamados) {
      if (ehPreventiva(c.tipo)) continue;
      const nome = (c.local ?? "").trim();
      if (!nome || nome === EQUIPAMENTO_OUTROS) continue;
      const k = chaveEquipamento(nome);
      const a = m.get(k) ?? { nome: k, corretivas: 0, abertos: 0 };
      a.corretivas += 1;
      if (estaVivo(c)) a.abertos += 1;
      m.set(k, a);
    }
    return [...m.values()].sort((a, b) => b.corretivas - a.corretivas).slice(0, 10);
  }, [chamados]);

  return (
    <div className="space-y-5">

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
        <strong>{proc.concluidosComData} dos {proc.concluidos} concluídos têm data de serviço.</strong>{" "}
        Os {proc.concluidosSemData} sem data não entram em período nenhum — vieram fechados da
        planilha antiga. ⚠️ Eles têm dono, e o dono é desigual:{" "}
        {proc.donosSemData
          .slice(0, 4)
          .map((d) => `${d.tecnico} ${d.quantos}`)
          .join(", ")}
        . Quem tem mais serviço antigo aparece menor em qualquer contagem por período desta tela.
      </p>

      <QuemEntregou chamados={chamados} agora={agora} />

      <Secao
        titulo={preventiva ? "O plano preventivo, agora" : "A fila corretiva, agora"}
        pergunta={
          preventiva
            ? "O que o plano do mês pede, e em quais máquinas."
            : "O que a equipe tem na mão, com quem está, e o que já passou do combinado."
        }
        recorte="recorte: agora"
      >
        {preventiva ? (

          <p className="mb-3 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-900/60 dark:text-slate-400">
            <strong>{fila.length} itens do plano anual.</strong> Nenhum tem técnico e nenhum tem
            data programada — o gerador do mês não grava os dois. Não é uma fila com donos: é a
            lista do que o plano pede neste mês, e a equipe a puxa ao longo dele. O progresso está
            na sub-aba Reunião de alinhamento.
          </p>
        ) : null}

        <div className="mb-3 flex flex-wrap items-center gap-2">
          {(
            [
              ["todos", `Todos ${fila.length}`, fila.length],
              ["atrasada", `Atrasadas ${contagem.atrasada}`, contagem.atrasada],
              ["urgente", `Alta ou parada ${contagem.urgente}`, contagem.urgente],
              ["velha", `Há mais de 30 dias ${contagem.velha}`, contagem.velha],
              ["semDono", `Sem dono ${contagem.semDono}`, contagem.semDono],
            ] as [typeof chip, string, number][]
          ).map(([id, rotulo, n]) => (
            <button
              key={id}
              type="button"

              disabled={n === 0 && id !== "todos"}
              onClick={() => setChip(id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                chip === id
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : n === 0 && id !== "todos"
                    ? "border border-slate-200 text-slate-300 dark:border-slate-800 dark:text-slate-700"
                    : "border border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {rotulo}
            </button>
          ))}
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="procurar equipamento, problema, quem abriu ou quem está"
            className="min-w-56 flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        {listada.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            {fila.length === 0 ? "Nada em aberto nesta aba." : "Nenhum item com esse recorte."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Ordenavel linhas={listada} ordemNatural="da situação" valorDe={(f, c) => (c === "situacao" ? (f.situacao ? { atrasado: 3, atencao: 2, no_prazo: 1 }[f.situacao.estado] * 100000 + (f.idade ?? 0) : null) : c === "urgencia" ? pesoUrgencia(f.c.urgencia) : c === "local" ? f.c.local || null : c === "descricao" ? f.c.descricao : c === "abertoPor" ? f.c.solicitante || null : c === "quem" ? nomesDoChamado(f.c).join(", ") || null : c === "assumidoHa" ? f.assumidoHa : null)}>
              {(o) => (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                      <ThOrdenavel {...o.cabecalho("situacao")} className="py-2 pr-3">Situação</ThOrdenavel>
                      {!preventiva && <ThOrdenavel {...o.cabecalho("urgencia")} className="py-2 pr-3">Urg.</ThOrdenavel>}
                      <ThOrdenavel {...o.cabecalho("local", true)} className="py-2 pr-3">Equipamento</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("descricao", true)} className="py-2 pr-3">O que foi pedido</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("abertoPor", true)} className="py-2 pr-3">Aberto por</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("quem", true)} className="py-2 pr-3">Com quem</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("assumidoHa")} className="py-2">Assumido há</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((f) => {
                      const nomes = nomesDoChamado(f.c);
                      const urgente = pesoUrgencia(f.c.urgencia) >= 3;
                      return (
                        <tr
                          key={f.c.id}
                          className="border-b border-slate-100 align-top dark:border-slate-800/60"
                        >
                          <td className="py-2 pr-3">
                            <span
                              className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                                CORES_SITUACAO[f.situacao?.estado ?? "no_prazo"]
                              }`}
                            >
                              {f.situacao ? ROTULO_SITUACAO[f.situacao.estado] : "sem data"}
                            </span>{" "}
                            <span className="text-xs text-slate-400">{dias(f.idade)}</span>
                          </td>

                          {!preventiva && (
                            <td className="py-2 pr-3">
                              <span
                                className={`text-xs ${
                                  urgente
                                    ? "rounded bg-rose-600 px-1.5 py-0.5 font-semibold text-white"
                                    : "text-slate-500 dark:text-slate-400"
                                }`}
                              >
                                {f.c.urgencia || "—"}
                              </span>
                            </td>
                          )}
                          <td className="py-2 pr-3 text-slate-800 dark:text-slate-200">
                            {f.c.local || "—"}
                          </td>
                          <td className="max-w-md py-2 pr-3 text-slate-600 dark:text-slate-400">
                            {f.c.descricao}
                          </td>

                          <td className="py-2 pr-3">
                            <span className="whitespace-nowrap text-slate-700 dark:text-slate-300">
                              {f.c.solicitante || "—"}
                            </span>
                            {f.c.setor && (
                              <span className="block text-xs text-slate-400">{f.c.setor}</span>
                            )}
                          </td>
                          <td className="py-2 pr-3 whitespace-nowrap">
                            {nomes.length > 0 ? (
                              <span className="text-slate-700 dark:text-slate-300">
                                {nomes.join(", ")}
                              </span>
                            ) : (
                              <span className="text-amber-700 dark:text-amber-400">sem dono</span>
                            )}
                          </td>

                          <td className="py-2 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                            {f.assumidoHa === null ? (
                              <span className="text-slate-400">{ROTULO_ESTADO[f.c.estado]}</span>
                            ) : (
                              `${f.assumidoHa}d`
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
        )}

        <p className="mt-3 text-xs text-slate-400">
          Para designar, datar ou concluir, a ação está no{" "}
          <Link href="/manutencao/tecnico" className="text-teal-700 underline dark:text-teal-400">
            Controle de atividades
          </Link>
          . Esta tela aponta; aquela resolve.
        </p>
      </Secao>

      {!preventiva ? (
        <Secao
          titulo="Entrou e saiu, mês a mês"
          pergunta="A equipe está dando conta do que entra? E a entrega está subindo ou caindo?"
          recorte="últimos 4 meses · só chamados"
        >
          <div className="space-y-3">
            {meses.map((m) => (
              <div key={m.chave}>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {m.rotulo}
                    {m.parcial && <span className="ml-1 text-slate-400">(mês incompleto)</span>}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    entraram {m.entrou} · saíram {m.saiu}
                    {m.porPessoa.length > 0 && (
                      <span className="text-slate-400">
                        {" "}
                        ({m.porPessoa.map((p) => `${p.tecnico} ${p.concluidos}`).join(", ")})
                      </span>
                    )}
                  </span>
                </div>
                <div className="mt-1 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="w-14 shrink-0 text-[10px] uppercase text-slate-400">entrou</span>
                    <div className="h-2 flex-1 overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded bg-slate-400"
                        style={{ width: `${(m.entrou / maiorMes) * 100}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-14 shrink-0 text-[10px] uppercase text-slate-400">saiu</span>
                    <div className="h-2 flex-1 overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded bg-teal-500"
                        style={{ width: `${(m.saiu / maiorMes) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-3 text-xs text-slate-400">
            {proc.concluidosSemData - proc.semDataQuePreventiva} conclusões de chamado não têm data
            e <strong>não entram na barra de &quot;saiu&quot;</strong> de mês nenhum. Os meses mais
            antigos parecem piores do que foram por causa disso.
          </p>
        </Secao>
      ) : (
        <Secao
          titulo="Por que não há série mensal de preventiva"
          pergunta="A pergunta que esta tela se recusa a responder, e o motivo."
          recorte="—"
        >
          <p className="text-sm text-slate-600 dark:text-slate-400">
            O plano preventivo foi importado de uma vez, com os itens já concluídos retroagidos.
            <br />
            <br />
            Uma série mensal de preventiva desenharia <strong>a data da importação</strong>, não o
            trabalho da fábrica. Ela volta a fazer sentido quando houver alguns meses gerados pelo
            agendador.
          </p>
        </Secao>
      )}

      {!preventiva && equipamentos.length > 0 && (
        <details className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <summary className="cursor-pointer text-base font-semibold text-slate-900 dark:text-slate-100">
            Onde dói{" "}
            <span className="text-xs font-normal text-slate-400">
              · o equipamento que mais dá trabalho, no histórico
            </span>
          </summary>
          <Ordenavel linhas={equipamentos} ordemNatural="do mais chamado">
            {(o) => (
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("nome", true)} className="py-2">Equipamento</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("corretivas")} alinhamento="direita" className="py-2">Chamados</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("abertos")} alinhamento="direita" className="py-2">Em aberto</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((e) => (
                    <tr key={e.nome} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-1.5 text-slate-800 dark:text-slate-200">{e.nome}</td>
                      <td className="py-1.5 text-right tabular-nums">{e.corretivas}</td>
                      <td
                        className={`py-1.5 text-right tabular-nums ${
                          e.abertos > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-400"
                        }`}
                      >
                        {e.abertos}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>

          <p className="mt-2 text-xs text-slate-400">
            &quot;{EQUIPAMENTO_OUTROS}&quot; fica de fora: é o balde das demandas prediais e de
            área, que não têm máquina. Ele é o maior grupo da base e ocuparia o topo sem responder
            nada.
          </p>
        </details>
      )}

      <details className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <summary className="cursor-pointer text-base font-semibold text-slate-900 dark:text-slate-100">
          Como estes números são feitos
        </summary>
        <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <li>
            <strong>Entrega é a data do SERVIÇO</strong> (<code>realizado_em</code>), com a do
            registro como reserva. {proc.concluidosComData} dos {proc.concluidos} concluídos têm
            uma das duas.
          </li>
          <li>
            <strong>
              {proc.concluidosSemData} concluídos não têm data e ficam fora de todo período.
            </strong>{" "}
            {proc.semDataQuePreventiva} deles são do plano preventivo. Por dono:{" "}
            {proc.donosSemData.map((d) => `${d.tecnico} ${d.quantos}`).join(", ")}.
          </li>
          <li>
            <strong>Chamado com mais de um nome conta para cada um</strong>, então a soma por
            pessoa pode passar o total de chamados. É o certo: o serviço foi dos dois.
          </li>
          <li>
            <strong>O plano preventivo não é comparável com a série de chamados.</strong> Ele são{" "}
            {proc.preventivasVivas} dos {proc.corretivasVivas + proc.preventivasVivas} itens vivos e
            entrou quase todo num único dia. Por isso as duas naturezas nunca somam num mesmo
            gráfico aqui.
          </li>
          <li>
            <strong>Horas existem em {proc.comHoras} dos {proc.concluidos} concluídos</strong> e a
            cobertura está subindo — o campo é novo, não morto. <strong>Custo</strong> aparece em{" "}
            {proc.comCusto} de {proc.totalDeChamados}, e por isso não há cartão de custo.{" "}
            <strong>MTTR não existe aqui</strong>: o que dá para medir é da abertura à conclusão,
            e isso inclui fila, espera de peça e fim de semana.
            {lead && (
              <>
                {" "}
                Hoje a <strong>mediana é de {lead.mediana} dias</strong> em {lead.amostra} chamados
                com as duas datas — mediana e não média, porque um chamado de 85 dias entre
                dezesseis de uma semana puxaria a média para um número que não descreve caso nenhum.
              </>
            )}
          </li>
        </ul>
      </details>
    </div>
  );
}

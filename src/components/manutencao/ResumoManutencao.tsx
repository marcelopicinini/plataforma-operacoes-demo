"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useChamadosVivos } from "@/lib/manutencao/useChamadosVivos";
import { montarCabecalho, DIAS_PARADO, type LinhaDoCabecalho } from "@/lib/manutencao/cabecalho";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { recursoIdPorCaminho } from "@/lib/perfil/catalogo";
import { CaixaDeCabecalho } from "@/components/ui/base";
import ChamadoNaJanela from "./ChamadoNaJanela";

const FILA = "/manutencao/tecnico";
const fmt = (n: number) => n.toLocaleString("pt-BR");

export default function ResumoManutencao() {
  const { podeVer, carregado } = usePermissoes();
  const recurso = recursoIdPorCaminho(FILA);
  if (!carregado || (recurso && !podeVer(recurso))) return null;
  return <Cabecalho />;
}

function Lista({ linhas, total, vazio, onAbrir }: { linhas: LinhaDoCabecalho[]; total: number; vazio: string; onAbrir: (id: string) => void }) {
  if (!linhas.length) return <p className="mt-2 text-xs text-slate-400">{vazio}</p>;
  return (
    <ul className="mt-2 max-h-32 space-y-0.5 overflow-y-auto pr-1">
      {linhas.map((l) => (
        <li key={l.id}>
          <button
            type="button"
            onClick={() => onAbrir(l.id)}
            className="flex w-full items-baseline gap-2 rounded px-1 py-0.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800/70"
            title={`${l.local} · ${l.descricao}${l.setor ? ` (${l.setor})` : ""}. Clique para abrir.`}
          >
            <span className={`h-1.5 w-1.5 shrink-0 translate-y-[-1px] rounded-full ${l.urgente ? "bg-red-500" : "bg-slate-300 dark:bg-slate-600"}`} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">
              <strong className="font-medium">{l.local}</strong>
              {l.descricao && <span className="text-slate-500 dark:text-slate-400"> · {l.descricao}</span>}
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums text-slate-400">{l.porque}</span>
          </button>
        </li>
      ))}
      {total > linhas.length && (
        <li className="text-xs">
          <Link href={FILA} className="text-teal-700 underline decoration-dotted hover:text-teal-800 dark:text-teal-400">
            e mais {total - linhas.length} no controle de atividades
          </Link>
        </li>
      )}
    </ul>
  );
}

function Contador({ valor, rotulo, tom }: { valor: number; rotulo: string; tom: "vermelho" | "ambar" | "neutro" }) {
  const cor =
    valor === 0
      ? "text-slate-400"
      : tom === "vermelho"
        ? "text-red-600 dark:text-red-400"
        : tom === "ambar"
          ? "text-amber-600 dark:text-amber-400"
          : "text-slate-800 dark:text-slate-100";
  return (
    <div>
      <p className={`text-base font-semibold tabular-nums ${cor}`}>{fmt(valor)}</p>
      <p className="text-xs text-slate-400">{rotulo}</p>
    </div>
  );
}

function Cabecalho() {
  const { chamados, carregado, erro } = useChamadosVivos();
  const c = useMemo(() => (carregado ? montarCabecalho(chamados, new Date()) : null), [chamados, carregado]);

  const [aberto, setAberto] = useState<string | null>(null);

  if (erro) {
    return (
      <div className="mb-5 rounded-lg border border-red-300 bg-red-50 px-5 py-3 text-sm text-red-800 dark:border-red-800/60 dark:bg-red-500/10 dark:text-red-300">
        Não consegui ler os chamados para o resumo: {erro}
      </div>
    );
  }
  if (!c) return <CaixaDeCabecalho className="mb-5 h-40 animate-pulse" />;

  const p = c.preventivas;
  const pct = p.percentual === null ? null : Math.round(p.percentual * 100);

  return (
    <CaixaDeCabecalho className="mb-5">
      {aberto && <ChamadoNaJanela id={aberto} aoFechar={() => setAberto(null)} />}
      <div className="grid gap-x-8 gap-y-5 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,0.85fr)]">

        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-slate-400">Chamados abertos</p>
          <Link href={FILA} className="mt-0.5 block text-3xl font-semibold text-slate-900 hover:text-teal-700 dark:text-slate-100 dark:hover:text-teal-400">
            {fmt(c.abertos)} <span className="text-lg font-normal text-slate-400">corretivos</span>
          </Link>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {c.semDono > 0 ? <strong className="text-amber-600 dark:text-amber-400">{c.semDono} sem dono</strong> : "todos com dono"}
            {" "}· {c.emAndamento} em andamento
            {c.aguardandoPeca > 0 && ` · ${c.aguardandoPeca} esperando peça`}
            {c.aguardandoFornecedor > 0 && ` · ${c.aguardandoFornecedor} esperando fornecedor`}
          </p>
          <p className="mt-3 text-xs uppercase tracking-wide text-slate-400" title="Chamados corretivos abertos ontem e hoje, desde a meia-noite de ontem (as preventivas do plano ficam fora).">
            Novas solicitações · ontem e hoje <span className="normal-case tracking-normal text-slate-500">({c.novos.total})</span>
          </p>
          <Lista linhas={c.novos.lista} total={c.novos.total} vazio="Nenhum chamado novo ontem nem hoje." onAbrir={setAberto} />
        </div>

        <div className="min-w-0">
          <p
            className="text-xs uppercase tracking-wide text-slate-400"
            title={`Urgente: urgência alta, crítica ou máquina parada. Atrasado: passou do prazo combinado pela urgência (3, 7 ou 15 dias). Parado há muito: aberto há mais de ${DIAS_PARADO} dias, ou esperando peça/fornecedor há mais de 7.`}
          >
            Precisa de atenção
          </p>
          <div className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
            <Contador valor={c.urgentes} rotulo="urgentes" tom="vermelho" />
            <Contador valor={c.atrasados} rotulo="atrasados" tom="ambar" />
            <Contador valor={c.parados} rotulo="parados há muito" tom="ambar" />
          </div>
          <Lista linhas={c.atencao.lista} total={c.atencao.total} vazio="Nada urgente, atrasado ou parado. Fila em dia." onAbrir={setAberto} />
        </div>

        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-slate-400" title="As preventivas que o plano abriu neste mês, contadas pelo mês de abertura.">
            Preventivas do mês
          </p>
          {p.doMes > 0 ? (
            <>
              <p className="mt-0.5 text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {p.feitas}
                <span className="text-lg font-normal text-slate-400"> de {p.doMes}</span>
              </p>
              <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-1.5 rounded-full bg-teal-500" style={{ width: `${Math.max(2, pct ?? 0)}%` }} />
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {pct}% feitas · {p.pendentes} pendentes · {p.diasRestantes === 1 ? "último dia do mês" : `faltam ${p.diasRestantes} dias`}
              </p>
            </>
          ) : (
            <p className="mt-1 text-xs text-slate-400">O plano ainda não abriu as preventivas deste mês.</p>
          )}
          {p.atrasadasDeMesesAnteriores.length > 0 && (
            <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
              {p.atrasadasDeMesesAnteriores.length} preventiva(s) de meses anteriores ainda aberta(s)
            </p>
          )}
          <div className="mt-3 flex gap-6">
            <Contador valor={c.concluidosNaSemana} rotulo="concluídos em 7 dias" tom="neutro" />
          </div>
        </div>
      </div>
    </CaixaDeCabecalho>
  );
}

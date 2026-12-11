"use client";

import { useMemo, useState } from "react";
import { EH_ADMIN_OU_GESTOR, usePapel } from "@/lib/perfil/usePapel";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useChamadosVivos } from "@/lib/manutencao/useChamadosVivos";
import { ehPreventiva } from "@/lib/manutencao/tipo";
import { estaVivo } from "@/lib/manutencao/chamadoVivo";
import { ultimoMovimento } from "@/lib/manutencao/vivoParaChamado";
import AbasDemanda, { type AbaDemanda } from "./AbasDemanda";
import ReuniaoManutencao from "./ReuniaoManutencao";
import VisaoGeralManutencao from "./VisaoGeralManutencao";
import HistoricoManutencao from "./HistoricoManutencao";
import TodasAsSolicitacoes from "./TodasAsSolicitacoes";
import { Carregando } from "@/components/ui/base";

type SubAba = "visao" | "reuniao" | "solicitacoes" | "historico";

export default function PainelManutencao() {
  const { carregado: papelCarregado } = usePapel();
  const acesso = useAcessoDaTela("manutencao.painel", EH_ADMIN_OU_GESTOR);
  const vivos = useChamadosVivos();

  const [aba, setAba] = useState<AbaDemanda>("manutencao");

  const [sub, setSub] = useState<SubAba>("reuniao");
  const [gerando, setGerando] = useState(false);
  const [msgGeracao, setMsgGeracao] = useState<string | null>(null);

  const [agora] = useState(() => new Date());

  const movimento = useMemo(() => ultimoMovimento(vivos.chamados), [vivos.chamados]);

  const preventivasDoMes = useMemo(() => {
    const inicio = new Date(agora.getFullYear(), agora.getMonth(), 1);
    const doMes = vivos.chamados.filter(
      (c) => ehPreventiva(c.tipo) && c.abertoEm !== null && c.abertoEm >= inicio
    );
    const criadaEm = doMes.reduce<Date | null>(
      (menor, c) => (c.abertoEm && (!menor || c.abertoEm < menor) ? c.abertoEm : menor),
      null
    );
    return { quantas: doMes.length, criadaEm };
  }, [vivos.chamados, agora]);

  const contagemAbas = useMemo(() => {
    const v = vivos.chamados.filter(estaVivo);
    return {
      manutencao: v.filter((c) => !ehPreventiva(c.tipo)).length,
      preventiva: v.filter((c) => ehPreventiva(c.tipo)).length,
    };
  }, [vivos.chamados]);

  async function gerarPreventivas() {
    setGerando(true);
    setMsgGeracao(null);
    try {
      const r = await fetch("/api/manutencao/gerar-preventivas", { method: "POST" });
      const corpo = (await r.json()) as {
        criados?: number;
        jaExistiam?: number;
        porHoras?: number;
        erro?: string;
        mensagem?: string;
      };
      if (!r.ok) setMsgGeracao(`Não foi possível gerar: ${corpo.erro ?? r.status}`);
      else if (corpo.mensagem?.includes("virada de chave")) setMsgGeracao(corpo.mensagem);
      else if ((corpo.criados ?? 0) === 0)
        setMsgGeracao(`Nada a gerar: as ${corpo.jaExistiam ?? 0} preventivas deste mês já existem.`);
      else {
        const extra = corpo.porHoras ? ` (${corpo.porHoras} por horas de máquina)` : "";
        setMsgGeracao(`${corpo.criados} preventiva(s) criada(s)${extra}.`);
      }
    } catch (e) {
      setMsgGeracao(`Falha de rede: ${(e as Error).message}`);
    }
    setGerando(false);
  }

  if (!papelCarregado || !vivos.carregado) {
    return <Carregando oQue="o painel" />;
  }

  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Este painel mostra carga individual da equipe e está restrito a administrador e gestor.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            ["reuniao", "Reunião de alinhamento"],
            ["visao", "Entrega e equipe"],

            ["solicitacoes", "Todas as solicitações"],
            ["historico", "Histórico"],
          ] as [SubAba, string][]
        ).map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSub(id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${
              sub === id
                ? "border-teal-500 text-teal-700 dark:text-teal-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {rotulo}
          </button>
        ))}
      </nav>

      {vivos.erro && (
        <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700/50 dark:bg-red-500/10 dark:text-red-300">
          {vivos.erro}
        </p>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Fila viva da equipe · {vivos.chamados.length} chamados
        {movimento && <> · último movimento em {movimento.toLocaleDateString("pt-BR")}</>}
        <button
          type="button"
          onClick={() => vivos.recarregar()}
          className="ml-2 rounded border border-slate-300 px-2 py-0.5 text-xs transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          Atualizar
        </button>
      </p>

      <div hidden={sub !== "reuniao"}>
        <ReuniaoManutencao />
      </div>

      <div hidden={sub !== "visao"} className="space-y-5">
        <EstadoDoAgendador
          preventivasDoMes={preventivasDoMes}
          gerando={gerando}
          msg={msgGeracao}
          onGerar={gerarPreventivas}
        />

        <AbasDemanda aba={aba} onTrocar={setAba} contagem={contagemAbas} />

        <VisaoGeralManutencao
          chamados={vivos.chamados}
          agora={agora}
          preventiva={aba === "preventiva"}
        />
      </div>

      <div hidden={sub !== "solicitacoes"}>
        <TodasAsSolicitacoes chamados={vivos.chamados} agora={agora} />
      </div>

      <div hidden={sub !== "historico"}>
        <HistoricoManutencao chamados={vivos.chamados} agora={agora} />
      </div>
    </div>
  );
}

function EstadoDoAgendador({
  preventivasDoMes,
  gerando,
  msg,
  onGerar,
}: {
  preventivasDoMes: { quantas: number; criadaEm: Date | null };
  gerando: boolean;
  msg: string | null;
  onGerar: () => void;
}) {
  const { quantas, criadaEm } = preventivasDoMes;
  const mes = new Date().toLocaleDateString("pt-BR", { month: "long" });
  const vazio = quantas === 0;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
        vazio
          ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-200"
          : "border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400"
      }`}
    >
      <span>
        {vazio ? (
          <>
            <strong>Nenhuma preventiva de {mes} na fila.</strong> O agendador roda todo dia às 6h e
            cria o que falta — se já passou da virada do mês, alguma coisa impediu.
          </>
        ) : (
          <>
            <strong>
              {quantas} preventiva{quantas === 1 ? "" : "s"} de {mes}
            </strong>{" "}
            na fila
            {criadaEm && <> desde {criadaEm.toLocaleDateString("pt-BR")}</>}, criadas pelo agendador
            a partir do plano anual. Nada a fazer aqui.
          </>
        )}
      </span>
      {vazio && (
        <button
          type="button"
          onClick={onGerar}
          disabled={gerando}
          className="shrink-0 rounded-md bg-amber-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-amber-700 disabled:opacity-40"
        >
          {gerando ? "Gerando…" : "Gerar agora"}
        </button>
      )}
      {msg && <span className="w-full text-xs text-slate-500 dark:text-slate-400">{msg}</span>}
    </div>
  );
}

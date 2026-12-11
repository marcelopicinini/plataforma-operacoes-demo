"use client";

import { useMemo, useState } from "react";
import { MESES, type TarefaPlano } from "@/lib/manutencao/plano";
import { useChamadosDoPlano } from "@/lib/manutencao/useChamadosDoPlano";
import {
  atrasadasAnteriores,
  mesPadraoDoPlano,
  mesSeguinte,
  pendenciasDoMes,
  type OcorrenciaPendente,
} from "@/lib/manutencao/planoDoMes";
import { ROTULO_DO_ESTADO } from "@/lib/manutencao/fichaDaMaquina";
import { Aviso, Carregando, Chip, INPUT, Secao, Vazio, botao } from "@/components/ui/base";
import ChamadoNaJanela from "./ChamadoNaJanela";

const hoje = () => new Date();
const TOQUE = "inline-flex min-h-10 items-center justify-center";

const normalizar = (s: string) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

export default function PendenciasDoPlano({ tarefas, aoVerPlano }: { tarefas: TarefaPlano[]; aoVerPlano: () => void }) {
  const { chamados, carregado, erro } = useChamadosDoPlano();
  const [escolhido, setEscolhido] = useState<{ ano: number; mes: number } | null>(null);
  const [busca, setBusca] = useState("");
  const [naJanela, setNaJanela] = useState<string | null>(null);

  const agora = hoje();
  const atual = { ano: agora.getFullYear(), mes: agora.getMonth() + 1 };
  const seguinte = mesSeguinte(atual.ano, atual.mes);

  const padrao = useMemo(() => mesPadraoDoPlano(tarefas, chamados, new Date()), [tarefas, chamados]);
  const alvo = escolhido ?? padrao;
  const doMes = useMemo(() => pendenciasDoMes(tarefas, chamados, alvo.ano, alvo.mes, new Date()), [tarefas, chamados, alvo.ano, alvo.mes]);
  const vendoAtual = alvo.ano === atual.ano && alvo.mes === atual.mes;
  const anteriores = useMemo(() => (vendoAtual ? atrasadasAnteriores(tarefas, chamados, new Date()) : []), [vendoAtual, tarefas, chamados]);

  const filtrar = (l: OcorrenciaPendente[]) => {
    const b = normalizar(busca);
    if (!b) return l;
    return l.filter((o) => normalizar(`${o.tarefa.maquina} ${o.tarefa.componente} ${o.tarefa.servico} ${o.tarefa.setor}`).includes(b));
  };

  if (!carregado) return <Carregando oQue="o que falta fazer" />;
  if (erro) return <Aviso tom="ruim" texto={erro} />;

  const nomeAtual = MESES[atual.mes - 1].toLowerCase();
  const frase =
    escolhido !== null
      ? `Mostrando ${doMes.rotulo.toLowerCase()}.`
      : padrao.motivo === "mes_seguinte"
        ? `Nada pendente em ${nomeAtual}: mostrando ${doMes.rotulo.toLowerCase()}, o próximo mês.`
        : padrao.motivo === "nada_pendente"
          ? `Nada pendente em ${nomeAtual} nem no mês seguinte.`
          : `Mostrando ${doMes.rotulo.toLowerCase()}, o mês atual.`;

  const lista = filtrar(doMes.pendentes);
  const listaAnteriores = filtrar(anteriores);

  function linha(o: OcorrenciaPendente) {
    const c = o.chamado;
    return (
      <li key={`${o.tarefa.id}-${o.ano}-${o.mes}`} className="space-y-1.5 py-3 first:pt-1 last:pb-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {o.atrasada && <Chip rotulo={`atrasada · ${MESES[o.mes - 1].toLowerCase()}`} tom="ruim" />}
          {c ? (
            <Chip rotulo={c.tecnico ? `${ROTULO_DO_ESTADO[c.estado] ?? c.estado} · ${c.tecnico}` : `${ROTULO_DO_ESTADO[c.estado] ?? c.estado} · sem ninguém`} tom={c.estado === "em_andamento" ? "trabalho" : c.tecnico ? "fila" : "neutro"} />
          ) : (
            <Chip rotulo="sem chamado ainda" tom="neutro" title="O chamado do mês nasce no dia 1º, pelo agendador" />
          )}
        </div>
        <p className="font-medium text-slate-900 dark:text-slate-100">{o.tarefa.maquina}</p>
        <p className="text-sm text-slate-600 dark:text-slate-300">{o.tarefa.componente}</p>
        {o.tarefa.servico && <p className="line-clamp-2 text-xs text-slate-400">{o.tarefa.servico}</p>}
        {c && (
          <button type="button" onClick={() => setNaJanela(c.id)} className={`${TOQUE} ${botao("calmo", "medio")}`}>
            Ver o chamado
          </button>
        )}
      </li>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {[
          { rotulo: `${MESES[atual.mes - 1]} (atual)`, ...atual },
          { rotulo: MESES[seguinte.mes - 1], ...seguinte },
        ].map((m) => {
          const ativo = alvo.ano === m.ano && alvo.mes === m.mes;
          return (
            <button key={`${m.ano}-${m.mes}`} type="button" aria-pressed={ativo} onClick={() => setEscolhido({ ano: m.ano, mes: m.mes })} className={`${TOQUE} ${botao(ativo ? "firme" : "calmo", "medio")}`}>
              {m.rotulo}
            </button>
          );
        })}
        <button type="button" onClick={aoVerPlano} className={`${TOQUE} ${botao("calmo", "medio")}`}>
          Plano completo
        </button>
      </div>

      <div>
        <p className="text-sm text-slate-600 dark:text-slate-300">{frase}</p>
        <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
          {doMes.pendentes.length} pendente{doMes.pendentes.length === 1 ? "" : "s"}
          {vendoAtual && anteriores.length > 0 && ` · ${anteriores.length} atrasada${anteriores.length === 1 ? "" : "s"} de meses anteriores`}
        </p>
        <p className="text-xs text-slate-400">
          {doMes.feitas + doMes.presumidas} de {doMes.previstas} feitas em {MESES[alvo.mes - 1].toLowerCase()}
          {doMes.presumidas > 0 && ` (${doMes.presumidas} registradas fora da plataforma)`}
        </p>
      </div>

      {(doMes.pendentes.length > 0 || anteriores.length > 0) && (
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar máquina ou componente" className={`${INPUT} min-h-10`} />
      )}

      {listaAnteriores.length > 0 && (
        <Secao titulo={`Atrasadas de meses anteriores · ${listaAnteriores.length}`} explica="O mês acabou e ninguém registrou a preventiva na plataforma.">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">{listaAnteriores.map(linha)}</ul>
        </Secao>
      )}

      {doMes.pendentes.length === 0 ? (
        <Vazio titulo={`Nada pendente em ${doMes.rotulo.toLowerCase()}.`} comoResolver={doMes.previstas === 0 ? "O plano não tem preventiva neste mês." : "Todas as preventivas do mês estão feitas."} />
      ) : lista.length === 0 ? (
        <Vazio titulo="Nenhuma preventiva com essa busca." />
      ) : (
        <Secao titulo={`Pendentes em ${doMes.rotulo.toLowerCase()} · ${lista.length}`} explica="Por máquina. A preventiva fecha dentro do mês dela; depois disso, atrasa.">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">{lista.map(linha)}</ul>
        </Secao>
      )}

      {naJanela && <ChamadoNaJanela id={naJanela} aoFechar={() => setNaJanela(null)} />}
    </div>
  );
}

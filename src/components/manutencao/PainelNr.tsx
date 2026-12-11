"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { Aviso, Campo, Cartao, Carregando, Chip, INPUT, SemAcesso, SemTabela, Secao, ThOrdenavel, botao, botaoMiudo } from "@/components/ui/base";
import { ordenarPor, proximaOrdem, valorDaColuna, type Ordem } from "@/lib/tabela/ordem";
import { dataBr } from "@/lib/formato";
import { useNr, type MudancaDePendencia } from "@/lib/nr/useNr";
import { ORIGEM_TELA, familiasNoCronograma, porSetor, resumoDoCronograma, type MaquinaDoCronograma } from "@/lib/nr/cronograma";
import { BLOCOS, filtrarPendencias, FILTRO_VAZIO, idadeDaApr, impedimentoParaConcluir, impedimentoParaNaoAplicar, kpis, pendenciasDaProposta, prazosProximos, propostaVencida, resumoPorEquipamento, rotuloDoValor, seriesDeInvestimento, visaoGeral, type Bloco, type FiltroDePendencias, type ResumoDoBloco } from "@/lib/nr/regua";
import { lerEntregaDaIa, type LeituraDaApr } from "@/lib/nr/importarApr";
import { EXEMPLO_DE_ENTREGA, ROTEIRO_DA_APR } from "@/lib/nr/roteiroDaApr";
import { CATEGORIAS, ETAPAS, STATUS_PENDENCIA, type BaseNr, type ClasseRisco, type Decisao, type Etapa, type Pendencia, type Proposta, type StatusPendencia } from "@/lib/nr/tipos";
import Ordenavel from "@/components/ui/Ordenavel";
import ComboBox from "@/components/ui/ComboBox";
import { usePergunta } from "@/components/ui/Pergunta";
import AnexosNr, { anexosDe } from "./nr/AnexosNr";
import EditorDaMaquina from "./nr/EditorDaMaquina";
import PautaNr from "./nr/PautaNr";
import PainelDaPendencia from "./nr/PainelDaPendencia";
import PlanoDeAcaoNr from "./nr/PlanoDeAcaoNr";
import RealizadosNr from "./nr/RealizadosNr";
import { CorpoDoResumo } from "./ResumoNr";
import { etapaAberta, etapasPorPendencia, impedimentoDasEtapas, type EtapaDaPendencia } from "@/lib/nr/etapas";
import EditorDaProposta from "./nr/EditorDaProposta";
import { pautaDaReuniao } from "@/lib/nr/regua";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const hojeLocalISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const rotuloStatus = (s: StatusPendencia) => STATUS_PENDENCIA.find((x) => x.id === s)?.rotulo ?? s;
const rotuloCategoria = (c: Pendencia["categoria"]) => CATEGORIAS.find((x) => x.id === c)?.curto ?? c;
const tomDaClasse = (c: ClasseRisco | null): "ruim" | "cliente" | "espera" | "neutro" => (c === "alto" ? "ruim" : c === "significativo" ? "cliente" : c === "atencao" ? "espera" : "neutro");
const tomDoStatus = (s: StatusPendencia): "bom" | "trabalho" | "fila" | "neutro" | "espera" => (s === "concluido" ? "bom" : s === "em_execucao" ? "trabalho" : s === "aprovado" || s === "orcado" ? "fila" : s === "nao_aplica" ? "neutro" : "espera");

const OPCOES_DE_STATUS = STATUS_PENDENCIA.map((s) => ({ value: s.id, label: s.rotulo }));
const OPCOES_DE_ETAPA = ETAPAS.map((e) => ({ value: e.id, label: e.rotulo }));
const OPCOES_DE_CLASSE = [
  { value: "", label: "todas" },
  { value: "alto", label: "alto (≥ 112,5)" },
  { value: "significativo", label: "significativo" },
  { value: "atencao", label: "atenção" },
  { value: "baixo", label: "baixo" },
];

type Nr = ReturnType<typeof useNr>;
type SubAba = "plano" | "realizados" | "visao" | "pauta" | "pendencias" | "maquinas" | "orcamentos" | "predio" | "apr";
const SUB_ABAS: { id: SubAba; rotulo: string; explica: string }[] = [
  { id: "visao", rotulo: "Visão geral", explica: "Máquinas, prédio e demais normas: quantas pendências existem, quantas já têm orçamento e o investimento por origem." },
  { id: "maquinas", rotulo: "Máquinas", explica: "Um cartão por equipamento: classe de risco, documentos, análise de risco (APR), valor orçado e avanço." },
  { id: "pendencias", rotulo: "Pendências", explica: "A lista única de não conformidades, com status, responsável, prazo e próxima etapa." },
  { id: "plano", rotulo: "Plano de ação", explica: "O que fazer primeiro, do maior risco para o menor." },
  { id: "realizados", rotulo: "Realizados", explica: "O que foi concluído num período, com a evidência de cada item." },
  { id: "orcamentos", rotulo: "Orçamentos", explica: "As propostas e a trilha de decisão: quem aprovou, quando e com qual ordem de compra." },
];

const RECURSO_DO_RESUMO = "manutencao.nrResumo";

export default function PainelNr() {
  const trabalho = useAcessoDaTela("manutencao.nr", ["admin"]);

  const resumo = useAcessoDaTela(RECURSO_DO_RESUMO, ["admin"]);
  const acesso = { carregado: trabalho.carregado && resumo.carregado, podeVer: trabalho.podeVer || resumo.podeVer, podeEditar: trabalho.podeEditar };
  const nr = useNr();
  const [aba, setAbaNaTela] = useState<SubAba>("visao");

  const setAba = (a: SubAba) => {
    setAbaNaTela(a);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("aba", a);
      window.history.replaceState(null, "", u.toString());
    } catch {

    }
  };

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const pedida = new URLSearchParams(window.location.search).get("aba");
    if (pedida && SUB_ABAS.some((x) => x.id === pedida)) setAbaNaTela(pedida as SubAba);
  }, []);

  /* eslint-enable react-hooks/set-state-in-effect */
  const [filtro, setFiltro] = useState<FiltroDePendencias>(FILTRO_VAZIO);
  const hoje = useMemo(() => hojeLocalISO(), []);

  if (!acesso.carregado || !nr.carregado) return <Carregando oQue="a conformidade NR" />;
  if (!acesso.podeVer) return <SemAcesso deQuem="Conformidade NR (Manutenção)" />;
  if (nr.faltaMigracao) return <SemTabela migracao="157-conformidade-nr.sql" />;

  return (
    <div className="space-y-4">
      {nr.erro && <Aviso tom="ruim" texto={`Não consegui ler o cadastro: ${nr.erro}`} />}
      {nr.base.pendencias.length === 0 && <Aviso tom="atencao" texto="Nenhuma pendência carregada ainda. Rode supabase/02-dados-ficticios.sql para carregar a demonstração." />}

      <div className="flex flex-wrap items-center gap-2">

        {SUB_ABAS.map((s) => {
          const n = contagemDaAba(s.id, nr);
          return (
            <button key={s.id} type="button" title={s.explica} onClick={() => setAba(s.id)} className={`rounded-md border px-3 py-1 text-sm transition ${aba === s.id ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400" : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
              {s.rotulo}{n !== null && <span className="ml-1.5 font-mono text-[11px] text-slate-400">{n}</span>}
            </button>
          );
        })}
      </div>

      {aba === "plano" && <PlanoDeAcaoNr nr={nr} hoje={hoje} podeEditar={acesso.podeEditar} />}
      {aba === "realizados" && <RealizadosNr nr={nr} hoje={hoje} />}
      {aba === "visao" && <VisaoGeral nr={nr} hoje={hoje} onVerBloco={(bloco, soSemOrcamento) => { setFiltro({ ...FILTRO_VAZIO, bloco, soSemOrcamento }); setAba("pendencias"); }} onVerPendencia={(codigo) => { setFiltro({ ...FILTRO_VAZIO, status: "", busca: codigo }); setAba("pendencias"); }} />}
      {aba === "pauta" && <PautaNr nr={nr} hoje={hoje} podeEditar={acesso.podeEditar} cartaoDaProposta={(p) => <CartaoDaProposta p={p} nr={nr} hoje={hoje} podeEditar={acesso.podeEditar} />} onVerPendencia={(codigo) => { setFiltro({ ...FILTRO_VAZIO, status: "", busca: codigo }); setAba("pendencias"); }} />}
      {aba === "pendencias" && <Pendencias nr={nr} filtro={filtro} onFiltro={setFiltro} hoje={hoje} podeEditar={acesso.podeEditar} />}
      {aba === "maquinas" && <Maquinas nr={nr} hoje={hoje} podeEditar={acesso.podeEditar} onVerPendencias={(equipamentoId) => { setFiltro({ ...FILTRO_VAZIO, equipamentoId, status: "" }); setAba("pendencias"); }} />}
      {aba === "orcamentos" && <Orcamentos nr={nr} hoje={hoje} podeEditar={acesso.podeEditar} />}
      {aba === "predio" && <Predio nr={nr} hoje={hoje} podeEditar={acesso.podeEditar} />}
      {aba === "apr" && <NovaApr nr={nr} podeEditar={acesso.podeEditar} />}
    </div>
  );
}

function contagemDaAba(id: SubAba, nr: Nr): number | null {
  const { base } = nr;
  switch (id) {
    case "pendencias": return base.pendencias.filter((p) => p.status !== "concluido" && p.status !== "nao_aplica").length;

    case "realizados": {
      const ano = new Date().getFullYear().toString();
      return base.pendencias.filter((p) => p.status === "concluido" && (p.concluidaEm ?? "").startsWith(ano)).length + (base.etapasDasPendencias ?? []).filter((e) => e.status === "concluido" && (e.concluidaEm ?? "").startsWith(ano)).length;
    }
    case "plano": {
      const abertas = new Set(base.pendencias.filter((p) => p.status !== "concluido" && p.status !== "nao_aplica").map((p) => p.id));
      return base.etapasDisponivel === false ? null : (base.etapasDasPendencias ?? []).filter((e) => e.tipo === "fisica" && etapaAberta(e) && abertas.has(e.pendenciaId)).length;
    }

    case "maquinas": return base.cronograma.length > 0 ? resumoDoCronograma(base.cronograma).maquinas : base.equipamentos.filter((e) => e.grupo === "maquina_com_apr").length;
    case "orcamentos": return base.propostas.filter((p) => p.decisao !== "substituido").length;
    case "predio": return base.pendencias.filter((p) => (p.categoria === "predio_investimento" || p.categoria === "predio_verificacao") && p.status !== "nao_aplica").length;

    case "pauta": { const pa = pautaDaReuniao(base, hojeLocalISO()); return pa.decidir.length + pa.darDono.length; }
    default: return null;
  }
}

function VisaoGeral({ nr, hoje, onVerBloco, onVerPendencia }: { nr: Nr; hoje: string; onVerBloco: (bloco: Bloco, soSemOrcamento: boolean) => void; onVerPendencia: (codigo: string) => void }) {
  const { base } = nr;
  const blocos = useMemo(() => visaoGeral(base), [base]);
  const k = useMemo(() => kpis(base, hoje), [base, hoje]);

  const cron = useMemo(() => resumoDoCronograma(base.cronograma), [base.cronograma]);
  const familias = useMemo(() => familiasNoCronograma(base.cronograma), [base.cronograma]);
  const setores = useMemo(() => porSetor(base.cronograma), [base.cronograma]);
  const totalAbertas = blocos.reduce((a, b) => a + b.abertas, 0);
  const totalCom = blocos.reduce((a, b) => a + b.comOrcamento, 0);
  const totalSem = blocos.reduce((a, b) => a + b.semOrcamento, 0);
  const totalConcluidas = blocos.reduce((a, b) => a + b.concluidas, 0);
  const totalNaoSeAplica = blocos.reduce((a, b) => a + b.naoSeAplica, 0);
  const obrigacoesAbertas = base.obrigacoes.filter((o) => o.aplicavel && o.status !== "concluido" && o.status !== "nao_aplica");
  const documentosPendentes = base.documentos.filter((d) => d.status === "pendente" || d.status === "solicitado");

  return (
    <div className="space-y-4">

      <CorpoDoResumo nr={nr} hoje={hoje} embutido />
      <div className="rounded-md border-l-4 border-teal-500 bg-teal-50 px-4 py-3 text-sm text-slate-700 dark:bg-teal-500/10 dark:text-slate-200">
        <strong>Como ler esta tela.</strong> Em cima, o <strong>parque de máquinas</strong> do cronograma de adequação: quantas existem, quantas já têm orçamento
        e quantas ainda não foram cotadas. Embaixo, as <strong>pendências</strong> das APRs já anexadas, em três blocos; em cada bloco a pendência está <strong>ou</strong> com orçamento <strong>ou</strong> sem.{" "}
        Os reais só se somam dentro do bloco e por origem: proposta formal e estimativa interna ficam lado a lado, com o rótulo;
        a mesma obra vista pela NR-35 e pelo prédio conta uma vez. Item &ldquo;não se aplica&rdquo; está fora de tudo.
      </div>

      {!base.cronogramaDisponivel ? (
        <div className="rounded-md border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <strong>O cronograma de adequação ainda não está no banco.</strong> Rode a migração{" "}
          <code className="font-mono">supabase/172-cronograma-nr.sql</code> e depois carregue a planilha com{" "}
          <code className="font-mono">npx tsx scripts/nr-carregar-cronograma.ts &quot;Cronograma NR12.xlsx&quot;</code>.
          Enquanto isso, os blocos abaixo continuam mostrando as pendências das APRs já anexadas.
        </div>
      ) : cron.maquinas === 0 ? (
        <div className="rounded-md border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <strong>A tabela do cronograma existe e está vazia.</strong> Carregue a planilha:{" "}
          <code className="font-mono">npx tsx scripts/nr-carregar-cronograma.ts &quot;Cronograma NR12.xlsx&quot;</code>{" "}
          (sem <code className="font-mono">--gravar</code> ele só ensaia e mostra o que faria).
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Cartao
              titulo="Máquinas no cronograma"
              valor={cron.maquinas}
              sufixo={`${cron.comApr} com APR elaborada · ${cron.semApr} sem APR${cron.emAndamento ? ` · ${cron.emAndamento} em andamento` : ""}${familias.length ? ` · contando como 1: ${familias.map((f) => `${f.familia} (${f.quantas})`).join(", ")}` : ""}`}
            />

            <Cartao
              titulo="Máquinas com orçamento"
              valor={cron.comOrcamento}
              sufixo={`${brl(cron.totalOrcado)} a realizar`}
              tom="bom"
            />
            <Cartao
              titulo="Máquinas sem orçamento"
              valor={cron.semOrcamento}
              sufixo="ninguém cotou ainda. É a fila de cotação."
              tom={cron.semOrcamento ? "ruim" : "bom"}
            />
            <Cartao
              titulo="Adequadas, sem o que orçar"
              valor={cron.semInvestimentoARealizar}
              sufixo={`concluídas · ${brl(cron.totalRealizado)} já investidos`}
              tom={cron.semInvestimentoARealizar ? "bom" : "neutro"}
            />
          </div>

          {cron.semDado > 0 && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              <strong>{cron.semDado} máquina(s)</strong> estão sem nada na coluna de investimento e não estão
              concluídas: não dá para dizer se têm orçamento ou não. Elas ficam fora dos três números acima.
            </p>
          )}

          {cron.semOrcamento > 0 && (
            <div className="rounded-md border border-slate-200 px-4 py-3 dark:border-slate-800">
              <p className="mb-2 text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
                As {cron.semOrcamento} sem orçamento, por setor
              </p>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                {setores.filter((s) => s.semOrcamento > 0).map((s) => (
                  <span key={s.setor} className="text-slate-600 dark:text-slate-300">
                    {s.setor} <strong className="tabular-nums">{s.semOrcamento}</strong>
                    <span className="text-slate-400"> de {s.quantas}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400">
            O cronograma são <strong>{cron.maquinas} máquinas</strong>; as pendências dos blocos abaixo vêm das{" "}
            <strong>APRs já anexadas</strong>, que hoje cobrem{" "}
            <strong>{base.equipamentos.filter((e) => e.grupo === "maquina_com_apr").length} máquina(s)</strong>
            {base.equipamentos.filter((e) => e.grupo !== "maquina_com_apr").length > 0 && (
              <> (mais {base.equipamentos.filter((e) => e.grupo !== "maquina_com_apr").length} grupos levantados sem APR, da planilha de 2021)</>
            )}. Os dois números andam juntos à medida que as APRs entram: são a mesma fábrica vista pelo que
            existe e pelo que já foi analisado.
          </p>
        </>
      )}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-md border border-slate-200 px-4 py-2.5 text-xs dark:border-slate-800">
        <span className="font-medium text-slate-500 dark:text-slate-400">O que pede ação por data:</span>
        <span className={k.vencidas ? "font-medium text-rose-700 dark:text-rose-400" : "text-slate-500"}><strong className="tabular-nums">{k.vencidas}</strong> com prazo vencido</span>
        <span className={k.etapasAtrasadas ? "font-medium text-rose-700 dark:text-rose-400" : "text-slate-500"}><strong className="tabular-nums">{k.proximasEtapas}</strong> com etapa nos próximos 30 dias{k.etapasAtrasadas ? ` · ${k.etapasAtrasadas} atrasadas` : ""}</span>
        <span className={k.carteiraMaquinas.vencidasAguardando ? "font-medium text-amber-700 dark:text-amber-400" : "text-slate-500"}><strong className="tabular-nums">{k.carteiraMaquinas.aguardando}</strong> propostas aguardando decisão ({brl(k.carteiraMaquinas.aguardandoValor)}){k.carteiraMaquinas.vencidasAguardando ? ` · ${k.carteiraMaquinas.vencidasAguardando} com validade vencida` : ""}</span>
        <span className="text-slate-500">maior HRN aberto <strong className="tabular-nums">{k.maiorHrnAberto ?? "—"}</strong></span>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-md border border-slate-200 px-4 py-2.5 text-xs dark:border-slate-800">
        <span className="font-medium text-slate-500 dark:text-slate-400">Pendências das APRs já anexadas:</span>
        <span className="text-slate-600 dark:text-slate-300"><strong className="tabular-nums">{totalAbertas}</strong> abertas de {k.itensRastreaveis}</span>
        <span className={k.riscoAltoAberto ? "font-medium text-rose-700 dark:text-rose-400" : "text-slate-500"}><strong className="tabular-nums">{k.riscoAltoAberto}</strong> de risco ALTO</span>
        <span className="text-slate-600 dark:text-slate-300"><strong className="tabular-nums">{totalCom}</strong> com orçamento · <strong className="tabular-nums">{totalSem}</strong> sem</span>
        <span className={totalConcluidas ? "font-medium text-emerald-700 dark:text-emerald-400" : "text-slate-500"}><strong className="tabular-nums">{totalConcluidas}</strong> pendências concluídas</span>
        {totalNaoSeAplica > 0 && <span className="text-slate-400">{totalNaoSeAplica} &ldquo;não se aplica&rdquo;, fora dos totais</span>}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {blocos.map((b) => (
          <CartaoDoBloco key={b.bloco} b={b} base={base} onVerBloco={onVerBloco} onVerPendencia={onVerPendencia}
            extras={b.bloco === "normas" ? [
              `${obrigacoesAbertas.length} obrigação(ões) legal(is) em aberto${obrigacoesAbertas.filter((o) => o.prazo).length ? `, ${obrigacoesAbertas.filter((o) => o.prazo).length} com prazo` : ""}`,
              `${documentosPendentes.length} documento(s) a levantar com o técnico de segurança`,
            ] : []}
          />
        ))}
      </div>

      <p className="text-xs text-slate-400">
        Os encaixes que são escolha, e não fato: documento faltando de máquina está em Máquinas (cada um é de uma máquina); trabalho em altura está em Prédio
        (linha de vida e escada são obra no telhado). Os dois podem mudar de bloco numa linha da régua, se a leitura da casa for outra.
      </p>
    </div>
  );
}

const ROTULO_DA_CATEGORIA_NO_BLOCO: Record<Pendencia["categoria"], string> = {
  risco_maquina: "cenários de risco (APR)",
  documento_maquina: "documentos faltando",
  equipamento_sem_orcamento: "grupos de equipamento sem APR",
  predio_investimento: "investimento predial (nov/2023)",
  predio_verificacao: "verificação predial",
  trabalho_altura: "trabalho em altura (NR-35)",
  sistema_programa: "sistema e programa",
};

function MaquinasDoCronograma({ base }: { base: BaseNr }) {
  const r = useMemo(() => resumoDoCronograma(base.cronograma), [base.cronograma]);
  const naoAdequadas = r.maquinas - r.concluidas;
  const item = (valor: number, rotulo: string, cor: string) => (
    <div>
      <div className={`text-2xl font-bold tabular-nums ${cor}`}>{valor}</div>
      <div className="text-[11px] text-slate-500">{rotulo}</div>
    </div>
  );
  return (
    <div className="mt-3 rounded-md border border-slate-200 px-3 py-2 dark:border-slate-800">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{r.maquinas} máquinas no cronograma</div>
      <div className="mt-1 flex flex-wrap items-end gap-5">
        {item(r.concluidas, "adequadas", "text-emerald-700 dark:text-emerald-400")}
        {item(naoAdequadas, "não adequadas", "text-slate-900 dark:text-slate-100")}
        {item(r.comOrcamento, "orçadas", "text-emerald-700 dark:text-emerald-400")}
        {item(r.semOrcamento, "sem orçamento", "text-red-700 dark:text-red-400")}
      </div>
      <p className="mt-1 text-[11px] text-slate-400">Das não adequadas, as orçadas têm valor a realizar; as sem orçamento ainda esperam cotação.</p>
    </div>
  );
}

function CartaoDoBloco({ b, base, extras, onVerBloco, onVerPendencia }: { b: ResumoDoBloco; base: BaseNr; extras: string[]; onVerBloco: (bloco: Bloco, soSemOrcamento: boolean) => void; onVerPendencia: (codigo: string) => void }) {
  const def = BLOCOS.find((x) => x.id === b.bloco)!;
  const [verLista, setVerLista] = useState(false);
  const pctCom = b.total ? Math.round((b.comOrcamento / b.total) * 100) : 0;
  const nomeDoEquip = useMemo(() => new Map(base.equipamentos.map((e) => [e.id, e.nome])), [base.equipamentos]);
  const temReais = b.valorPropostaFormal > 0 || b.valorEstimativaInterna > 0 || b.propostas.quantidade > 0;
  return (
    <div className={`flex flex-col rounded-lg border p-4 ${b.bloco === "maquinas" ? "border-slate-300 dark:border-slate-700" : "border-slate-200 dark:border-slate-800"} bg-white dark:bg-slate-950`}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{def.rotulo}</h3>
        <span className="text-[11px] text-slate-500">{def.quemExecuta}</span>
      </div>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{def.explica}</p>

      {b.bloco === "maquinas" && base.cronograma.length > 0 && <MaquinasDoCronograma base={base} />}

      <div className="mt-3 flex items-end gap-4">
        <div>
          <div className="text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{b.abertas}</div>
          <div className="text-[11px] text-slate-500">abertas de {b.total}{b.naoSeAplica ? ` · ${b.naoSeAplica} fora ("não se aplica")` : ""}</div>
        </div>
        <div>
          <div className={`text-3xl font-bold tabular-nums ${b.concluidas ? "text-emerald-700 dark:text-emerald-400" : "text-slate-300 dark:text-slate-600"}`}>{b.concluidas}</div>
          <div className="text-[11px] text-slate-500" title="Cenários de risco e documentos marcados como concluídos. As máquinas adequadas do cronograma estão na Visão geral (Máquinas adequadas).">pendências concluídas</div>
        </div>
        {b.riscoAlto > 0 && (
          <div>
            <div className="text-3xl font-bold tabular-nums text-red-700 dark:text-red-400">{b.riscoAlto}</div>
            <div className="text-[11px] text-red-700/80 dark:text-red-400/80">risco ALTO em aberto</div>
          </div>
        )}
      </div>

      <div className="mt-3">
        <div className="flex h-2.5 w-full overflow-hidden rounded bg-slate-200 dark:bg-slate-800" title={`${b.comOrcamento} com orçamento · ${b.semOrcamento} sem`}>
          <div className="bg-emerald-500" style={{ width: `${pctCom}%` }} />
          <div className="bg-rose-400" style={{ width: `${100 - pctCom}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-[11px]">
          <span className="text-emerald-700 dark:text-emerald-400"><strong className="tabular-nums">{b.comOrcamento}</strong> com orçamento</span>
          <span className="text-rose-700 dark:text-rose-400"><strong className="tabular-nums">{b.semOrcamento}</strong> sem orçamento</span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
        {STATUS_PENDENCIA.filter((st) => st.id !== "nao_aplica").map((st) => {
          const n = b.porStatus[st.id];
          return (
            <span key={st.id} className={n ? (st.id === "concluido" ? "text-emerald-700 dark:text-emerald-400" : st.id === "em_execucao" ? "text-sky-700 dark:text-sky-400" : "text-slate-600 dark:text-slate-300") : "text-slate-300 dark:text-slate-700"}>
              <strong className="tabular-nums">{n}</strong> {st.rotulo}
            </span>
          );
        })}
      </div>

      <dl className="mt-3 space-y-1 text-xs">
        {b.propostas.quantidade > 0 && (
          <div className="flex justify-between gap-2"><dt className="text-slate-500">{b.propostas.quantidade} proposta(s) recebida(s)</dt><dd className="font-medium tabular-nums">{brl(b.propostas.valor)}</dd></div>
        )}
        {b.propostas.aguardando > 0 && (
          <div className="flex justify-between gap-2 text-amber-700 dark:text-amber-400"><dt>· aguardando decisão</dt><dd className="tabular-nums">{b.propostas.aguardando} · {brl(b.propostas.aguardandoValor)}</dd></div>
        )}
        {b.valorPropostaFormal > 0 && (
          <div className="flex justify-between gap-2"><dt className="text-slate-500">pendências com proposta formal</dt><dd className="font-medium tabular-nums">{brl(b.valorPropostaFormal)}</dd></div>
        )}
        {b.valorEstimativaInterna > 0 && (
          <div className="flex justify-between gap-2"><dt className="text-slate-500">pendências com estimativa interna (2023)</dt><dd className="font-medium tabular-nums">{brl(b.valorEstimativaInterna)}</dd></div>
        )}
        {!temReais && <div className="text-slate-400">nenhum real levantado neste bloco</div>}
        {b.espelhosForaDaSoma.length > 0 && <div className="text-[11px] text-slate-400">fora da soma por serem a mesma obra do investimento predial: {b.espelhosForaDaSoma.join(", ")}</div>}
        {b.alternativasForaDaSoma.length > 0 && <div className="text-[11px] text-slate-400">fora da soma por serem alternativa: {b.alternativasForaDaSoma.join(", ")}</div>}
        {extras.map((e) => <div key={e} className="text-slate-600 dark:text-slate-300">{e}</div>)}
      </dl>

      <Ordenavel linhas={b.porCategoria} ordemNatural="da categoria" valorDe={(c, k) => (k === "categoria" ? ROTULO_DA_CATEGORIA_NO_BLOCO[c.categoria] : (c as unknown as Record<string, unknown>)[k])}>
        {(o) => (
          <table className="mt-3 w-full text-[11px]">
            <thead><tr className="text-left text-slate-400"><ThOrdenavel {...o.cabecalho("categoria", true)} maiusculas={false} className="py-0.5 font-medium">o que é</ThOrdenavel><ThOrdenavel {...o.cabecalho("abertas")} alinhamento="direita" maiusculas={false} className="py-0.5 font-medium">abertas/total</ThOrdenavel><ThOrdenavel {...o.cabecalho("comOrcamento")} alinhamento="direita" maiusculas={false} className="py-0.5 font-medium text-emerald-700 dark:text-emerald-400">com</ThOrdenavel><ThOrdenavel {...o.cabecalho("semOrcamento")} alinhamento="direita" maiusculas={false} className="py-0.5 font-medium text-rose-700 dark:text-rose-400">sem</ThOrdenavel></tr></thead>
            <tbody>
              {o.linhas.map((c) => (
                <tr key={c.categoria} className="border-t border-slate-100 dark:border-slate-900">
                  <td className="py-0.5 text-slate-600 dark:text-slate-300">{ROTULO_DA_CATEGORIA_NO_BLOCO[c.categoria]}</td>
                  <td className="py-0.5 text-right tabular-nums">{c.abertas}/{c.total}</td>
                  <td className="py-0.5 text-right tabular-nums">{c.comOrcamento}</td>
                  <td className="py-0.5 text-right tabular-nums">{c.semOrcamento}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Ordenavel>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => onVerBloco(b.bloco, false)} className={botao("calmo", "medio")}>ver as {b.abertas} abertas</button>
        {b.semOrcamentoLista.length > 0 && (
          <button type="button" onClick={() => setVerLista((v) => !v)} className={botaoMiudo(verLista)}>{verLista ? "esconder" : "listar"} as {b.semOrcamentoLista.length} sem orçamento</button>
        )}
      </div>
      {verLista && (
        <ul className="mt-2 max-h-72 space-y-1 overflow-auto text-xs">
          {b.semOrcamentoLista.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => onVerPendencia(p.codigo)} className="font-mono text-teal-700 hover:underline dark:text-teal-400">{p.codigo}</button>
              <span className="text-slate-700 dark:text-slate-200">{p.titulo}</span>
              {p.equipamentoId && <span className="text-slate-400">· {nomeDoEquip.get(p.equipamentoId)}</span>}
              {p.classeRisco && <Chip rotulo={p.classeRisco} tom={tomDaClasse(p.classeRisco)} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ORDEM_NATURAL = "do risco";

const ROTULO_DA_COLUNA: Record<string, string> = {
  codigo: "código", pendencia: "pendência", risco: "risco", acao: "ação proposta",
  valor: "valor", status: "status", responsavel: "responsável", prazo: "prazo",
  proximaEtapa: "próxima etapa",
};

const PESO_DA_SITUACAO: Record<string, number> = { nao_iniciado: 0, em_andamento: 1, concluido: 2 };

export function valorDaMaquina(m: MaquinaDoCronograma, coluna: string): number | string | null {
  switch (coluna) {

    case "aRealizar":
      return m.orcamento.tipo === "orcada" ? m.orcamento.valor : null;
    case "situacao":
      return PESO_DA_SITUACAO[m.status] ?? null;

    case "temApr":
      return m.temApr ? 1 : 0;
    default:
      return valorDaColuna(m, coluna);
  }
}

const ROTULO_DA_COLUNA_DA_MAQUINA: Record<string, string> = {
  nome: "maquina", setor: "setor", patrimonio: "patrimonio",
  temApr: "APR", aRealizar: "investimento a realizar", situacao: "situacao",
};

const PESO_DO_STATUS: Record<StatusPendencia, number> = { pendente: 0, orcado: 1, aprovado: 2, em_execucao: 3, concluido: 4, nao_aplica: 5 };
const HRN_DA_CRITICIDADE: Record<NonNullable<Pendencia["criticidade"]>, number> = { alto: 112.5, significativo: 80, atencao: 10 };

export function valorDaPendencia(p: Pendencia, coluna: string): number | string | null {
  switch (coluna) {
    case "risco":
      return p.hrn ?? (p.criticidade ? HRN_DA_CRITICIDADE[p.criticidade] : null);
    case "status":
      return PESO_DO_STATUS[p.status];
    case "pendencia":
      return p.titulo;
    case "acao":
      return p.acaoProposta;
    case "valor":
      return p.valorEstimado;
    case "proximaEtapa":
      return p.proximaEtapaEm ?? p.proximaEtapa;
    default:
      return valorDaColuna(p, coluna);
  }
}

function Pendencias({ nr, filtro, onFiltro, hoje, podeEditar }: { nr: Nr; filtro: FiltroDePendencias; onFiltro: (f: FiltroDePendencias) => void; hoje: string; podeEditar: boolean }) {
  const { base } = nr;
  const [ordem, setOrdem] = useState<Ordem | null>(null);
  const filtradas = useMemo(() => filtrarPendencias(base, filtro, hoje), [base, filtro, hoje]);

  const visiveis = useMemo(() => ordenarPor(filtradas, ordem, valorDaPendencia), [filtradas, ordem]);
  const ordenar = (coluna: string, texto = false) => setOrdem((o) => proximaOrdem(o, coluna, texto));
  const [marcadas, setMarcadas] = useState<Set<string>>(() => new Set());
  const [aberta, setAberta] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ id: string; texto: string } | null>(null);
  const [lote, setLote] = useState({ etapa: "", em: "", responsavel: "" });
  const responsaveis = useMemo(() => [...new Set(base.pendencias.map((p) => p.responsavel).filter((x): x is string => !!x))].sort(), [base.pendencias]);
  const nomeDoEquip = useMemo(() => new Map(base.equipamentos.map((e) => [e.id, e.nome])), [base.equipamentos]);
  const nomeDoLocal = useMemo(() => new Map(base.locais.map((l) => [l.id, l.nome])), [base.locais]);
  const etapasDe = useMemo(() => etapasPorPendencia(base.etapasDasPendencias ?? []), [base.etapasDasPendencias]);

  async function mudar(p: Pendencia, mudanca: MudancaDePendencia) {
    const depois = { ...p, ...mudanca };

    if (!depois.evidenciaUrl && anexosDe(nr, p.id).length) depois.evidenciaUrl = "(anexo)";
    const impedimento = impedimentoDasEtapas(depois, base.etapasDasPendencias ?? []) ?? impedimentoParaConcluir(depois) ?? impedimentoParaNaoAplicar(depois);
    if (impedimento) {
      setMsg({ id: p.id, texto: impedimento });
      setAberta(p.id);
      return;
    }
    const e = await nr.atualizarPendencia(p, mudanca);
    setMsg(e ? { id: p.id, texto: e } : null);

  }
  const alternar = (id: string) => setMarcadas((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2 text-xs">

        <div className="text-slate-600 dark:text-slate-300">Bloco<div className="mt-1 w-36"><ComboBox opcoes={[{ value: "", label: "todos" }, ...BLOCOS.map((b) => ({ value: b.id, label: b.rotulo }))]} valor={filtro.bloco} onChange={(v) => onFiltro({ ...filtro, bloco: v as FiltroDePendencias["bloco"] })} /></div></div>
        <div className="text-slate-600 dark:text-slate-300">Categoria<div className="mt-1 w-44"><ComboBox opcoes={[{ value: "", label: "todas" }, ...CATEGORIAS.map((c) => ({ value: c.id, label: c.rotulo }))]} valor={filtro.categoria} onChange={(v) => onFiltro({ ...filtro, categoria: v as FiltroDePendencias["categoria"] })} /></div></div>
        <div className="text-slate-600 dark:text-slate-300">Classe (HRN)<div className="mt-1 w-36"><ComboBox opcoes={OPCOES_DE_CLASSE} valor={filtro.classe} onChange={(v) => onFiltro({ ...filtro, classe: v as FiltroDePendencias["classe"] })} /></div></div>
        <div className="text-slate-600 dark:text-slate-300">Status<div className="mt-1 w-36"><ComboBox opcoes={[{ value: "abertas", label: "abertas" }, { value: "", label: "todas" }, ...OPCOES_DE_STATUS]} valor={filtro.status} onChange={(v) => onFiltro({ ...filtro, status: v as FiltroDePendencias["status"] })} /></div></div>
        <div className="text-slate-600 dark:text-slate-300">Máquina<div className="mt-1 w-56"><ComboBox opcoes={[{ value: "", label: "todas" }, ...base.equipamentos.map((e) => ({ value: e.id, label: `${e.nome}${e.grupo === "grupo_sem_orcamento" ? ` (${e.quantidade})` : ""}` }))]} valor={filtro.equipamentoId} onChange={(v) => onFiltro({ ...filtro, equipamentoId: v })} /></div></div>
        <label className="text-slate-600 dark:text-slate-300">Responsável<input list="nr-responsaveis" value={filtro.responsavel} onChange={(e) => onFiltro({ ...filtro, responsavel: e.target.value })} className={`${INPUT} mt-1 block w-32`} placeholder="qualquer" /></label>
        <datalist id="nr-responsaveis">{responsaveis.map((r) => <option key={r} value={r} />)}</datalist>
        <label className="flex items-center gap-1 pb-2 text-slate-600 dark:text-slate-300"><input type="checkbox" checked={filtro.soVencidas} onChange={(e) => onFiltro({ ...filtro, soVencidas: e.target.checked })} className="accent-teal-600" />prazo vencido</label>
        <label className="flex items-center gap-1 pb-2 text-slate-600 dark:text-slate-300"><input type="checkbox" checked={filtro.soComEtapa} onChange={(e) => onFiltro({ ...filtro, soComEtapa: e.target.checked })} className="accent-teal-600" />com próxima etapa</label>
        <label className="flex items-center gap-1 pb-2 text-slate-600 dark:text-slate-300" title="Sem valor próprio e fora de toda proposta: ninguém sabe o preço."><input type="checkbox" checked={filtro.soSemOrcamento} onChange={(e) => onFiltro({ ...filtro, soSemOrcamento: e.target.checked })} className="accent-rose-600" />só sem orçamento</label>
        <input value={filtro.busca} onChange={(e) => onFiltro({ ...filtro, busca: e.target.value })} placeholder="buscar código, título, ação, norma, máquina…" className={`${INPUT} min-w-[14rem] flex-1`} />
        <button type="button" onClick={() => onFiltro(FILTRO_VAZIO)} className={botao("calmo", "medio")}>limpar</button>
        <span className="pb-2 text-slate-400">{visiveis.length} de {base.pendencias.length}</span>
      </div>

      {podeEditar && marcadas.size > 0 && (
        <div className="flex flex-wrap items-end gap-2 rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-xs dark:border-teal-500/30 dark:bg-teal-500/10">
          <span className="pb-2 font-medium text-teal-800 dark:text-teal-300">{marcadas.size} marcada(s) · programar a próxima etapa:</span>
          <input value={lote.etapa} onChange={(e) => setLote({ ...lote, etapa: e.target.value })} placeholder="o que fazer a seguir (ex.: pedir revalidação da proposta)" className={`${INPUT} min-w-[18rem]`} />
          <input type="date" value={lote.em} onChange={(e) => setLote({ ...lote, em: e.target.value })} className={INPUT} />
          <input list="nr-responsaveis" value={lote.responsavel} onChange={(e) => setLote({ ...lote, responsavel: e.target.value })} placeholder="responsável (opcional)" className={`${INPUT} w-40`} />
          <button type="button" disabled={!lote.etapa.trim()} onClick={async () => { const e = await nr.programarVarias(base.pendencias.filter((p) => marcadas.has(p.id)), lote.etapa.trim(), lote.em || null, lote.responsavel.trim() || null); if (e) setMsg({ id: "lote", texto: e }); else { setMarcadas(new Set()); setLote({ etapa: "", em: "", responsavel: "" }); } }} className={botao("firme", "medio")}>aplicar</button>
          <button type="button" onClick={() => setMarcadas(new Set())} className={botao("calmo", "medio")}>desmarcar</button>
        </div>
      )}

      {msg && <Aviso tom="ruim" texto={msg.texto} />}

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 uppercase tracking-wide text-slate-500 dark:bg-slate-900/60">
            <tr>
              {podeEditar && <th className="px-2 py-1.5"><input type="checkbox" checked={visiveis.length > 0 && visiveis.every((p) => marcadas.has(p.id))} onChange={(e) => setMarcadas(e.target.checked ? new Set(visiveis.map((p) => p.id)) : new Set())} className="accent-teal-600" title="Marcar todas as visíveis" /></th>}
              <ThOrdenavel coluna="codigo" ordem={ordem} ordenar={ordenar} ordemNatural={ORDEM_NATURAL} texto className="px-2 py-1.5">Código</ThOrdenavel>
              <ThOrdenavel coluna="pendencia" ordem={ordem} ordenar={ordenar} ordemNatural={ORDEM_NATURAL} texto className="px-2 py-1.5">Pendência</ThOrdenavel>
              <ThOrdenavel coluna="risco" ordem={ordem} ordenar={ordenar} ordemNatural={ORDEM_NATURAL} alinhamento="direita" className="px-2 py-1.5" title="HRN dos laudos, com a classe; ou a criticidade, onde não há HRN. Escalas diferentes — para ORDENAR, a criticidade entra na faixa da classe equivalente.">Risco</ThOrdenavel>
              <ThOrdenavel coluna="acao" ordem={ordem} ordenar={ordenar} ordemNatural={ORDEM_NATURAL} texto className="px-2 py-1.5">Ação proposta</ThOrdenavel>
              <ThOrdenavel coluna="valor" ordem={ordem} ordenar={ordenar} ordemNatural={ORDEM_NATURAL} alinhamento="direita" className="px-2 py-1.5" title="Com a origem: proposta formal, estimativa interna (de quando) ou sem orçamento. Sem valor vai para o fim, nas duas direções.">Valor</ThOrdenavel>
              <ThOrdenavel coluna="status" ordem={ordem} ordenar={ordenar} ordemNatural={ORDEM_NATURAL} className="px-2 py-1.5" title="Ordena pela escada do trabalho (pendente → concluído), não pelo alfabeto.">Status</ThOrdenavel>
              <ThOrdenavel coluna="responsavel" ordem={ordem} ordenar={ordenar} ordemNatural={ORDEM_NATURAL} texto className="px-2 py-1.5">Responsável</ThOrdenavel>
              <ThOrdenavel coluna="prazo" ordem={ordem} ordenar={ordenar} ordemNatural={ORDEM_NATURAL} texto className="px-2 py-1.5" title="Sem prazo vai para o fim, nas duas direções: não ter data não é ser urgente nem ser folgado.">Prazo</ThOrdenavel>
              <ThOrdenavel coluna="proximaEtapa" ordem={ordem} ordenar={ordenar} ordemNatural={ORDEM_NATURAL} texto className="px-2 py-1.5" title="A próxima etapa programada e até quando.">Próxima etapa</ThOrdenavel>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((p) => (
              <LinhaDaPendencia key={p.id} etapas={etapasDe.get(p.id)} p={p} hoje={hoje} podeEditar={podeEditar} marcada={marcadas.has(p.id)} onMarcar={() => alternar(p.id)} aberta={aberta === p.id} onAbrir={() => setAberta(p.id)} onMudar={(m) => void mudar(p, m)} equipamento={p.equipamentoId ? nomeDoEquip.get(p.equipamentoId) ?? null : null} local={p.localId ? nomeDoLocal.get(p.localId) ?? null : null} />
            ))}
            {visiveis.length === 0 && <tr><td colSpan={podeEditar ? 10 : 9} className="py-8 text-center text-sm text-slate-400">Nenhuma pendência neste filtro.</td></tr>}
          </tbody>
        </table>
      </div>

      {(() => {
        const i = aberta ? visiveis.findIndex((x) => x.id === aberta) : -1;
        const p = i >= 0 ? visiveis[i] : aberta ? base.pendencias.find((x) => x.id === aberta) : undefined;
        if (!p) return null;
        return (
          <PainelDaPendencia
            key={p.id}
            p={p}
            nr={nr}
            hoje={hoje}
            podeEditar={podeEditar}
            posicao={i >= 0 ? `${i + 1} de ${visiveis.length}` : "fora do filtro"}
            onFechar={() => setAberta(null)}
            onAnterior={i > 0 ? () => setAberta(visiveis[i - 1].id) : null}
            onSeguinte={i >= 0 && i < visiveis.length - 1 ? () => setAberta(visiveis[i + 1].id) : null}
          />
        );
      })()}
      <p className="text-xs text-slate-400">
        {ordem
          ? `Ordenado por ${ROTULO_DA_COLUNA[ordem.coluna] ?? ordem.coluna}, ${ordem.direcao === "desc" ? "do maior ao menor" : "do menor ao maior"}. Clique de novo no cabeçalho para inverter, e mais uma para voltar à ordem do risco.`
          : "Ordem do risco: HRN decrescente, depois criticidade, depois prazo. É a ordem do risco, não a do ano da planilha — clique num cabeçalho para ordenar por outra coluna."}
        {" "}Concluir exige data e evidência (ou observação do que foi feito); &ldquo;não se aplica&rdquo; exige o motivo, porque o item sai de todos os totais.
      </p>
    </div>
  );
}

const FAIXA_DA_CLASSE: Record<string, string> = {
  alto: "[&>td:first-child]:border-l-[3px] [&>td:first-child]:border-l-red-500",
  significativo: "[&>td:first-child]:border-l-[3px] [&>td:first-child]:border-l-amber-500",
  atencao: "[&>td:first-child]:border-l-[3px] [&>td:first-child]:border-l-sky-400",
  baixo: "[&>td:first-child]:border-l-[3px] [&>td:first-child]:border-l-emerald-400",
};

function MiniEtapas({ etapas }: { etapas?: { fisica?: EtapaDaPendencia; eletrica?: EtapaDaPendencia } }) {
  if (!etapas || (!etapas.fisica && !etapas.eletrica)) return null;
  const texto = (rotulo: string, e?: EtapaDaPendencia) => (e ? `${rotulo}: ${etapaAberta(e) ? rotuloStatus(e.status) : e.status === "concluido" ? "feita" : "não se aplica"}` : null);
  return (
    <span className="mt-0.5 block text-[10px] leading-tight text-slate-500">
      {[texto("física", etapas.fisica), texto("elétrica", etapas.eletrica)].filter(Boolean).join(" · ")}
    </span>
  );
}

function LinhaDaPendencia({ p, etapas, hoje, podeEditar, marcada, onMarcar, aberta, onAbrir, onMudar, equipamento, local }: { p: Pendencia; etapas?: { fisica?: EtapaDaPendencia; eletrica?: EtapaDaPendencia }; hoje: string; podeEditar: boolean; marcada: boolean; onMarcar: () => void; aberta: boolean; onAbrir: () => void; onMudar: (m: MudancaDePendencia) => void; equipamento: string | null; local: string | null }) {
  const vencida = !!p.prazo && p.prazo < hoje && p.status !== "concluido" && p.status !== "nao_aplica";
  const etapaAtrasada = !!p.proximaEtapaEm && p.proximaEtapaEm < hoje && p.status !== "concluido" && p.status !== "nao_aplica";

  const parar = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <tr onClick={onAbrir} className={`cursor-pointer border-t border-slate-100 align-top transition hover:bg-slate-50 dark:border-slate-900 dark:hover:bg-slate-900/50 ${p.classeRisco ? FAIXA_DA_CLASSE[p.classeRisco] : ""} ${aberta ? "bg-teal-50/60 dark:bg-teal-500/10" : p.classeRisco === "alto" ? "bg-red-50/40 dark:bg-red-500/5" : ""}`}>
      {podeEditar && <td className="px-2 py-1" onClick={parar}><input type="checkbox" checked={marcada} onChange={onMarcar} className="accent-teal-600" /></td>}
      <td className="whitespace-nowrap px-2 py-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">{p.codigo}<span className="block font-sans text-[10px] text-slate-400">{rotuloCategoria(p.categoria)}</span></td>
      <td className="min-w-[16rem] max-w-[26rem] px-2 py-1">
        <span className="line-clamp-2 font-medium text-slate-800 dark:text-slate-100" title={p.titulo}>{p.titulo}</span>
        <span className="block truncate text-[11px] text-slate-500">{[equipamento, local, p.normas.join(" + ")].filter(Boolean).join(" · ")}</span>
        {p.alternativaDe && <Chip rotulo={`alternativa de ${p.alternativaDe}`} tom="espera" />}
      </td>
      <td className="whitespace-nowrap px-2 py-1 text-right">
        {p.hrn !== null ? <span className={`font-semibold tabular-nums ${p.classeRisco === "alto" ? "text-red-700 dark:text-red-400" : p.classeRisco === "significativo" ? "text-amber-700 dark:text-amber-400" : "text-slate-700 dark:text-slate-300"}`} title={p.classeRisco ?? ""}>{p.hrn}</span> : p.criticidade ? <Chip rotulo={p.criticidade} tom={p.criticidade === "alto" ? "ruim" : p.criticidade === "significativo" ? "cliente" : "espera"} /> : <span className="text-slate-300">—</span>}
      </td>
      <td className="min-w-[14rem] max-w-[22rem] px-2 py-1"><span className="line-clamp-2 text-slate-600 dark:text-slate-300" title={p.acaoProposta ?? ""}>{p.acaoProposta ?? "—"}</span></td>
      <td className="whitespace-nowrap px-2 py-1 text-right tabular-nums">{p.valorEstimado !== null ? brl(p.valorEstimado) : <span className="text-slate-300">—</span>}<span className="block text-[10px] text-slate-400">{rotuloDoValor(p)}</span></td>
      <td className="px-2 py-1" onClick={parar}>
        {podeEditar ? (
          <div className="w-32"><ComboBox compacto opcoes={OPCOES_DE_STATUS} valor={p.status} onChange={(v) => v !== p.status && onMudar({ status: v as StatusPendencia, ...(v === "concluido" && !p.concluidaEm ? { concluidaEm: hoje } : {}) })} /></div>
        ) : <Chip rotulo={rotuloStatus(p.status)} tom={tomDoStatus(p.status)} />}
        <MiniEtapas etapas={etapas} />
      </td>
      <td className="px-2 py-1" onClick={parar}>{podeEditar ? <input list="nr-responsaveis" defaultValue={p.responsavel ?? ""} key={p.responsavel ?? ""} onBlur={(e) => { if ((e.target.value.trim() || null) !== (p.responsavel ?? null)) onMudar({ responsavel: e.target.value.trim() || null }); }} className="w-28 rounded border border-slate-300 bg-transparent px-1.5 py-1 text-xs dark:border-slate-700" placeholder="—" /> : (p.responsavel ?? "—")}</td>
      <td className={`whitespace-nowrap px-2 py-1 ${vencida ? "font-medium text-red-600 dark:text-red-400" : ""}`} onClick={parar}>{podeEditar ? <input type="date" value={p.prazo ?? ""} onChange={(e) => onMudar({ prazo: e.target.value || null })} className="rounded border border-slate-300 bg-transparent px-1.5 py-1 text-xs dark:border-slate-700" /> : p.prazo ? dataBr(p.prazo) : "—"}{vencida && <span className="block text-[10px]">vencido</span>}</td>
      <td className="max-w-[14rem] px-2 py-1">
        {p.proximaEtapa || p.proximaEtapaEm ? (
          <span className={`line-clamp-2 ${etapaAtrasada ? "text-red-600 dark:text-red-400" : "text-slate-700 dark:text-slate-200"}`}>{p.proximaEtapaEm ? <strong>{dataBr(p.proximaEtapaEm)}</strong> : null}{p.proximaEtapa ? ` ${p.proximaEtapa}` : ""}{etapaAtrasada ? " (atrasada)" : ""}</span>
        ) : <span className="text-slate-300">—</span>}
      </td>
    </tr>
  );
}

function ParqueDoCronograma({ nr, podeEditar }: { nr: Nr; podeEditar: boolean }) {
  const { base } = nr;

  const [editando, setEditando] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"todas" | "sem" | "com" | "ok">("todas");
  const [busca, setBusca] = useState("");
  const resumo = useMemo(() => resumoDoCronograma(base.cronograma), [base.cronograma]);

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return base.cronograma
      .filter((m) =>
        filtro === "todas" ? true
        : filtro === "sem" ? m.orcamento.tipo === "sem_orcamento"
        : filtro === "com" ? m.orcamento.tipo === "orcada"
        : m.status === "concluido"
      )
      .filter((m) => !t || [m.nome, m.setor, m.tag, m.patrimonio].some((v) => (v ?? "").toLowerCase().includes(t)))
      .sort((a, c) => (a.setor ?? "").localeCompare(c.setor ?? "", "pt-BR") || a.nome.localeCompare(c.nome, "pt-BR"));
  }, [base.cronograma, filtro, busca]);

  const [ordem, setOrdem] = useState<Ordem | null>(null);
  const ordenar = (coluna: string, texto = false) => setOrdem((o) => proximaOrdem(o, coluna, texto));
  const naTela = useMemo(() => ordenarPor(visiveis, ordem, valorDaMaquina), [visiveis, ordem]);

  if (!base.cronogramaDisponivel || resumo.maquinas === 0) {
    return (
      <Aviso
        tom="atencao"
        texto={
          "O cronograma de adequação ainda não está no banco. Rode supabase/172-cronograma-nr.sql no SQL Editor e depois " +
          'npx tsx scripts/nr-carregar-cronograma.ts "Cronograma NR12.xlsx" (sem --gravar ele só ensaia).'
        }
      />
    );
  }

  const OPCOES = [
    { id: "todas" as const, rotulo: `Todas (${resumo.maquinas})` },
    { id: "sem" as const, rotulo: `Sem orçamento (${resumo.semOrcamento})` },
    { id: "com" as const, rotulo: `Com orçamento (${resumo.comOrcamento})` },

    { id: "ok" as const, rotulo: `Concluídas (${resumo.concluidas})` },
  ];

  return (
    <Secao
      titulo={`${resumo.maquinas} máquinas no cronograma de adequação`}
      explica="O parque da fábrica, uma linha por máquina, com TAG e patrimônio próprios — diferente dos grupos com APR abaixo, que são o que já foi analisado e anexado à plataforma. A fonte é esta tela: mude, crie ou tire máquinas aqui, e a planilha deixa de ser recarregada."
      acoes={podeEditar ? <button type="button" onClick={() => setEditando(editando === "nova" ? null : "nova")} className={botao("calmo", "medio")}>nova máquina</button> : undefined}
    >
      {editando === "nova" && <div className="mt-3"><EditorDaMaquina nr={nr} m={null} podeEditar={podeEditar} onFechar={() => setEditando(null)} /></div>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {OPCOES.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => setFiltro(o.id)}
            className={`rounded-md border px-2.5 py-1 text-xs transition ${
              filtro === o.id
                ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {o.rotulo}
          </button>
        ))}
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="máquina, setor, TAG ou patrimônio"
          className="w-64 rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
        />
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800">
              <ThOrdenavel coluna="nome" ordem={ordem} ordenar={ordenar} ordemNatural="da planilha" texto className="pb-1 font-medium">Máquina</ThOrdenavel>
              <ThOrdenavel coluna="setor" ordem={ordem} ordenar={ordenar} ordemNatural="da planilha" texto className="pb-1 font-medium">Setor</ThOrdenavel>
              <ThOrdenavel coluna="patrimonio" ordem={ordem} ordenar={ordenar} ordemNatural="da planilha" texto className="pb-1 font-medium">Patrimônio</ThOrdenavel>
              <ThOrdenavel coluna="temApr" ordem={ordem} ordenar={ordenar} ordemNatural="da planilha" className="pb-1 font-medium" title="Ordena pondo as que FALTAM primeiro: é a lista de trabalho.">APR</ThOrdenavel>
              <ThOrdenavel coluna="aRealizar" ordem={ordem} ordenar={ordenar} ordemNatural="da planilha" alinhamento="direita" className="pb-1 font-medium" title="Só o valor é número. Sem orçamento e adequada vão para o fim, nas duas direções.">A realizar</ThOrdenavel>
              <ThOrdenavel coluna="situacao" ordem={ordem} ordenar={ordenar} ordemNatural="da planilha" className="pb-1 font-medium" title="Ordena pela escada (não iniciada → em andamento → adequada), não pelo alfabeto.">Situação</ThOrdenavel>
              <th className="pb-1" />
            </tr>
          </thead>
          <tbody>
            {naTela.map((m) => (
              <Fragment key={m.chave}>
              <tr className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                <td className="py-1 pr-2 text-slate-800 dark:text-slate-200">
                  {m.nome}

                  {m.tag && <span className="ml-1 text-[10px] text-slate-400">{m.tag}</span>}
                </td>
                <td className="py-1 pr-2 text-slate-600 dark:text-slate-400">{m.setor ?? "—"}</td>
                <td className="py-1 pr-2 tabular-nums text-slate-500">{m.patrimonio ?? "—"}</td>
                <td className="py-1 pr-2">
                  {m.temApr
                    ? <span className="text-emerald-700 dark:text-emerald-400">elaborada</span>
                    : <span className="text-amber-700 dark:text-amber-400">falta</span>}
                </td>
                <td className="py-1 pr-2 text-right tabular-nums">
                  {m.orcamento.tipo === "orcada"
                    ? <span className="text-slate-700 dark:text-slate-300">{brl(m.orcamento.valor)}</span>
                    : m.orcamento.tipo === "sem_orcamento"
                      ? <span className="text-rose-700 dark:text-rose-400">sem orçamento</span>
                      : <span className="text-slate-400">—</span>}
                </td>
                <td className="py-1 text-slate-600 dark:text-slate-400">
                  {m.status === "concluido" ? "Adequada" : m.status === "em_andamento" ? "Em andamento" : m.status === "nao_iniciado" ? "Não iniciada" : "—"}
                </td>
                <td className="py-1 text-right whitespace-nowrap">
                  {m.id && (anexosDe(nr, m.id).length > 0) && <span className="mr-2 text-[10px] text-slate-400" title="arquivos anexados">{anexosDe(nr, m.id).length} arq.</span>}
                  {m.id && <button type="button" onClick={() => setEditando(editando === m.id ? null : m.id ?? null)} className={botaoMiudo(editando === m.id)}>{editando === m.id ? "fechar" : podeEditar ? "editar" : "ver"}</button>}
                </td>
              </tr>
              {m.id && editando === m.id && (
                <tr><td colSpan={7} className="pb-3"><EditorDaMaquina nr={nr} m={m} podeEditar={podeEditar} onFechar={() => setEditando(null)} /></td></tr>
              )}
              </Fragment>
            ))}
            {visiveis.length === 0 && (
              <tr><td colSpan={7} className="py-6 text-center text-slate-400">Nenhuma máquina com esse filtro.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-[11px] text-slate-400">
        {ordem
          ? `Ordenado por ${ROTULO_DA_COLUNA_DA_MAQUINA[ordem.coluna] ?? ordem.coluna}, ${ordem.direcao === "desc" ? "do maior ao menor" : "do menor ao maior"}; mais um clique volta à ordem da planilha. `
          : "Na ordem da planilha do cronograma — clique num cabeçalho para ordenar. "}
        {base.cronograma.some((m) => m.origem === ORIGEM_TELA)
          ? `Fonte: esta tela (${base.cronograma.filter((m) => m.origem === ORIGEM_TELA).length} máquina(s) já mudadas aqui); a planilha não é mais recarregada.`
          : "Fonte: a última carga da planilha do cronograma; daqui em diante, esta tela."}
        Investimento a realizar somado das {resumo.comOrcamento} orçadas: {brl(resumo.totalOrcado)} · já investidos {brl(resumo.totalRealizado)}.
      </p>
    </Secao>
  );
}

function Maquinas({ nr, hoje, podeEditar, onVerPendencias }: { nr: Nr; hoje: string; podeEditar: boolean; onVerPendencias: (equipamentoId: string) => void }) {
  const resumo = useMemo(() => resumoPorEquipamento(nr.base, hoje), [nr.base, hoje]);
  const comApr = resumo.filter((r) => r.equipamento.grupo === "maquina_com_apr");
  const semOrcamento = resumo.filter((r) => r.equipamento.grupo === "grupo_sem_orcamento");
  return (
    <div className="space-y-4">

      <ParqueDoCronograma nr={nr} podeEditar={podeEditar} />
      <Secao titulo={`${comApr.length} máquinas com APR anexada`} explica="⚠️ É um RECORTE do parque acima: só o que já teve APR anexada à plataforma. Ordenadas pelo orçado. A barra é a composição do risco (alto, significativo, atenção). A data da APR aparece com a idade dela em meses, como fato: APR não tem prazo de validade, e a NR-12 manda reavaliar quando a máquina, o processo ou o uso mudam — não por calendário.">
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {comApr.map((r) => {
            const total = Math.max(1, r.cenarios);
            return (
              <button key={r.equipamento.id} type="button" onClick={() => onVerPendencias(r.equipamento.id)} className="rounded-md border border-slate-200 p-3 text-left transition hover:border-teal-400 dark:border-slate-800 dark:hover:border-teal-500" title="Ver as pendências desta máquina">
                <p className="font-medium text-slate-800 dark:text-slate-100">{r.equipamento.nome}</p>

                <p className="text-[11px] text-slate-500">{[r.equipamento.patrimonio ? `patrimônio ${r.equipamento.patrimonio}` : null, r.equipamento.setor].filter(Boolean).join(" · ")}</p>
                <div className="mt-2 flex h-2 w-full overflow-hidden rounded bg-slate-200 dark:bg-slate-700" title={`${r.alto} alto · ${r.significativo} significativo · ${r.atencao} atenção`}>
                  <div className="bg-red-500" style={{ width: `${(r.alto / total) * 100}%` }} />
                  <div className="bg-amber-500" style={{ width: `${(r.significativo / total) * 100}%` }} />
                  <div className="bg-sky-400" style={{ width: `${(r.atencao / total) * 100}%` }} />
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">{r.cenarios} cenários · <span className="text-red-700 dark:text-red-400">{r.alto} alto</span> · {r.significativo} signif. · {r.atencao} atenção · {r.documentosFaltando} docs faltando{r.maiorHrn !== null ? ` · HRN máx. ${r.maiorHrn}` : ""}</p>

                <p className="mt-1 text-[11px] text-slate-500">APR {dataBr(r.equipamento.aprEmitidaEm)}{r.aprIdadeMeses !== null ? ` · ${r.aprIdadeMeses} meses` : ""}</p>
                <p className="mt-1 text-xs"><span className="font-medium tabular-nums">{r.orcado === null ? "sem orçamento" : brl(r.orcado)}</span>{r.proposta && <span className="text-slate-500"> · {r.proposta.codigo} {r.proposta.decisao.replace("_", " ")}</span>}</p>
                <div className="mt-1 flex items-center gap-2 text-[11px]"><div className="h-1.5 flex-1 rounded bg-slate-200 dark:bg-slate-700"><div className="h-1.5 rounded bg-teal-500" style={{ width: `${Math.round((r.pctAvanco ?? 0) * 100)}%` }} /></div><span className="tabular-nums">{r.concluidos}/{r.itens}</span></div>
                {r.equipamento.secoesNr12NaoAtende.length > 0 && <p className="mt-1 text-[10px] text-slate-400">NR-12 não atende: {r.equipamento.secoesNr12NaoAtende.join(", ")}{r.equipamento.secoesNr12Parciais ? ` · ${r.equipamento.secoesNr12Parciais} parciais` : ""}{r.equipamento.categoriaSeguranca ? ` · cat. ${r.equipamento.categoriaSeguranca} ${r.equipamento.performanceLevel ?? ""}` : ""}</p>}
              </button>
            );
          })}
        </div>
      </Secao>
      <Secao titulo={`${semOrcamento.length} grupos de equipamento SEM orçamento (${semOrcamento.reduce((s, r) => s + r.equipamento.quantidade, 0)} unidades)`} explica="Não têm APR nem valor levantado. Ficam fora de qualquer total, e todo total diz isso. O próximo passo de cada um é a APR.">
        <div className="mt-3 overflow-x-auto">
          <Ordenavel linhas={semOrcamento} ordemNatural="do grupo" valorDe={(r, c) => { const p = c === "pendencia" || c === "status" ? nr.base.pendencias.find((x) => x.equipamentoId === r.equipamento.id) : undefined; return c === "pendencia" ? p?.codigo ?? null : c === "status" ? (p ? rotuloStatus(p.status) : null) : (r.equipamento as unknown as Record<string, unknown>)[c]; }}>
            {(o) => (
              <table className="w-full text-xs">
                <thead><tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800"><ThOrdenavel {...o.cabecalho("nome", true)} maiusculas={false} className="py-1 pr-3 font-medium">Grupo</ThOrdenavel><ThOrdenavel {...o.cabecalho("setor", true)} maiusculas={false} className="py-1 pr-3 font-medium">Setor</ThOrdenavel><ThOrdenavel {...o.cabecalho("quantidade")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Unidades</ThOrdenavel><ThOrdenavel {...o.cabecalho("pendencia", true)} maiusculas={false} className="py-1 pr-3 font-medium">Pendência</ThOrdenavel><ThOrdenavel {...o.cabecalho("status", true)} maiusculas={false} className="py-1 font-medium">Status</ThOrdenavel></tr></thead>
                <tbody>
                  {o.linhas.map((r) => {
                    const p = nr.base.pendencias.find((x) => x.equipamentoId === r.equipamento.id);
                    return (
                      <tr key={r.equipamento.id} className="border-b border-slate-100 dark:border-slate-900">
                        <td className="py-1.5 pr-3 font-medium">{r.equipamento.nome}</td>
                        <td className="py-1.5 pr-3 text-slate-500">{r.equipamento.setor ?? "—"}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{r.equipamento.quantidade}</td>
                        <td className="py-1.5 pr-3">{p ? <button type="button" onClick={() => onVerPendencias(r.equipamento.id)} className="text-teal-700 hover:underline dark:text-teal-400">{p.codigo} · {p.acaoProposta ?? p.titulo}</button> : "—"}</td>
                        <td className="py-1.5">{p ? <Chip rotulo={rotuloStatus(p.status)} tom={tomDoStatus(p.status)} /> : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      </Secao>
    </div>
  );
}

function Orcamentos({ nr, hoje, podeEditar }: { nr: Nr; hoje: string; podeEditar: boolean }) {
  const { base } = nr;

  const [nova, setNova] = useState(false);
  const k = useMemo(() => kpis(base, hoje), [base, hoje]);
  const maquinas = base.propostas.filter((p) => p.bloco === "maquinas_altura").sort((a, b) => b.valorTotal - a.valorTotal);
  const prediais = base.propostas.filter((p) => p.bloco === "predial").sort((a, b) => b.valorTotal - a.valorTotal);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Cartao titulo="Máquinas e altura" valor={brl(k.carteiraMaquinas.valor)} sufixo={`${k.carteiraMaquinas.propostas} propostas · ${k.carteiraMaquinas.aguardando} aguardando (${brl(k.carteiraMaquinas.aguardandoValor)})`} />
        <Cartao titulo="Aprovado" valor={brl(k.carteiraMaquinas.aprovadoValor)} sufixo={`${k.carteiraMaquinas.aprovado} propostas`} tom={k.carteiraMaquinas.aprovado ? "bom" : "neutro"} />
        <Cartao titulo="Validade vencida" valor={k.carteiraMaquinas.vencidasAguardando} sufixo="aguardando decisão com prazo passado: revalidar antes de aprovar" tom={k.carteiraMaquinas.vencidasAguardando ? "atencao" : "bom"} />
      </div>
      {podeEditar && (
        <div className="flex justify-end"><button type="button" onClick={() => setNova(!nova)} className={botao(nova ? "calmo" : "firme", "medio")}>{nova ? "fechar" : "nova proposta"}</button></div>
      )}
      {nova && <EditorDaProposta nr={nr} p={null} onFechar={() => setNova(false)} />}
      <Secao titulo={`${maquinas.length} propostas de máquinas e altura`} explica="A trilha que hoje não existe: solicitado → análise técnica → aprovação gerencial → aprovação da diretoria → ordem de compra → execução. Aprovar muda as pendências cobertas para 'aprovado'; emitir OC, para 'em execução'.">
        <div className="mt-3 space-y-3">{maquinas.map((p) => <CartaoDaProposta key={p.id} p={p} nr={nr} hoje={hoje} podeEditar={podeEditar} />)}</div>
      </Secao>
      <Secao titulo={`${prediais.length} propostas prediais (não somam com as de cima)`} explica="Dois orçamentos de SPDA que são ALTERNATIVAS: aprovar um é descartar o outro. Valores de nov/2023, para negociação com o proprietário do imóvel.">
        <div className="mt-3 space-y-3">{prediais.map((p) => <CartaoDaProposta key={p.id} p={p} nr={nr} hoje={hoje} podeEditar={podeEditar} />)}</div>
      </Secao>
    </div>
  );
}

function CartaoDaProposta({ p, nr, hoje, podeEditar }: { p: Proposta; nr: Nr; hoje: string; podeEditar: boolean }) {
  const { base } = nr;
  const fornecedor = base.fornecedores.find((f) => f.id === p.fornecedorId) ?? null;
  const equipamento = base.equipamentos.find((e) => e.id === p.equipamentoId) ?? null;
  const cobertas = pendenciasDaProposta(p, base);
  const etapas = base.etapas.filter((e) => e.propostaId === p.id);
  const vencida = propostaVencida(p, hoje);
  const [acao, setAcao] = useState<"" | "decidir" | "oc" | "editar">("");
  const [f, setF] = useState({ decisao: "aprovado" as Decisao, etapa: "aprovacao_gerencial" as Etapa, quem: "", cargo: "", motivo: "", oc: "", ocEm: hoje, ocValor: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const pergunta = usePergunta();

  async function decidir() {
    if (!f.quem.trim()) { setMsg("Diga quem decidiu."); return; }

    if (f.decisao === "aprovado" && vencida && !(await pergunta.confirmar({ titulo: "Proposta vencida", texto: `A proposta ${p.codigo} venceu em ${dataBr(p.venceEm)}. Ela foi REVALIDADA com o fornecedor? Aprovar assim mesmo?`, sim: "Aprovar assim mesmo", nao: "Voltar" }))) return;
    if (f.decisao === "aprovado" && fornecedor && !fornecedor.formalidadeOk && !(await pergunta.confirmar({ titulo: "Fornecedor sem formalidade", texto: `O fornecedor ${fornecedor.nome} está sem formalidade (${fornecedor.observacao ?? "razão social, CNPJ, número, prazo, validade, garantia ou ART"}). Aprovar assim mesmo?`, sim: "Aprovar assim mesmo", nao: "Voltar" }))) return;
    const e = await nr.decidirProposta(p, f.decisao, f.quem.trim(), f.cargo.trim() || null, f.motivo.trim() || null, f.etapa);
    setMsg(e);
    if (!e) setAcao("");
  }
  async function emitirOc() {
    if (!f.oc.trim() || !f.ocEm || !f.quem.trim()) { setMsg("Número da OC, data e quem emitiu são obrigatórios."); return; }
    const e = await nr.emitirOrdemDeCompra(p, f.oc.trim(), f.ocEm, f.ocValor ? Number(f.ocValor.replace(/\./g, "").replace(",", ".")) : null, f.quem.trim());
    setMsg(e);
    if (!e) setAcao("");
  }

  return (
    <div className={`rounded-md border p-3 ${p.decisao === "aprovado" ? "border-emerald-300 dark:border-emerald-700/50" : vencida ? "border-amber-300 dark:border-amber-700/50" : "border-slate-200 dark:border-slate-800"}`}>
      {pergunta.janela}
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-slate-800 dark:text-slate-100"><span className="font-mono text-slate-500">{p.codigo}</span> {p.titulo}{equipamento ? <span className="text-slate-500"> · {equipamento.nome}</span> : null}</p>
          <p className="text-[11px] text-slate-500">{fornecedor?.nome ?? "fornecedor não informado"}{p.numero ? ` · nº ${p.numero}` : ""}{p.emitidaEm ? ` · emitida ${dataBr(p.emitidaEm)}` : ""}{p.venceEm ? ` · válida até ${dataBr(p.venceEm)}` : ""}{p.referencia ? ` · ${p.referencia}` : ""}</p>
          {p.escopoResumo && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{p.escopoResumo}</p>}
          {p.composicao && <p className="text-[11px] text-slate-500">{p.composicao}</p>}
          {p.ressalva && <p className="mt-1 text-xs italic text-amber-800 dark:text-amber-300">{p.ressalva}</p>}
          <div className="mt-1 flex flex-wrap gap-1">
            <Chip rotulo={p.decisao.replace("_", " ")} tom={p.decisao === "aprovado" ? "bom" : p.decisao === "reprovado" ? "ruim" : p.decisao === "substituido" ? "neutro" : "espera"} />
            {vencida && <Chip rotulo="validade vencida: revalidar" tom="ruim" />}
            {fornecedor && !fornecedor.formalidadeOk && <Chip rotulo="fornecedor sem formalidade" tom="ruim" title={fornecedor.observacao ?? ""} />}
            {p.ordemCompra && <Chip rotulo={`OC ${p.ordemCompra} · ${dataBr(p.ordemCompraEm)}${p.ordemCompraValor !== null ? ` · ${brl(p.ordemCompraValor)}` : ""}`} tom="trabalho" />}
            <Chip rotulo={`${cobertas.length} pendências${cobertas.length ? ` · ${cobertas.filter((c) => c.classeRisco === "alto").length} alto` : ""}`} tom="neutro" title={cobertas.map((c) => c.codigo).join(", ")} />
          </div>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">{brl(p.valorTotal)}</p>
          {p.decididoEm && <p className="text-[11px] text-slate-500">{p.decisao.replace("_", " ")} por {p.decididoPor} em {dataBr(p.decididoEm)}</p>}
          {podeEditar && (
            <div className="mt-1 flex justify-end gap-1">
              <button type="button" onClick={() => { setAcao(acao === "editar" ? "" : "editar"); setMsg(null); }} className={botaoMiudo(acao === "editar")} title="Valor, número, data, validade, composição, condições, máquina">editar</button>
              <button type="button" onClick={() => { setAcao(acao === "decidir" ? "" : "decidir"); setMsg(null); }} className={botaoMiudo(acao === "decidir")}>decidir</button>
              {p.decisao === "aprovado" && !p.ordemCompra && <button type="button" onClick={() => { setAcao(acao === "oc" ? "" : "oc"); setMsg(null); }} className={botaoMiudo(acao === "oc")}>emitir OC</button>}
            </div>
          )}
        </div>
      </div>
      <div className="mt-2"><AnexosNr nr={nr} tabela="nr_proposta" registroId={p.id} podeEditar={podeEditar} titulo="Arquivos da proposta" ajuda="O PDF da proposta, a revalidação, a OC." /></div>
      {etapas.length > 0 && (
        <ol className="mt-2 flex flex-wrap gap-2 text-[11px]">
          {etapas.map((e) => <li key={e.id} className="rounded bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300" title={e.parecer ?? ""}>{ETAPAS.find((x) => x.id === e.etapa)?.rotulo ?? e.etapa} · {dataBr(e.ocorridaEm)} · {e.responsavel}{e.cargo ? ` (${e.cargo})` : ""}</li>)}
        </ol>
      )}
      {acao === "editar" && <div className="mt-3"><EditorDaProposta nr={nr} p={p} onFechar={() => setAcao("")} /></div>}
      {acao === "decidir" && (
        <div className="mt-3 grid gap-2 rounded-md bg-slate-50 p-3 sm:grid-cols-5 dark:bg-slate-900/60">
          <Campo rotulo="Decisão"><div className="flex flex-wrap gap-1">{([["aprovado", "aprovar"], ["reprovado", "reprovar"], ["em_negociacao", "em negociação"], ["substituido", "substituída por outra"]] as const).map(([v, r]) => <button key={v} type="button" onClick={() => setF({ ...f, decisao: v })} className={botaoMiudo(f.decisao === v)}>{r}</button>)}</div></Campo>
          <Campo rotulo="Etapa"><ComboBox opcoes={OPCOES_DE_ETAPA} valor={f.etapa} onChange={(v) => setF({ ...f, etapa: v as Etapa })} /></Campo>
          <Campo rotulo="Quem decidiu" obrigatorio><input value={f.quem} onChange={(e) => setF({ ...f, quem: e.target.value })} className={INPUT} /></Campo>
          <Campo rotulo="Cargo"><input value={f.cargo} onChange={(e) => setF({ ...f, cargo: e.target.value })} className={INPUT} placeholder="diretor, gerente…" /></Campo>
          <Campo rotulo="Parecer / motivo"><input value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} className={INPUT} /></Campo>
          <div className="flex items-center gap-2 sm:col-span-5"><button type="button" onClick={() => void decidir()} className={botao("firme", "medio")}>gravar decisão</button>{msg && <span className="text-xs text-rose-700">{msg}</span>}</div>
        </div>
      )}
      {acao === "oc" && (
        <div className="mt-3 grid gap-2 rounded-md bg-slate-50 p-3 sm:grid-cols-4 dark:bg-slate-900/60">
          <Campo rotulo="Número da OC" obrigatorio><input value={f.oc} onChange={(e) => setF({ ...f, oc: e.target.value })} className={INPUT} /></Campo>
          <Campo rotulo="Emitida em" obrigatorio><input type="date" value={f.ocEm} onChange={(e) => setF({ ...f, ocEm: e.target.value })} className={INPUT} /></Campo>
          <Campo rotulo="Valor (R$)"><input value={f.ocValor} onChange={(e) => setF({ ...f, ocValor: e.target.value })} className={INPUT} inputMode="decimal" placeholder={String(p.valorTotal)} /></Campo>
          <Campo rotulo="Quem emitiu" obrigatorio><input value={f.quem} onChange={(e) => setF({ ...f, quem: e.target.value })} className={INPUT} /></Campo>
          <div className="flex items-center gap-2 sm:col-span-4"><button type="button" onClick={() => void emitirOc()} className={botao("firme", "medio")}>registrar OC</button>{msg && <span className="text-xs text-rose-700">{msg}</span>}</div>
        </div>
      )}
    </div>
  );
}

function NovaApr({ nr, podeEditar }: { nr: Nr; podeEditar: boolean }) {
  const [colado, setColado] = useState("");
  const [leitura, setLeitura] = useState<LeituraDaApr | null>(null);
  const [gravando, setGravando] = useState(false);
  const [msg, setMsg] = useState<{ tom: "ok" | "ruim"; texto: string } | null>(null);
  const [verRoteiro, setVerRoteiro] = useState(true);

  async function copiar(texto: string, oQue: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setMsg({ tom: "ok", texto: `${oQue} copiado. Cole na IA junto com o PDF da APR.` });
    } catch {
      setMsg({ tom: "ruim", texto: "O navegador não deixou copiar. Selecione o texto e copie à mão." });
    }
  }

  function ler() {
    setMsg(null);
    setLeitura(lerEntregaDaIa(colado, nr.base));
  }

  async function gravar() {
    if (!leitura) return;
    setGravando(true);
    const erro = await nr.importarApr(leitura);
    setGravando(false);
    if (erro) return setMsg({ tom: "ruim", texto: erro });
    setMsg({ tom: "ok", texto: `APR de ${leitura.maquina.nome} importada: ${leitura.resumo.novos} pendência(s) nova(s) e ${leitura.resumo.atualizados} atualizada(s). Elas entram como "pendente", na aba Pendências.` });
    setColado("");
    setLeitura(null);
  }

  return (
    <div className="space-y-4">
      <Secao
        titulo="1. O roteiro para mandar junto com a APR"
        explica="Copie este texto, abra a IA que você usa, anexe o PDF da APR e cole o roteiro. Ele diz exatamente o que extrair e — mais importante — o que NÃO inventar."
      >
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void copiar(ROTEIRO_DA_APR, "O roteiro")} className={botao("firme", "normal")}>copiar o roteiro</button>
          <button type="button" onClick={() => void copiar(EXEMPLO_DE_ENTREGA, "O exemplo")} className={botao("calmo", "normal")}>copiar um exemplo de resposta</button>
          <button type="button" onClick={() => setVerRoteiro((v) => !v)} className={botaoMiudo(verRoteiro)}>{verRoteiro ? "esconder" : "ver o texto"}</button>
        </div>
        {verRoteiro && (
          <pre className="mt-3 max-h-80 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed whitespace-pre-wrap text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
            {ROTEIRO_DA_APR}
          </pre>
        )}
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          A IA entrega <strong>o que o laudo diz</strong>: a máquina, os cenários, o HRN de cada um, a ação proposta e a página onde está.
          Ela não decide classe de risco (a plataforma deriva do HRN), nem status, responsável, prazo ou valor — esses são de quem trabalha
          aqui. Se ela mandar mesmo assim, a importação ignora e avisa.
        </p>
      </Secao>

      <Secao titulo="2. A resposta da IA" explica="Cole aqui o JSON que ela devolveu. Se vier com texto em volta ou dentro de um bloco de código, a leitura tenta limpar; se não conseguir, ela diz.">
        <textarea
          value={colado}
          onChange={(e) => setColado(e.target.value)}
          className={`${INPUT} mt-3 min-h-[9rem] font-mono text-xs`}
          placeholder='{ "versao": 1, "maquina": { ... }, "cenarios": [ ... ] }'
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" onClick={ler} disabled={!colado.trim()} className={botao("firme", "normal")}>ler</button>
          {(colado || leitura) && <button type="button" onClick={() => { setColado(""); setLeitura(null); setMsg(null); }} className={botao("calmo", "medio")}>limpar</button>}
        </div>
      </Secao>

      {msg && <Aviso tom={msg.tom === "ok" ? "ok" : "ruim"} texto={msg.texto} />}

      {leitura && (
        <Secao titulo="3. O que a plataforma entendeu" explica="Confira antes de gravar. Nada foi escrito ainda.">
          {leitura.erros.map((e, i) => (
            <div key={`e${i}`} className="mt-2"><Aviso tom="ruim" texto={e} /></div>
          ))}
          {leitura.avisos.map((a, i) => (
            <div key={`a${i}`} className="mt-2"><Aviso tom="atencao" texto={a} /></div>
          ))}

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Cartao titulo="Máquina" valor={leitura.maquina.nome || "—"} sufixo={[leitura.maquina.patrimonio ? `patrimônio ${leitura.maquina.patrimonio}` : null, leitura.maquina.setor, leitura.maquina.equipamentoId ? "já cadastrada: atualiza" : "nova"].filter(Boolean).join(" · ")} />
            <Cartao titulo="APR emitida em" valor={leitura.maquina.aprEmitidaEm ? dataBr(leitura.maquina.aprEmitidaEm) : "não informada"} sufixo={leitura.maquina.responsavelTecnico ?? "sem responsável técnico no laudo"} tom={leitura.maquina.aprEmitidaEm ? "neutro" : "atencao"} />
            <Cartao titulo="Cenários de risco" valor={leitura.resumo.cenarios} sufixo={`${leitura.cenarios.filter((c) => c.classeRisco === "alto").length} de classe ALTO · ${leitura.cenarios.filter((c) => c.hrn === null).length} sem HRN`} />
            <Cartao titulo="Vai gravar" valor={`${leitura.resumo.novos} novas`} sufixo={`${leitura.resumo.atualizados} atualizam o texto de pendências que já existem (status, responsável e prazo ficam como estão)`} tom={leitura.erros.length ? "ruim" : "bom"} />
          </div>

          {leitura.cenarios.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <Ordenavel linhas={leitura.cenarios} ordemNatural="da leitura">
                {(o) => (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800">
                        <ThOrdenavel {...o.cabecalho("codigo", true)} maiusculas={false} className="py-1 pr-3 font-medium">Código</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("titulo", true)} maiusculas={false} className="py-1 pr-3 font-medium">Cenário</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("hrn")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">HRN</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("classeRisco", true)} maiusculas={false} className="py-1 pr-3 font-medium">Classe</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("acaoProposta", true)} maiusculas={false} className="py-1 pr-3 font-medium">Ação proposta</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("fonte", true)} maiusculas={false} className="py-1 pr-3 font-medium">Fonte</ThOrdenavel>
                        <th className="py-1 font-medium" />
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((c) => (
                        <tr key={c.codigo} className="border-b border-slate-100 dark:border-slate-900">
                          <td className="py-1.5 pr-3 font-mono">{c.codigo}</td>
                          <td className="py-1.5 pr-3 max-w-[20rem]"><span className="line-clamp-2">{c.titulo}</span></td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{c.hrn ?? "—"}</td>
                          <td className="py-1.5 pr-3">{c.classeRisco ? <Chip rotulo={c.classeRisco} tom={tomDaClasse(c.classeRisco)} /> : <span className="text-slate-400">sem HRN</span>}</td>
                          <td className="py-1.5 pr-3 max-w-[18rem]"><span className="line-clamp-2 text-slate-600 dark:text-slate-300">{c.acaoProposta ?? "—"}</span></td>
                          <td className="py-1.5 pr-3 text-slate-500">{c.fonte}</td>
                          <td className="py-1.5">{c.jaExiste && <Chip rotulo="já existe" tom="espera" />}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
            </div>
          )}

          {leitura.documentos.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{leitura.documentos.length} documento(s) que o laudo diz faltar</p>
              <ul className="mt-1 space-y-0.5 text-xs">
                {leitura.documentos.map((d) => (
                  <li key={d.codigo} className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-slate-500">{d.codigo}</span>
                    <span>{d.titulo}</span>
                    {d.norma && <span className="text-slate-400">{d.norma}</span>}
                    {d.jaExiste && <Chip rotulo="já existe" tom="espera" />}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void gravar()}
              disabled={!podeEditar || gravando || leitura.erros.length > 0 || (leitura.resumo.cenarios + leitura.resumo.documentos) === 0}
              className={botao("firme", "normal")}
            >
              {gravando ? "gravando…" : `gravar ${leitura.resumo.novos + leitura.resumo.atualizados} pendência(s)`}
            </button>
            {leitura.erros.length > 0 && <span className="text-xs text-rose-700 dark:text-rose-400">Corrija os erros acima (peça à IA de novo, com o roteiro inteiro) antes de gravar.</span>}
            {!podeEditar && <span className="text-xs text-slate-500">Você vê, mas não grava: a matriz de acesso precisa liberar EDITAR em Conformidade NR.</span>}
          </div>
        </Secao>
      )}
    </div>
  );
}

function Predio({ nr, hoje, podeEditar }: { nr: Nr; hoje: string; podeEditar: boolean }) {
  const { base } = nr;
  const k = useMemo(() => kpis(base, hoje), [base, hoje]);
  const investimento = base.pendencias.filter((p) => p.categoria === "predio_investimento");
  const verificacao = base.pendencias.filter((p) => p.categoria === "predio_verificacao");
  const normas = [...new Set(verificacao.flatMap((p) => p.normas))].sort();
  const series = useMemo(() => seriesDeInvestimento(base.investimentos), [base.investimentos]);
  const prazos = useMemo(() => prazosProximos(base.obrigacoes, hoje, 3650), [base.obrigacoes, hoje]);
  const [msg, setMsg] = useState<string | null>(null);

  const [gravado, setGravado] = useState<string | null>(null);
  const pergunta = usePergunta();
  const independentes = new Set<string>();

  async function mudarStatus(p: Pendencia, status: StatusPendencia) {
    if (status === p.status) return;
    setGravado(null);
    const depois = { ...p, status, concluidaEm: status === "concluido" && !p.concluidaEm ? hoje : p.concluidaEm };
    const imp = impedimentoParaConcluir(depois) ?? impedimentoParaNaoAplicar(depois);
    if (imp) { setMsg(`${p.codigo}: ${imp} (use a sub-aba Pendências para registrar).`); return; }
    setMsg(await nr.atualizarPendencia(p, { status, concluidaEm: depois.concluidaEm }));
  }

  async function gravarStatus(oQue: string, rotulo: string, gravar: () => Promise<string | null>) {
    setGravado(null);
    const e = await gravar();
    setMsg(e);
    if (!e) setGravado(`${oQue}: agora está "${rotulo}".`);
  }

  return (
    <div className="space-y-4">
      {k.carteiraPredial.responsabilidadeIndefinida && (
        <Aviso tom="atencao" texto={`A responsabilidade pelos itens prediais ainda não foi definida: enquanto não for, o valor deste bloco (${brl(k.carteiraPredial.valor)}) aparece como 'responsabilidade não definida'.`} />
      )}
      {pergunta.janela}
      {msg && <Aviso tom="ruim" texto={msg} />}
      <Aviso texto={gravado} />

      <Secao titulo={`Investimento predial: ${k.carteiraPredial.itens} itens, ${brl(k.carteiraPredial.valor)} em valores de ${k.carteiraPredial.competencias.join(", ") || "—"}`} explica="Itens prediais levantados e orçados, ainda não executados. Alternativas de um mesmo item ficam fora da soma.">
        <div className="mt-3 overflow-x-auto">
          <Ordenavel linhas={investimento} ordemNatural="do código" valorDe={(p, c) => (c === "motivo" ? p.descricaoRisco ?? p.acaoProposta ?? null : c === "origem" ? rotuloDoValor(p) : c === "status" ? rotuloStatus(p.status) : (p as unknown as Record<string, unknown>)[c])}>
            {(o) => (
              <table className="w-full text-xs">
                <thead><tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800"><ThOrdenavel {...o.cabecalho("codigo", true)} maiusculas={false} className="py-1 pr-3 font-medium">Código</ThOrdenavel><ThOrdenavel {...o.cabecalho("titulo", true)} maiusculas={false} className="py-1 pr-3 font-medium">O quê / onde</ThOrdenavel><ThOrdenavel {...o.cabecalho("motivo", true)} maiusculas={false} className="py-1 pr-3 font-medium">Motivo</ThOrdenavel><ThOrdenavel {...o.cabecalho("valorEstimado")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Valor</ThOrdenavel><ThOrdenavel {...o.cabecalho("origem", true)} maiusculas={false} className="py-1 pr-3 font-medium">Origem</ThOrdenavel><ThOrdenavel {...o.cabecalho("status", true)} maiusculas={false} className="py-1 font-medium">Status</ThOrdenavel></tr></thead>
                <tbody>
                  {o.linhas.map((p) => (
                    <tr key={p.id} className={`border-b border-slate-100 dark:border-slate-900 ${p.alternativaDe ? "text-slate-400" : ""}`}>
                      <td className="py-1.5 pr-3 font-mono">{p.codigo}{independentes.has(p.codigo) && <Chip rotulo="independe do proprietário" tom="bom" />}</td>
                      <td className="py-1.5 pr-3"><span className="font-medium">{p.titulo}</span>{p.localId ? <span className="block text-[11px] text-slate-500">{base.locais.find((l) => l.id === p.localId)?.nome}</span> : null}{p.alternativaDe && <span className="block text-[11px]">alternativa de {p.alternativaDe}: fora da soma</span>}</td>
                      <td className="py-1.5 pr-3 max-w-[22rem]"><span className="line-clamp-2" title={p.descricaoRisco ?? ""}>{p.descricaoRisco ?? p.acaoProposta ?? "—"}</span></td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{p.valorEstimado !== null ? brl(p.valorEstimado) : "sem valor"}</td>
                      <td className="py-1.5 pr-3 text-slate-500">{rotuloDoValor(p)}</td>
                      <td className="py-1.5">{podeEditar ? <div className="w-36"><ComboBox opcoes={OPCOES_DE_STATUS} valor={p.status} onChange={(v) => void mudarStatus(p, v as StatusPendencia)} /></div> : <Chip rotulo={rotuloStatus(p.status)} tom={tomDoStatus(p.status)} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      </Secao>

      <Secao titulo={`Verificação predial: ${verificacao.filter((p) => p.status !== "nao_aplica").length} itens a conferir`} explica="Lista montada a partir das normas, para o técnico de segurança confirmar, descartar ('não se aplica', com motivo) ou completar. Cada item confirmado pode virar uma pendência com orçamento próprio.">
        <div className="mt-3 space-y-3">
          {normas.map((norma) => (
            <div key={norma}>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{norma}</p>
              <ul className="mt-1 space-y-1">
                {verificacao.filter((p) => p.normas.includes(norma)).map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono text-slate-500">{p.codigo}</span>
                    <span className={p.status === "nao_aplica" ? "text-slate-400 line-through" : "text-slate-700 dark:text-slate-200"}>{p.titulo}</span>
                    {p.criticidade && <Chip rotulo={`crit. ${p.criticidade}`} tom={p.criticidade === "alto" ? "ruim" : p.criticidade === "significativo" ? "cliente" : "espera"} />}
                    {podeEditar ? <div className="w-36"><ComboBox opcoes={OPCOES_DE_STATUS} valor={p.status} onChange={(v) => void mudarStatus(p, v as StatusPendencia)} /></div> : <Chip rotulo={rotuloStatus(p.status)} tom={tomDoStatus(p.status)} />}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Secao>

      <div className="grid gap-4 lg:grid-cols-2">
        <Secao titulo="Obrigações legais com prazo" explica="Obrigações com data definida em norma. O status muda aqui; a data é a da norma.">
          <ul className="mt-2 space-y-2 text-xs">
            {base.obrigacoes.map((o) => {
              const p = prazos.find((x) => x.id === o.id);
              return (
                <li key={o.id} className="flex flex-wrap items-start gap-2">
                  <Chip rotulo={o.prazo ? `${dataBr(o.prazo)}${p ? ` · ${p.diasRestantes} d` : ""}` : (o.vigencia ?? "sem prazo")} tom={p && p.diasRestantes < 90 ? "ruim" : o.prazo ? "espera" : "neutro"} />
                  <span className="min-w-0 flex-1"><strong>{o.norma}</strong> · {o.descricao} <span className="text-slate-400">({o.dispositivo}{o.aplicavel ? "" : " · não aplicável"})</span></span>
                  {podeEditar ? <div className="flex flex-wrap gap-1">{([["pendente", "pendente"], ["em_andamento", "em andamento"], ["concluido", "concluído"], ["nao_aplica", "não se aplica"]] as const).map(([v, r]) => <button key={v} type="button" onClick={() => { if (v !== o.status) void gravarStatus(o.norma, r, () => nr.atualizarObrigacao(o, v, o.observacao)); }} className={botaoMiudo(o.status === v)}>{r}</button>)}</div> : <Chip rotulo={o.status.replace("_", " ")} tom={o.status === "concluido" ? "bom" : "espera"} />}
                </li>
              );
            })}
          </ul>
        </Secao>
        <Secao titulo={`Documentos a levantar com o técnico de segurança (${base.documentos.filter((d) => d.status === "pendente").length} pendentes)`} explica="O que a auditoria pede e ninguém sabe onde está: PPCI, laudos, ARTs, treinamentos.">
          <ul className="mt-2 space-y-1.5 text-xs">
            {base.documentos.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2">
                <span className={`min-w-0 flex-1 ${d.status === "recebido" ? "text-slate-400 line-through" : ""}`}>{d.documento}{d.norma ? <span className="text-slate-400"> · {d.norma}</span> : null}</span>
                {podeEditar ? <div className="flex flex-wrap gap-1">{([["pendente", "pendente"], ["solicitado", "solicitado"], ["recebido", "recebido"], ["nao_aplica", "não se aplica"]] as const).map(([v, r]) => <button key={v} type="button" onClick={() => { if (v !== d.status) void gravarStatus(d.documento, r, () => nr.atualizarDocumento(d, v, d.observacao)); }} className={botaoMiudo(d.status === v)}>{r}</button>)}</div> : <Chip rotulo={d.status.replace("_", " ")} tom={d.status === "recebido" ? "bom" : "espera"} />}
              </li>
            ))}
          </ul>
        </Secao>
      </div>

      {(() => {
        const idades = base.equipamentos.map((e) => idadeDaApr(e, hoje)).filter((x): x is number => x !== null);
        return idades.length ? (
          <p className="text-xs text-slate-400">
            A APR mais antiga do parque tem {Math.max(...idades)} meses. APR não tem prazo de validade; o que manda reavaliar é a
            máquina mudar, o processo mudar ou acontecer acidente.
          </p>
        ) : null;
      })()}
    </div>
  );
}

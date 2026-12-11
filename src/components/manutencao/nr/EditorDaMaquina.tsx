"use client";

import { useState } from "react";
import { Aviso, Campo, INPUT, botao } from "@/components/ui/base";
import ComboBox from "@/components/ui/ComboBox";
import { usePergunta } from "@/components/ui/Pergunta";
import type { MaquinaDoCronograma, StatusDaMaquina } from "@/lib/nr/cronograma";
import type { NrDaTela } from "@/lib/nr/useNr";
import AnexosNr from "./AnexosNr";

const OPCOES_DE_SITUACAO: { value: StatusDaMaquina; label: string }[] = [
  { value: "nao_iniciado", label: "Não iniciada" },
  { value: "em_andamento", label: "Em andamento" },
  { value: "concluido", label: "Adequada" },
];
const OPCOES_DE_ORCAMENTO = [
  { value: "orcada", label: "Orçada (valor a realizar)" },
  { value: "sem_orcamento", label: "Sem orçamento" },
  { value: "nao_precisa", label: "Não há o que orçar" },
];

function numero(texto: string): number | null {
  const t = texto.trim();
  if (!t) return null;
  const v = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(v) ? v : NaN;
}
const emTexto = (v: number | null) => (v === null ? "" : v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export default function EditorDaMaquina({ nr, m, podeEditar, onFechar }: { nr: NrDaTela; m: MaquinaDoCronograma | null; podeEditar: boolean; onFechar: () => void }) {
  const [f, setF] = useState({
    nome: m?.nome ?? "",
    setor: m?.setor ?? "",
    patrimonio: m?.patrimonio ?? "",
    tag: m?.tag ?? "",
    temApr: m?.temApr ?? false,
    status: (m?.status === "desconhecido" ? "nao_iniciado" : m?.status ?? "nao_iniciado") as StatusDaMaquina,
    orcamento: m?.orcamento.tipo ?? "sem_orcamento",
    valor: m?.orcamento.tipo === "orcada" ? emTexto(m.orcamento.valor) : "",
    realizado: emTexto(m?.investimentoRealizado ?? null),
    plano: m?.planoDeAcao ?? "",
    prazo: m?.prazoInicial ?? "",
  });
  const [msg, setMsg] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const pergunta = usePergunta();

  async function gravar() {
    const valor = numero(f.valor);
    const realizado = numero(f.realizado);
    if (f.orcamento === "orcada" && (valor === null || Number.isNaN(valor) || valor <= 0)) {
      setMsg("Orçada precisa do valor a realizar (maior que zero). Sem valor, escolha 'Sem orçamento'.");
      return;
    }
    if (Number.isNaN(realizado)) {
      setMsg("O investimento realizado não é um número.");
      return;
    }
    setGravando(true);
    const e = await nr.salvarMaquina(m, {
      nome: f.nome,
      setor: f.setor,
      patrimonio: f.patrimonio,
      tag: f.tag,
      temApr: f.temApr,
      status: f.status,
      orcamento: f.orcamento === "orcada" ? { tipo: "orcada", valor: valor as number } : f.orcamento === "sem_orcamento" ? { tipo: "sem_orcamento" } : { tipo: "nao_precisa" },
      investimentoRealizado: realizado,
      planoDeAcao: f.plano,
      prazoInicial: f.prazo,
    });
    setGravando(false);
    setMsg(e);
    if (!e) onFechar();
  }

  async function apagar() {
    if (!m) return;
    if (!(await pergunta.confirmar({ titulo: "Tirar do cronograma", texto: `Tirar "${m.nome}"${m.setor ? ` (${m.setor})` : ""} do cronograma? Use quando a máquina saiu da fábrica ou foi lançada em dobro. O histórico guarda que ela existiu.`, sim: "Tirar", nao: "Voltar" }))) return;
    const e = await nr.apagarMaquina(m);
    setMsg(e);
    if (!e) onFechar();
  }

  const so = !podeEditar;
  return (
    <div className="space-y-3 rounded-md bg-slate-50 p-3 dark:bg-slate-900/60">
      {pergunta.janela}
      <div className="grid gap-2 sm:grid-cols-4">
        <Campo rotulo="Máquina" obrigatorio><input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} className={INPUT} disabled={so} /></Campo>
        <Campo rotulo="Setor"><input value={f.setor} onChange={(e) => setF({ ...f, setor: e.target.value })} className={INPUT} disabled={so} /></Campo>
        <Campo rotulo="Patrimônio"><input value={f.patrimonio} onChange={(e) => setF({ ...f, patrimonio: e.target.value })} className={INPUT} disabled={so} /></Campo>
        <Campo rotulo="TAG" ajuda="o que separa máquinas de mesmo nome"><input value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} className={INPUT} disabled={so} /></Campo>
        <Campo rotulo="Situação"><ComboBox opcoes={OPCOES_DE_SITUACAO} valor={f.status} onChange={(v) => setF({ ...f, status: v as StatusDaMaquina })} /></Campo>
        <Campo rotulo="Orçamento"><ComboBox opcoes={OPCOES_DE_ORCAMENTO} valor={f.orcamento} onChange={(v) => setF({ ...f, orcamento: v as typeof f.orcamento })} /></Campo>
        <Campo rotulo="A realizar (R$)" ajuda="só com 'Orçada'"><input value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} className={INPUT} inputMode="decimal" disabled={so || f.orcamento !== "orcada"} /></Campo>
        <Campo rotulo="Já investido (R$)"><input value={f.realizado} onChange={(e) => setF({ ...f, realizado: e.target.value })} className={INPUT} inputMode="decimal" disabled={so} /></Campo>
        <Campo rotulo="APR"><label className="flex items-center gap-2 pt-1.5 text-xs"><input type="checkbox" checked={f.temApr} onChange={(e) => setF({ ...f, temApr: e.target.checked })} disabled={so} className="accent-teal-600" />elaborada</label></Campo>
        <Campo rotulo="Prazo"><input value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })} className={INPUT} placeholder="ex.: 2027" disabled={so} /></Campo>
        <div className="sm:col-span-2"><Campo rotulo="Plano de ação"><input value={f.plano} onChange={(e) => setF({ ...f, plano: e.target.value })} className={INPUT} disabled={so} /></Campo></div>
      </div>
      {m?.id && <AnexosNr nr={nr} tabela="nr_cronograma" registroId={m.id} podeEditar={podeEditar} titulo="Arquivos da máquina" ajuda="A APR, a proposta, a foto da adequação." />}
      <div className="flex flex-wrap items-center gap-2">
        {podeEditar && <button type="button" disabled={gravando} onClick={() => void gravar()} className={botao("firme", "medio")}>{gravando ? "gravando…" : m ? "gravar" : "criar máquina"}</button>}
        <button type="button" onClick={onFechar} className={botao("calmo", "medio")}>{podeEditar ? "cancelar" : "fechar"}</button>
        {podeEditar && m?.id && <button type="button" onClick={() => void apagar()} className="ml-auto text-xs text-rose-600 hover:underline dark:text-rose-400">tirar do cronograma</button>}
      </div>
      {msg && <Aviso tom="ruim" texto={msg} />}
    </div>
  );
}

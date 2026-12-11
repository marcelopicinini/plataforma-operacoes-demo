"use client";

import { useMemo, useState } from "react";
import { Aviso, Campo, INPUT, botao } from "@/components/ui/base";
import ComboBox from "@/components/ui/ComboBox";
import { aberta } from "@/lib/nr/regua";
import type { Proposta } from "@/lib/nr/tipos";
import type { NrDaTela } from "@/lib/nr/useNr";
import { numeroDigitado, valorEmTexto } from "./PainelDaPendencia";

export default function EditorDaProposta({ nr, p, onFechar }: { nr: NrDaTela; p: Proposta | null; onFechar: () => void }) {
  const { base } = nr;
  const [f, setF] = useState({
    titulo: p?.titulo ?? "",
    fornecedorId: p?.fornecedorId ?? "",
    numero: p?.numero ?? "",
    emitidaEm: p?.emitidaEm ?? "",
    validade: p?.validadeDias != null ? String(p.validadeDias) : "",
    valor: valorEmTexto(p?.valorTotal ?? null),
    composicao: p?.composicao ?? "",
    escopo: p?.escopoResumo ?? "",
    ressalva: p?.ressalva ?? "",
    equipamentoId: p?.equipamentoId ?? "",
    referencia: p?.referencia ?? "",
    bloco: p?.bloco ?? "maquinas_altura",
  });
  const [cobrir, setCobrir] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);

  const daMaquina = useMemo(
    () => (f.equipamentoId ? base.pendencias.filter((x) => x.equipamentoId === f.equipamentoId && aberta(x) && !(p?.pendenciaIds ?? []).includes(x.id)) : []),
    [base.pendencias, f.equipamentoId, p?.pendenciaIds]
  );

  async function gravar() {
    const valor = numeroDigitado(f.valor);
    if (valor === null || Number.isNaN(valor)) return setMsg("Diga o valor total (ex.: 17.000,00).");
    const validade = f.validade.trim() ? Number(f.validade) : null;
    if (validade !== null && (!Number.isInteger(validade) || validade < 0)) return setMsg("A validade é em dias corridos (um número inteiro).");
    setGravando(true);
    const e = await nr.salvarProposta(
      p,
      {
        titulo: f.titulo,
        fornecedorId: f.fornecedorId || null,
        numero: f.numero,
        emitidaEm: f.emitidaEm || null,
        validadeDias: validade,
        valorTotal: valor,
        composicao: f.composicao,
        escopoResumo: f.escopo,
        ressalva: f.ressalva,
        equipamentoId: f.equipamentoId || null,
        referencia: f.referencia,
        bloco: f.bloco as Proposta["bloco"],
      },
      cobrir ? daMaquina.map((x) => x.id) : []
    );
    setGravando(false);
    setMsg(e);
    if (!e) onFechar();
  }

  return (
    <div className="space-y-2 rounded-md bg-slate-50 p-3 text-xs dark:bg-slate-900/60">
      <div className="grid gap-2 sm:grid-cols-4">
        <div className="sm:col-span-2"><Campo rotulo="Título" obrigatorio><input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} className={INPUT} placeholder="ex.: Prensa 02 · adequação NR-12" /></Campo></div>
        <Campo rotulo="Fornecedor"><ComboBox opcoes={[{ value: "", label: "não informado" }, ...base.fornecedores.map((x) => ({ value: x.id, label: x.nome }))]} valor={f.fornecedorId} onChange={(v) => setF({ ...f, fornecedorId: v })} /></Campo>
        <Campo rotulo="Número"><input value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} className={INPUT} /></Campo>
        <Campo rotulo="Valor total (R$)" obrigatorio><input value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} onBlur={() => { const v = numeroDigitado(f.valor); if (v !== null && !Number.isNaN(v)) setF((x) => ({ ...x, valor: valorEmTexto(v) })); }} className={INPUT} inputMode="decimal" /></Campo>
        <Campo rotulo="Emitida em"><input type="date" value={f.emitidaEm} onChange={(e) => setF({ ...f, emitidaEm: e.target.value })} className={INPUT} /></Campo>
        <Campo rotulo="Validade (dias)" ajuda="a data de vencimento sai daqui"><input value={f.validade} onChange={(e) => setF({ ...f, validade: e.target.value })} className={INPUT} inputMode="numeric" /></Campo>
        <Campo rotulo="Bloco"><ComboBox opcoes={[{ value: "maquinas_altura", label: "máquinas e altura" }, { value: "predial", label: "predial" }]} valor={f.bloco} onChange={(v) => setF({ ...f, bloco: v as Proposta["bloco"] })} /></Campo>
        <div className="sm:col-span-2"><Campo rotulo="Máquina"><ComboBox opcoes={[{ value: "", label: "nenhuma" }, ...base.equipamentos.map((x) => ({ value: x.id, label: x.nome }))]} valor={f.equipamentoId} onChange={(v) => setF({ ...f, equipamentoId: v })} /></Campo></div>
        <div className="sm:col-span-2"><Campo rotulo="Composição" ajuda="material, mão de obra, opcionais"><input value={f.composicao} onChange={(e) => setF({ ...f, composicao: e.target.value })} className={INPUT} /></Campo></div>
        <div className="sm:col-span-2"><Campo rotulo="Escopo"><textarea value={f.escopo} onChange={(e) => setF({ ...f, escopo: e.target.value })} className={`${INPUT} min-h-[3rem]`} /></Campo></div>
        <div className="sm:col-span-2"><Campo rotulo="Condições e ressalvas" ajuda="pagamento, prazo de entrega, garantia, o que não está incluso"><textarea value={f.ressalva} onChange={(e) => setF({ ...f, ressalva: e.target.value })} className={`${INPUT} min-h-[3rem]`} /></Campo></div>
        <div className="sm:col-span-4"><Campo rotulo="Referência" ajuda="onde está o documento"><input value={f.referencia} onChange={(e) => setF({ ...f, referencia: e.target.value })} className={INPUT} /></Campo></div>
      </div>
      {daMaquina.length > 0 && (
        <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={cobrir} onChange={(e) => setCobrir(e.target.checked)} className="accent-teal-600" />
          esta proposta cobre as {daMaquina.length} pendência(s) abertas desta máquina (elas passam a contar como orçadas)
        </label>
      )}
      <div className="flex items-center gap-2">
        <button type="button" disabled={gravando} onClick={() => void gravar()} className={botao("firme", "medio")}>{gravando ? "gravando…" : p ? "gravar" : "criar proposta"}</button>
        <button type="button" onClick={onFechar} className={botao("calmo", "medio")}>cancelar</button>
      </div>
      {msg && <Aviso tom="ruim" texto={msg} />}
    </div>
  );
}

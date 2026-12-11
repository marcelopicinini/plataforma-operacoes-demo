"use client";

import { useEffect, useState } from "react";
import { Aviso, Campo, Chip, INPUT, botao, botaoMiudo } from "@/components/ui/base";
import ComboBox from "@/components/ui/ComboBox";
import { dataBr } from "@/lib/formato";
import { blocoDaPendencia, BLOCOS, impedimentoParaConcluir, impedimentoParaNaoAplicar, propostaVencida, propostasDaPendencia, rotuloDoValor } from "@/lib/nr/regua";
import { CATEGORIAS, STATUS_PENDENCIA, type OrigemValor, type Pendencia, type Proposta, type StatusPendencia } from "@/lib/nr/tipos";
import type { CamposDaProposta, NrDaTela } from "@/lib/nr/useNr";
import AnexosNr, { anexosDe } from "./AnexosNr";
import FotosAntesDepois from "./FotosAntesDepois";
import EtapasDaPendencia from "./EtapasDaPendencia";
import { impedimentoDasEtapas } from "@/lib/nr/etapas";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
const OPCOES_DE_STATUS = STATUS_PENDENCIA.map((s) => ({ value: s.id, label: s.rotulo }));
const OPCOES_DE_ORIGEM = [
  { value: "", label: "sem valor" },
  { value: "proposta_formal", label: "proposta formal" },
  { value: "estimativa_interna", label: "estimativa interna" },
  { value: "sem_orcamento", label: "sem orçamento" },
];

export function numeroDigitado(texto: string): number | null {
  const t = texto.trim().replace(/^R\$\s*/i, "");
  if (!t) return null;
  const v = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(v) ? v : NaN;
}
export const valorEmTexto = (v: number | null) => (v === null ? "" : v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export const camposDaProposta = (p: Proposta): CamposDaProposta => ({
  titulo: p.titulo, fornecedorId: p.fornecedorId, numero: p.numero, emitidaEm: p.emitidaEm, validadeDias: p.validadeDias, valorTotal: p.valorTotal,
  composicao: p.composicao, escopoResumo: p.escopoResumo, ressalva: p.ressalva, equipamentoId: p.equipamentoId, referencia: p.referencia, bloco: p.bloco,
});

export default function PainelDaPendencia({
  p,
  nr,
  hoje,
  podeEditar,
  posicao,
  onFechar,
  onAnterior,
  onSeguinte,
}: {
  p: Pendencia;
  nr: NrDaTela;
  hoje: string;
  podeEditar: boolean;

  posicao: string;
  onFechar: () => void;
  onAnterior: (() => void) | null;
  onSeguinte: (() => void) | null;
}) {
  const { base } = nr;
  const inicial = () => ({
    status: p.status as StatusPendencia,
    responsavel: p.responsavel ?? "",
    prazo: p.prazo ?? "",
    etapa: p.proximaEtapa ?? "",
    em: p.proximaEtapaEm ?? "",
    valor: valorEmTexto(p.valorEstimado),
    origem: (p.origemValor ?? "") as OrigemValor | "",
    competencia: p.competenciaValor?.slice(0, 7) ?? "",
    acao: p.acaoProposta ?? "",
    concluidaEm: p.concluidaEm ?? "",
    evidencia: p.evidenciaUrl ?? "",
    observacao: p.observacao ?? "",
  });
  const [f, setF] = useState(inicial);
  const [msg, setMsg] = useState<{ tom: "ok" | "ruim"; texto: string } | null>(null);
  const [gravando, setGravando] = useState(false);
  const [ligar, setLigar] = useState("");

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFechar();
      if (e.altKey && e.key === "ArrowDown" && onSeguinte) onSeguinte();
      if (e.altKey && e.key === "ArrowUp" && onAnterior) onAnterior();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onFechar, onAnterior, onSeguinte]);

  const equip = p.equipamentoId ? base.equipamentos.find((e) => e.id === p.equipamentoId) ?? null : null;
  const local = p.localId ? base.locais.find((l) => l.id === p.localId) ?? null : null;
  const propostas = propostasDaPendencia(p, base);
  const outras = base.propostas.filter((x) => !x.pendenciaIds.includes(p.id) && x.decisao !== "substituido" && x.decisao !== "reprovado");
  const historico = base.historico.filter((h) => h.registroId === p.id).slice(0, 10);

  async function gravar(): Promise<boolean> {
    const valor = numeroDigitado(f.valor);
    if (Number.isNaN(valor)) { setMsg({ tom: "ruim", texto: "O valor não é um número (ex.: 12.500,00)." }); return false; }
    const mudanca = {
      status: f.status,
      responsavel: f.responsavel.trim() || null,
      prazo: f.prazo || null,
      proximaEtapa: f.etapa.trim() || null,
      proximaEtapaEm: f.em || null,
      valorEstimado: valor,
      origemValor: (f.origem || (valor !== null ? "estimativa_interna" : null)) as OrigemValor | null,
      competenciaValor: valor !== null ? (f.competencia ? `${f.competencia}-01` : hoje.slice(0, 7) + "-01") : null,
      acaoProposta: f.acao.trim() || null,
      concluidaEm: f.status === "concluido" ? f.concluidaEm || hoje : f.concluidaEm || null,
      evidenciaUrl: f.evidencia.trim() || null,
      observacao: f.observacao.trim() || null,
    };
    const depois = { ...p, ...mudanca };
    if (!depois.evidenciaUrl && anexosDe(nr, p.id).length) depois.evidenciaUrl = "(anexo)";
    const imp = impedimentoDasEtapas(depois, base.etapasDasPendencias ?? []) ?? impedimentoParaConcluir(depois) ?? impedimentoParaNaoAplicar(depois);
    if (imp) { setMsg({ tom: "ruim", texto: imp }); return false; }

    const so: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(mudanca)) if (String(v ?? "") !== String((p as unknown as Record<string, unknown>)[k] ?? "")) so[k] = v;
    if (Object.keys(so).length === 0) { setMsg({ tom: "ok", texto: "Nada mudou." }); return true; }
    setGravando(true);
    const e = await nr.atualizarPendencia(p, so);
    setGravando(false);
    setMsg(e ? { tom: "ruim", texto: e } : { tom: "ok", texto: "Gravado." });
    return !e;
  }

  async function ligarProposta() {
    const pr = base.propostas.find((x) => x.id === ligar);
    if (!pr) return;
    setGravando(true);
    const e = await nr.salvarProposta(pr, camposDaProposta(pr), [p.id]);
    setGravando(false);
    setMsg(e ? { tom: "ruim", texto: e } : { tom: "ok", texto: `Ligada à proposta ${pr.codigo}.` });
    setLigar("");
  }

  const so = !podeEditar;
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30" onClick={onFechar}>
      <aside
        className="flex h-full w-full max-w-xl flex-col overflow-hidden border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
        aria-label={`Pendência ${p.codigo}`}
      >
        <header className="flex items-start gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs text-slate-500">{p.codigo} · {BLOCOS.find((b) => b.id === blocoDaPendencia(p))?.rotulo} · {CATEGORIAS.find((c) => c.id === p.categoria)?.curto}</p>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{p.titulo}</h2>
            <p className="text-xs text-slate-500">{[equip?.nome, local?.nome, p.normas.join(" + ")].filter(Boolean).join(" · ")}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {p.hrn !== null && <Chip rotulo={`HRN ${p.hrn} · ${p.classeRisco ?? ""}`} tom={p.classeRisco === "alto" ? "ruim" : p.classeRisco === "significativo" ? "cliente" : "espera"} />}
              {p.hrn === null && p.criticidade && <Chip rotulo={`criticidade ${p.criticidade}`} tom={p.criticidade === "alto" ? "ruim" : "espera"} />}
              {p.alternativaDe && <Chip rotulo={`alternativa de ${p.alternativaDe}`} tom="espera" />}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" disabled={!onAnterior} onClick={() => onAnterior?.()} className={botaoMiudo(false)} title="Anterior (Alt+↑)">↑</button>
            <span className="text-[11px] tabular-nums text-slate-400">{posicao}</span>
            <button type="button" disabled={!onSeguinte} onClick={() => onSeguinte?.()} className={botaoMiudo(false)} title="Seguinte (Alt+↓)">↓</button>
            <button type="button" onClick={onFechar} className={botaoMiudo(false)} title="Fechar (Esc)">✕</button>
          </div>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3 text-xs">
          {p.descricaoRisco && <p className="text-slate-600 dark:text-slate-300"><span className="font-medium text-slate-700 dark:text-slate-200">Risco: </span>{p.descricaoRisco}</p>}

          <div className="grid gap-2 sm:grid-cols-2">
            <Campo rotulo="Status"><ComboBox opcoes={OPCOES_DE_STATUS} valor={f.status} onChange={(v) => setF({ ...f, status: v as StatusPendencia, concluidaEm: v === "concluido" && !f.concluidaEm ? hoje : f.concluidaEm })} disabled={so} /></Campo>
            <Campo rotulo="Responsável"><input list="nr-responsaveis" value={f.responsavel} onChange={(e) => setF({ ...f, responsavel: e.target.value })} className={INPUT} disabled={so} /></Campo>
            <Campo rotulo="Prazo"><input type="date" value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })} className={INPUT} disabled={so} /></Campo>
            <Campo rotulo="Concluída em" ajuda="obrigatória para concluir"><input type="date" value={f.concluidaEm} onChange={(e) => setF({ ...f, concluidaEm: e.target.value })} className={INPUT} disabled={so} /></Campo>
            <div className="sm:col-span-2"><Campo rotulo="Próxima etapa" ajuda="o que fazer a seguir e até quando">
              <div className="flex gap-2"><input value={f.etapa} onChange={(e) => setF({ ...f, etapa: e.target.value })} className={INPUT} disabled={so} placeholder="ex.: pedir orçamento ao integrador" /><input type="date" value={f.em} onChange={(e) => setF({ ...f, em: e.target.value })} className={`${INPUT} !w-40`} disabled={so} /></div>
            </Campo></div>
          </div>

          {p.categoria === "risco_maquina" && <EtapasDaPendencia p={p} nr={nr} hoje={hoje} podeEditar={podeEditar} />}

          <div className="rounded-md border border-slate-200 p-3 dark:border-slate-800">
            <p className="mb-2 font-medium text-slate-700 dark:text-slate-200">Valor e ação</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <Campo rotulo="Valor (R$)"><input value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} onBlur={() => { const v = numeroDigitado(f.valor); if (v !== null && !Number.isNaN(v)) setF((x) => ({ ...x, valor: valorEmTexto(v) })); }} className={INPUT} inputMode="decimal" disabled={so} placeholder="sem valor" /></Campo>
              <Campo rotulo="De onde vem"><ComboBox opcoes={OPCOES_DE_ORIGEM} valor={f.origem} onChange={(v) => setF({ ...f, origem: v as OrigemValor | "" })} disabled={so} /></Campo>
              <Campo rotulo="Mês do valor"><input type="month" value={f.competencia} onChange={(e) => setF({ ...f, competencia: e.target.value })} className={INPUT} disabled={so} /></Campo>
            </div>
            <div className="mt-2"><Campo rotulo="Ação proposta"><textarea value={f.acao} onChange={(e) => setF({ ...f, acao: e.target.value })} className={`${INPUT} min-h-[4rem]`} disabled={so} /></Campo></div>
            <p className="mt-1 text-[11px] text-slate-400">Hoje: {p.valorEstimado !== null ? `${brl(p.valorEstimado)}, ` : ""}{rotuloDoValor(p)}. O dinheiro das máquinas costuma morar na proposta (abaixo); o valor aqui é o da própria pendência.</p>
          </div>

          <div className="rounded-md border border-slate-200 p-3 dark:border-slate-800">
            <p className="mb-1 font-medium text-slate-700 dark:text-slate-200">Propostas que cobrem esta pendência</p>
            {propostas.length === 0 ? <p className="text-slate-400">Nenhuma.</p> : (
              <ul className="space-y-1">
                {propostas.map((pr) => (
                  <li key={pr.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-slate-500">{pr.codigo}</span><span>{pr.titulo}</span><span className="tabular-nums font-medium">{brl(pr.valorTotal)}</span>
                    <Chip rotulo={pr.decisao.replace("_", " ")} tom={pr.decisao === "aprovado" ? "bom" : pr.decisao === "reprovado" ? "ruim" : "espera"} />
                    {propostaVencida(pr, hoje) && <Chip rotulo="validade vencida" tom="ruim" />}
                  </li>
                ))}
              </ul>
            )}
            {podeEditar && outras.length > 0 && (
              <div className="mt-2 flex items-end gap-2">
                <div className="flex-1"><Campo rotulo="Ligar a uma proposta"><ComboBox opcoes={outras.map((x) => ({ value: x.id, label: `${x.codigo} · ${x.titulo} · ${brl(x.valorTotal)}` }))} valor={ligar} onChange={setLigar} placeholder="escolha a proposta" /></Campo></div>
                <button type="button" disabled={!ligar || gravando} onClick={() => void ligarProposta()} className={botao("calmo", "medio")}>ligar</button>
              </div>
            )}
          </div>

          <FotosAntesDepois nr={nr} registroId={p.id} podeEditar={podeEditar} />
          <AnexosNr nr={nr} tabela="nr_pendencia" registroId={p.id} podeEditar={podeEditar} titulo="Evidência e arquivos" ajuda="A foto da adequação, o laudo, a nota: vale como evidência para concluir." />
          <div className="grid gap-2">
            <Campo rotulo="Evidência (link)" ajuda="se o arquivo estiver em outro lugar"><input value={f.evidencia} onChange={(e) => setF({ ...f, evidencia: e.target.value })} className={INPUT} disabled={so} /></Campo>
            <Campo rotulo="Observação" ajuda="obrigatória para 'não se aplica'"><textarea value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} className={`${INPUT} min-h-[3.5rem]`} disabled={so} /></Campo>
          </div>

          <p className="text-slate-500"><span className="font-medium">Fonte: </span>{p.fonte}{p.cenario ? ` · cenário ${p.cenario}` : ""}{p.areaResponsavel ? ` · área: ${p.areaResponsavel}` : ""}</p>
          {historico.length > 0 && (
            <div>
              <p className="font-medium text-slate-700 dark:text-slate-200">Últimas mudanças</p>
              <ul className="mt-1 space-y-0.5 text-slate-500">{historico.map((h) => <li key={h.id}>{new Date(h.quando).toLocaleString("pt-BR")} · {h.campo}: {h.de ?? "—"} → {h.para ?? "—"}</li>)}</ul>
            </div>
          )}
        </div>

        {podeEditar && (
          <footer className="flex items-center gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
            <button type="button" disabled={gravando} onClick={() => void gravar()} className={botao("firme", "medio")}>{gravando ? "gravando…" : "gravar"}</button>
            {onSeguinte && <button type="button" disabled={gravando} onClick={async () => { if (await gravar()) onSeguinte(); }} className={botao("calmo", "medio")}>gravar e ir para a seguinte</button>}
            <span className="ml-auto text-[11px] text-slate-400">{p.atualizadoEm ? `mudada em ${dataBr(p.atualizadoEm.slice(0, 10))}` : "nunca mudada"}</span>
          </footer>
        )}
        {msg && <div className="px-4 pb-3"><Aviso tom={msg.tom} texto={msg.texto} /></div>}
      </aside>
    </div>
  );
}

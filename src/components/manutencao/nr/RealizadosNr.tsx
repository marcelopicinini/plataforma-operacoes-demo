"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Cartao, INPUT, Secao, ThOrdenavel, botaoMiudo } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import { TOOLTIP } from "@/components/ui/estiloDeGrafico";
import { dataBr } from "@/lib/formato";
import { baixarPlanilha } from "@/lib/pcp/exportarPlanilha";
import { familiaDaMaquina } from "@/lib/nr/cronograma";
import { CATEGORIAS } from "@/lib/nr/tipos";
import type { NrDaTela } from "@/lib/nr/useNr";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

type Linha = {
  chave: string;
  dia: string;
  tipo: "pendência" | "etapa física" | "etapa elétrica";
  codigo: string;
  maquina: string;
  categoria: string;
  feito: string;
  hrn: number | null;
  responsavel: string;
  evidencia: string;
};

const ATALHOS = [
  { id: "mes", rotulo: "este mês" },
  { id: "90", rotulo: "últimos 90 dias" },
  { id: "ano", rotulo: "este ano" },
  { id: "tudo", rotulo: "tudo" },
] as const;

function periodoDo(atalho: (typeof ATALHOS)[number]["id"], hoje: string): { de: string; ate: string } {
  if (atalho === "mes") return { de: `${hoje.slice(0, 7)}-01`, ate: hoje };
  if (atalho === "ano") return { de: `${hoje.slice(0, 4)}-01-01`, ate: hoje };
  if (atalho === "90") return { de: new Date(Date.parse(`${hoje}T12:00:00Z`) - 90 * 86_400_000).toISOString().slice(0, 10), ate: hoje };
  return { de: "", ate: "" };
}

export default function RealizadosNr({ nr, hoje }: { nr: NrDaTela; hoje: string }) {
  const { base } = nr;
  const [de, setDe] = useState(`${hoje.slice(0, 4)}-01-01`);
  const [ate, setAte] = useState(hoje);
  const noPeriodo = (dia: string | null) => !!dia && (!de || dia >= de) && (!ate || dia <= ate);

  const nomeDaMaquina = useMemo(() => new Map(base.equipamentos.map((e) => [e.id, e.nome])), [base.equipamentos]);
  const rotuloDaCategoria = useMemo(() => new Map(CATEGORIAS.map((c) => [c.id, c.curto || c.rotulo])), []);
  const evidenciaDe = useMemo(() => {
    const m = new Map<string, { antes: number; depois: number; outros: number }>();
    for (const a of base.anexos ?? []) {
      const g = m.get(a.registroId) ?? { antes: 0, depois: 0, outros: 0 };
      if (a.momento === "antes") g.antes++;
      else if (a.momento === "depois") g.depois++;
      else g.outros++;
      m.set(a.registroId, g);
    }
    return (pendenciaId: string, link: string | null) => {
      const g = m.get(pendenciaId);
      const partes = [g?.antes ? `${g.antes} foto(s) de antes` : "", g?.depois ? `${g.depois} de depois` : "", g?.outros ? `${g.outros} anexo(s)` : "", link && link !== "(anexo)" ? "link" : ""].filter(Boolean);
      return partes.join(" · ") || "sem evidência";
    };
  }, [base.anexos]);

  const todas = useMemo<Linha[]>(() => {
    const pend = new Map(base.pendencias.map((p) => [p.id, p]));
    const linhas: Linha[] = [];
    for (const p of base.pendencias) {
      if (p.status !== "concluido" || !p.concluidaEm) continue;
      linhas.push({
        chave: `p${p.id}`,
        dia: p.concluidaEm.slice(0, 10),
        tipo: "pendência",
        codigo: p.codigo,
        maquina: p.equipamentoId ? nomeDaMaquina.get(p.equipamentoId) ?? "" : "",
        categoria: rotuloDaCategoria.get(p.categoria) ?? p.categoria,
        feito: p.acaoProposta || p.titulo,
        hrn: p.hrn,
        responsavel: p.responsavel ?? "",
        evidencia: evidenciaDe(p.id, p.evidenciaUrl),
      });
    }
    for (const e of base.etapasDasPendencias ?? []) {
      if (e.status !== "concluido" || !e.concluidaEm) continue;
      const p = pend.get(e.pendenciaId);
      linhas.push({
        chave: `e${e.id}`,
        dia: e.concluidaEm.slice(0, 10),
        tipo: e.tipo === "fisica" ? "etapa física" : "etapa elétrica",
        codigo: p?.codigo ?? "",
        maquina: p?.equipamentoId ? nomeDaMaquina.get(p.equipamentoId) ?? "" : "",
        categoria: p ? rotuloDaCategoria.get(p.categoria) ?? p.categoria : "",
        feito: e.oQue,
        hrn: p?.hrn ?? null,
        responsavel: e.responsavel ?? "",
        evidencia: p ? evidenciaDe(p.id, p.evidenciaUrl) : "",
      });
    }
    return linhas.sort((a, b) => b.dia.localeCompare(a.dia) || a.codigo.localeCompare(b.codigo));
  }, [base.pendencias, base.etapasDasPendencias, nomeDaMaquina, rotuloDaCategoria, evidenciaDe]);

  const lista = useMemo(() => todas.filter((l) => noPeriodo(l.dia)), [todas, de, ate]);
  const porMes = useMemo(() => {
    const m = new Map<string, { mes: string; rotulo: string; pendencias: number; fisicas: number; eletricas: number }>();
    for (const l of lista) {
      const k = l.dia.slice(0, 7);
      const g = m.get(k) ?? { mes: k, rotulo: `${MESES[Number(k.slice(5, 7)) - 1]}/${k.slice(2, 4)}`, pendencias: 0, fisicas: 0, eletricas: 0 };
      if (l.tipo === "pendência") g.pendencias++;
      else if (l.tipo === "etapa física") g.fisicas++;
      else g.eletricas++;
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes));
  }, [lista]);

  const adequadas = useMemo(() => {
    const m = new Map<string, { nome: string; quantas: number; setor: string; investido: number }>();
    for (const c of base.cronograma) {
      if (c.status !== "concluido") continue;
      const k = familiaDaMaquina(c.nome) ?? c.chave;
      const g = m.get(k) ?? { nome: familiaDaMaquina(c.nome) ?? `${c.nome}${c.tag ? ` (${c.tag})` : ""}`, quantas: 0, setor: c.setor ?? "", investido: 0 };
      g.quantas++;
      g.investido += c.investimentoRealizado ?? 0;
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.investido - a.investido || a.nome.localeCompare(b.nome));
  }, [base.cronograma]);

  const conta = (t: Linha["tipo"]) => lista.filter((l) => l.tipo === t).length;
  const riscoAlto = lista.filter((l) => l.tipo === "pendência" && (l.hrn ?? 0) >= 112.5).length;
  const semEvidencia = lista.filter((l) => l.tipo === "pendência" && l.evidencia === "sem evidência").length;

  function exportar() {
    baixarPlanilha(
      `nr-realizados-${de || "inicio"}-a-${ate || "hoje"}`,
      ["Data", "Tipo", "Código", "Máquina", "Bloco", "O que foi feito", "HRN", "Responsável", "Evidência"],
      lista.map((l) => [dataBr(l.dia, ""), l.tipo, l.codigo, l.maquina, l.categoria, l.feito, l.hrn ?? "", l.responsavel, l.evidencia])
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2 print:hidden">
        {ATALHOS.map((a) => (
          <button
            key={a.id}
            type="button"
            className={botaoMiudo(periodoDo(a.id, hoje).de === de && periodoDo(a.id, hoje).ate === ate)}
            onClick={() => {
              const p = periodoDo(a.id, hoje);
              setDe(p.de);
              setAte(p.ate);
            }}
          >
            {a.rotulo}
          </button>
        ))}
        <label className="text-xs text-slate-500">
          de <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className={`${INPUT} ml-1 inline-block w-auto`} />
        </label>
        <label className="text-xs text-slate-500">
          até <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className={`${INPUT} ml-1 inline-block w-auto`} />
        </label>
        <span className="ml-auto flex gap-2">
          <button type="button" className={botaoMiudo(false)} onClick={exportar} disabled={!lista.length}>
            exportar para Excel
          </button>
          <button type="button" className={botaoMiudo(false)} onClick={() => window.print()}>
            imprimir / PDF
          </button>
        </span>
      </div>
      <p className="hidden text-sm print:block">
        Conformidade NR · realizado de {de ? dataBr(de) : "o início"} a {ate ? dataBr(ate) : "hoje"} · emitido em {dataBr(hoje)}
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Cartao titulo="Pendências concluídas" valor={conta("pendência")} sufixo="no período" tom={conta("pendência") ? "bom" : "neutro"} />
        <Cartao titulo="Delas, risco ALTO" valor={riscoAlto} sufixo="HRN ≥ 112,5 eliminado" tom={riscoAlto ? "bom" : "neutro"} />
        <Cartao titulo="Proteções físicas feitas" valor={conta("etapa física")} sufixo="1ª etapa concluída" tom={conta("etapa física") ? "bom" : "neutro"} />
        <Cartao titulo="Etapas elétricas feitas" valor={conta("etapa elétrica")} sufixo="2ª etapa concluída" tom={conta("etapa elétrica") ? "bom" : "neutro"} />
        <Cartao titulo="Máquinas adequadas" valor={adequadas.length} sufixo={`no cronograma · ${brl(adequadas.reduce((s, a) => s + a.investido, 0))} investidos`} tom="bom" />
        <Cartao titulo="Concluídas sem evidência" valor={semEvidencia} sufixo="sem foto, anexo ou link: completar para a fiscalização" tom={semEvidencia ? "atencao" : "neutro"} />
      </div>

      <Secao titulo="A evolução, mês a mês" explica="Quantas pendências e etapas foram dadas como concluídas em cada mês do período, pela data de conclusão.">
        {porMes.length === 0 ? (
          <p className="text-sm text-slate-500">Nada concluído no período.</p>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={porMes} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={32} />
                <Tooltip {...TOOLTIP} cursor={{ fill: "rgba(148, 163, 184, 0.15)" }} />
                <Legend />
                <Bar dataKey="pendencias" name="pendências concluídas" stackId="s" fill="#059669" />
                <Bar dataKey="fisicas" name="proteções físicas" stackId="s" fill="#2563eb" />
                <Bar dataKey="eletricas" name="etapas elétricas" stackId="s" fill="#7c3aed" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Secao>

      <Secao titulo={`O que foi feito (${lista.length})`} explica="Cada pendência e cada etapa concluída no período: a data, o que foi feito, quem fez e a evidência. É a lista para a diretoria e para uma fiscalização.">
        {lista.length === 0 ? (
          <p className="text-sm text-slate-500">Nada concluído no período. Ao marcar uma pendência ou uma etapa como concluída (com a data), ela aparece aqui.</p>
        ) : (
          <div className="overflow-x-auto">
            <Ordenavel linhas={lista} ordemNatural="da mais recente">
              {(o) => (
                <table className="w-full text-xs">
                  <thead className="text-slate-500">
                    <tr className="border-b border-slate-200 text-left dark:border-slate-800">
                      <ThOrdenavel {...o.cabecalho("dia")} maiusculas={false} className="px-2 py-1.5 font-normal">data</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("tipo", true)} maiusculas={false} className="px-2 py-1.5 font-normal">tipo</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("codigo", true)} maiusculas={false} className="px-2 py-1.5 font-normal">código</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("maquina", true)} maiusculas={false} className="px-2 py-1.5 font-normal">máquina</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("feito", true)} maiusculas={false} className="px-2 py-1.5 font-normal">o que foi feito</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("hrn")} alinhamento="direita" maiusculas={false} className="px-2 py-1.5 font-normal">HRN</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("responsavel", true)} maiusculas={false} className="px-2 py-1.5 font-normal">responsável</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("evidencia", true)} maiusculas={false} className="px-2 py-1.5 font-normal">evidência</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((l) => (
                      <tr key={l.chave} className="border-b border-slate-100 align-top dark:border-slate-800/60">
                        <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">{dataBr(l.dia)}</td>
                        <td className="whitespace-nowrap px-2 py-1.5">{l.tipo}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[11px]">{l.codigo}</td>
                        <td className="px-2 py-1.5">{l.maquina || l.categoria}</td>
                        <td className="max-w-[28rem] px-2 py-1.5">{l.feito}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{l.hrn ?? ""}</td>
                        <td className="px-2 py-1.5">{l.responsavel}</td>
                        <td className={`px-2 py-1.5 ${l.evidencia === "sem evidência" ? "text-amber-700 dark:text-amber-400" : "text-slate-600 dark:text-slate-300"}`}>{l.evidencia}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
        )}
      </Secao>

      <Secao
        titulo={`Máquinas adequadas no cronograma (${adequadas.length})`}
        explica="As máquinas que o cronograma de adequação dá como concluídas, com o investimento realizado. ⚠️ O cronograma não guarda a data da adequação: esta lista não segue o período escolhido."
      >
        <div className="overflow-x-auto">
          <Ordenavel linhas={adequadas} ordemNatural="do maior investimento">
            {(o) => (
              <table className="w-full text-xs">
                <thead className="text-slate-500">
                  <tr className="border-b border-slate-200 text-left dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("nome", true)} maiusculas={false} className="px-2 py-1.5 font-normal">máquina</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("quantas")} alinhamento="direita" maiusculas={false} className="px-2 py-1.5 font-normal">unidades</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("setor", true)} maiusculas={false} className="px-2 py-1.5 font-normal">setor</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("investido")} alinhamento="direita" maiusculas={false} className="px-2 py-1.5 font-normal">investido</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((a) => (
                    <tr key={a.nome} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="px-2 py-1.5">{a.nome}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{a.quantas}</td>
                      <td className="px-2 py-1.5">{a.setor}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{a.investido ? brl(a.investido) : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      </Secao>
    </div>
  );
}

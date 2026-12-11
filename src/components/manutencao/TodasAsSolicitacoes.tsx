"use client";

import { useMemo, useState } from "react";
import { dataBr } from "@/lib/formato";
import { mediana } from "@/lib/estatistica";
import { ROTULO_ESTADO, nomesDoChamado, type ChamadoVivo } from "@/lib/manutencao/chamadoVivo";
import { naturezaDaDemanda, ROTULO_NATUREZA } from "@/lib/manutencao/natureza";
import { entregueEm } from "@/lib/manutencao/periodo";
import { useOrdemDaTabela } from "@/lib/tabela/useOrdemDaTabela";
import { BotaoExportar } from "@/components/eficiencia/Comum";
import { Cartao, Chip, INPUT, ThOrdenavel, Vazio, botao, botaoMiudo } from "@/components/ui/base";
import ComboBox from "@/components/ui/ComboBox";
import ChamadoNaJanela from "./ChamadoNaJanela";

type Situacao = "abertas" | "fechadas" | "canceladas" | "todas";
const DIA = 86_400_000;

const diaLocal = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null);
const dataDe = (d: Date | null) => dataBr(diaLocal(d));
const semAcento = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const aberta = (c: ChamadoVivo) => c.estado !== "concluido" && c.estado !== "cancelado";

function diasDe(c: ChamadoVivo, agora: Date): number | null {
  if (!c.abertoEm) return null;
  const fim = aberta(c) ? agora : entregueEm(c);
  return fim ? Math.max(0, Math.floor((fim.getTime() - c.abertoEm.getTime()) / DIA)) : null;
}

const TOM_DO_ESTADO: Record<string, "fila" | "trabalho" | "espera" | "bom" | "neutro"> = {
  aberto: "fila",
  em_andamento: "trabalho",
  aguardando_peca: "espera",
  aguardando_fornecedor: "espera",
  concluido: "bom",
  cancelado: "neutro",
};

export default function TodasAsSolicitacoes({ chamados, agora }: { chamados: ChamadoVivo[]; agora: Date }) {
  const [situacao, setSituacao] = useState<Situacao>("abertas");
  const [solicitante, setSolicitante] = useState("");
  const [setor, setSetor] = useState("");
  const [busca, setBusca] = useState("");
  const [naJanela, setNaJanela] = useState<string | null>(null);

  const solicitantes = useMemo(() => [...new Set(chamados.map((c) => c.solicitante.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [chamados]);
  const setores = useMemo(() => [...new Set(chamados.map((c) => c.setor.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [chamados]);

  const abertas = useMemo(() => chamados.filter(aberta), [chamados]);
  const resumo = useMemo(() => {
    const dias = abertas.map((c) => diasDe(c, agora)).filter((d): d is number => d !== null);
    const ultima = [...chamados].filter((c) => c.abertoEm).sort((a, b) => (b.abertoEm as Date).getTime() - (a.abertoEm as Date).getTime())[0] ?? null;
    const maisAntiga = [...abertas].filter((c) => c.abertoEm).sort((a, b) => (a.abertoEm as Date).getTime() - (b.abertoEm as Date).getTime())[0] ?? null;
    const inicioDoMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
    return {
      abertas: abertas.length,
      mediana: dias.length ? Math.round(mediana(dias) ?? 0) : null,
      mais30: dias.filter((d) => d > 30).length,
      ultima,
      maisAntiga,
      entraramNoMes: chamados.filter((c) => c.abertoEm && c.abertoEm >= inicioDoMes).length,
      fechadasNoMes: chamados.filter((c) => c.estado === "concluido" && (entregueEm(c)?.getTime() ?? 0) >= inicioDoMes.getTime()).length,
    };
  }, [chamados, abertas, agora]);

  const filtrados = useMemo(() => {
    const t = semAcento(busca.trim());
    return chamados.filter((c) => {
      if (situacao === "abertas" && !aberta(c)) return false;
      if (situacao === "fechadas" && c.estado !== "concluido") return false;
      if (situacao === "canceladas" && c.estado !== "cancelado") return false;
      if (solicitante && c.solicitante.trim() !== solicitante) return false;
      if (setor && c.setor.trim() !== setor) return false;
      return !t || semAcento([c.local, c.descricao, c.solicitante, c.setor, c.tecnico ?? "", c.servicoRealizado ?? ""].join(" ")).includes(t);
    }).sort((a, b) => (b.abertoEm?.getTime() ?? 0) - (a.abertoEm?.getTime() ?? 0));
  }, [chamados, situacao, solicitante, setor, busca]);

  const o = useOrdemDaTabela(filtrados, {
    ordemNatural: "da última que entrou",
    valorDe: (c, col) =>
      col === "abertoEm" ? (c.abertoEm?.getTime() ?? null) : col === "dias" ? diasDe(c, agora) : col === "concluido" ? (entregueEm(c)?.getTime() ?? null) : col === "tecnico" ? nomesDoChamado(c).join(", ") || null : (c as unknown as Record<string, unknown>)[col],
  });
  const linhas = o.linhas;

  const contar = (s: Situacao) =>
    chamados.filter((c) => (s === "abertas" ? aberta(c) : s === "fechadas" ? c.estado === "concluido" : s === "canceladas" ? c.estado === "cancelado" : true)).filter((c) => (!solicitante || c.solicitante.trim() === solicitante) && (!setor || c.setor.trim() === setor)).length;

  return (
    <section className="space-y-4">
      {naJanela && <ChamadoNaJanela id={naJanela} aoFechar={() => setNaJanela(null)} />}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Cartao titulo="Em aberto" valor={resumo.abertas} sufixo={`${resumo.mais30} há mais de 30 dias`} tom={resumo.mais30 ? "atencao" : "neutro"} />
        <Cartao titulo="Espera típica" valor={resumo.mediana === null ? "—" : `${resumo.mediana} d`} sufixo="mediana das abertas, em dias corridos" />
        <Cartao titulo="A mais antiga aberta" valor={resumo.maisAntiga ? `${diasDe(resumo.maisAntiga, agora)} d` : "—"} sufixo={resumo.maisAntiga ? `${resumo.maisAntiga.local || "sem local"} · ${dataDe(resumo.maisAntiga.abertoEm)}` : ""} />
        <Cartao titulo="A última que entrou" valor={resumo.ultima ? dataDe(resumo.ultima.abertoEm) : "—"} sufixo={resumo.ultima ? `${resumo.ultima.local || "sem local"} · ${resumo.ultima.solicitante || "sem solicitante"}` : ""} />
        <Cartao titulo="Neste mês" valor={`${resumo.entraramNoMes} · ${resumo.fechadasNoMes}`} sufixo="entraram · fecharam" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["abertas", "Em aberto"],
            ["fechadas", "Fechadas"],
            ["canceladas", "Canceladas"],
            ["todas", "Todas"],
          ] as [Situacao, string][]
        ).map(([id, nome]) => (
          <button key={id} type="button" onClick={() => setSituacao(id)} className={botaoMiudo(situacao === id)}>
            {nome} <span className="tabular-nums opacity-70">{contar(id)}</span>
          </button>
        ))}
        <div className="w-56">
          <ComboBox opcoes={[{ value: "", label: "Todos os solicitantes" }, ...solicitantes.map((s) => ({ value: s, label: s }))]} valor={solicitante} onChange={setSolicitante} />
        </div>
        <div className="w-48">
          <ComboBox opcoes={[{ value: "", label: "Todos os setores" }, ...setores.map((s) => ({ value: s, label: s }))]} valor={setor} onChange={setSetor} />
        </div>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="máquina, problema, técnico…" className={`${INPUT} max-w-xs`} />
        <BotaoExportar
          nome={`manutencao-solicitacoes-${filtrados.length}`}
          colunas={["Aberto em", "Dias", "Situação", "Natureza", "Equipamento", "O que foi pedido", "Solicitante", "Setor", "Técnico", "Concluído em"]}
          linhas={linhas.map((c) => [dataDe(c.abertoEm), diasDe(c, agora) ?? "", ROTULO_ESTADO[c.estado], ROTULO_NATUREZA[naturezaDaDemanda(c.tipo)], c.local, c.descricao, c.solicitante, c.setor, nomesDoChamado(c).join(", "), dataDe(entregueEm(c))])}
        />
      </div>

      {linhas.length === 0 ? (
        <Vazio titulo="Nenhuma solicitação com esse recorte." comoResolver="Troque a situação, o solicitante ou a busca." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                <ThOrdenavel {...o.cabecalho("abertoEm")} className="py-2 pr-3">Aberto em</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("dias")} alinhamento="direita" className="py-2 pr-3" title="Em aberto: dias até hoje. Fechada: dias da abertura até a conclusão.">Dias</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("estado", true)} className="py-2 pr-3">Situação</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("local", true)} className="py-2 pr-3">Equipamento</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("descricao", true)} className="py-2 pr-3">O que foi pedido</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("solicitante", true)} className="py-2 pr-3">Solicitante</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("tecnico", true)} className="py-2 pr-3">Técnico</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("concluido")} className="py-2">Concluído</ThOrdenavel>
              </tr>
            </thead>
            <tbody>
              {linhas.map((c) => {
                const d = diasDe(c, agora);
                const vivo = aberta(c);
                return (
                  <tr key={c.id} onClick={() => setNaJanela(c.id)} title="Abrir o chamado" className="cursor-pointer border-b border-slate-100 align-top transition hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-900">
                    <td className="whitespace-nowrap py-2 pr-3 text-slate-700 dark:text-slate-300">{dataDe(c.abertoEm)}</td>
                    <td className={`py-2 pr-3 text-right tabular-nums ${vivo && d !== null && d > 30 ? "font-semibold text-rose-700 dark:text-rose-400" : vivo && d !== null && d > 7 ? "text-amber-700 dark:text-amber-400" : "text-slate-600 dark:text-slate-400"}`}>
                      {d ?? "—"}
                    </td>
                    <td className="py-2 pr-3">
                      <Chip tom={TOM_DO_ESTADO[c.estado] ?? "neutro"} rotulo={ROTULO_ESTADO[c.estado]} />
                      {c.aguardandoOQue && (c.estado === "aguardando_peca" || c.estado === "aguardando_fornecedor") && <span className="block text-[11px] text-slate-500">{c.aguardandoOQue}</span>}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 text-slate-800 dark:text-slate-200">{c.local || "—"}</td>
                    <td className="max-w-sm py-2 pr-3 text-slate-600 dark:text-slate-400">{c.descricao}</td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                      {c.solicitante || "—"}
                      {c.setor && <span className="block text-[11px] text-slate-400">{c.setor}</span>}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 text-slate-600 dark:text-slate-400">{nomesDoChamado(c).join(", ") || "sem dono"}</td>
                    <td className="whitespace-nowrap py-2 text-slate-600 dark:text-slate-400">{vivo ? "—" : dataDe(entregueEm(c))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-slate-400">
        {linhas.length} de {chamados.length} solicitações. Clique numa linha para abrir o chamado.{" "}
        <button type="button" onClick={() => { setSolicitante(""); setSetor(""); setBusca(""); }} className={botao("calmo", "pequeno")}>
          limpar filtros
        </button>
      </p>
    </section>
  );
}

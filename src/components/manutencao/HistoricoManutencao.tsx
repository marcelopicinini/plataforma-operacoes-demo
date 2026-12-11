"use client";

import { useMemo, useState } from "react";
import {
  nomesDoChamado,
  ROTULO_ESTADO,
  type ChamadoVivo,
  type EstadoChamado,
} from "@/lib/manutencao/chamadoVivo";
import { naturezaDaDemanda, ROTULO_NATUREZA } from "@/lib/manutencao/natureza";
import { entregueEm, PERIODOS, janelaDoPeriodo, type ChavePeriodo } from "@/lib/manutencao/periodo";
import { BotaoExportar } from "@/components/eficiencia/Comum";
import { INPUT, ThOrdenavel, Vazio, botao } from "@/components/ui/base";
import ComboBox from "@/components/ui/ComboBox";
import { useOrdemDaTabela } from "@/lib/tabela/useOrdemDaTabela";
import ChamadoNaJanela from "./ChamadoNaJanela";

function valorDaColuna(c: ChamadoVivo, coluna: string): unknown {
  if (coluna === "concluido") return entregueEm(c)?.getTime() ?? null;
  if (coluna === "natureza") return ROTULO_NATUREZA[naturezaDaDemanda(c.tipo)];
  if (coluna === "feito") return (c.servicoRealizado ?? "").trim() || null;
  if (coluna === "quem") return nomesDoChamado(c).join(", ") || null;
  return (c as unknown as Record<string, unknown>)[coluna];
}

const POR_PAGINA = 50;

const OPCOES_DE_ESTADO = [
  { value: "concluidos", label: "Concluídos" },
  { value: "todos", label: "Todos os estados" },
  { value: "aberto", label: "Abertos" },
  { value: "em_andamento", label: "Em andamento" },
  { value: "cancelado", label: "Cancelados" },
];
const OPCOES_DE_PERIODO = PERIODOS.map((p) => ({
  value: p.chave,
  label: p.chave === "tudo" ? "Todo o histórico" : `Concluídos: ${p.rotulo}`,
}));

const dataBr = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR") : "—");

const semAcento = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

export default function HistoricoManutencao({
  chamados,
  agora,
}: {
  chamados: ChamadoVivo[];
  agora: Date;
}) {

  const [estado, setEstado] = useState<EstadoChamado | "todos" | "concluidos">("concluidos");
  const [periodo, setPeriodo] = useState<ChavePeriodo>("tudo");
  const [tecnico, setTecnico] = useState("");
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);

  const [naJanela, setNaJanela] = useState<string | null>(null);

  const tecnicos = useMemo(() => {
    const s = new Set<string>();
    for (const c of chamados) for (const n of nomesDoChamado(c)) s.add(n);
    return [...s].sort();
  }, [chamados]);
  const opcoesDeTecnico = useMemo(
    () => [{ value: "", label: "Toda a equipe" }, ...tecnicos.map((t) => ({ value: t, label: t }))],
    [tecnicos]
  );

  const cobertura = useMemo(() => {
    const conc = chamados.filter((c) => c.estado === "concluido");
    const comTexto = conc.filter((c) => (c.servicoRealizado ?? "").trim());

    const naPlataforma = conc.filter((c) => c.origem === "plataforma" || c.horasTrabalhadas !== null);
    return {
      concluidos: conc.length,
      comTexto: comTexto.length,
      naPlataforma: naPlataforma.length,
      naPlataformaComTexto: naPlataforma.filter((c) => (c.servicoRealizado ?? "").trim()).length,
    };
  }, [chamados]);

  const filtrados = useMemo(() => {
    const janela = janelaDoPeriodo(periodo, agora);
    const t = semAcento(busca.trim());
    return chamados
      .filter((c) => {
        if (estado === "concluidos" && c.estado !== "concluido") return false;
        if (estado !== "todos" && estado !== "concluidos" && c.estado !== estado) return false;

        if (janela.de) {
          const d = entregueEm(c);
          if (!d || d < janela.de || d > janela.ate) return false;
        }

        if (tecnico && !nomesDoChamado(c).includes(tecnico)) return false;

        if (!t) return true;
        const alvo = semAcento(
          [c.local, c.descricao, c.servicoRealizado ?? "", c.solicitante, c.setor, c.tecnico ?? ""].join(" ")
        );
        return alvo.includes(t);
      })

      .sort((a, b) => {
        const da = entregueEm(a)?.getTime() ?? -1;
        const db = entregueEm(b)?.getTime() ?? -1;
        if (da !== db) return db - da;
        return (b.abertoEm?.getTime() ?? 0) - (a.abertoEm?.getTime() ?? 0);
      });
  }, [chamados, estado, periodo, tecnico, busca, agora]);

  const o = useOrdemDaTabela(filtrados, { valorDe: valorDaColuna, ordemNatural: "do concluído mais recente" });
  const totalPaginas = Math.max(1, Math.ceil(o.linhas.length / POR_PAGINA));
  const pag = Math.min(pagina, totalPaginas);
  const naPagina = o.linhas.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA);

  const trocar = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPagina(1);
  };

  return (
    <section className="space-y-4">
      {naJanela && <ChamadoNaJanela id={naJanela} aoFechar={() => setNaJanela(null)} />}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={busca}
          onChange={(e) => trocar(setBusca)(e.target.value)}
          placeholder="procurar máquina, problema, serviço feito ou quem pediu"
          className={`${INPUT} min-w-72 flex-1`}
        />
        <div className="w-44">
          <ComboBox
            opcoes={OPCOES_DE_ESTADO}
            valor={estado}
            onChange={(v) => trocar(setEstado)(v as typeof estado)}
          />
        </div>
        <div className="w-48">
          <ComboBox opcoes={opcoesDeTecnico} valor={tecnico} onChange={(v) => trocar(setTecnico)(v)} />
        </div>
        <div
          className="w-52"
          title="Recorta pela data de conclusão. Quem não tem data sai do resultado quando há recorte."
        >
          <ComboBox
            opcoes={OPCOES_DE_PERIODO}
            valor={periodo}
            onChange={(v) => trocar(setPeriodo)(v as ChavePeriodo)}
          />
        </div>
        <BotaoExportar
          nome={`manutencao-historico-${filtrados.length}`}
          colunas={[
            "Concluído em",
            "Aberto em",
            "Estado",
            "Natureza",
            "Equipamento",
            "O que foi pedido",
            "O que foi feito",
            "Quem",
            "Horas",
            "Solicitante",
            "Setor",
          ]}
          linhas={filtrados.map((c) => [
            dataBr(entregueEm(c)),
            dataBr(c.abertoEm),
            ROTULO_ESTADO[c.estado],
            ROTULO_NATUREZA[naturezaDaDemanda(c.tipo)],
            c.local || "",
            c.descricao,
            c.servicoRealizado ?? "",
            nomesDoChamado(c).join(", "),
            c.horasTrabalhadas ?? "",
            c.solicitante,
            c.setor,
          ])}
        />
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
        <strong>
          {cobertura.comTexto} dos {cobertura.concluidos} concluídos têm o serviço escrito.
        </strong>{" "}
        O resto é registro de que fechou, não de o que foi feito — vieram assim da planilha
        antiga, e boa parte tem uma palavra só.{" "}
        {cobertura.naPlataforma > 0 && (
          <>
            ⚠️ Dos <strong>{cobertura.naPlataforma}</strong> fechados dentro da plataforma,{" "}
            <strong>{cobertura.naPlataformaComTexto}</strong> têm o serviço escrito: o buraco é da
            origem do dado, não de quem está preenchendo.
          </>
        )}
      </p>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        {filtrados.length} de {chamados.length} chamados
        {filtrados.length > POR_PAGINA && (
          <>
            {" "}
            · página {pag} de {totalPaginas}
          </>
        )}
      </p>

      {naPagina.length === 0 ? (
        <Vazio titulo="Nenhum chamado com esse recorte." comoResolver="Mude o estado, o período ou a busca." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                <ThOrdenavel {...o.cabecalho("concluido")} className="py-2 pr-3">Concluído</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("natureza", true)} className="py-2 pr-3">Natureza</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("local", true)} className="py-2 pr-3">Equipamento</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("descricao", true)} className="py-2 pr-3">O que foi pedido</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("feito", true)} className="py-2 pr-3">O que foi feito</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("quem", true)} className="py-2 pr-3">Quem</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("horasTrabalhadas")} alinhamento="direita" className="py-2">Horas</ThOrdenavel>
              </tr>
            </thead>
            <tbody>
              {naPagina.map((c) => {
                const feito = (c.servicoRealizado ?? "").trim();
                const nomes = nomesDoChamado(c);
                return (
                  <tr
                    key={c.id}
                    onClick={() => setNaJanela(c.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setNaJanela(c.id);
                      }
                    }}
                    tabIndex={0}
                    title="Abrir o chamado"
                    className="cursor-pointer border-b border-slate-100 align-top transition hover:bg-slate-50 focus:bg-slate-50 focus:outline-none dark:border-slate-800/60 dark:hover:bg-slate-900 dark:focus:bg-slate-900"
                  >
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {entregueEm(c) ? (
                        <span className="text-slate-700 dark:text-slate-300">
                          {dataBr(entregueEm(c))}
                        </span>
                      ) : (

                        <span className="text-slate-400" title="Herdado da planilha, sem data">
                          não informado
                        </span>
                      )}
                      {c.estado !== "concluido" && (
                        <div className="text-xs text-amber-600 dark:text-amber-400">
                          {ROTULO_ESTADO[c.estado]}
                        </div>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-500 dark:text-slate-400">
                      {ROTULO_NATUREZA[naturezaDaDemanda(c.tipo)]}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-800 dark:text-slate-200">
                      {c.local || "—"}
                    </td>
                    <td className="max-w-sm py-2 pr-3 text-slate-600 dark:text-slate-400">
                      {c.descricao}
                    </td>
                    <td className="max-w-sm py-2 pr-3">
                      {feito ? (
                        <span className="text-slate-700 dark:text-slate-300">{feito}</span>
                      ) : (
                        <span className="text-xs text-slate-400">não registrado</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-600 dark:text-slate-400">
                      {nomes.length > 0 ? nomes.join(", ") : "—"}
                    </td>
                    <td className="py-2 text-right tabular-nums text-slate-600 dark:text-slate-400">
                      {c.horasTrabalhadas !== null ? c.horasTrabalhadas.toLocaleString("pt-BR") : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalPaginas > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={pag <= 1}
            onClick={() => setPagina(pag - 1)}
            className={botao("calmo", "medio")}
          >
            Anterior
          </button>
          <span className="text-sm text-slate-500 dark:text-slate-400">
            {pag} de {totalPaginas}
          </span>
          <button
            type="button"
            disabled={pag >= totalPaginas}
            onClick={() => setPagina(pag + 1)}
            className={botao("calmo", "medio")}
          >
            Próxima
          </button>
        </div>
      )}
    </section>
  );
}

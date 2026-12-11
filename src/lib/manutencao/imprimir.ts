import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { frequenciaDe, MESES, type TarefaPlano } from "./plano";

const MARGEM = 8;
const INICIAIS = MESES.map((m) => m[0]);

export function porMaquina(
  tarefas: TarefaPlano[]
): { maquina: string; setor: string; itens: TarefaPlano[] }[] {
  const mapa = new Map<string, { maquina: string; setor: string; itens: TarefaPlano[] }>();
  for (const t of tarefas) {
    if (!t.ativo) continue;
    const g = mapa.get(t.maquina) ?? { maquina: t.maquina, setor: t.setor, itens: [] };

    if (!g.setor && t.setor) g.setor = t.setor;
    g.itens.push(t);
    mapa.set(t.maquina, g);
  }
  return [...mapa.values()]
    .map((g) => ({
      ...g,
      itens: [...g.itens].sort((a, b) => a.componente.localeCompare(b.componente, "pt-BR")),
    }))
    .sort((a, b) => a.maquina.localeCompare(b.maquina, "pt-BR"));
}

function rodape(doc: jsPDF, texto: string) {
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(120);
  doc.text(texto, MARGEM, altura - 4);
  doc.text(`Página ${doc.getCurrentPageInfo().pageNumber}`, largura - MARGEM, altura - 4, {
    align: "right",
  });
  doc.setTextColor(0);
}

export function montarPlanoPorMaquinaPDF(
  tarefas: TarefaPlano[],
  opcoes: { ano?: number; apenasMaquinas?: string[] } = {}
): jsPDF | null {
  const ano = opcoes.ano ?? new Date().getFullYear();
  let grupos = porMaquina(tarefas);
  if (opcoes.apenasMaquinas?.length) {
    const alvo = new Set(opcoes.apenasMaquinas);
    grupos = grupos.filter((g) => alvo.has(g.maquina));
  }
  if (grupos.length === 0) return null;

  const doc = new jsPDF({ orientation: "landscape", format: "a4" });
  const largura = doc.internal.pageSize.getWidth();
  let primeira = true;

  for (const g of grupos) {
    if (!primeira) doc.addPage();
    primeira = false;

    autoTable(doc, {
      startY: 14,
      margin: { top: 14, left: MARGEM, right: MARGEM, bottom: 10 },

      didDrawPage: () => {
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text(g.maquina, MARGEM, 8);
        const usado = doc.getTextWidth(g.maquina);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text(
          `${g.setor || "sem setor"}   ·   ${g.itens.length} item(ns)`,
          MARGEM + usado + 6,
          8
        );
        doc.setFontSize(10);
        doc.setFont("helvetica", "bold");
        doc.text(`Plano de preventivas ${ano}`, largura - MARGEM, 8, { align: "right" });
        rodape(
          doc,
          "Marque o quadradinho do mês quando a atividade for concluída. " +
            "O quadradinho preenchido é o mês previsto."
        );
      },
      head: [["Componente", "O que fazer", ...INICIAIS, "Frequência"]],
      body: g.itens.map((t) => [
        t.componente,
        t.servico || "",

        ...MESES.map(() => ""),
        t.horasIntervalo
          ? `${frequenciaDe(t.meses)} · ${t.horasIntervalo}h`
          : frequenciaDe(t.meses),
      ]),

      styles: {
        fontSize: 7.5,
        cellPadding: { top: 1.4, bottom: 1.4, left: 0.9, right: 0.9 },
        lineColor: [180, 180, 180],
        lineWidth: 0.1,
      },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontSize: 7,
        halign: "center",
      },

      columnStyles: {
        0: { cellWidth: 42, fontStyle: "bold" },
        1: { cellWidth: 110 },

        ...Object.fromEntries(
          MESES.map((_, i) => [i + 2, { cellWidth: 8, halign: "center" as const }])
        ),
        14: { cellWidth: 33, fontSize: 6.5 },
      },
      didParseCell: (data) => {
        if (data.section !== "body") return;
        const iMes = data.column.index - 2;
        if (iMes < 0 || iMes > 11) return;
        const t = g.itens[data.row.index];
        if (t?.meses.includes(iMes + 1)) {

          data.cell.styles.fillColor = [148, 163, 184];
        }
      },
    });
  }
  return doc;
}

export function imprimirPlanoPorMaquinaPDF(
  tarefas: TarefaPlano[],
  opcoes: { ano?: number; apenasMaquinas?: string[] } = {}
): boolean {
  const doc = montarPlanoPorMaquinaPDF(tarefas, opcoes);
  if (!doc) return false;
  const ano = opcoes.ano ?? new Date().getFullYear();
  const uma = opcoes.apenasMaquinas?.length === 1 ? ` - ${opcoes.apenasMaquinas[0]}` : "";
  doc.save(`Plano de preventivas ${ano}${uma}.pdf`.replace(/[\\/:*?"<>|]/g, "-"));
  return true;
}

export interface DemandaImpressa {
  local: string;
  descricao: string;
  tipo: string;
  urgencia: string;
  estado: string;
  tecnico: string | null;
  abertoEm: Date | null;

  diasAberto: number | null;

  prazo: string | null;
}

const dataCurta = (d: Date | null) =>
  d ? d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "";

export function montarDemandasPDF(
  demandas: DemandaImpressa[],
  opcoes: { titulo?: string; subtitulo?: string } = {}
): jsPDF | null {
  if (demandas.length === 0) return null;

  const doc = new jsPDF({ orientation: "landscape", format: "a4" });
  const largura = doc.internal.pageSize.getWidth();
  const titulo = opcoes.titulo ?? "Demandas de manutenção";
  const gerado = new Date().toLocaleString("pt-BR");

  autoTable(doc, {
    startY: 14,
    margin: { top: 14, left: MARGEM, right: MARGEM, bottom: 10 },
    didDrawPage: () => {
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text(titulo, MARGEM, 8);
      const usado = doc.getTextWidth(titulo);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);

      if (opcoes.subtitulo) doc.text(opcoes.subtitulo, MARGEM + usado + 6, 8);
      doc.setFontSize(7.5);
      doc.text(`${demandas.length} item(ns)   ·   gerado em ${gerado}`, largura - MARGEM, 8, {
        align: "right",
      });
      rodape(doc, "Situação no momento da impressão.");
    },
    head: [["Máquina", "O que fazer", "Tipo", "Urg.", "Situação", "Responsável", "Aberto", "Dias"]],
    body: demandas.map((d) => [
      d.local,
      d.descricao,
      d.tipo,
      d.urgencia,
      d.estado,
      d.tecnico ?? "",
      dataCurta(d.abertoEm),
      d.diasAberto === null ? "" : String(d.diasAberto),
    ]),

    styles: {
      fontSize: 7.5,
      cellPadding: { top: 1.4, bottom: 1.4, left: 1.2, right: 1.2 },
      lineColor: [180, 180, 180],
      lineWidth: 0.1,
    },
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 7 },

    columnStyles: {
      0: { cellWidth: 40, fontStyle: "bold" },
      1: { cellWidth: 120 },
      2: { cellWidth: 30, fontSize: 6.5 },
      3: { cellWidth: 14, halign: "center" },
      4: { cellWidth: 26 },
      5: { cellWidth: 26 },
      6: { cellWidth: 15, halign: "center" },
      7: { cellWidth: 10, halign: "right" },
    },
    didParseCell: (data) => {
      if (data.section !== "body") return;
      const d = demandas[data.row.index];

      if (d?.prazo === "atrasado") data.cell.styles.textColor = [190, 30, 30];
    },
  });
  return doc;
}

export function imprimirDemandasPDF(
  demandas: DemandaImpressa[],
  opcoes: { titulo?: string; subtitulo?: string } = {}
): boolean {
  const doc = montarDemandasPDF(demandas, opcoes);
  if (!doc) return false;
  const carimbo = new Date().toISOString().slice(0, 10);
  doc.save(`${opcoes.titulo ?? "Demandas de manutenção"} ${carimbo}.pdf`.replace(/[\\/:*?"<>|]/g, "-"));
  return true;
}

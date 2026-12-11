import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { EnsaioRealizado } from "./types";
import { avaliarValor, resultadoDoEnsaio, specDoSlot } from "./avaliar";
import { comCiclos, especificacaoComCiclos } from "./ciclos";
import { ROTULO_ORDEM_NEUTRO, rotuloOrdem } from "./ordem";
import type { EscalaDe } from "./reprovacoes";
import type { ResumoTexto } from "./comparacao";
import { dataDoEnsaioISO, paraBr, veioDaImportacao } from "./datas";
import { textoDasOps } from "./laudoPorOp";
import type { Situacao } from "./avaliar";
import { BORDO, cabecalhoMarca, rodapeMarca } from "@/lib/marca/pdf";

const VERMELHO: [number, number, number] = [220, 38, 38];

function valorTexto(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return v.toLocaleString("pt-BR");
  return String(v);
}

function resultadoTexto(t: EnsaioRealizado["testes"][number]): string {
  if (t.subResultados) {
    return Object.entries(t.subResultados)
      .map(([k, v]) => `${k}: ${valorTexto(v)}`)
      .join("  ·  ");
  }
  return valorTexto(t.resultado);
}

function nomeArquivo(ensaio: EnsaioRealizado, ext: string): string {
  const base = `Ensaio ${ensaio.numero} - ${ensaio.produto || ensaio.familia || ""}`
    .trim()
    .replace(/[\\/:*?"<>|]/g, "-");
  return `${base}.${ext}`;
}

function linhasTestes(ensaio: EnsaioRealizado): string[][] {
  return ensaio.testes.map((t) => [
    t.nome,
    especificacaoComCiclos(t.especificacao, t.ciclosPrevistos),

    comCiclos(resultadoTexto(t), t.ciclosRealizados),
  ]);
}

function testesReprovados(
  ensaio: EnsaioRealizado,
  escalaDe?: EscalaDe
): boolean[] {
  return ensaio.testes.map((t) => {
    const escala = escalaDe?.(t.nome ?? "") ?? null;
    const pares: [string | undefined, string | number | null | undefined][] =
      t.subResultados
        ? Object.entries(t.subResultados)
        : [[undefined, t.resultado]];
    return pares.some(
      ([slot, v]) =>
        avaliarValor(specDoSlot(t, slot), v, slot, escala, t.nome) === "reprovado"
    );
  });
}

function rotuloRef(ensaio: EnsaioRealizado): string {
  return rotuloOrdem(ensaio.tipoMaterial, ensaio.op);
}

export function exportarEnsaioExcel(ensaio: EnsaioRealizado, escalaDe?: EscalaDe) {
  const cabecalho = [
    ["OPERAÇÕES INDUSTRIAIS (DEMO)"],
    ["Ensaios Físicos"],
    [],
    ["Nº do ensaio", ensaio.numero],
    ["Família", ensaio.familia || ""],
    ["Produto", ensaio.produto || ""],
    ["Tipo de material", ensaio.tipoMaterial || ""],

    ...(ensaio.fornecedor ? [["Fornecedor", ensaio.fornecedor]] : []),
    ...(ensaio.cliente ? [["Cliente", ensaio.cliente]] : []),
    [rotuloRef(ensaio), textoDasOps(ensaio.op, ensaio.outrasOps)],
    ["Resultado", resultadoDoEnsaio(ensaio, escalaDe) || ""],
    ["Local de armazenamento", ensaio.caixa || ""],
    [],
    ["Teste", "Especificação", "Resultado"],
  ];
  const dados = [
    ...cabecalho,
    ...linhasTestes(ensaio),
    [],
    ["Observações Qualidade:"],
    [ensaio.observacoesQualidade || "—"],
    [],
    [`Gerado em ${new Date().toLocaleDateString("pt-BR")}`],
  ];

  const ws = XLSX.utils.aoa_to_sheet(dados);
  ws["!cols"] = [{ wch: 38 }, { wch: 38 }, { wch: 30 }];

  const linhaObs = cabecalho.length + linhasTestes(ensaio).length + 2;
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 2 } },
    { s: { r: linhaObs, c: 0 }, e: { r: linhaObs, c: 2 } },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Ensaio");
  XLSX.writeFile(wb, nomeArquivo(ensaio, "xlsx"));
}

function desenharEnsaio(doc: jsPDF, ensaio: EnsaioRealizado, escalaDe?: EscalaDe) {
  const y0 = cabecalhoMarca(doc, "Ensaios Físicos");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  const info = [
    `Nº do ensaio: ${ensaio.numero}`,
    `Família: ${ensaio.familia || "—"}`,
    `Produto: ${ensaio.produto || "—"}`,
    `Tipo de material: ${ensaio.tipoMaterial || "—"}`,

    ...(ensaio.fornecedor ? [`Fornecedor: ${ensaio.fornecedor}`] : []),
    ...(ensaio.cliente ? [`Cliente: ${ensaio.cliente}`] : []),
    `${rotuloRef(ensaio)}: ${textoDasOps(ensaio.op, ensaio.outrasOps) || "—"}`,

    `Data do ensaio: ${paraBr(dataDoEnsaioISO(ensaio.data)) || ensaio.data || "—"}`,
    ...(ensaio.criadoEm
      ? [
          `${veioDaImportacao(ensaio.criadoEm) ? "Importado em" : "Aberto em"}: ${paraBr(
            ensaio.criadoEm.slice(0, 10)
          )}`,
        ]
      : []),
    `Resultado: ${resultadoDoEnsaio(ensaio, escalaDe) || "—"}`,
    `Local de armazenamento: ${ensaio.caixa || "—"}`,
  ];
  info.forEach((linha, i) => doc.text(linha, 14, y0 + 4 + i * 6));

  const reprovados = testesReprovados(ensaio, escalaDe);

  autoTable(doc, {
    startY: y0 + 4 + info.length * 6 + 4,
    head: [["Teste", "Especificação", "Resultado"]],
    body: linhasTestes(ensaio),
    styles: { fontSize: 9, cellPadding: 3, fontStyle: "bold" },
    headStyles: { fillColor: BORDO, textColor: [255, 255, 255], fontStyle: "bold" },

    didParseCell: (data) => {
      if (data.section !== "body") return;
      if (data.column.index !== 2) return;
      if (!reprovados[data.row.index]) return;
      data.cell.styles.textColor = VERMELHO;
    },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } })
    .lastAutoTable.finalY;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text("Observações Qualidade:", 14, finalY + 10);
  const obsLinhas = doc.splitTextToSize(
    ensaio.observacoesQualidade || "—",
    180
  );
  doc.text(obsLinhas, 14, finalY + 16);

  rodapeMarca(doc);
}

export function montarEnsaioPDF(ensaio: EnsaioRealizado, escalaDe?: EscalaDe): jsPDF {
  const doc = new jsPDF();
  desenharEnsaio(doc, ensaio, escalaDe);
  return doc;
}

export function exportarEnsaioPDF(ensaio: EnsaioRealizado, escalaDe?: EscalaDe) {
  montarEnsaioPDF(ensaio, escalaDe).save(nomeArquivo(ensaio, "pdf"));
}

export function exportarEnsaiosPDF(ensaios: EnsaioRealizado[], nome = "Laudos", escalaDe?: EscalaDe) {
  if (ensaios.length === 0) return;
  const doc = new jsPDF();
  ensaios.forEach((ensaio, i) => {
    if (i > 0) doc.addPage();
    desenharEnsaio(doc, ensaio, escalaDe);
  });
  doc.save(`${nome}.pdf`);
}

const COLUNAS_CONTROLE = [
  "Nº",
  "Data",
  ROTULO_ORDEM_NEUTRO,
  "Produto",
  "Resultado",
  "Observações",
  "Testado",
  "Local de armazenamento",
];

function linhaControle(ensaio: EnsaioRealizado, escalaDe?: EscalaDe): string[] {
  return [
    ensaio.numero || "",
    ensaio.data || "",
    textoDasOps(ensaio.op, ensaio.outrasOps),
    ensaio.produto || ensaio.familia || "",
    resultadoDoEnsaio(ensaio, escalaDe) || "",
    ensaio.observacoesQualidade || "",
    ensaio.testado === false ? "Não" : "Sim",
    ensaio.caixa || "",
  ];
}

export function exportarControleExcel(
  ensaios: EnsaioRealizado[],
  nome = "Controle de Ensaios",
  escalaDe?: EscalaDe
) {
  const dados = [
    ["OPERAÇÕES INDUSTRIAIS (DEMO)"],
    ["Controle de Ensaios Físicos"],
    [`Gerado em ${new Date().toLocaleDateString("pt-BR")} · ${ensaios.length} registro(s)`],
    [],
    COLUNAS_CONTROLE,
    ...ensaios.map((e) => linhaControle(e, escalaDe)),
  ];
  const ws = XLSX.utils.aoa_to_sheet(dados);
  ws["!cols"] = [
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
    { wch: 42 },
    { wch: 12 },
    { wch: 40 },
    { wch: 9 },
    { wch: 16 },
  ];
  const ultimaCol = COLUNAS_CONTROLE.length - 1;
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: ultimaCol } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: ultimaCol } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: ultimaCol } },
  ];

  ws["!autofilter"] = {
    ref: XLSX.utils.encode_range(
      { r: 4, c: 0 },
      { r: 4 + ensaios.length, c: ultimaCol }
    ),
  };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Controle");
  XLSX.writeFile(wb, `${nome}.xlsx`);
}

export function exportarControlePDF(
  ensaios: EnsaioRealizado[],
  nome = "Controle de Ensaios",
  escalaDe?: EscalaDe
) {
  const doc = new jsPDF({ orientation: "landscape" });
  autoTable(doc, {
    head: [COLUNAS_CONTROLE],
    body: ensaios.map((e) => linhaControle(e, escalaDe)),
    styles: { fontSize: 8, cellPadding: 2, fontStyle: "bold" },
    headStyles: { fillColor: BORDO, textColor: [255, 255, 255], fontStyle: "bold" },

    columnStyles: { 5: { cellWidth: 60 } },
    margin: { top: 34 },

    didDrawPage: () => {
      cabecalhoMarca(doc, "Controle de Ensaios Físicos");
      rodapeMarca(doc);
    },
  });
  doc.save(`${nome}.pdf`);
}

export interface SlotDaMedia {
  slot: string;
  media: number | null;
  n: number;
  textos: ResumoTexto[];
  situacao: Situacao;
}
export interface TesteDaMedia {
  nome: string;
  especificacao: string | null;
  slots: SlotDaMedia[];
}

export interface ContextoDaMedia {

  titulo: string;
  familia?: string | null;

  periodo?: string | null;

  ensaios: EnsaioRealizado[];
}

export function exportarMediasPDF(medias: TesteDaMedia[], ctx: ContextoDaMedia) {
  const doc = new jsPDF();
  const y0 = cabecalhoMarca(doc, "Consolidação de ensaios");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);

  const info = [
    `Consolidação: ${ctx.titulo}`,
    `Família: ${ctx.familia || "todas"}`,
    ...(ctx.periodo ? [`Período: ${ctx.periodo}`] : []),
    `Ensaios na conta: ${ctx.ensaios.length}`,
    `Gerado em: ${new Date().toLocaleString("pt-BR")}`,
  ];
  info.forEach((linha, i) => doc.text(linha, 14, y0 + 4 + i * 6));

  let y = y0 + 4 + info.length * 6 + 2;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text(
    "Este documento NAO e um laudo: e a media de varios ensaios, calculada na consulta.",
    14,
    y
  );
  y += 6;
  doc.setTextColor(0, 0, 0);

  autoTable(doc, {
    startY: y,
    head: [["Teste", "Medida", "Especificação", "Média", "n"]],
    body: medias.flatMap((t) =>
      t.slots.map((s) => [
        t.nome,
        s.slot || "—",
        t.especificacao || "—",
        s.media !== null
          ? String(Math.round(s.media * 100) / 100)
          :

            s.textos.map((x) => `${x.valor} (${x.n})`).join(" · ") || "—",
        String(s.n || s.textos.reduce((a, x) => a + x.n, 0)),
      ])
    ),
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [51, 65, 85] },

    didParseCell: (data) => {
      if (data.section !== "body" || data.column.index !== 3) return;
      const linha = data.row.index;
      let k = 0;
      for (const t of medias) {
        for (const s of t.slots) {
          if (k === linha && s.situacao === "reprovado") {
            data.cell.styles.textColor = [190, 30, 30];
            data.cell.styles.fontStyle = "bold";
          }
          k++;
        }
      }
    },
  });

  const depois = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  autoTable(doc, {
    startY: (depois?.finalY ?? y) + 6,
    head: [["Ensaios consolidados"]],
    body: [[ctx.ensaios.map((e) => e.numero).join(", ") || "—"]],
    styles: { fontSize: 7, cellPadding: 1.5 },
    headStyles: { fillColor: [100, 116, 139] },
  });

  const nome = `Media ${ctx.familia || "geral"} ${new Date().toISOString().slice(0, 10)}`
    .replace(/[\/:*?"<>|]/g, "-");
  doc.save(`${nome}.pdf`);
}

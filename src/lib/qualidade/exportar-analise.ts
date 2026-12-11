import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { BORDO, cabecalhoMarca, rodapeMarca } from "@/lib/marca/pdf";

const TROCAS: Record<string, string> = {
  "≥": ">=",
  "≤": "<=",
  "≠": "<>",
  "≈": "~",
  "→": "->",
  "←": "<-",
  "↑": "^",
  "↓": "v",
  "−": "-",
  "✓": "ok",
  "✗": "x",
  "●": "•",
  "☐": "[ ]",
  "☑": "[x]",
  " ": " ",
};

const EXTRAS_WINANSI = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

export function paraWinAnsi(texto: string): string {
  let saida = "";
  for (const ch of texto) {
    const troca = TROCAS[ch];
    if (troca !== undefined) {
      saida += troca;
      continue;
    }
    const codigo = ch.codePointAt(0) ?? 0;
    if (codigo < 0x80 || (codigo >= 0xa0 && codigo <= 0xff) || EXTRAS_WINANSI.has(ch)) saida += ch;
    else saida += "?";
  }
  return saida;
}

async function capturarGrafico(container: HTMLElement | null): Promise<string | null> {
  try {
    const svg = container?.querySelector("svg");
    if (!svg) return null;

    const caixa = svg.getBoundingClientRect();
    const largura = Math.round(caixa.width) || svg.clientWidth || 900;
    const altura = Math.round(caixa.height) || svg.clientHeight || 400;

    const clone = svg.cloneNode(true) as SVGElement;
    clone.setAttribute("width", String(largura));
    clone.setAttribute("height", String(altura));
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");

    const fundo = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    fundo.setAttribute("width", "100%");
    fundo.setAttribute("height", "100%");
    fundo.setAttribute("fill", "#ffffff");
    clone.insertBefore(fundo, clone.firstChild);

    clone.querySelectorAll("text").forEach((t) => t.setAttribute("fill", "#1e293b"));

    const xml = new XMLSerializer().serializeToString(clone);
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;

    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = url;
    });
    if (!img) return null;

    const canvas = document.createElement("canvas");
    canvas.width = largura * 2;
    canvas.height = altura * 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

const MARGEM = { esquerda: 14, direita: 14, topo: 34, base: 18 };

function novaPagina(doc: jsPDF, titulo: string): number {
  doc.addPage();
  return cabecalhoMarca(doc, titulo);
}

function inserirGrafico(doc: jsPDF, imagem: string, y: number, titulo: string): number {
  const largura = doc.internal.pageSize.getWidth() - MARGEM.esquerda - MARGEM.direita;
  const props = doc.getImageProperties(imagem);
  const altura = (props.height / props.width) * largura;
  const alturaPagina = doc.internal.pageSize.getHeight();
  let topo = y;
  if (topo + altura > alturaPagina - MARGEM.base) topo = novaPagina(doc, titulo);
  doc.addImage(imagem, "PNG", MARGEM.esquerda, topo, largura, altura);
  return topo + altura + 6;
}

function escrever(doc: jsPDF, texto: string[], y: number): number {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  texto.forEach((linha, i) => doc.text(linha, MARGEM.esquerda, y + i * 5.5));
  return y + texto.length * 5.5;
}

export interface DadosExportacao {

  titulo: string;

  contexto: string[];
  colunas: string[];
  linhas: string[][];

  grafico?: HTMLElement | null;

  nota?: string;
  nomeArquivo: string;
}

export async function montarAnalisePDF(d: DadosExportacao): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "landscape" });
  const titulo = paraWinAnsi(d.titulo);
  let y = cabecalhoMarca(doc, titulo);

  if (d.contexto.length > 0) y = escrever(doc, d.contexto.map(paraWinAnsi), y + 2) + 2;

  const imagem = d.grafico ? await capturarGrafico(d.grafico) : null;
  if (imagem) y = inserirGrafico(doc, imagem, y + 2, titulo);

  const larguraUtil = doc.internal.pageSize.getWidth() - MARGEM.esquerda - MARGEM.direita;
  const fixas = { 0: { cellWidth: Math.min(36, larguraUtil * 0.14) }, 1: { cellWidth: Math.min(40, larguraUtil * 0.15) } };

  autoTable(doc, {
    startY: y + 2,
    head: [d.colunas.map(paraWinAnsi)],
    body: d.linhas.map((l) => l.map(paraWinAnsi)),
    styles: { fontSize: 8, cellPadding: 2, fontStyle: "bold", overflow: "linebreak" },
    headStyles: { fillColor: BORDO, textColor: [255, 255, 255], fontStyle: "bold" },
    columnStyles: fixas,
    margin: { left: MARGEM.esquerda, right: MARGEM.direita, top: MARGEM.topo, bottom: MARGEM.base },

    didDrawPage: (dados) => {
      if (dados.pageNumber > 1) cabecalhoMarca(doc, titulo);
      rodapeMarca(doc);
    },
  });

  if (d.nota) {
    const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    const linhas = doc.splitTextToSize(paraWinAnsi(d.nota), larguraUtil) as string[];
    const alturaNota = linhas.length * 3.6 + 4;
    let topo = finalY + 6;

    if (topo + alturaNota > doc.internal.pageSize.getHeight() - MARGEM.base) {
      topo = novaPagina(doc, titulo) + 2;
      rodapeMarca(doc);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
    }
    doc.setTextColor(100, 116, 139);
    doc.text(linhas, MARGEM.esquerda, topo);
    doc.setTextColor(0, 0, 0);
  }

  return doc;
}

export async function exportarAnalisePDF(d: DadosExportacao) {
  const doc = await montarAnalisePDF(d);
  doc.save(`${paraWinAnsi(d.nomeArquivo)}.pdf`);
}

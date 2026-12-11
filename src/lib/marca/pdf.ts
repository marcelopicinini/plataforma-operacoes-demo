import jsPDF from "jspdf";

export const BORDO: [number, number, number] = [139, 30, 45];

export const CINZA: [number, number, number] = [100, 116, 139];

export function cabecalhoMarca(doc: jsPDF, subtitulo: string): number {
  const largura = doc.internal.pageSize.getWidth();

  doc.setFont("times", "bold");
  doc.setFontSize(20);
  doc.setTextColor(BORDO[0], BORDO[1], BORDO[2]);
  doc.setCharSpace(0.5);
  doc.text("OPERAÇÕES INDUSTRIAIS (DEMO)", 14, 18);
  doc.setCharSpace(0);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(CINZA[0], CINZA[1], CINZA[2]);
  doc.text(subtitulo, 14, 25);

  doc.setDrawColor(BORDO[0], BORDO[1], BORDO[2]);
  doc.setLineWidth(0.8);
  doc.line(14, 28, largura - 14, 28);

  doc.setTextColor(0, 0, 0);
  return 34;
}

export function rodapeMarca(doc: jsPDF) {
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  const pagina = doc.getCurrentPageInfo().pageNumber;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(CINZA[0], CINZA[1], CINZA[2]);
  doc.text(`Gerado em ${new Date().toLocaleDateString("pt-BR")}`, 14, altura - 8);
  doc.text(`Página ${pagina}`, largura - 14, altura - 8, { align: "right" });
  doc.setTextColor(0, 0, 0);
}

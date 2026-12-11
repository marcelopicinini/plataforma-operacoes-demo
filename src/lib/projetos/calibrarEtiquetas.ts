import jsPDF from "jspdf";
import { GEOMETRIA } from "./imprimirEtiquetas";

export function montarFolhaDeCalibracao(): jsPDF {
  const { MARGEM, ETIQUETA, CALHA, COLUNAS, LINHAS } = GEOMETRIA;

  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const L = doc.internal.pageSize.getWidth();
  const A = doc.internal.pageSize.getHeight();

  doc.setLineWidth(0.1);
  doc.setDrawColor(120);
  doc.setFontSize(5);
  doc.setTextColor(120);

  for (let mm = 0; mm <= A; mm += 1) {
    const grande = mm % 10 === 0;
    const medio = mm % 5 === 0;
    const tam = grande ? 6 : medio ? 3.5 : 2;
    doc.line(0, mm, tam, mm);
    if (grande && mm > 0) doc.text(String(mm), tam + 0.8, mm + 1);
  }
  for (let mm = 0; mm <= L; mm += 1) {
    const grande = mm % 10 === 0;
    const medio = mm % 5 === 0;
    const tam = grande ? 6 : medio ? 3.5 : 2;
    doc.line(mm, 0, mm, tam);
    if (grande && mm > 0) doc.text(String(mm), mm + 0.6, tam + 2.5);
  }

  doc.setDrawColor(0);
  doc.setLineWidth(0.25);
  doc.setFontSize(7);
  doc.setTextColor(0);

  for (let lin = 0; lin < LINHAS; lin++) {
    for (let col = 0; col < COLUNAS; col++) {
      const x = MARGEM.esquerda + col * (ETIQUETA.largura + CALHA);
      const y = MARGEM.topo + lin * ETIQUETA.altura;
      doc.rect(x, y, ETIQUETA.largura, ETIQUETA.altura);

      doc.setLineWidth(0.4);
      doc.line(x - 4, y, x + 4, y);
      doc.line(x, y - 4, x, y + 4);
      doc.setLineWidth(0.25);

      doc.text(`x ${x.toFixed(1)}   y ${y.toFixed(1)}`, x + 2, y + 5);
      doc.text(
        `${ETIQUETA.largura.toFixed(2)} x ${ETIQUETA.altura.toFixed(2)} mm`,
        x + 2,
        y + 9
      );
    }
  }

  const yTexto = MARGEM.topo + LINHAS * ETIQUETA.altura + 8;
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("FOLHA DE CALIBRACAO DA ETIQUETA", MARGEM.esquerda, yTexto);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  const linhas = [
    "1. Imprima em A4, escala 100% (desmarque 'ajustar a pagina'). Use papel comum.",
    "2. Ponha esta folha SOBRE uma folha de etiqueta, contra a luz.",
    "3. Olhe a CRUZ do canto de cima da primeira etiqueta desenhada:",
    "   . se cair no canto do recorte, a grade esta certa;",
    "   . se nao cair, meca na regua quantos mm ela esta para o lado e para baixo.",
    "4. Confira tambem a ULTIMA etiqueta (a de baixo): se o erro dela for MAIOR,",
    "   o problema e o passo entre fileiras, e nao a margem.",
    "",
    "Me mande dois numeros: o erro da PRIMEIRA e o erro da ULTIMA, em mm,",
    "dizendo para que lado. Com isso a grade sai exata, sem estimativa.",
  ];
  linhas.forEach((t, i) => doc.text(t, MARGEM.esquerda, yTexto + 5 + i * 3.6));

  return doc;
}

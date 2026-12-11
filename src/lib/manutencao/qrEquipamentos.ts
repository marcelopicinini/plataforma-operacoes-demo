"use client";

import { jsPDF } from "jspdf";
import QRCode from "qrcode";

const COLUNAS = 2;
const LINHAS = 4;

export async function imprimirQrDosEquipamentos(equipamentos: string[]): Promise<void> {
  const origem = window.location.origin;
  const pdf = new jsPDF({ unit: "mm", format: "a4" });

  const largura = 210 / COLUNAS;
  const altura = 297 / LINHAS;
  const porPagina = COLUNAS * LINHAS;

  for (let i = 0; i < equipamentos.length; i++) {
    if (i > 0 && i % porPagina === 0) pdf.addPage();
    const nome = equipamentos[i];

    const url = `${origem}/maquina/${encodeURIComponent(nome)}`;

    const dataUrl = await QRCode.toDataURL(url, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 400,
    });

    const pos = i % porPagina;
    const x = (pos % COLUNAS) * largura;
    const y = Math.floor(pos / COLUNAS) * altura;

    pdf.setDrawColor(180);
    pdf.setLineDashPattern([1.5, 1.5], 0);
    pdf.rect(x + 3, y + 3, largura - 6, altura - 6);
    pdf.setLineDashPattern([], 0);

    const qrLado = Math.min(largura, altura) - 26;
    pdf.addImage(dataUrl, "PNG", x + (largura - qrLado) / 2, y + 6, qrLado, qrLado);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.text(nome, x + largura / 2, y + qrLado + 12, { align: "center", maxWidth: largura - 12 });
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(110);
    pdf.text("Aponte a câmera: preventivas, chamados abertos e abrir chamado", x + largura / 2, y + qrLado + 17, {
      align: "center",
      maxWidth: largura - 14,
    });
    pdf.setTextColor(0);
  }

  pdf.save("qr-equipamentos-manutencao.pdf");
}

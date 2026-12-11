import jsPDF from "jspdf";
import { POR_FOLHA, sanearPulo, type DadosDaEtiqueta } from "./etiqueta";

const FOLHA = { largura: 210, altura: 297 };

const MARGEM = { esquerda: 24.19, topo: 23.3 };
const ETIQUETA = { largura: 77.81, altura: 46.6 };

const CALHA = 6.0;
const COLUNAS = 2;
const LINHAS = 5;

const AJUSTE_VERTICAL = 0;
const Y = {
  cabecalho: 0.55 + AJUSTE_VERTICAL,
  material: 11.82 + AJUSTE_VERTICAL,
  geometria: 16.02 + AJUSTE_VERTICAL,
  cor: 19.99 + AJUSTE_VERTICAL,
  ficha: 24.18 + AJUSTE_VERTICAL,
  dataEnvio: 28.17 + AJUSTE_VERTICAL,
  aprovado: 32.14 + AJUSTE_VERTICAL,
  data: 36.34 + AJUSTE_VERTICAL,
  larguras: 42.07 + AJUSTE_VERTICAL,
} as const;

const X = {

  texto: 2.61,

  cabecalho: 5.93,

  aprovado: 2.23,

  versao: 44.57,
  marca: 44.59,
} as const;

const PT = { cabecalho: 22, corpo: 10, rodape: 7.5 } as const;

const LINHA_DATA = "DATA:___/___/____      Fone (51) 3204-3400";
const LARGURAS = "PODE SER PRODUZIDO EM LARGURA (X) 0,70 (X) 1,40";

const RISCO_APROVADO = "__________________";

function par(
  doc: jsPDF,
  x0: number,
  y0: number,
  dx: number,
  dy: number,
  rotulo: string,
  valor: string,
  limite: number
): void {
  const x = x0 + dx;
  const y = y0 + dy;
  doc.setFont("helvetica", "bold");
  doc.text(rotulo, x, y, { baseline: "top" });
  const larguraRotulo = doc.getTextWidth(rotulo);
  if (!valor.trim()) return;
  doc.setFont("helvetica", "normal");
  const sobra = limite - dx - larguraRotulo - 1;
  let texto = valor;
  if (sobra > 0 && doc.getTextWidth(texto) > sobra) {
    while (texto.length > 1 && doc.getTextWidth(texto + "…") > sobra) texto = texto.slice(0, -1);
    texto += "…";
  }
  doc.text(texto, x + larguraRotulo + 1, y, { baseline: "top" });
}

function desenhar(doc: jsPDF, e: DadosDaEtiqueta, coluna: number, linha: number): void {
  const x0 = MARGEM.esquerda + coluna * (ETIQUETA.largura + CALHA);
  const y0 = MARGEM.topo + linha * ETIQUETA.altura;

  doc.setTextColor(0);

  doc.setFontSize(PT.cabecalho);
  doc.setFont("helvetica", "normal");
  doc.text("FÁBRICA&®", x0 + X.cabecalho, y0 + Y.cabecalho, { baseline: "top" });

  doc.setFontSize(PT.corpo);
  const fim = ETIQUETA.largura - 1.5;

  par(doc, x0, y0, X.texto, Y.material, "MATERIAL:", e.material, fim);

  if (e.mostrarGeometria !== false) {
    par(doc, x0, y0, X.texto, Y.geometria, "GEOMETRIA:", e.geometria, fim);
  }
  par(doc, x0, y0, X.texto, Y.cor, "COR:", e.cor, fim);

  par(doc, x0, y0, X.texto, Y.ficha, "FICHA:", e.ficha, X.versao - 1);
  par(doc, x0, y0, X.versao, Y.ficha, "VERSÃO:", e.versao, fim);

  par(doc, x0, y0, X.texto, Y.dataEnvio, "DATA ENVIO:", e.dataEnvio, X.marca - 1);
  par(doc, x0, y0, X.marca, Y.dataEnvio, "MARCA:", e.marca, fim);

  doc.setFont("helvetica", "bold");
  doc.text(`APROVADO POR:${RISCO_APROVADO}`, x0 + X.aprovado, y0 + Y.aprovado, {
    baseline: "top",
  });

  doc.text(LINHA_DATA, x0 + X.texto, y0 + Y.data, { baseline: "top" });

  doc.setFontSize(PT.rodape);
  doc.text(LARGURAS, x0 + X.texto, y0 + Y.larguras, { baseline: "top" });
}

function preencherGrade(
  doc: jsPDF,
  quantas: number,
  pular: number,
  desenharUma: (indice: number, coluna: number, linha: number) => void
): void {
  const pulo = sanearPulo(pular);
  let folhasNoDoc = 1;
  for (let i = 0; i < quantas; i++) {
    const posicao = pulo + i;
    const folha = Math.floor(posicao / POR_FOLHA);
    while (folhasNoDoc < folha + 1) {
      doc.addPage();
      folhasNoDoc++;
    }
    const naFolha = posicao % POR_FOLHA;
    desenharUma(i, naFolha % COLUNAS, Math.floor(naFolha / COLUNAS));
  }
}

function novaFolha(): jsPDF {

  return new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
}

export function montarEtiquetasPDF(lista: DadosDaEtiqueta[], pular = 0): jsPDF {
  const doc = novaFolha();

  if (lista.length === 0) {
    doc.setFontSize(11);
    doc.text("Nenhuma etiqueta para imprimir.", MARGEM.esquerda, MARGEM.topo + 10);
    return doc;
  }

  preencherGrade(doc, lista.length, pular, (i, coluna, linha) =>
    desenhar(doc, lista[i], coluna, linha)
  );
  return doc;
}

export type EtiquetaDePadrao = {

  nome: string;

  data: string;
};

const PADRAO = {
  margemLateral: 3.0,
  margemTopo: 3.0,

  pe: 7.0,
  corpoMaximo: 30,
  corpoMinimo: 9,

  entrelinha: 1.15,
  corpoDaData: 7.5,
} as const;

const alturaDaLinhaMm = (pt: number): number => (pt * 25.4 / 72) * PADRAO.entrelinha;

export function ajustarNome(
  doc: jsPDF,
  nome: string,
  larguraUtil: number,
  alturaUtil: number
): { corpo: number; linhas: string[] } {
  doc.setFont("helvetica", "bold");
  for (let corpo = PADRAO.corpoMaximo; corpo >= PADRAO.corpoMinimo; corpo -= 1) {
    doc.setFontSize(corpo);
    const linhas = doc.splitTextToSize(nome, larguraUtil) as string[];
    if (linhas.length * alturaDaLinhaMm(corpo) <= alturaUtil) return { corpo, linhas };
  }

  doc.setFontSize(PADRAO.corpoMinimo);
  const maxLinhas = Math.max(1, Math.floor(alturaUtil / alturaDaLinhaMm(PADRAO.corpoMinimo)));
  const linhas = (doc.splitTextToSize(nome, larguraUtil) as string[]).slice(0, maxLinhas);
  if (linhas.length === maxLinhas) {
    let ultima = linhas[maxLinhas - 1];
    while (ultima.length > 1 && doc.getTextWidth(ultima + "…") > larguraUtil) ultima = ultima.slice(0, -1);
    linhas[maxLinhas - 1] = ultima + "…";
  }
  return { corpo: PADRAO.corpoMinimo, linhas };
}

function desenharPadrao(doc: jsPDF, e: EtiquetaDePadrao, coluna: number, linha: number): void {
  const x0 = MARGEM.esquerda + coluna * (ETIQUETA.largura + CALHA);
  const y0 = MARGEM.topo + linha * ETIQUETA.altura;
  const larguraUtil = ETIQUETA.largura - 2 * PADRAO.margemLateral;
  const alturaUtil = ETIQUETA.altura - PADRAO.margemTopo - PADRAO.pe;

  doc.setTextColor(0);
  const { corpo, linhas } = ajustarNome(doc, e.nome, larguraUtil, alturaUtil);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(corpo);

  const alturaDoBloco = linhas.length * alturaDaLinhaMm(corpo);
  let y = y0 + PADRAO.margemTopo + (alturaUtil - alturaDoBloco) / 2;
  for (const l of linhas) {
    doc.text(l, x0 + ETIQUETA.largura / 2, y, { baseline: "top", align: "center" });
    y += alturaDaLinhaMm(corpo);
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(PADRAO.corpoDaData);
  doc.text(e.data, x0 + ETIQUETA.largura - PADRAO.margemLateral, y0 + ETIQUETA.altura - 5.0, {
    baseline: "top",
    align: "right",
  });
}

export function montarEtiquetasDePadraoPDF(lista: EtiquetaDePadrao[], pular = 0): jsPDF {
  const doc = novaFolha();
  if (lista.length === 0) {
    doc.setFontSize(11);
    doc.text("Nenhuma etiqueta para imprimir.", MARGEM.esquerda, MARGEM.topo + 10);
    return doc;
  }
  preencherGrade(doc, lista.length, pular, (i, coluna, linha) =>
    desenharPadrao(doc, lista[i], coluna, linha)
  );
  return doc;
}

export function imprimirEtiquetasDePadrao(lista: EtiquetaDePadrao[], pular = 0): void {
  montarEtiquetasDePadraoPDF(lista, pular).save("etiquetas-padroes.pdf");
}

export function imprimirEtiquetas(lista: DadosDaEtiqueta[], pular = 0): void {
  montarEtiquetasPDF(lista, pular).save("etiquetas.pdf");
}

export function imprimirEtiquetasVazias(quantas = POR_FOLHA): void {
  const vazia: DadosDaEtiqueta = {
    material: "",
    geometria: "",
    cor: "",
    ficha: "",
    versao: "",
    dataEnvio: "",
    marca: "",
  };
  imprimirEtiquetas(Array.from({ length: Math.max(1, quantas) }, () => vazia));
}

export type EtiquetaDeAprovacaoDoPed = {
  material: string;
  marca: string;
  cor: string;
  ficha: string;
  versao: string;
  dataEnvio: string;
};

function desenharPed(doc: jsPDF, e: EtiquetaDeAprovacaoDoPed, coluna: number, linha: number): void {
  const x0 = MARGEM.esquerda + coluna * (ETIQUETA.largura + CALHA);
  const y0 = MARGEM.topo + linha * ETIQUETA.altura;
  doc.setTextColor(0);

  doc.setFontSize(PT.cabecalho);
  doc.setFont("helvetica", "normal");
  doc.text("FÁBRICA&®", x0 + X.cabecalho, y0 + Y.cabecalho, { baseline: "top" });

  doc.setFontSize(PT.corpo);
  const fim = ETIQUETA.largura - 1.5;
  par(doc, x0, y0, X.texto, Y.material, "MATERIAL:", e.material, fim);
  par(doc, x0, y0, X.texto, Y.geometria, "MARCA:", e.marca, fim);
  par(doc, x0, y0, X.texto, Y.cor, "COR:", e.cor, fim);
  par(doc, x0, y0, X.texto, Y.ficha, "FICHA:", e.ficha, X.versao - 1);
  par(doc, x0, y0, X.versao, Y.ficha, "VERSÃO:", e.versao, fim);
  par(doc, x0, y0, X.texto, Y.dataEnvio, "DATA DE ENVIO:", e.dataEnvio, fim);

  doc.setFont("helvetica", "bold");
  doc.text(`APROVADO POR:${RISCO_APROVADO}`, x0 + X.aprovado, y0 + Y.aprovado, { baseline: "top" });
  doc.text(LINHA_DATA, x0 + X.texto, y0 + Y.data, { baseline: "top" });
}

export function montarEtiquetasDoPedPDF(lista: EtiquetaDeAprovacaoDoPed[], pular = 0): jsPDF {
  const doc = novaFolha();
  if (lista.length === 0) {
    doc.setFontSize(11);
    doc.text("Nenhuma etiqueta para imprimir.", MARGEM.esquerda, MARGEM.topo + 10);
    return doc;
  }
  preencherGrade(doc, lista.length, pular, (i, coluna, linha) => desenharPed(doc, lista[i], coluna, linha));
  return doc;
}

export function imprimirEtiquetasDoPed(lista: EtiquetaDeAprovacaoDoPed[], pular = 0): void {
  montarEtiquetasDoPedPDF(lista, pular).save("etiquetas-ped.pdf");
}

export const GEOMETRIA = { FOLHA, MARGEM, ETIQUETA, CALHA, COLUNAS, LINHAS, Y, X, PT } as const;

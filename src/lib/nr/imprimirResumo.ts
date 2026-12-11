import jsPDF from "jspdf";
import { fraseDasEtapas } from "./etapas";
import autoTable from "jspdf-autotable";
import { dataBr } from "@/lib/formato";
import type { BaseNr } from "./tipos";
import { CATEGORIAS } from "./tipos";
import { resumoDoCronograma } from "./cronograma";
import { BLOCOS, kpis, prazosProximos, propostaVencida, resumoPorEquipamento, rotuloDoValor, seriesDeInvestimento, topRiscos, visaoGeral } from "./regua";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const LINHA_FINA = { top: 0.1, right: 0.1, bottom: 0.1, left: 0.1 };
const MARGEM = 10;
const TEAL: [number, number, number] = [13, 148, 136];

export function montarResumoNrPDF(base: BaseNr, hojeISO: string, por: string | null): jsPDF {
  const k = kpis(base, hojeISO);
  const doc = new jsPDF({ orientation: "landscape", format: "a4" });
  const largura = doc.internal.pageSize.getWidth();
  const nomeDoEquip = new Map(base.equipamentos.map((e) => [e.id, e.nome]));
  const nomeDoForn = new Map(base.fornecedores.map((f) => [f.id, f.nome]));
  const formalidade = new Map(base.fornecedores.map((f) => [f.id, f.formalidadeOk]));

  const cabecalho = () => {
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("Conformidade NR · resumo para a diretoria", MARGEM, 9);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`${dataBr(hojeISO)}${por ? ` · ${por}` : ""} · NR-12, NR-10, NR-35 e predial`, largura - MARGEM, 9, { align: "right" });
  };

  cabecalho();
  let y = 16;
  doc.setFontSize(9);
  const cron = resumoDoCronograma(base.cronograma);
  const linhas = [

    ...(cron.maquinas > 0
      ? [`PARQUE: ${cron.maquinas} máquinas no cronograma · ${cron.comOrcamento} com orçamento (${brl(cron.totalOrcado)} a realizar) · ${cron.semOrcamento} SEM orçamento · ${cron.semInvestimentoARealizar} adequadas (${brl(cron.totalRealizado)} já investidos)`]
      : []),
    `${k.orcamento.orcadas} de ${k.orcamento.total} pendências têm preço (${k.orcamento.semOrcamento} sem nenhum)`,
    `${k.abertos} pendências abertas de ${k.itensRastreaveis} · ${k.concluidos} concluídas (${k.pctConclusao === null ? "—" : `${Math.round(k.pctConclusao * 100)}%`}) · ${k.emAndamento} em execução`,

    ...(fraseDasEtapas(base.pendencias, base.etapasDasPendencias ?? []) ? [fraseDasEtapas(base.pendencias, base.etapasDasPendencias ?? [])!] : []),
    `${k.riscoAltoAberto} cenários de risco ALTO abertos (HRN ≥ 112,5) · maior HRN aberto: ${k.maiorHrnAberto ?? "—"} · APR mais antiga: ${k.aprMaisAntigaMeses === null ? "—" : `${k.aprMaisAntigaMeses} meses`} (APR não tem prazo de validade)`,
    `Propostas de máquinas e altura: ${k.carteiraMaquinas.propostas}, ${brl(k.carteiraMaquinas.valor)} · aguardando decisão ${k.carteiraMaquinas.aguardando} (${brl(k.carteiraMaquinas.aguardandoValor)}) · ${k.carteiraMaquinas.vencidasAguardando} com validade vencida`,
    `Investimento predial: ${k.carteiraPredial.itens} itens, ${brl(k.carteiraPredial.valor)} em valores de ${k.carteiraPredial.competencias.join(", ") || "data não informada"}${k.carteiraPredial.responsabilidadeIndefinida ? " · responsabilidade com o proprietário NÃO definida (imóvel alugado)" : ""}`,
    `Fora de qualquer soma: ${k.semOrcamento.unidades} equipamentos em ${k.semOrcamento.grupos} grupos SEM orçamento; ${k.carteiraPredial.alternativasForaDaSoma.join("; ") || "nenhuma alternativa"}; ${k.carteiraPredial.semValor} item predial sem valor`,
  ];
  for (const l of linhas) {
    doc.text(l, MARGEM, y, { maxWidth: largura - 2 * MARGEM });
    y += 5.5;
  }

  const blocos = visaoGeral(base);
  autoTable(doc, {
    startY: y + 3,
    margin: { left: MARGEM, right: MARGEM },
    head: [["Bloco (quem executa)", "Abertas / total", "Risco ALTO", "Com orçamento", "Sem orçamento", "Propostas recebidas", "Proposta formal (2026)", "Estimativa interna (2023)"]],
    body: blocos.map((b) => {
      const def = BLOCOS.find((x) => x.id === b.bloco)!;
      return [
        `${def.rotulo} (${def.quemExecuta})`,
        `${b.abertas} / ${b.total}`,
        String(b.riscoAlto),
        String(b.comOrcamento),
        String(b.semOrcamento),
        b.propostas.quantidade ? `${b.propostas.quantidade} · ${brl(b.propostas.valor)}` : "—",
        b.valorPropostaFormal ? brl(b.valorPropostaFormal) : "—",
        b.valorEstimativaInterna ? brl(b.valorEstimativaInterna) : "—",
      ];
    }),
    foot: [[
      `${blocos.reduce((a, b) => a + b.abertas, 0)} abertas · ${blocos.reduce((a, b) => a + b.comOrcamento, 0)} com orçamento · ${blocos.reduce((a, b) => a + b.semOrcamento, 0)} sem`,
      "", "", "", "",
      "os reais não se somam entre blocos nem entre colunas", "", "",
    ]],
    styles: { fontSize: 7.5, cellPadding: 1, lineWidth: LINHA_FINA, lineColor: [200, 200, 200], overflow: "ellipsize" },
    headStyles: { fillColor: [30, 41, 59], fontSize: 7.5 },
    footStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59], fontSize: 7, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 62 }, 1: { cellWidth: 24, halign: "right" }, 2: { cellWidth: 18, halign: "right" }, 3: { cellWidth: 24, halign: "right" }, 4: { cellWidth: 24, halign: "right" }, 5: { cellWidth: 44, halign: "right" }, 6: { cellWidth: 36, halign: "right" }, 7: { cellWidth: "auto", halign: "right" } },
    didDrawPage: cabecalho,
  });

  const aguardando = base.propostas.filter((p) => p.decisao === "pendente" || p.decisao === "em_negociacao").sort((a, b) => b.valorTotal - a.valorTotal);
  autoTable(doc, {
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6,
    margin: { left: MARGEM, right: MARGEM },
    head: [["Decisões na mesa (propostas aguardando)", "Fornecedor", "Emitida", "Validade", "Bloco", "Pendências", "Valor"]],
    body: aguardando.map((p) => [
      `${p.codigo} · ${p.titulo}`,
      `${nomeDoForn.get(p.fornecedorId ?? "") ?? "—"}${p.fornecedorId && formalidade.get(p.fornecedorId) === false ? " (sem formalidade)" : ""}`,
      dataBr(p.emitidaEm),
      p.venceEm ? `${dataBr(p.venceEm)}${propostaVencida(p, hojeISO) ? " VENCIDA" : ""}` : "—",
      p.bloco === "predial" ? "predial" : "máquinas/altura",
      String(p.pendenciaIds.length),
      brl(p.valorTotal),
    ]),
    foot: [[`${aguardando.length} propostas`, "", "", "", "máquinas/altura", "", brl(k.carteiraMaquinas.aguardandoValor)]],
    styles: { fontSize: 7.5, cellPadding: 1, lineWidth: LINHA_FINA, lineColor: [200, 200, 200], overflow: "ellipsize" },
    headStyles: { fillColor: TEAL, fontSize: 7.5 },
    footStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59], fontSize: 7.5, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 92 }, 1: { cellWidth: 46 }, 2: { cellWidth: 20 }, 3: { cellWidth: 30 }, 4: { cellWidth: 26 }, 5: { cellWidth: 20, halign: "right" }, 6: { cellWidth: "auto", halign: "right" } },
    didDrawPage: cabecalho,
  });

  const riscos = topRiscos(base.pendencias, 10);
  autoTable(doc, {
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6,
    margin: { left: MARGEM, right: MARGEM },
    head: [["Maiores riscos abertos", "Máquina", "HRN", "Classe", "Ação proposta", "Status", "Prazo"]],
    body: riscos.map((p) => [`${p.codigo} · ${p.titulo}`, nomeDoEquip.get(p.equipamentoId ?? "") ?? "—", String(p.hrn ?? ""), p.classeRisco ?? "", p.acaoProposta ?? "", p.status.replace("_", " "), dataBr(p.prazo)]),
    styles: { fontSize: 7.5, cellPadding: 1, lineWidth: LINHA_FINA, lineColor: [200, 200, 200], overflow: "ellipsize" },
    headStyles: { fillColor: [185, 28, 28], fontSize: 7.5 },
    columnStyles: { 0: { cellWidth: 70 }, 1: { cellWidth: 36 }, 2: { cellWidth: 14, halign: "right" }, 3: { cellWidth: 22 }, 4: { cellWidth: "auto" }, 5: { cellWidth: 24 }, 6: { cellWidth: 20 } },
    didDrawPage: cabecalho,
  });

  const predial = base.pendencias.filter((p) => p.categoria === "predio_investimento" && p.status !== "nao_aplica");
  autoTable(doc, {
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6,
    margin: { left: MARGEM, right: MARGEM },
    head: [["Investimento predial (imóvel alugado)", "Origem do valor", "Status", "Valor"]],
    body: predial.map((p) => [`${p.codigo} · ${p.titulo}${p.alternativaDe ? ` (ALTERNATIVA de ${p.alternativaDe}: fora da soma)` : ""}`, rotuloDoValor(p), p.status.replace("_", " "), p.valorEstimado === null ? "sem valor" : brl(p.valorEstimado)]),
    foot: [[`${k.carteiraPredial.itens} itens na soma · ${k.carteiraPredial.semValor} sem valor · ${k.carteiraPredial.alternativasForaDaSoma.length} alternativa(s) fora`, `valores de ${k.carteiraPredial.competencias.join(", ") || "—"}`, "", brl(k.carteiraPredial.valor)]],
    styles: { fontSize: 7.5, cellPadding: 1, lineWidth: LINHA_FINA, lineColor: [200, 200, 200], overflow: "ellipsize" },
    headStyles: { fillColor: [100, 116, 139], fontSize: 7.5 },
    footStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59], fontSize: 7.5, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 150 }, 1: { cellWidth: 60 }, 2: { cellWidth: 30 }, 3: { cellWidth: "auto", halign: "right" } },
    didDrawPage: cabecalho,
  });

  const prazos = prazosProximos(base.obrigacoes, hojeISO, 730);
  const maquinas = resumoPorEquipamento(base, hojeISO).filter((r) => r.equipamento.grupo === "maquina_com_apr");
  autoTable(doc, {
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6,
    margin: { left: MARGEM, right: MARGEM },
    head: [["Prazos legais", "Norma", "Prazo", "Dias"]],
    body: prazos.length ? prazos.map((o) => [o.descricao, `${o.norma} · ${o.dispositivo}`, dataBr(o.prazo), String(o.diasRestantes)]) : [["Nenhuma obrigação com prazo nos próximos 24 meses", "", "", ""]],
    styles: { fontSize: 7.5, cellPadding: 1, lineWidth: LINHA_FINA, lineColor: [200, 200, 200], overflow: "ellipsize" },
    headStyles: { fillColor: [217, 119, 6], fontSize: 7.5 },
    columnStyles: { 0: { cellWidth: 160 }, 1: { cellWidth: 70 }, 2: { cellWidth: 22 }, 3: { cellWidth: "auto", halign: "right" } },
    didDrawPage: cabecalho,
  });
  autoTable(doc, {
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6,
    margin: { left: MARGEM, right: MARGEM },
    head: [["Máquina (APR)", "APR", "Cenários", "Alto", "Signif.", "Atenção", "Docs faltando", "Orçado", "Avanço"]],
    body: maquinas.map((r) => [

      `${r.equipamento.nome}${r.equipamento.patrimonio ? ` · patr. ${r.equipamento.patrimonio}` : ""}`,
      `${dataBr(r.equipamento.aprEmitidaEm)}${r.aprIdadeMeses !== null ? ` · ${r.aprIdadeMeses} pç` : ""}`,
      String(r.cenarios), String(r.alto), String(r.significativo), String(r.atencao), String(r.documentosFaltando),
      r.orcado === null ? "—" : brl(r.orcado),
      r.pctAvanco === null ? "—" : `${Math.round(r.pctAvanco * 100)}%`,
    ]),
    styles: { fontSize: 7.5, cellPadding: 1, lineWidth: LINHA_FINA, lineColor: [200, 200, 200], overflow: "ellipsize" },
    headStyles: { fillColor: TEAL, fontSize: 7.5 },
    columnStyles: { 0: { cellWidth: 70 }, 1: { cellWidth: 34 }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" }, 7: { halign: "right" }, 8: { halign: "right" } },
    didDrawPage: cabecalho,
  });

  const s = seriesDeInvestimento(base.investimentos);
  const yFim = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  const notas = [
    `Como ler: itens "não se aplica" estão fora de todos os totais. Máquinas/altura e predial não se somam (a mesma obra pode aparecer nos dois blocos, por óticas diferentes). ` +
      `Alternativas ficam fora da soma. Proposta formal e estimativa interna não se somam sem rótulo. A carteira de propostas não é o custo da conformidade: ${k.semOrcamento.unidades} equipamentos não têm valor levantado.`,
    `Categorias: ${CATEGORIAS.map((c) => `${c.rotulo} ${k.porCategoria.find((x) => x.categoria === c.id)?.abertos ?? 0}/${k.porCategoria.find((x) => x.categoria === c.id)?.total ?? 0}`).join(" · ")} (abertas/total).`,
  ];
  let yy = yFim;
  for (const t of notas) {
    const partes = doc.splitTextToSize(t, largura - 2 * MARGEM) as string[];
    if (yy + partes.length * 3.4 > doc.internal.pageSize.getHeight() - 8) {
      doc.addPage();
      cabecalho();
      yy = 16;
    }
    doc.text(partes, MARGEM, yy);
    yy += partes.length * 3.4 + 1.5;
  }
  doc.setTextColor(0, 0, 0);

  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.text(`pág ${p}/${total}`, largura - MARGEM, doc.internal.pageSize.getHeight() - 5, { align: "right" });
  }
  return doc;
}

export function imprimirResumoNrPDF(base: BaseNr, hojeISO: string, por: string | null) {
  montarResumoNrPDF(base, hojeISO, por).save(`Conformidade NR ${hojeISO}.pdf`);
}

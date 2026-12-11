import { consultar } from "@/lib/dw/cliente";
import {
  COLUNAS_DA_NOTA,
  COLUNAS_DA_OP,
  COLUNAS_DA_RENEGOCIACAO,
  COLUNAS_DO_ITEM,
  DIAS_DA_PRODUCAO,
  MESES_DO_CLIENTE,
  chaveDoItem,
  dataImpossivel,
  dataOuNulo,
  itemDaLinha,
  notaDaLinha,
  numeroOuNulo,
  opDaLinha,
  paraColunas,
  sondarItens,
  sondarOps,
  sqlExtrasDosItens,
  sqlItensDoCliente,
  sqlLotesParaSonda,
  sqlNotasDosItens,
  sqlNotasExistem,
  sqlOpsDaProducao,
  sqlPedidosDoCliente,
  sqlRenegociacoesDasOps,
  sqlSaidasDosLotes,
  sqlTiDasOps,
  texto,
  textoOuNulo,
  tiDaLinha,
  type FamiliaDoCliente,
  type Renegociacao,
  type SondaDaProducao,
  type Valor,
} from "@/lib/dw/cumprimento";
import type { RetratoDaProducao, RetratoDoCliente } from "./retratos";

const hojeBr = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

async function sondarLote(): Promise<SondaDaProducao["lote"]> {
  const ms: number[] = [];
  const a = await consultar<Record<string, unknown>>(sqlLotesParaSonda(), process.env);
  ms.push(a.ms);
  if (!a.ok) return { lotes: 0, lotesComSaida: 0, documentos: 0, documentosQueSaoNota: 0, ms, erro: `lotes: ${a.diagnostico}` };
  const lotes = [...new Set(a.linhas.map((l) => texto(l.lote)).filter(Boolean))];
  const b = await consultar<Record<string, unknown>>(sqlSaidasDosLotes(lotes), process.env);
  ms.push(b.ms);
  if (!b.ok) return { lotes: lotes.length, lotesComSaida: 0, documentos: 0, documentosQueSaoNota: 0, ms, erro: `saídas (f_movto_estoq): ${b.diagnostico}` };
  const lotesComSaida = new Set(b.linhas.map((l) => texto(l.lote))).size;
  const doctos = [...new Set(b.linhas.map((l) => texto(l.docto)).filter(Boolean))];
  const c = await consultar<Record<string, unknown>>(sqlNotasExistem(doctos), process.env);
  ms.push(c.ms);
  if (!c.ok) return { lotes: lotes.length, lotesComSaida, documentos: doctos.length, documentosQueSaoNota: 0, ms, erro: `notas: ${c.diagnostico}` };
  const semZero = (s: string) => s.replace(/^0+/, "");
  const notas = new Set(c.linhas.map((l) => semZero(texto(l.nota))));
  return { lotes: lotes.length, lotesComSaida, documentos: doctos.length, documentosQueSaoNota: doctos.filter((d) => notas.has(semZero(d))).length, ms, erro: null };
}

export async function lerProducaoDoErp(): Promise<RetratoDaProducao> {
  const inicio = Date.now();
  const r = await consultar<Record<string, unknown>>(sqlOpsDaProducao(DIAS_DA_PRODUCAO), process.env);
  if (!r.ok) return { ok: false, mensagem: `OPs da produção: ${r.diagnostico}`, oQueFazer: r.oQueFazer };
  const ops = r.linhas.map(opDaLinha).filter((o) => o.op);
  const porOp = new Map(ops.map((o) => [o.op, o]));
  const falhas: string[] = [];

  const ti = await consultar<Record<string, unknown>>(sqlTiDasOps(DIAS_DA_PRODUCAO), process.env);
  if (ti.ok) {
    for (const l of ti.linhas) {
      const o = porOp.get(texto(l.op).replace(/\D/g, ""));
      if (o) Object.assign(o, tiDaLinha(l));
    }
  } else falhas.push(`ti_ord-prod (emissão, prazo, refugada): ${ti.diagnostico}`);

  let renegociacoes: { colunas: readonly string[]; linhas: Valor[][] } | null = null;
  const rn = await consultar<Record<string, unknown>>(sqlRenegociacoesDasOps(DIAS_DA_PRODUCAO), process.env);
  if (rn.ok) {
    const por = new Map<string, Renegociacao[]>();
    for (const l of rn.linhas) {
      const op = texto(l.op).replace(/\D/g, "");
      const lista = por.get(op) ?? [];
      lista.push({ seq: numeroOuNulo(l.seq), antiga: dataOuNulo(l.antiga), nova: dataOuNulo(l.nova), calculo: textoOuNulo(l.calculo) });
      por.set(op, lista);
    }
    for (const o of ops) o.renegociacoes = por.get(o.op) ?? [];
    renegociacoes = {
      colunas: COLUNAS_DA_RENEGOCIACAO,
      linhas: [...por.entries()].flatMap(([op, lista]) => lista.map((x): Valor[] => [op, x.seq, x.antiga, x.nova, x.calculo])),
    };
  } else falhas.push(`f_rs_renegoc_op (renegociação da OP): ${rn.diagnostico}`);

  const lote = await sondarLote();
  if (lote?.erro) falhas.push(`sonda do lote: ${lote.erro}`);
  return {
    ok: true,
    geradoEm: new Date().toISOString(),
    janelaDias: DIAS_DA_PRODUCAO,
    colunas: COLUNAS_DA_OP,
    linhas: paraColunas(ops as unknown as Record<string, unknown>[], [...COLUNAS_DA_OP]),
    renegociacoes,
    falhas,
    sonda: { ...sondarOps(ops), lote },
    ms: Date.now() - inicio,
  };
}

export async function lerClienteDoErp(familia: FamiliaDoCliente): Promise<RetratoDoCliente> {
  const inicio = Date.now();
  const hoje = hojeBr();
  const r = await consultar<Record<string, unknown>>(sqlItensDoCliente(familia, MESES_DO_CLIENTE), process.env);
  if (!r.ok) return { ok: false, mensagem: `itens de pedido ${familia}: ${r.diagnostico}`, oQueFazer: r.oQueFazer };
  let datasImpossiveis = 0;
  const itens = r.linhas.map((l) => {
    if (dataImpossivel(l.entrega) || dataImpossivel(l.implantacao) || dataImpossivel(l.entradaOrigem)) datasImpossiveis++;
    return itemDaLinha(l, familia);
  });
  const indice = new Map(itens.map((it, i) => [chaveDoItem(it.cliente, it.pedido, it.sequencia, it.item), i]));
  const descricoes: Record<string, string> = {};
  r.linhas.forEach((l) => {
    const cod = texto(l.item);
    const d = texto(l.descricao);
    if (cod && d && !descricoes[cod]) descricoes[cod] = d;
  });
  const falhas: string[] = [];

  const n = await consultar<Record<string, unknown>>(sqlNotasDosItens(familia, MESES_DO_CLIENTE), process.env);
  if (!n.ok) return { ok: false, mensagem: `notas dos itens ${familia}: ${n.diagnostico}`, oQueFazer: n.oQueFazer };
  let notasSemData = 0;
  let notasSemItem = 0;
  const notas: Valor[][] = [];
  for (const l of n.linhas) {
    const i = indice.get(chaveDoItem(texto(l.cliente), texto(l.pedido), texto(l.sequencia), texto(l.item)));
    if (i === undefined) { notasSemItem++; continue; }
    const nota = notaDaLinha(l);
    if (!nota) { notasSemData++; continue; }
    itens[i].notas.push(nota);
    notas.push([i, nota.nota, nota.serie, nota.emissao, nota.qtd, nota.natureza ?? null, nota.embarque ?? null]);
  }

  const ex = await consultar<Record<string, unknown>>(sqlExtrasDosItens(familia, MESES_DO_CLIENTE), process.env);
  if (ex.ok) {
    for (const l of ex.linhas) {
      const i = indice.get(chaveDoItem(texto(l.cliente), texto(l.pedido), texto(l.sequencia), texto(l.item)));
      if (i === undefined) continue;
      Object.assign(itens[i], {
        pendente: numeroOuNulo(l.pendente), devolvida: numeroOuNulo(l.devolvida), alocada: numeroOuNulo(l.alocada),
        valorTotal: numeroOuNulo(l.valorTotal), precoUnitario: numeroOuNulo(l.precoUnitario), alteracaoSituacao: dataOuNulo(l.alteracaoSituacao),
      });
    }
  } else falhas.push(`colunas novas do item (pendente, valor, alteração): ${ex.diagnostico}`);

  const pv = await consultar<Record<string, unknown>>(sqlPedidosDoCliente(familia, MESES_DO_CLIENTE), process.env);
  if (pv.ok) {
    const porPedido = new Map(pv.linhas.map((l) => [`${texto(l.cliente)}|${texto(l.pedido)}`, l]));
    for (const it of itens) {
      const l = porPedido.get(`${it.cliente}|${it.pedido}`);
      if (!l) continue;
      it.canalErp = textoOuNulo(l.canal);
      it.tipoPedido = textoOuNulo(l.tipo);
      it.naturezaPedido = textoOuNulo(l.natureza);
      it.grupoErp = textoOuNulo(l.grupo);
    }
  } else falhas.push(`cabeçalho do pedido e grupo do cliente (f_ped_venda, d_emitente): ${pv.diagnostico}`);

  return {
    ok: true,
    familia,
    meses: MESES_DO_CLIENTE,
    geradoEm: new Date().toISOString(),
    hoje,
    colunas: COLUNAS_DO_ITEM,
    linhas: paraColunas(itens as unknown as Record<string, unknown>[], [...COLUNAS_DO_ITEM]),
    notas: { colunas: COLUNAS_DA_NOTA, linhas: notas },
    descricoes,
    falhas,
    sonda: sondarItens(itens, hoje),
    descartes: { datasImpossiveis, notasSemData, notasSemItem },
    ms: Date.now() - inicio,
  };
}

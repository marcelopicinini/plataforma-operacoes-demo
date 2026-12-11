import type { ItemEstoque } from "./estoque";

export type ItemNoRetrato = {
  item: string;
  aVencer: number;
  jaEmProvisao: number;
};

export type Retrato = {

  enviadoEm: string;
  itens: ItemNoRetrato[];
};

export type Movimento = "entrou" | "resolvido" | "cruzou" | "continua";

export type ItemComMovimento = {
  item: string;
  descricao: string;
  aVencer: number;
  jaEmProvisao: number;
  diasMaisVelho: number;
  paradoHa: number | null;
  movimento: Movimento;

  virouPerda: number;
};

export type Delta = {

  desde: string | null;
  entraram: ItemComMovimento[];
  resolvidos: ItemComMovimento[];
  cruzaram: ItemComMovimento[];
  continuam: ItemComMovimento[];

  pecasSalvos: number;

  pecasPerdidos: number;
};

export function souSobAviso(i: { aVencer: number }): boolean {
  return i.aVencer > 0;
}

export function calcularDelta(
  hoje: ItemEstoque[],
  anterior: Retrato | null
): Delta {
  const sobAviso = hoje.filter(souSobAviso);
  const antes = new Map((anterior?.itens ?? []).map((i) => [i.item, i]));
  const agora = new Map(sobAviso.map((i) => [i.item, i]));

  const enriquecer = (
    i: ItemEstoque,
    movimento: Movimento,
    virouPerda: number
  ): ItemComMovimento => ({
    item: i.item,
    descricao: i.descricao,
    aVencer: i.aVencer,
    jaEmProvisao: i.jaEmProvisao,
    diasMaisVelho: i.diasMaisVelho,
    paradoHa: i.paradoHa,
    movimento,
    virouPerda,
  });

  const entraram: ItemComMovimento[] = [];
  const continuam: ItemComMovimento[] = [];
  for (const i of sobAviso) {
    const velho = antes.get(i.item);
    if (!velho) {
      entraram.push(enriquecer(i, "entrou", 0));
      continue;
    }
    continuam.push(
      enriquecer(i, "continua", Math.max(0, i.jaEmProvisao - velho.jaEmProvisao))
    );
  }

  const resolvidos: ItemComMovimento[] = [];
  const cruzaram: ItemComMovimento[] = [];
  for (const velho of antes.values()) {
    if (agora.has(velho.item)) continue;

    const atual = hoje.find((h) => h.item === velho.item);
    const cresceu = atual ? atual.jaEmProvisao - velho.jaEmProvisao : 0;
    const base: ItemComMovimento = atual
      ? enriquecer(atual, cresceu > 0 ? "cruzou" : "resolvido", Math.max(0, cresceu))
      : {
          item: velho.item,
          descricao: "",
          aVencer: 0,
          jaEmProvisao: velho.jaEmProvisao,
          diasMaisVelho: 0,
          paradoHa: null,
          movimento: "resolvido",
          virouPerda: 0,
        };
    if (base.movimento === "cruzou") cruzaram.push(base);
    else resolvidos.push(base);
  }

  const porTamanho = (a: ItemComMovimento, b: ItemComMovimento) =>
    b.aVencer + b.virouPerda - (a.aVencer + a.virouPerda);

  return {
    desde: anterior?.enviadoEm ?? null,
    entraram: entraram.sort(porTamanho),
    resolvidos: resolvidos.sort(porTamanho),
    cruzaram: cruzaram.sort(porTamanho),
    continuam: continuam.sort(porTamanho),

    pecasSalvos: resolvidos.reduce(
      (s, r) => s + (antes.get(r.item)?.aVencer ?? 0),
      0
    ),
    pecasPerdidos:
      cruzaram.reduce((s, c) => s + c.virouPerda, 0) +
      continuam.reduce((s, c) => s + c.virouPerda, 0),
  };
}

export function retratoDe(hoje: ItemEstoque[], quando: string): Retrato {
  return {
    enviadoEm: quando,
    itens: hoje.filter(souSobAviso).map((i) => ({
      item: i.item,
      aVencer: i.aVencer,
      jaEmProvisao: i.jaEmProvisao,
    })),
  };
}

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");

const diaBR = (iso: string): string => {
  const d = new Date(iso);
  return isNaN(+d) ? iso : d.toLocaleDateString("pt-BR");
};

export type DadosDoAviso = {

  fifoFurado: { totalItens: number; totalPeso: number; itens: ItemEstoque[] };
  vaiVirarProvisao: { totalItens: number; totalPeso: number; itens: ItemEstoque[] };
  delta: Delta;
  url: string;
};

export const ITENS_POR_LISTA = 8;

export function assuntoDoAviso(d: DadosDoAviso): string {
  const itens = d.vaiVirarProvisao.totalItens;
  const pecas = Math.round(d.vaiVirarProvisao.totalPeso);
  if (itens === 0) return "Estoque: nenhum lote entrando em provisão nas próximas semanas";
  const perdeu = Math.round(d.delta.pecasPerdidos);
  const cauda = perdeu > 0 ? ` · ${n0(perdeu)} pç viraram perda na semana` : "";
  return `Estoque: ${n0(pecas)} pç entram em provisão em até 60 dias (${itens} itens)${cauda}`;
}

function linhaDeItem(i: ItemEstoque | ItemComMovimento): string {
  const desc = (i.descricao || i.item).slice(0, 38).padEnd(38);
  const parado =
    i.paradoHa === null ? "nunca saiu" : `saiu há ${n0(i.paradoHa)} d`;
  return `  ${desc} ${n0(i.aVencer).padStart(7)} pç   lote de ${n0(i.diasMaisVelho)} d   ${parado}`;
}

export function corpoDoAviso(d: DadosDoAviso): string {
  const l: string[] = [];
  const { delta } = d;

  if (delta.desde === null) {
    l.push("PRIMEIRO AVISO");
    l.push("");
    l.push(
      "Não há semana anterior para comparar, então esta vez não tem placar. A partir",
      "do próximo aviso, esta parte de cima mostra o que foi salvo e o que virou perda."
    );
  } else {
    l.push(`O QUE MUDOU DESDE ${diaBR(delta.desde)}`);
    l.push("");
    if (delta.pecasSalvos > 0)
      l.push(`  salvos ...... ${n0(delta.pecasSalvos)} pç saíram da faixa sem virar perda (${delta.resolvidos.length} itens)`);
    if (delta.pecasPerdidos > 0)
      l.push(`  perdidos .... ${n0(delta.pecasPerdidos)} pç passaram dos 360 dias (${delta.cruzaram.length} itens saíram por isso)`);
    if (delta.entraram.length > 0)
      l.push(`  entraram .... ${n0(delta.entraram.reduce((s, i) => s + i.aVencer, 0))} pç em ${delta.entraram.length} itens novos na faixa de aviso`);
    if (
      delta.pecasSalvos === 0 &&
      delta.pecasPerdidos === 0 &&
      delta.entraram.length === 0
    ) {
      l.push("  nada entrou, nada saiu e nada virou perda. Semana parada.");
    }
    if (delta.entraram.length > 0) {
      l.push("");
      l.push("Os que entraram esta semana:");
      for (const i of delta.entraram.slice(0, ITENS_POR_LISTA)) l.push(linhaDeItem(i));
      if (delta.entraram.length > ITENS_POR_LISTA)
        l.push(`  e mais ${delta.entraram.length - ITENS_POR_LISTA} itens, na tela.`);
    }
    if (delta.cruzaram.length > 0) {
      l.push("");
      l.push("Os que viraram perda (estavam no aviso da semana passada):");
      for (const i of delta.cruzaram.slice(0, ITENS_POR_LISTA))
        l.push(`  ${(i.descricao || i.item).slice(0, 38).padEnd(38)} ${n0(i.virouPerda).padStart(7)} pç`);
    }
  }

  l.push("");
  l.push("=".repeat(72));
  l.push("");
  l.push(`AGIR ESTA SEMANA EVITA A PERDA`);
  l.push("");

  if (d.fifoFurado.totalItens > 0) {
    l.push(
      `1. GIRA, MAS TEM LOTE VELHO ENCALHADO  (${n0(d.fifoFurado.totalPeso)} pç, ${d.fifoFurado.totalItens} itens)`
    );
    l.push(
      "   O item saiu nos últimos 30 dias e ainda guarda lote perto dos 360. Não é",
      "   falta de demanda, é ordem de saída. Manda o lote velho primeiro e a perda",
      "   não acontece: sem desconto, sem negociação."
    );
    l.push("");
    for (const i of d.fifoFurado.itens.slice(0, ITENS_POR_LISTA)) l.push(linhaDeItem(i));
    if (d.fifoFurado.totalItens > ITENS_POR_LISTA)
      l.push(`  e mais ${d.fifoFurado.totalItens - ITENS_POR_LISTA} itens, na tela.`);
    l.push("");
  }

  if (d.vaiVirarProvisao.totalItens > 0) {
    l.push(
      `2. ENTRA EM PROVISÃO NOS PRÓXIMOS 60 DIAS  (${n0(d.vaiVirarProvisao.totalPeso)} pç, ${d.vaiVirarProvisao.totalItens} itens)`
    );
    l.push(
      "   Lote entre 300 e 360 dias. Escolher destino agora: venda com desconto, uso",
      "   em OP, ou transferência para quem tem pedido."
    );
    l.push("");
    for (const i of d.vaiVirarProvisao.itens.slice(0, ITENS_POR_LISTA)) l.push(linhaDeItem(i));
    if (d.vaiVirarProvisao.totalItens > ITENS_POR_LISTA)
      l.push(`  e mais ${d.vaiVirarProvisao.totalItens - ITENS_POR_LISTA} itens, na tela.`);
    l.push("");
  }

  if (d.fifoFurado.totalItens === 0 && d.vaiVirarProvisao.totalItens === 0) {
    l.push("Nenhum lote na faixa de aviso. Não é engano: é o resultado bom.");
    l.push("");
  }

  l.push("=".repeat(72));
  l.push("");
  l.push(`A lista completa, com os outros cinco alertas: ${d.url}/estoque`);
  l.push("");
  l.push(
    "A idade é tempo total do item na fábrica, não tempo no depósito. Almoxarifado,",
    "EPI e químicos ficam fora da régua. A ordem é por peça e não por real: o ERP",
    "não tem custo por item confiável, e inventar um R$ aqui seria pior que a falta."
  );
  l.push("");
  l.push("Plataforma de Operações Industriais (mensagem automática, semanal)");

  return l.join("\n");
}

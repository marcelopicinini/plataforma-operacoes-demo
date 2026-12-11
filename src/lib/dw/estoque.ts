import { erpSql } from "@/lib/erp/simulado/sql";

export type Natureza =
  | "base"
  | "venda"
  | "decisao"
  | "fora_especificacao"
  | "quimico"
  | "nao_venda"
  | "desconhecido";

export const NATUREZA_DO_DEPOSITO: Record<string, Natureza> = {

  MAP: "base",
  RDB: "base",

  PRO: "venda",
  FAB: "venda",
  DST: "venda",
  DOC: "venda",
  EXP: "venda",
  REV: "venda",

  CQ: "decisao",
  CQV: "decisao",
  CQL: "decisao",
  CQD: "decisao",

  FE1: "fora_especificacao",
  FE3: "fora_especificacao",
  FE2: "fora_especificacao",

  QUI: "quimico",
  MST: "quimico",

  ALM: "nao_venda",
  SEG: "nao_venda",
  MST_: "nao_venda",
};

export const DEPOSITO_COM_VARIANTES = "PRO";

export function naturezaDe(deposito: string): Natureza {
  const d = String(deposito ?? "").trim().toUpperCase();
  const cadastrada = NATUREZA_DO_DEPOSITO[d];
  if (cadastrada) return cadastrada;
  if (d.startsWith(DEPOSITO_COM_VARIANTES)) return "venda";

  return "desconhecido";
}

export const DEPOSITOS_VENDAVEIS = Object.entries(NATUREZA_DO_DEPOSITO)
  .filter(([, n]) => n === "venda")
  .map(([d]) => d);

export const DEPOSITOS_FORA_DA_REGUA = ["ALM", "SEG", "QUI", "MST"] as const;

export const DEPOSITO_ABANDONADO = "FE1";

export const DIAS_DE_DECISAO_TOLERADOS = 90;

export const DIAS_DE_PROVISAO = 360;

export const DIAS_DE_ANTECEDENCIA = 60;

export const DIAS_DE_ITEM_NOVO = 365;

export const DIAS_PARA_PARADO = 60;

export const DIAS_PARA_PARADO_LONGO = 180;

export const CONSUMO_MINIMO_PARA_TENDENCIA = 50;

export const FRACAO_DE_QUEDA = 0.3;

export const DIAS_PARA_ITEM_ATIVO = 30;

export function sqlItens(): string {
  return erpSql("sqlItens", {  });
}

export function sqlDepositosEspeciais(): string {
  return erpSql("sqlDepositosEspeciais", {  });
}

export function sqlPorDeposito(): string {
  return erpSql("sqlPorDeposito", {  });
}

export type LinhaCrua = {
  item: unknown;
  descricao?: unknown;
  familia?: unknown;
  obsoleto?: unknown;
  unidade?: unknown;
  diasDeCadastro?: unknown;
  saldo?: unknown;
  lotes?: unknown;
  diasMaisVelho?: unknown;
  diasMaisNovo?: unknown;
  aVencer?: unknown;
  jaEmProvisao?: unknown;
  ultimoConsumo?: unknown;
  ultimoFaturamento?: unknown;
  saidaRecente?: unknown;
  saidaAnterior?: unknown;
};

export type ItemEstoque = {
  item: string;
  descricao: string;
  familia: string;

  obsoleto: boolean;
  unidade: string;

  diasDeCadastro: number | null;
  saldo: number;
  lotes: number;
  diasMaisVelho: number;
  diasMaisNovo: number;

  aVencer: number;
  jaEmProvisao: number;

  paradoHa: number | null;
  saidaRecente: number;
  saidaAnterior: number;
};

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function diasDesde(valor: unknown, agora = new Date()): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const d = valor instanceof Date ? valor : new Date(String(valor));
  if (isNaN(+d)) return null;
  return Math.floor((agora.getTime() - d.getTime()) / 86_400_000);
}

export function normalizar(linhas: LinhaCrua[], agora = new Date()): ItemEstoque[] {
  return linhas.map((l) => {
    const dc = diasDesde(l.ultimoConsumo, agora);
    const df = diasDesde(l.ultimoFaturamento, agora);

    const candidatos = [dc, df].filter((x): x is number => x !== null);
    const cadastro = num(l.diasDeCadastro);
    return {
      item: String(l.item ?? "").trim(),
      descricao: String(l.descricao ?? "").trim(),
      familia: String(l.familia ?? "").trim(),
      obsoleto: String(l.obsoleto ?? "1").trim() !== "1",
      unidade: String(l.unidade ?? "").trim(),
      diasDeCadastro: l.diasDeCadastro === null || l.diasDeCadastro === undefined ? null : cadastro,
      saldo: num(l.saldo),
      lotes: num(l.lotes),
      diasMaisVelho: num(l.diasMaisVelho),
      diasMaisNovo: num(l.diasMaisNovo),
      aVencer: num(l.aVencer),
      jaEmProvisao: num(l.jaEmProvisao),
      paradoHa: candidatos.length ? Math.min(...candidatos) : null,
      saidaRecente: num(l.saidaRecente),
      saidaAnterior: num(l.saidaAnterior),
    };
  });
}

export type Urgencia = "prevenir" | "decidir" | "entender";

export type Sinal = {
  id: string;
  titulo: string;

  porque: string;

  acao: string;
  urgencia: Urgencia;

  peso: (i: ItemEstoque) => number;

  rotuloDoPeso: string;
  regra: (i: ItemEstoque) => boolean;
};

export const SINAIS: Sinal[] = [
  {
    id: "fifo_furado",
    titulo: "Gira, mas tem lote velho encalhado",
    porque:
      "O item vendeu ou foi consumido nos últimos 30 dias e ainda guarda lote perto dos 360. " +
      "Não é problema de demanda, é ordem de saída: está saindo o novo e ficando o velho.",
    acao: "Mandar o lote velho primeiro. É o único sinal em que a perda não acontece se agir esta semana.",
    urgencia: "prevenir",
    peso: (i) => i.aVencer,
    rotuloDoPeso: "pç em lote a vencer",
    regra: (i) => i.aVencer > 0 && i.paradoHa !== null && i.paradoHa <= DIAS_PARA_ITEM_ATIVO,
  },
  {
    id: "vai_virar_provisao",
    titulo: "Entra em provisão nos próximos 60 dias",
    porque:
      "Lote entre 300 e 360 dias. O BI classifica o presente e mostra quando já virou perda; " +
      "esta linha existe para avisar ANTES de cruzar a faixa.",
    acao: "Escolher destino agora: venda com desconto, uso em OP, ou transferência para quem tem pedido.",
    urgencia: "prevenir",
    peso: (i) => i.aVencer,
    rotuloDoPeso: "pç em lote a vencer",
    regra: (i) => i.aVencer > 0,
  },
  {
    id: "nunca_saiu",
    titulo: "Nunca saiu: sem consumo e sem faturamento na história",
    porque:
      "Tem saldo e nenhuma saída registrada, nem por OP nem por nota. " +
      "Ou o item nasceu errado, ou foi produzido para algo que não aconteceu.",
    acao: "Descobrir por que existe. É o grupo com maior chance de ser perda total.",
    urgencia: "decidir",
    peso: (i) => i.saldo,
    rotuloDoPeso: "pç de saldo",
    regra: (i) => i.paradoHa === null,
  },
  {
    id: "novo_parado",
    titulo: "Item novo que não engatou",
    porque:

      "Cadastrado há menos de um ano e sem saída há mais de 60 dias. É onde a correção " +
      "é mais barata, e é o caso que dá mais trabalho de achar sem a plataforma.",
    acao: "Falar com quem lançou: o artigo não vendeu, ou nem chegou a ser oferecido?",
    urgencia: "decidir",
    peso: (i) => i.saldo,
    rotuloDoPeso: "pç de saldo",
    regra: (i) =>
      i.diasDeCadastro !== null &&
      i.diasDeCadastro < DIAS_DE_ITEM_NOVO &&
      (i.paradoHa === null || i.paradoHa > DIAS_PARA_PARADO),
  },
  {
    id: "obsoleto_com_saldo",
    titulo: "Marcado obsoleto no cadastro, mas ainda tem saldo",
    porque:
      "Alguém já decidiu que o item saiu de linha e o material continua aqui. " +
      "É decisão tomada e não executada, então não precisa de análise nova.",
    acao: "Executar a decisão que já existe: liquidar, usar ou baixar.",
    urgencia: "decidir",
    peso: (i) => i.saldo,
    rotuloDoPeso: "pç de saldo",
    regra: (i) => i.obsoleto,
  },
  {
    id: "giro_caiu",
    titulo: "O giro caiu mais de 70%",
    porque:
      "Saiu menos de um terço nos últimos 60 dias contra os 60 anteriores. " +
      "Ainda não é estoque velho, é a tendência que leva até lá.",
    acao: "Conferir se foi sazonalidade, perda de cliente ou substituição por artigo novo.",
    urgencia: "entender",
    peso: (i) => i.saldo,
    rotuloDoPeso: "pç de saldo",
    regra: (i) =>
      i.saidaAnterior > CONSUMO_MINIMO_PARA_TENDENCIA &&
      i.saidaRecente < i.saidaAnterior * FRACAO_DE_QUEDA,
  },
  {
    id: "parado_longo",
    titulo: "Parado há mais de 180 dias",
    porque:
      "Meio ano sem saída, com saldo. Aqui a idade do lote já deixou de ser aviso e virou fato.",
    acao: "Entrar na fila de liquidação ou de uso alternativo.",
    urgencia: "decidir",
    peso: (i) => i.saldo,
    rotuloDoPeso: "pç de saldo",
    regra: (i) => i.paradoHa !== null && i.paradoHa > DIAS_PARA_PARADO_LONGO,
  },
];

export type Achado = {
  sinal: Sinal;
  itens: ItemEstoque[];
  totalItens: number;
  totalSaldo: number;

  totalPeso: number;
};

export function avaliar(itens: ItemEstoque[], limitePorSinal = 40): Achado[] {
  return SINAIS.map((sinal) => {
    const achados = itens.filter(sinal.regra).sort((a, b) => sinal.peso(b) - sinal.peso(a));
    return {
      sinal,
      itens: achados.slice(0, limitePorSinal),
      totalItens: achados.length,
      totalSaldo: achados.reduce((soma, i) => soma + i.saldo, 0),
      totalPeso: achados.reduce((soma, i) => soma + sinal.peso(i), 0),
    };
  });
}

export function outrosSinaisDe(item: ItemEstoque, exceto: string): string[] {
  return SINAIS.filter((s) => s.id !== exceto && s.regra(item)).map((s) => s.titulo);
}

export type LinhaDeposito = {
  deposito: unknown;
  item: unknown;
  descricao?: unknown;
  saldo?: unknown;
  lotes?: unknown;
  diasMaisVelho?: unknown;
};

export type ItemDeDeposito = {
  deposito: string;
  item: string;
  descricao: string;
  saldo: number;
  lotes: number;
  diasMaisVelho: number;
};

export function normalizarDepositos(linhas: LinhaDeposito[]): ItemDeDeposito[] {
  return linhas.map((l) => ({
    deposito: String(l.deposito ?? "").trim().toUpperCase(),
    item: String(l.item ?? "").trim(),
    descricao: String(l.descricao ?? "").trim(),
    saldo: num(l.saldo),
    lotes: num(l.lotes),
    diasMaisVelho: num(l.diasMaisVelho),
  }));
}

export function cemiterio(linhas: ItemDeDeposito[]): ItemDeDeposito[] {
  return linhas
    .filter((l) => l.deposito === DEPOSITO_ABANDONADO)
    .sort((a, b) => b.saldo - a.saldo);
}

export function filaDeDecisao(
  linhas: ItemDeDeposito[],
  toleradoDias = DIAS_DE_DECISAO_TOLERADOS
): ItemDeDeposito[] {
  return linhas
    .filter((l) => naturezaDe(l.deposito) === "decisao" && l.diasMaisVelho > toleradoDias)
    .sort((a, b) => b.diasMaisVelho - a.diasMaisVelho);
}

export function concentracao(itens: { saldo: number }[], fracao = 0.5): number {
  const total = itens.reduce((s, i) => s + i.saldo, 0);
  if (total <= 0) return 0;
  const ordenado = [...itens].sort((a, b) => b.saldo - a.saldo);
  let acumulado = 0;
  for (let n = 0; n < ordenado.length; n++) {
    acumulado += ordenado[n].saldo;
    if (acumulado >= total * fracao) return n + 1;
  }
  return ordenado.length;
}

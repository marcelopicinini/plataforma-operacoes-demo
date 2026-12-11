export type TipoItem = "Manutencao" | "Melhoria" | "Preventiva";
export type Executor = "Interno" | "Terceiro" | "Misto";

export interface ItemParada {
  id?: string;
  equipamento: string;
  atividade: string;
  tipo: TipoItem;
  grupoCusto: string;
  fornecedor: string;
  executor: Executor;

  valorPrevisto: number;
  valorMaterial: number | null;
  valorMaoObra: number | null;
  valorRealizado: number | null;
  statusOrcamento: string;
  statusExecucao: string;
  prioridade: string;
  inicioPrevisto: string | null;
  fimPrevisto: string | null;
  recorrente: boolean;
  observacoes: string;
}

export const ROTULO: Record<string, string> = {
  Manutencao: "Manutenção",
  Melhoria: "Melhoria",
  Preventiva: "Preventiva",
  Interno: "Interno",
  Terceiro: "Terceiro",
  Misto: "Misto",
  "A orcar": "A orçar",
  Orcado: "Orçado",
  Aprovado: "Aprovado",
  Comprado: "Comprado",
  Realizado: "Realizado",
  "Dispensa orcamento": "Dispensa orçamento",
  Pendente: "Pendente",
  "Em andamento": "Em andamento",
  Concluido: "Concluído",
  Cancelado: "Cancelado",
  Alta: "Alta",
  Media: "Média",
  Baixa: "Baixa",
};

export const rotulo = (v: string) => ROTULO[v] ?? v;

const soma = (ns: (number | null | undefined)[]): number =>
  ns.reduce<number>((s, n) => s + (n ?? 0), 0);

export interface ResumoParada {
  itens: number;

  manutencao: number;

  investimento: number;
  preventiva: number;
  total: number;
  realizado: number;

  saldo: number;

  percentualRealizado: number | null;

  material: number;
  maoObra: number;

  semDetalhamento: number;
}

export function valorDoItem(i: ItemParada): number {
  const detalhe = (i.valorMaterial ?? 0) + (i.valorMaoObra ?? 0);
  return Math.max(i.valorPrevisto, detalhe);
}

export function detalheAcimaDoPrevisto(i: ItemParada): boolean {
  const detalhe = (i.valorMaterial ?? 0) + (i.valorMaoObra ?? 0);
  return detalhe > i.valorPrevisto + 0.005;
}

export function resumo(itens: ItemParada[]): ResumoParada {
  const doTipo = (t: TipoItem) =>
    soma(itens.filter((i) => i.tipo === t).map(valorDoItem));

  const total = soma(itens.map(valorDoItem));
  const realizado = soma(itens.map((i) => i.valorRealizado));

  const detalhados = itens.filter(
    (i) => i.valorMaterial !== null || i.valorMaoObra !== null
  );
  const detalhadoTotal = soma(detalhados.map(valorDoItem));

  return {
    itens: itens.length,
    manutencao: doTipo("Manutencao"),
    investimento: doTipo("Melhoria"),
    preventiva: doTipo("Preventiva"),
    total,
    realizado,
    saldo: realizado - total,
    percentualRealizado: total > 0 ? (realizado / total) * 100 : null,
    material: soma(detalhados.map((i) => i.valorMaterial)),
    maoObra: soma(detalhados.map((i) => i.valorMaoObra)),
    semDetalhamento: total - detalhadoTotal,
  };
}

export interface Fatia {
  rotulo: string;
  itens: number;
  previsto: number;
  realizado: number;
  saldo: number;
}

function agrupar(itens: ItemParada[], chave: (i: ItemParada) => string): Fatia[] {
  const mapa = new Map<string, Fatia>();
  for (const i of itens) {
    const k = chave(i) || "não informado";
    const f = mapa.get(k) ?? { rotulo: k, itens: 0, previsto: 0, realizado: 0, saldo: 0 };
    f.itens++;
    f.previsto += valorDoItem(i);
    f.realizado += i.valorRealizado ?? 0;
    mapa.set(k, f);
  }
  return [...mapa.values()]
    .map((f) => ({ ...f, saldo: f.realizado - f.previsto }))
    .sort((a, b) => b.previsto - a.previsto);
}

export const porEquipamento = (itens: ItemParada[]) => agrupar(itens, (i) => i.equipamento);

export const porFornecedor = (itens: ItemParada[]) => agrupar(itens, (i) => i.fornecedor);

export const porExecutor = (itens: ItemParada[]) => agrupar(itens, (i) => i.executor);

export interface LinhaDiretoria {
  equipamento: string;
  manutencao: number;
  investimento: number;
  preventiva: number;
  total: number;
}

export function paraDiretoria(itens: ItemParada[]): LinhaDiretoria[] {
  const mapa = new Map<string, LinhaDiretoria>();
  for (const i of itens) {
    const k = i.equipamento || "não informado";
    const l = mapa.get(k) ?? {
      equipamento: k, manutencao: 0, investimento: 0, preventiva: 0, total: 0,
    };

    const v = valorDoItem(i);
    if (i.tipo === "Melhoria") l.investimento += v;
    else if (i.tipo === "Preventiva") l.preventiva += v;
    else l.manutencao += v;
    l.total += v;
    mapa.set(k, l);
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}

export interface FuncaoDividida {
  equipamento: string;
  fornecedores: string[];
  itens: number;
  previsto: number;
}

export function funcoesDivididas(itens: ItemParada[]): FuncaoDividida[] {
  const mapa = new Map<string, { fornecedores: Set<string>; itens: number; previsto: number }>();

  for (const i of itens) {
    const grupo = i.equipamento?.trim();
    const forn = i.fornecedor?.trim();
    if (!grupo) continue;
    const a = mapa.get(grupo) ?? { fornecedores: new Set<string>(), itens: 0, previsto: 0 };

    if (forn && forn.toLowerCase() !== "interno") a.fornecedores.add(forn);
    a.itens++;
    a.previsto += i.valorPrevisto;
    mapa.set(grupo, a);
  }

  return [...mapa.entries()]
    .filter(([, a]) => a.fornecedores.size > 1)
    .map(([equipamento, a]) => ({
      equipamento,
      fornecedores: [...a.fornecedores].sort(),
      itens: a.itens,
      previsto: a.previsto,
    }))
    .sort((a, b) => b.previsto - a.previsto);
}

export interface Pendencia {
  chave: string;
  rotulo: string;
  quantidade: number;
  valor: number;
  criterio: string;
}

export function pendencias(itens: ItemParada[]): Pendencia[] {

  const semValor = itens.filter((i) => valorDoItem(i) === 0);
  const detalheAcima = itens.filter(detalheAcimaDoPrevisto);
  const aOrcar = itens.filter((i) => i.statusOrcamento === "A orcar");
  const semFornecedor = itens.filter(
    (i) => i.executor !== "Interno" && !i.fornecedor?.trim()
  );
  const semData = itens.filter((i) => !i.inicioPrevisto || !i.fimPrevisto);
  const semDetalhe = itens.filter(
    (i) => i.valorPrevisto > 0 && i.valorMaterial === null && i.valorMaoObra === null
  );

  return [

    ...(detalheAcima.length > 0
      ? [
          {
            chave: "detalhe-acima",
            rotulo: "Detalhe maior que o previsto",
            quantidade: detalheAcima.length,
            valor: soma(detalheAcima.map(valorDoItem)),
            criterio:
              "material + mão de obra passa do valor previsto: os totais usam o maior, e o previsto precisa ser corrigido",
          },
        ]
      : []),
    {
      chave: "sem-valor",
      rotulo: "Sem valor previsto",
      quantidade: semValor.length,
      valor: 0,
      criterio: "não entra em nenhum total: a parada parece mais barata do que é",
    },
    {
      chave: "a-orcar",
      rotulo: "A orçar",
      quantidade: aOrcar.length,
      valor: soma(aOrcar.map(valorDoItem)),
      criterio: "valor ainda é estimativa, não orçamento recebido",
    },
    {
      chave: "sem-fornecedor",
      rotulo: "Terceiro sem empresa definida",
      quantidade: semFornecedor.length,
      valor: soma(semFornecedor.map(valorDoItem)),
      criterio: "executor é terceiro ou misto e não há fornecedor informado",
    },
    {
      chave: "sem-data",
      rotulo: "Sem data na janela",
      quantidade: semData.length,
      valor: soma(semData.map(valorDoItem)),
      criterio: "sem início ou sem fim previsto: não entra no cronograma",
    },
    {
      chave: "sem-detalhe",
      rotulo: "Sem divisão material / mão de obra",
      quantidade: semDetalhe.length,
      valor: soma(semDetalhe.map(valorDoItem)),
      criterio: "tem valor mas não diz quanto é peça e quanto é gente",
    },
  ];
}

export function diferencaDoDetalhamento(i: ItemParada): number | null {
  if (i.valorMaterial === null && i.valorMaoObra === null) return null;
  return (i.valorMaterial ?? 0) + (i.valorMaoObra ?? 0) - i.valorPrevisto;
}

export interface ValoresDoItem {
  previsto: number;
  material: number | null;
  maoObra: number | null;
}

export interface ResultadoConciliacao {
  valores: ValoresDoItem;

  aviso: string | null;
}

const dinheiro = (v: number) =>
  `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export function conciliarValores(
  atual: ValoresDoItem,
  campo: "previsto" | "material" | "maoObra",
  novoValor: number | null
): ResultadoConciliacao {
  const v: ValoresDoItem = { ...atual };

  if (campo === "material") v.material = novoValor;
  else if (campo === "maoObra") v.maoObra = novoValor;
  else v.previsto = novoValor ?? 0;

  const soma = (v.material ?? 0) + (v.maoObra ?? 0);

  if (campo === "previsto") {
    if (soma > v.previsto + 0.005) {

      const pedido = v.previsto;
      v.previsto = soma;
      return {
        valores: v,
        aviso:
          `O previsto não pode ficar abaixo de material + mão de obra ` +
          `(${dinheiro(soma)}). Ficou ${dinheiro(soma)} em vez de ${dinheiro(pedido)} — ` +
          `para baixar o total, baixe primeiro o detalhe.`,
      };
    }
    return { valores: v, aviso: null };
  }

  if (soma > v.previsto + 0.005) {
    const antes = v.previsto;
    v.previsto = soma;
    return {
      valores: v,
      aviso:
        antes > 0
          ? `Previsto subiu de ${dinheiro(antes)} para ${dinheiro(soma)}, que é material + mão de obra.`
          : `Previsto preenchido com ${dinheiro(soma)}, a soma de material e mão de obra.`,
    };
  }

  return { valores: v, aviso: null };
}

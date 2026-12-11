import { mediana } from "../estatistica";

export interface OpAberta {
  op: string;

  item: string;
  estado: number;
  estadoDescr: string;
  qtd: number;
  produzida: number;
  saldo: number;
  inicio: string | null;
  fim: string | null;
  cliente: string;
  pedido: string;
}

export interface NecessidadeDaOp {
  op: string;
  item: string;
  quantUsada: number;
  fatorPerda: number;
}

export interface RequisicaoDaOp {
  op: string;
  item: string;
  qtd: number;
}

export interface SaldoDeItem {
  item: string;
  dep: string;
  qtd: number;
  lotes: number;
}

export interface ItemCadastro {
  item: string;
  descr: string;
  un: string;
  grupo: string;
  fabricado: boolean;
  familia: string;
  familiaDescr: string;
  obsoleto: number | null;
}

export interface TerceiroDeItem {
  item: string;
  qtd: number;
}

export interface ConsumoDeItem {
  item: string;

  qtd: number;
  ops: number;
}

export interface CompraDeItem {
  oc: number;
  item: string;
  pedido: number | null;
  fornecedor: string | null;
  emissao: string;
  saldo: number;
  un: string;
  entrega: string | null;
  processo: string | null;
  chegadaPrevista: string | null;
  etapa: string | null;
}

export interface ParametroDeItem {
  item: string;
  quantSegur: number;
  tempoSegurDias: number | null;
  loteMinimo: number | null;
}

export interface BaseDeMateriais {
  desdeOps: string;
  desdeConsumo: string;
  desdeConsumoRecente: string;
  diasDeConsumo: number;
  diasDeConsumoRecente: number;
  ops: OpAberta[];
  necessidades: NecessidadeDaOp[];
  requisicoes: RequisicaoDaOp[];
  saldos: SaldoDeItem[];
  itens: ItemCadastro[];
  terceiros: TerceiroDeItem[];
  consumo: ConsumoDeItem[];
  consumoRecente: ConsumoDeItem[];
  compras: CompraDeItem[];
  parametros: ParametroDeItem[];

  consumoMensal?: { item: string; mes: string; qtd: number }[];

  consumoSemanal?: { item: string; semana: number; qtd: number }[];

  tamanhosDeOp?: { item: string; kg: number; ops: number }[];

  opsDeZincagemComReserva?: string[];
}

export type Categoria = "base" | "suporte" | "chapa" | "pintura-primer" | "pintura-acabamento" | "quimico" | "embalagem" | "produto" | "outro";

export const CATEGORIA: Record<Categoria, string> = {
  base: "Barra / matéria-prima",
  suporte: "Ferramental",
  chapa: "Chapa / bobina",
  "pintura-primer": "Primer",
  "pintura-acabamento": "Tinta de acabamento",
  quimico: "Químico de tratamento",
  embalagem: "Embalagem",
  produto: "Produto",
  outro: "Outro",
};

export const CATEGORIAS_CRITICAS: Categoria[] = ["base", "suporte", "chapa"];

export const CATEGORIAS_COMPRADAS: Categoria[] = ["base", "suporte", "chapa", "quimico", "embalagem", "outro"];

// Ferramental (matrizes, punções, dispositivos) é identificado pela descrição do item no ERP.
export const ehFerramental = (descr: string): boolean =>
  /^(MATRIZ|FERRAMENTA|PUNCAO|DISPOSITIVO)\b/i.test(descr.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim());

// Material fornecido pelo próprio cliente para industrialização.
export const ehMaterialDoCliente = (descr: string): boolean => /(^|[^A-Z0-9])MAT\.? ?CLIENTE([^A-Z0-9]|$)/i.test(descr);

export function categoriaDoItem(i: ItemCadastro | undefined): Categoria {
  if (!i) return "outro";
  const d = i.descr.toUpperCase();
  const f = (i.familiaDescr ?? "").toUpperCase();
  if (/^PRIMER/.test(d)) return "pintura-primer";
  if (/^TINTA/.test(d) || /TINTA/.test(f)) return "pintura-acabamento";
  if (i.item.startsWith("7")) return "produto";
  if (/EMBAL|CAIXA|PALETE/.test(f) || /^(CAIXA|EMBALAGEM|PALETE)/.test(d)) return "embalagem";
  if (ehFerramental(d)) return "suporte";
  if (/^(BARRA|TARUGO|TUBO|ACO)/.test(d) || /BARRA|TARUGO/.test(f)) return "base";
  if (/^(CHAPA|BOBINA|BLANK)/.test(d) || /CHAPA|BOBINA/.test(f)) return "chapa";
  if (/^(ZINCO|PASSIVADOR|DESENGRAXANTE|FOSFATO|OLEO)/.test(d)) return "quimico";
  return "outro";
}

export function ehOpPai(o: OpAberta, cadastro: Map<string, ItemCadastro>): boolean {
  const cad = cadastro.get(o.item);
  return cad ? categoriaDoItem(cad) === "produto" : o.item.startsWith("7");
}

export const DIAS_PARA_OP_ANTIGA = 180;
export const DIAS_DE_POUCO = 15;
export const DIAS_DE_PERIGO = 15;
export const DIAS_DE_ATENCAO = 30;
export const DIAS_PARA_REVER_REGULADOR = 30;

export const DIAS_PARA_OP_DE_ZINCAGEM_PARADA = 12;

export const MESES_DO_HISTORICO = 12;

export const MESES_DA_MEDIA = 8;

const arred = (n: number, casas: number) => Math.round(n * 10 ** casas) / 10 ** casas;
const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const somar = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

export function diasEntreISO(deISO: string, ateISO: string): number {
  return Math.round((Date.parse(ateISO) - Date.parse(deISO)) / 86_400_000);
}

export function somarDias(hoje: Date, dias: number): string {
  const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  d.setDate(d.getDate() + Math.floor(dias));
  return isoLocal(d);
}

function porItem<T extends { item: string }>(xs: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) m.set(x.item, [...(m.get(x.item) ?? []), x]);
  return m;
}

const idadeDaOp = (o: OpAberta, hojeISO: string) => (o.inicio ? diasEntreISO(o.inicio, hojeISO) : null);

export function ordenarOps(ops: OpAberta[], ordem?: Map<string, { centro: string; posicao: number }>): OpAberta[] {
  const chave = (o: OpAberta) => {
    const na = ordem?.get(o.op);
    return na ? `0|${na.centro}|${String(na.posicao).padStart(5, "0")}` : `1|${o.inicio ?? "9999-99-99"}|${o.op.padStart(10, "0")}`;
  };
  return [...ops].sort((a, b) => chave(a).localeCompare(chave(b)));
}

export interface NecessidadeRestante {

  total: number;
  requisitado: number;

  restante: number;

  cobertoPorOutro?: number;

  contratipos?: { item: string; qtd: number }[];

  resolvidoPeloPcp?: boolean;
}

export function necessidadesPorOp(base: BaseDeMateriais, ops: OpAberta[]): Map<string, Map<string, NecessidadeRestante>> {
  const cadastroDoItem = new Map(base.itens.map((i) => [i.item, i]));

  const foraDaEstrutura: RequisicaoDaOp[] = [];
  const qtdDaOp = new Map(ops.map((o) => [o.op, o.qtd]));
  const fora = new Map<string, Map<string, NecessidadeRestante>>();
  const pegar = (op: string, item: string) => {
    const daOp = fora.get(op) ?? new Map<string, NecessidadeRestante>();
    fora.set(op, daOp);
    const n = daOp.get(item) ?? { total: 0, requisitado: 0, restante: 0 };
    daOp.set(item, n);
    return n;
  };
  for (const n of base.necessidades) {
    const qtd = qtdDaOp.get(n.op);
    if (qtd === undefined) continue;
    pegar(n.op, n.item).total += qtd * n.quantUsada * (1 + (n.fatorPerda || 0) / 100);
  }
  for (const r of base.requisicoes) {
    if (!qtdDaOp.has(r.op)) continue;
    if (!fora.get(r.op)?.has(r.item)) {
      foraDaEstrutura.push(r);
      continue;
    }
    pegar(r.op, r.item).requisitado += r.qtd;
  }
  for (const daOp of fora.values()) for (const n of daOp.values()) n.restante = Math.max(0, n.total - n.requisitado);

  for (const r of foraDaEstrutura) {
    if (!(r.qtd > 0)) continue;
    const cat = categoriaDoItem(cadastroDoItem.get(r.item));
    if (!CATEGORIAS_CRITICAS.includes(cat)) continue;
    const linhas = [...(fora.get(r.op)?.entries() ?? [])]
      .filter(([item, n]) => n.restante > 0 && categoriaDoItem(cadastroDoItem.get(item)) === cat)
      .sort((a, b) => b[1].restante - a[1].restante);
    let sobra = r.qtd;
    for (const [, n] of linhas) {
      if (sobra <= 0) break;
      const cobre = Math.min(sobra, n.restante);
      n.restante -= cobre;
      n.cobertoPorOutro = (n.cobertoPorOutro ?? 0) + cobre;
      (n.contratipos ??= []).push({ item: r.item, qtd: cobre });
      sobra -= cobre;
    }
  }

  for (const daOp of fora.values()) {
    const bases = [...daOp.entries()].filter(([item]) => categoriaDoItem(cadastroDoItem.get(item)) === "base");
    if (bases.length < 2) continue;
    const atendida = bases.find(([, n]) => n.total > 0 && n.restante <= 0.01 && n.requisitado + (n.cobertoPorOutro ?? 0) > 0);
    if (!atendida) continue;
    for (const [, n] of bases) {
      if (n.restante <= 0) continue;
      n.cobertoPorOutro = (n.cobertoPorOutro ?? 0) + n.restante;
      (n.contratipos ??= []).push({ item: atendida[0], qtd: n.restante });
      n.restante = 0;
    }
  }
  return fora;
}

export type SituacaoDoItem = "falta" | "sem-op-produtora" | "vem-de-op" | "pouco" | "ok";

export const SITUACAO_DO_ITEM: Record<SituacaoDoItem, { rotulo: string; explica: string }> = {
  falta: { rotulo: "vai faltar", explica: "As OPs abertas ainda precisam de mais do que há em estoque, terceiros e OPs produtoras." },
  "sem-op-produtora": { rotulo: "sem OP de produção", explica: "Item fabricado aqui que as OPs precisam e nenhuma OP aberta produz. Não é compra: é emitir a OP." },
  "vem-de-op": { rotulo: "vem de outra OP", explica: "O estoque não alcança, mas há OP aberta produzindo este item o suficiente. Depende de ela sair antes." },
  pouco: { rotulo: "pouco estoque", explica: "Atende as OPs abertas, mas a sobra cobre menos de 15 dias do consumo médio, ou fica abaixo do estoque de segurança do ERP." },
  ok: { rotulo: "ok", explica: "Atende as OPs abertas com folga." },
};

export interface ItemAnalisado {
  item: string;
  descr: string;
  un: string;
  categoria: Categoria;
  fabricado: boolean;

  necessidade: number;
  opsQuePrecisam: string[];
  saldo: number;
  porDeposito: { dep: string; qtd: number }[];
  terceiros: number;

  sobra: number;
  aProduzir: number;
  opsProdutoras: string[];
  compras: CompraDeItem[];
  aCaminho: number;
  proximaChegada: string | null;
  consumoNaJanela: number;
  consumoDiario: number;
  diasDeSobra: number | null;
  quantSegur: number | null;
  falta: number;
  situacao: SituacaoDoItem;
  faltaAPartirDe: string | null;
  opsSemMaterial: string[];

  doCliente: boolean;
}

export interface MaterialDaOp {
  item: string;
  descr: string;
  un: string;
  categoria: Categoria;

  total: number;
  requisitado: number;

  precisa: number;

  contratipos?: { item: string; descr: string; qtd: number }[];

  resolvidoPeloPcp?: boolean;

  doCliente: boolean;
  situacaoDoItem: SituacaoDoItem;
  faltaNestaOp: boolean;
  dependeDeOp: boolean;
}

export type SituacaoDaOp = "falta" | "aguarda-cliente" | "aguarda-op" | "pouco" | "ok" | "ja-requisitou" | "sem-estrutura";

export const SITUACAO_DA_OP: Record<SituacaoDaOp, { rotulo: string; explica: string }> = {
  falta: { rotulo: "falta material", explica: "Pelo menos um material desta OP não alcança, na ordem da fila." },
  "aguarda-cliente": {
    rotulo: "aguarda base do cliente",
    explica: "O que falta é material que o cliente manda (marcado como material do cliente no cadastro). A OP não roda sem ele, mas é cobrar o cliente, não comprar.",
  },
  "aguarda-op": { rotulo: "aguarda outra OP", explica: "Um material desta OP é produzido por outra OP aberta, e o estoque de hoje não alcança." },
  pouco: { rotulo: "material no limite", explica: "Tem para esta OP, mas algum item fica com pouco estoque depois dela." },
  ok: { rotulo: "tem material", explica: "Todos os materiais que a OP ainda vai requisitar existem em estoque." },
  "ja-requisitou": { rotulo: "já requisitou tudo", explica: "A OP já retirou do estoque tudo o que a estrutura pede destes materiais." },
  "sem-estrutura": { rotulo: "sem material desta categoria", explica: "A estrutura do produto não tem componente nas categorias escolhidas." },
};

export interface OpAnalisada {
  op: string;
  item: string;
  descr: string;
  cliente: string;
  estado: number;
  estadoDescr: string;
  qtd: number;
  saldoOp: number;
  inicio: string | null;
  diasAberta: number | null;
  antiga: boolean;
  centro: string | null;
  posicao: number | null;
  materiais: MaterialDaOp[];
  situacao: SituacaoDaOp;
}

export interface OpcoesDaAnalise {
  hoje: Date;

  ordem?: Map<string, { centro: string; posicao: number }>;
  diasParaAntiga?: number;
  incluirAntigas?: boolean;
  diasDePouco?: number;

  soOpsPai?: boolean;

  categorias?: Categoria[];

  resolvidos?: ReadonlySet<string>;
}

export const chaveDoResolvido = (op: string | number, item: string): string =>
  `${String(op).replace(/\D/g, "").replace(/^0+/, "")}|${String(item).trim().toUpperCase()}`;

export interface ResumoDaAnalise {
  ops: number;
  opsComFalta: number;

  opsAguardandoCliente: number;
  opsAguardando: number;
  opsComPouco: number;
  opsOk: number;
  opsJaRequisitaram: number;
  opsSemEstrutura: number;
  antigasIgnoradas: number;
  itens: number;
  itensEmFalta: number;
  itensSemOp: number;
  itensComPouco: number;
}

export function analisarMateriais(base: BaseDeMateriais, opcoes: OpcoesDaAnalise): { itens: ItemAnalisado[]; ops: OpAnalisada[]; resumo: ResumoDaAnalise } {
  const hojeISO = isoLocal(opcoes.hoje);
  const diasParaAntiga = opcoes.diasParaAntiga ?? DIAS_PARA_OP_ANTIGA;
  const diasDePouco = opcoes.diasDePouco ?? DIAS_DE_POUCO;
  const soOpsPai = opcoes.soOpsPai ?? true;
  const categorias = new Set(opcoes.categorias ?? CATEGORIAS_CRITICAS);

  const cadastro = new Map(base.itens.map((i) => [i.item, i]));
  const descrDe = (item: string) => cadastro.get(item)?.descr ?? item;
  const categoriaDe = (item: string) => categoriaDoItem(cadastro.get(item));

  const ehAntiga = (o: OpAberta) => (idadeDaOp(o, hojeISO) ?? 0) > diasParaAntiga;
  const abertas = base.ops.filter((o) => opcoes.incluirAntigas || !ehAntiga(o));
  const antigasIgnoradas = base.ops.length - abertas.length;
  const consideradas = ordenarOps(abertas.filter((o) => !soOpsPai || ehOpPai(o, cadastro)), opcoes.ordem);

  const necessidades = necessidadesPorOp(base, consideradas);

  if (opcoes.resolvidos?.size) {
    for (const [op, daOp] of necessidades) {
      for (const [item, n] of daOp) {
        if (!opcoes.resolvidos.has(chaveDoResolvido(op, item))) continue;
        n.resolvidoPeloPcp = true;
        n.restante = 0;
      }
    }
  }
  const porItemRestante = new Map<string, { op: string; restante: number }[]>();
  for (const [op, daOp] of necessidades) {
    for (const [item, n] of daOp) {
      if (!categorias.has(categoriaDe(item)) || n.restante <= 0) continue;
      porItemRestante.set(item, [...(porItemRestante.get(item) ?? []), { op, restante: n.restante }]);
    }
  }

  const saldosPorItem = porItem(base.saldos);
  const terceirosPorItem = new Map(base.terceiros.map((t) => [t.item, t.qtd]));
  const consumoPorItem = new Map(base.consumo.map((c) => [c.item, c.qtd]));
  const comprasPorItem = porItem(base.compras);
  const parametroPorItem = new Map(base.parametros.map((p) => [p.item, p]));

  const produtorasPorItem = new Map<string, OpAberta[]>();
  for (const o of abertas) if (o.saldo > 0) produtorasPorItem.set(o.item, [...(produtorasPorItem.get(o.item) ?? []), o]);

  const posicaoNaFila = new Map(consideradas.map((o, i) => [o.op, i]));
  const faltaNaOp = new Map<string, Set<string>>();
  const dependeNaOp = new Map<string, Set<string>>();

  const itens: ItemAnalisado[] = [];
  for (const [item, precisam] of porItemRestante) {
    const cad = cadastro.get(item);
    const fabricado = cad?.fabricado ?? false;
    const necessidade = somar(precisam.map((p) => p.restante));
    const porDeposito = (saldosPorItem.get(item) ?? []).map((s) => ({ dep: s.dep, qtd: arred(s.qtd, 2) })).sort((a, b) => b.qtd - a.qtd);
    const saldo = somar(porDeposito.map((d) => d.qtd));
    const terceiros = terceirosPorItem.get(item) ?? 0;
    const produtoras = produtorasPorItem.get(item) ?? [];
    const aProduzir = fabricado ? somar(produtoras.map((o) => o.saldo)) : 0;
    const compras = [...(comprasPorItem.get(item) ?? [])].sort((a, b) => (a.chegadaPrevista ?? a.entrega ?? "9999").localeCompare(b.chegadaPrevista ?? b.entrega ?? "9999"));
    const aCaminho = somar(compras.map((c) => c.saldo));
    const proximaChegada = compras[0] ? compras[0].chegadaPrevista ?? compras[0].entrega : null;
    const consumoNaJanela = consumoPorItem.get(item) ?? 0;
    const consumoDiario = consumoNaJanela / base.diasDeConsumo;
    const quantSegur = parametroPorItem.get(item)?.quantSegur ?? null;

    const disponivelHoje = saldo + terceiros;
    const sobra = disponivelHoje - necessidade;
    const falta = Math.max(0, necessidade - disponivelHoje - aProduzir);
    const diasDeSobra = consumoDiario > 0 ? sobra / consumoDiario : null;

    let situacao: SituacaoDoItem;
    if (falta > 0) situacao = fabricado && aProduzir <= 0 ? "sem-op-produtora" : "falta";
    else if (sobra < 0) situacao = "vem-de-op";
    else if ((quantSegur !== null && sobra < quantSegur) || (diasDeSobra !== null && diasDeSobra < diasDePouco) || (diasDeSobra === null && sobra < 0.1 * necessidade)) situacao = "pouco";
    else situacao = "ok";

    const ordenadas = [...precisam].sort((a, b) => (posicaoNaFila.get(a.op) ?? 1e9) - (posicaoNaFila.get(b.op) ?? 1e9));
    let acumulado = 0;
    let faltaAPartirDe: string | null = null;
    const opsSemMaterial: string[] = [];
    for (const p of ordenadas) {
      acumulado += p.restante;
      if (acumulado > disponivelHoje + 1e-9) {
        if (!faltaAPartirDe) faltaAPartirDe = p.op;
        if (acumulado > disponivelHoje + aProduzir + 1e-9) {
          opsSemMaterial.push(p.op);
          faltaNaOp.set(p.op, new Set([...(faltaNaOp.get(p.op) ?? []), item]));
        } else {
          dependeNaOp.set(p.op, new Set([...(dependeNaOp.get(p.op) ?? []), item]));
        }
      }
    }

    itens.push({
      item,
      descr: descrDe(item),
      un: cad?.un ?? "",
      categoria: categoriaDe(item),
      fabricado,
      necessidade: arred(necessidade, 2),
      opsQuePrecisam: ordenadas.map((p) => p.op),
      saldo: arred(saldo, 2),
      porDeposito,
      terceiros: arred(terceiros, 2),
      sobra: arred(sobra, 2),
      aProduzir: arred(aProduzir, 2),
      opsProdutoras: produtoras.map((o) => o.op),
      compras,
      aCaminho: arred(aCaminho, 2),
      proximaChegada,
      consumoNaJanela: arred(consumoNaJanela, 2),
      consumoDiario: arred(consumoDiario, 3),
      diasDeSobra: diasDeSobra === null ? null : arred(diasDeSobra, 0),
      quantSegur,
      falta: arred(falta, 2),
      situacao,
      faltaAPartirDe,
      opsSemMaterial,
      doCliente: ehMaterialDoCliente(descrDe(item)),
    });
  }

  const ordemDaSituacao: Record<SituacaoDoItem, number> = { falta: 0, "sem-op-produtora": 1, "vem-de-op": 2, pouco: 3, ok: 4 };

  itens.sort((a, b) => ordemDaSituacao[a.situacao] - ordemDaSituacao[b.situacao] || Number(a.doCliente) - Number(b.doCliente) || b.falta - a.falta || a.descr.localeCompare(b.descr));
  const itemAnalisado = new Map(itens.map((i) => [i.item, i]));

  const ops: OpAnalisada[] = consideradas.map((o) => {
    const daOp = necessidades.get(o.op) ?? new Map<string, NecessidadeRestante>();
    const materiais: MaterialDaOp[] = [...daOp.entries()]
      .filter(([item]) => categorias.has(categoriaDe(item)))
      .map(([item, n]) => {
        const a = itemAnalisado.get(item);
        return {
          item,
          descr: descrDe(item),
          un: cadastro.get(item)?.un ?? "",
          categoria: categoriaDe(item),
          total: arred(n.total, 2),
          requisitado: arred(n.requisitado, 2),
          precisa: arred(n.restante, 2),
          contratipos: n.contratipos?.map((c) => ({ item: c.item, descr: descrDe(c.item), qtd: arred(c.qtd, 2) })),
          resolvidoPeloPcp: n.resolvidoPeloPcp,
          doCliente: a?.doCliente ?? ehMaterialDoCliente(descrDe(item)),
          situacaoDoItem: a?.situacao ?? "ok",
          faltaNestaOp: faltaNaOp.get(o.op)?.has(item) ?? false,
          dependeDeOp: dependeNaOp.get(o.op)?.has(item) ?? false,
        };
      })
      .sort((a, b) => Number(b.faltaNestaOp) - Number(a.faltaNestaOp) || Number(b.dependeDeOp) - Number(a.dependeDeOp) || b.precisa - a.precisa || a.descr.localeCompare(b.descr));
    let situacao: SituacaoDaOp;
    if (materiais.length === 0) situacao = "sem-estrutura";
    else if (materiais.some((m) => m.faltaNestaOp && !m.doCliente)) situacao = "falta";
    else if (materiais.some((m) => m.faltaNestaOp)) situacao = "aguarda-cliente";
    else if (materiais.some((m) => m.dependeDeOp)) situacao = "aguarda-op";
    else if (materiais.every((m) => m.precisa <= 0)) situacao = "ja-requisitou";
    else if (materiais.some((m) => m.precisa > 0 && m.situacaoDoItem === "pouco")) situacao = "pouco";
    else situacao = "ok";
    const na = opcoes.ordem?.get(o.op);
    return {
      op: o.op,
      item: o.item,
      descr: descrDe(o.item),
      cliente: o.cliente,
      estado: o.estado,
      estadoDescr: o.estadoDescr,
      qtd: o.qtd,
      saldoOp: o.saldo,
      inicio: o.inicio,
      diasAberta: idadeDaOp(o, hojeISO),
      antiga: ehAntiga(o),
      centro: na?.centro ?? null,
      posicao: na?.posicao ?? null,
      materiais,
      situacao,
    };
  });

  const conta = (s: SituacaoDaOp) => ops.filter((o) => o.situacao === s).length;
  const resumo: ResumoDaAnalise = {
    ops: ops.length,
    opsComFalta: conta("falta"),
    opsAguardandoCliente: conta("aguarda-cliente"),
    opsAguardando: conta("aguarda-op"),
    opsComPouco: conta("pouco"),
    opsOk: conta("ok"),
    opsJaRequisitaram: conta("ja-requisitou"),
    opsSemEstrutura: conta("sem-estrutura"),
    antigasIgnoradas,
    itens: itens.length,
    itensEmFalta: itens.filter((i) => i.situacao === "falta").length,
    itensSemOp: itens.filter((i) => i.situacao === "sem-op-produtora").length,
    itensComPouco: itens.filter((i) => i.situacao === "pouco").length,
  };

  return { itens, ops, resumo };
}

export type SituacaoDeRisco = "perigo" | "atencao" | "ok" | "sem-consumo" | "silenciado";

export const SITUACAO_DE_RISCO: Record<SituacaoDeRisco, { rotulo: string; explica: string }> = {
  perigo: { rotulo: "vai faltar", explica: `Com consumo nas últimas semanas (ou OP aberta pedindo), o estoque acaba em menos de ${DIAS_DE_PERIGO} dias e nenhuma compra chega antes.` },
  atencao: { rotulo: "atenção", explica: `Acaba em menos de ${DIAS_DE_ATENCAO} dias, ou a compra chega em cima da hora, ou as OPs abertas já alocam mais do que há, ou o item está zerado sem consumo recente.` },
  ok: { rotulo: "ok", explica: `Cobertura acima de ${DIAS_DE_ATENCAO} dias no consumo das últimas semanas.` },
  "sem-consumo": { rotulo: "sem consumo recente", explica: "Nada requisitado nas janelas de consumo: não dá para dizer quando acaba." },
  silenciado: { rotulo: "aviso desligado", explica: "O PCP marcou este material: sem compra recorrente, descontinuado ou usado só na falta do nosso. A falta dele não é risco, é decisão. Fica aqui, com o motivo, e o aviso pode ser religado." },
};

export type RegraDeMaterial = "sem-compra-recorrente" | "descontinuado" | "so-na-falta";

export const REGRA_DE_MATERIAL: Record<RegraDeMaterial, { rotulo: string; explica: string }> = {

  "sem-compra-recorrente": { rotulo: "sem compra recorrente (não controlar)", explica: "Compra-se só quando alguém pede. Estoque baixo é o normal deste item." },
  descontinuado: { rotulo: "saiu de linha (descontinuado)", explica: "Não se compra mais. O que há em estoque é o que resta." },
  "so-na-falta": { rotulo: "só na falta do nosso", explica: "Material de concorrente, usado só quando o nosso falta. O ideal é nem usar." },
};

export interface RegraDoItem {
  id: string;
  item: string;
  descr: string | null;
  regra: RegraDeMaterial;
  observacao: string | null;
}

export interface ItemEmRisco {
  item: string;
  descr: string;
  un: string;
  categoria: Categoria;
  saldo: number;
  porDeposito: { dep: string; qtd: number }[];
  terceiros: number;

  disponivel: number;

  alocado: number;
  opsAlocando: number;
  consumoDiario: number;
  origemDoConsumo: "recente" | "longa" | null;

  diasDeCobertura: number | null;
  acabaEm: string | null;
  compras: CompraDeItem[];
  aCaminho: number;
  proximaChegada: string | null;

  chegaATempo: boolean | null;
  quantSegur: number | null;
  situacao: SituacaoDeRisco;

  regra: RegraDoItem | null;

  situacaoSemRegra: SituacaoDeRisco;

  doCliente: boolean;
}

export interface OpcoesDoRisco {
  hoje: Date;

  categorias?: Categoria[];
  diasParaAntiga?: number;

  regras?: RegraDoItem[];
}

export function analisarRisco(base: BaseDeMateriais, opcoes: OpcoesDoRisco): ItemEmRisco[] {
  const hojeISO = isoLocal(opcoes.hoje);
  const categorias = new Set(opcoes.categorias ?? CATEGORIAS_CRITICAS);
  const diasParaAntiga = opcoes.diasParaAntiga ?? DIAS_PARA_OP_ANTIGA;

  const abertas = base.ops.filter((o) => (idadeDaOp(o, hojeISO) ?? 0) <= diasParaAntiga);
  const necessidades = necessidadesPorOp(base, abertas);
  const alocadoPorItem = new Map<string, { qtd: number; ops: number }>();
  for (const daOp of necessidades.values()) {
    for (const [item, n] of daOp) {
      if (n.restante <= 0) continue;
      const a = alocadoPorItem.get(item) ?? { qtd: 0, ops: 0 };
      a.qtd += n.restante;
      a.ops += 1;
      alocadoPorItem.set(item, a);
    }
  }

  const saldosPorItem = porItem(base.saldos);
  const terceirosPorItem = new Map(base.terceiros.map((t) => [t.item, t.qtd]));
  const consumoLongo = new Map(base.consumo.map((c) => [c.item, c.qtd]));
  const consumoRecente = new Map(base.consumoRecente.map((c) => [c.item, c.qtd]));
  const comprasPorItem = porItem(base.compras);
  const parametroPorItem = new Map(base.parametros.map((p) => [p.item, p]));
  const regraPorItem = new Map((opcoes.regras ?? []).map((r) => [r.item.trim().toUpperCase(), r]));

  const fora: ItemEmRisco[] = [];
  for (const cad of base.itens) {
    if (cad.fabricado) continue;
    const categoria = categoriaDoItem(cad);
    if (!categorias.has(categoria)) continue;
    const item = cad.item;
    const porDeposito = (saldosPorItem.get(item) ?? []).map((s) => ({ dep: s.dep, qtd: arred(s.qtd, 2) })).sort((a, b) => b.qtd - a.qtd);
    const saldo = somar(porDeposito.map((d) => d.qtd));
    const terceiros = terceirosPorItem.get(item) ?? 0;
    const alocado = alocadoPorItem.get(item) ?? { qtd: 0, ops: 0 };
    const recente = consumoRecente.get(item) ?? 0;
    const longo = consumoLongo.get(item) ?? 0;
    const compras = [...(comprasPorItem.get(item) ?? [])].sort((a, b) => (a.chegadaPrevista ?? a.entrega ?? "9999").localeCompare(b.chegadaPrevista ?? b.entrega ?? "9999"));

    if (saldo === 0 && terceiros === 0 && recente === 0 && longo === 0 && alocado.qtd === 0 && compras.length === 0) continue;

    const origemDoConsumo: ItemEmRisco["origemDoConsumo"] = recente > 0 ? "recente" : longo > 0 ? "longa" : null;
    const consumoDiario = recente > 0 ? recente / base.diasDeConsumoRecente : longo > 0 ? longo / base.diasDeConsumo : 0;
    const disponivel = saldo + terceiros;
    const diasDeCobertura = consumoDiario > 0 ? disponivel / consumoDiario : null;
    const acabaEm = diasDeCobertura === null ? null : somarDias(opcoes.hoje, diasDeCobertura);
    const aCaminho = somar(compras.map((c) => c.saldo));
    const proximaChegada = compras[0] ? compras[0].chegadaPrevista ?? compras[0].entrega : null;
    const chegaATempo = proximaChegada && acabaEm ? proximaChegada <= acabaEm : null;
    const quantSegur = parametroPorItem.get(item)?.quantSegur ?? null;

    const temSinalRecente = origemDoConsumo === "recente" || alocado.qtd > 0;
    let situacaoSemRegra: SituacaoDeRisco;
    if (diasDeCobertura === null) situacaoSemRegra = "sem-consumo";
    else if (diasDeCobertura < DIAS_DE_PERIGO && !chegaATempo && temSinalRecente) situacaoSemRegra = "perigo";
    else if (diasDeCobertura < DIAS_DE_ATENCAO || alocado.qtd > disponivel || (quantSegur !== null && disponivel < quantSegur)) situacaoSemRegra = "atencao";
    else situacaoSemRegra = "ok";

    const regra = regraPorItem.get(item.trim().toUpperCase()) ?? null;
    const situacao: SituacaoDeRisco = regra ? "silenciado" : situacaoSemRegra;

    fora.push({
      item,
      descr: cad.descr,
      un: cad.un,
      categoria,
      saldo: arred(saldo, 2),
      porDeposito,
      terceiros: arred(terceiros, 2),
      disponivel: arred(disponivel, 2),
      alocado: arred(alocado.qtd, 2),
      opsAlocando: alocado.ops,
      consumoDiario: arred(consumoDiario, 3),
      origemDoConsumo,
      diasDeCobertura: diasDeCobertura === null ? null : arred(diasDeCobertura, 0),
      acabaEm,
      compras,
      aCaminho: arred(aCaminho, 2),
      proximaChegada,
      chegaATempo,
      quantSegur,
      situacao,
      regra,
      situacaoSemRegra,
      doCliente: ehMaterialDoCliente(cad.descr),
    });
  }

  const ordem: Record<SituacaoDeRisco, number> = { perigo: 0, atencao: 1, ok: 2, "sem-consumo": 3, silenciado: 4 };
  return fora.sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || (a.diasDeCobertura ?? 1e9) - (b.diasDeCobertura ?? 1e9) || a.descr.localeCompare(b.descr));
}

export type PoliticaDaZincagem = "regulador" | "sob-pedido" | "analisar";

export const POLITICA: Record<PoliticaDaZincagem, { rotulo: string; explica: string }> = {
  regulador: { rotulo: "estoque regulador", explica: "Manter sempre pronta: quando saldo + OPs abertas ficam abaixo do regulador, emitir tonéis." },
  "sob-pedido": { rotulo: "só o solicitado", explica: "Não se mantém estoque; emite quando alguém pede." },
  analisar: { rotulo: "analisar", explica: "Ainda sem decisão de regulador; acompanha o consumo." },
};

export interface ZincagemTransparente {
  id: string;
  item: string;
  nome: string;

  tonelKg: number | null;
  estoqueReguladorKg: number | null;
  politica: PoliticaDaZincagem;
  ativo: boolean;
  observacao: string | null;

  diasDeEstoque?: number | null;
}

export type SituacaoDaZincagem = "emitir" | "ok" | "sob-pedido" | "analisar" | "sem-regulador";

export const SITUACAO_DA_ZINCAGEM: Record<SituacaoDaZincagem, { rotulo: string; explica: string }> = {
  emitir: { rotulo: "emitir OP", explica: "Saldo + OPs de pintura abertas abaixo do estoque regulador." },
  ok: { rotulo: "ok", explica: "Saldo + OPs abertas cobrem o regulador." },
  "sob-pedido": { rotulo: "só o solicitado", explica: "Sem regulador de propósito; mostra saldo e OPs." },
  analisar: { rotulo: "analisar", explica: "Sem regulador ainda; olhe o consumo." },
  "sem-regulador": { rotulo: "sem regulador", explica: "Política de regulador sem valor ou sem tonel: cadastre." },
};

export const DIAS_DE_ESTOQUE_DA_ZINCAGEM = 9;

export const SEMANAS_RECENTES_DA_ZINCAGEM = 4;

export const SEMANAS_DE_COMPARACAO_DA_ZINCAGEM = 8;

export const LIMIAR_DA_TENDENCIA = 0.3;

export const SEMANAS_PARA_RECORRENTE = 8;

export const FRACAO_DO_TONEL_POR_MES = 0.5;

export const DIVERGENCIA_DO_REGULADOR = 0.3;

export const SEMANAS_DE_ZINCAGEM_NOVA = 26;

export const SEMANAS_PARA_ACOMPANHAR = 4;

export const SEMANAS_LIDAS_DA_ZINCAGEM = 60;

export const FRACAO_DA_SEMANA_TRABALHADA = 0.3;

export type TendenciaDaZincagem = "subindo" | "caindo" | "estavel" | "parada";

export const TENDENCIA_DA_ZINCAGEM: Record<TendenciaDaZincagem, { rotulo: string; explica: string }> = {
  subindo: { rotulo: "subindo", explica: "As 4 últimas semanas trabalhadas consumiram 30% ou mais acima das 8 anteriores: o alvo segue o ritmo de agora, para não faltar." },
  caindo: { rotulo: "caindo", explica: "As 4 últimas semanas trabalhadas consumiram 30% ou mais abaixo das 8 anteriores: o alvo segue o ritmo de agora, para não pesar pintura que está saindo de uso." },
  estavel: { rotulo: "estável", explica: "As 4 últimas semanas trabalhadas ficaram perto das 8 anteriores: o alvo usa a média das 8 últimas, que oscila menos." },
  parada: { rotulo: "parada", explica: "Nenhum consumo nas 13 últimas semanas trabalhadas." },
};

export function semanasTrabalhadas(base: BaseDeMateriais): boolean[] {
  const total: number[] = Array(SEMANAS_LIDAS_DA_ZINCAGEM).fill(0);
  for (const c of base.consumoSemanal ?? []) if (c.semana >= 0 && c.semana < SEMANAS_LIDAS_DA_ZINCAGEM) total[c.semana] += c.qtd;
  return total.map((t, i) => {
    const normal = mediana(total.slice(Math.max(0, i - 6), Math.min(SEMANAS_LIDAS_DA_ZINCAGEM, i + 7))) ?? 0;
    return normal > 0 && t >= FRACAO_DA_SEMANA_TRABALHADA * normal;
  });
}

export interface SemanaDoRitmo {

  semana: number;
  kg: number;
  papel: "recente" | "anterior" | "parada" | "fora";
}

export interface RitmoDaZincagem {

  semanas13: number;
  semanas26: number;

  recente: number;

  anterior: number;

  media8: number;

  anoPassado: number;

  variacao: number | null;

  variacaoAno: number | null;
  tendencia: TendenciaDaZincagem;

  nova: boolean;

  referencia: number;
  origem: "4 semanas" | "8 semanas";

  semanasParadas: number;

  grafico: SemanaDoRitmo[];
}

export function ritmoDaZincagem(semanas: readonly number[], trabalhadas?: readonly boolean[]): RitmoDaZincagem {
  const w = (i: number) => Math.max(0, semanas[i] ?? 0);
  const conta = (i: number) => !trabalhadas || trabalhadas[i] !== false;

  const ativas: number[] = [];
  for (let i = 0; i < 52; i++) if (conta(i)) ativas.push(i);
  const recentes = ativas.slice(0, SEMANAS_RECENTES_DA_ZINCAGEM);
  const anteriores = ativas.slice(SEMANAS_RECENTES_DA_ZINCAGEM, SEMANAS_RECENTES_DA_ZINCAGEM + SEMANAS_DE_COMPARACAO_DA_ZINCAGEM);
  const porDia = (xs: number[]) => (xs.length ? xs.reduce((t, i) => t + w(i), 0) / (xs.length * 7) : 0);
  const recente = porDia(recentes);
  const anterior = porDia(anteriores);
  const media8 = porDia(ativas.slice(0, 8));
  const com = (xs: number[]) => xs.filter((i) => w(i) > 0.01).length;
  const semanas13 = com(ativas.slice(0, 13));
  const semanas26 = com(ativas.slice(0, 26));

  let primeira = -1;
  for (let i = 0; i < SEMANAS_LIDAS_DA_ZINCAGEM; i++) if (w(i) > 0.01) primeira = i;
  const nova = semanas13 > 0 && primeira >= 0 && primeira <= (ativas[SEMANAS_DE_ZINCAGEM_NOVA - 1] ?? 51);
  let tendencia: TendenciaDaZincagem;
  let variacao: number | null = null;
  if (semanas13 === 0) tendencia = "parada";
  else if (anterior <= 0) tendencia = recente > 0 ? "subindo" : "estavel";
  else {
    variacao = recente / anterior - 1;
    tendencia = variacao >= LIMIAR_DA_TENDENCIA ? "subindo" : variacao <= -LIMIAR_DA_TENDENCIA ? "caindo" : "estavel";
  }
  const seguirAgora = tendencia === "subindo" || tendencia === "caindo";
  const referencia = seguirAgora ? recente : media8;

  const anoPassado = porDia((seguirAgora ? recentes : ativas.slice(0, 8)).map((i) => i + 52).filter((i) => i < SEMANAS_LIDAS_DA_ZINCAGEM && conta(i)));
  const ate = Math.min(19, Math.max(11, anteriores[anteriores.length - 1] ?? 0));
  const grafico: SemanaDoRitmo[] = [];
  for (let i = ate; i >= 0; i--)
    grafico.push({ semana: i, kg: arred(w(i), 1), papel: !conta(i) ? "parada" : recentes.includes(i) ? "recente" : anteriores.includes(i) ? "anterior" : "fora" });
  return {
    semanas13,
    semanas26,
    recente: arred(recente, 2),
    anterior: arred(anterior, 2),
    media8: arred(media8, 2),
    anoPassado: arred(anoPassado, 2),
    variacao: variacao === null ? null : arred(variacao, 3),
    variacaoAno: anoPassado > 0 ? arred(referencia / anoPassado - 1, 3) : null,
    tendencia,
    nova,
    referencia: arred(referencia, 2),
    origem: seguirAgora ? "4 semanas" : "8 semanas",
    semanasParadas: grafico.filter((g) => g.papel === "parada").length,
    grafico,
  };
}

export function mudouDeRitmo(r: RitmoDaZincagem | null, tonel: number | null = null): boolean {
  if (!r || (r.tendencia !== "subindo" && r.tendencia !== "caindo")) return false;
  return r.semanas13 >= SEMANAS_PARA_ACOMPANHAR && Math.abs(r.recente - r.anterior) * 30 >= FRACAO_DO_TONEL_POR_MES * (tonel ?? 165);
}

export function tonelPraticado(tamanhos: readonly { kg: number; ops: number }[], tonelCadastro: number | null): number | null {
  const reais = tamanhos.filter((t) => t.kg >= 50);
  const total = reais.reduce((s, t) => s + t.ops, 0);
  if (total < 5) return tonelCadastro;
  const doCadastro = tonelCadastro ? reais.filter((t) => Math.abs(t.kg - tonelCadastro) <= 1).reduce((s, t) => s + t.ops, 0) : 0;
  if (tonelCadastro && doCadastro / total >= 0.25) return tonelCadastro;
  const comum = [...reais].sort((a, b) => b.ops - a.ops || b.kg - a.kg)[0];
  return comum.ops / total >= 0.25 ? comum.kg : tonelCadastro;
}

export interface SugestaoDaZincagem {
  politica: PoliticaDaZincagem | "sair";
  reguladorKg: number | null;
  tonelKg: number | null;
  motivo: string;
}

const kgDia = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} kg/dia`;
const kgs = (n: number | null) => (n === null ? "sem valor" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kg`);

export const PESA_NO_DIA = /PESAR\s+(SOMENTE\s+|S[OÓ]\s+)?(NO\s+DIA|UM\s+DIA|DIA\s+ANTE|NA\s+V[EÉ]SPERA)/i;

const ehReaproveitamento = (textos: string, item: string) => /(^|[^A-Z])LCR\b/i.test(textos) || item.toUpperCase().startsWith("5000004");

export function sugestaoDaZincagem(textos: string, item: string, ritmo: RitmoDaZincagem, tonel: number | null, dias: number = DIAS_DE_ESTOQUE_DA_ZINCAGEM): SugestaoDaZincagem {
  const t = tonel ?? 165;
  if (ritmo.semanas13 === 0 && ritmo.semanas26 === 0) return { politica: "sair", reguladorKg: null, tonelKg: tonel, motivo: "Nenhum consumo em 26 semanas trabalhadas: sai do controle." };
  if (PESA_NO_DIA.test(textos)) return { politica: "sob-pedido", reguladorKg: null, tonelKg: tonel, motivo: "Pesa só no dia (ou na véspera) da produção: não se guarda pronta." };
  if (ehReaproveitamento(textos, item))
    return { politica: "analisar", reguladorKg: null, tonelKg: tonel, motivo: `Pintura de reaproveitamento: a produção depende da sobra. Consome ${kgDia(ritmo.referencia)}; o PCP decide se mantém regulador.` };
  if (ritmo.semanas13 === 0)
    return { politica: "sob-pedido", reguladorKg: null, tonelKg: tonel, motivo: "Sem consumo nas 13 últimas semanas trabalhadas (consumiu antes): só o solicitado; sai do controle se completar 26." };
  if (ritmo.semanas13 >= SEMANAS_PARA_RECORRENTE) {
    if (ritmo.referencia <= 0)
      return { politica: "sob-pedido", reguladorKg: null, tonelKg: tonel, motivo: `Parou nas 4 últimas semanas trabalhadas (antes, ${kgDia(ritmo.anterior)}): só o solicitado até voltar a girar.` };
    if (ritmo.referencia * 30 >= FRACAO_DO_TONEL_POR_MES * t) {
      const kg = Math.ceil((dias * ritmo.referencia) / 5) * 5;
      const sentido = ritmo.tendencia === "subindo" || ritmo.tendencia === "caindo" ? `, ${TENDENCIA_DA_ZINCAGEM[ritmo.tendencia].rotulo}` : "";
      return {
        politica: "regulador",
        reguladorKg: kg,
        tonelKg: tonel,
        motivo: `Uso recorrente (${ritmo.semanas13} de 13 semanas): ${dias.toLocaleString("pt-BR")} dias${dias !== DIAS_DE_ESTOQUE_DA_ZINCAGEM ? " (desta pintura)" : ""} × ${kgDia(ritmo.referencia)} (${ritmo.origem}${sentido}).`,
      };
    }
    return { politica: "sob-pedido", reguladorKg: null, tonelKg: tonel, motivo: `Uso recorrente, mas pequeno (${kgDia(ritmo.referencia)}): menos de meio tonel por mês, o tonel ficaria parado.` };
  }
  if (ritmo.nova && ritmo.semanas13 >= SEMANAS_PARA_ACOMPANHAR && ritmo.referencia * 30 >= FRACAO_DO_TONEL_POR_MES * t)
    return { politica: "analisar", reguladorKg: null, tonelKg: tonel, motivo: `Pintura nova girando (${ritmo.semanas13} de 13 semanas, ${kgDia(ritmo.referencia)}): acompanhar antes de manter regulador.` };
  if (ritmo.nova) return { politica: "sob-pedido", reguladorKg: null, tonelKg: tonel, motivo: `Pintura nova ainda em teste (${ritmo.semanas13} de 13 semanas, ${kgDia(ritmo.referencia)}): só o solicitado.` };
  return { politica: "sob-pedido", reguladorKg: null, tonelKg: tonel, motivo: `Uso esporádico (${ritmo.semanas13} de 13 semanas com consumo).` };
}

export interface MudancaDaZincagem {
  politica: PoliticaDaZincagem;
  estoqueReguladorKg: number | null;
  tonelKg: number | null;
  ativo: boolean;

  resumo: string;
}

export function mudancaSugerida(pintura: ZincagemTransparente, s: SugestaoDaZincagem | null, tolerancia: number = DIVERGENCIA_DO_REGULADOR): MudancaDaZincagem | null {
  if (!s) return null;
  if (s.politica === "sair")
    return pintura.ativo ? { politica: pintura.politica, estoqueReguladorKg: pintura.estoqueReguladorKg, tonelKg: pintura.tonelKg, ativo: false, resumo: "sai do controle (fica inativa)" } : null;
  const partes: string[] = [];
  let reg = pintura.estoqueReguladorKg;
  let tonel = pintura.tonelKg;
  if (s.politica !== pintura.politica) partes.push(`${POLITICA[pintura.politica].rotulo} → ${POLITICA[s.politica].rotulo}`);
  if (s.politica === "regulador" && s.reguladorKg !== null) {
    const r = pintura.estoqueReguladorKg;
    const longe = !r || r <= 0 || Math.abs(r / s.reguladorKg - 1) > tolerancia;
    if ((s.politica !== pintura.politica || longe) && r !== s.reguladorKg) {
      partes.push(`regulador ${kgs(r)} → ${kgs(s.reguladorKg)}`);
      reg = s.reguladorKg;
    }
  } else if (s.politica !== "regulador" && pintura.estoqueReguladorKg !== null) reg = null;

  if (s.politica === "regulador" && s.tonelKg !== null && pintura.tonelKg !== s.tonelKg) {
    partes.push(`tonel ${kgs(pintura.tonelKg)} → ${kgs(s.tonelKg)}`);
    tonel = s.tonelKg;
  }
  return partes.length ? { politica: s.politica, estoqueReguladorKg: reg, tonelKg: tonel, ativo: true, resumo: partes.join(" · ") } : null;
}

export function semanasPorItem(base: BaseDeMateriais): Map<string, number[]> {
  const m = new Map<string, number[]>();
  for (const c of base.consumoSemanal ?? []) {
    if (c.semana < 0 || c.semana >= SEMANAS_LIDAS_DA_ZINCAGEM) continue;
    const it = c.item.toUpperCase();
    const v = m.get(it) ?? Array(SEMANAS_LIDAS_DA_ZINCAGEM).fill(0);
    v[c.semana] += c.qtd;
    m.set(it, v);
  }
  return m;
}

export function tamanhosPorItem(base: BaseDeMateriais): Map<string, { kg: number; ops: number }[]> {
  const m = new Map<string, { kg: number; ops: number }[]>();
  for (const t of base.tamanhosDeOp ?? []) m.set(t.item.toUpperCase(), [...(m.get(t.item.toUpperCase()) ?? []), { kg: t.kg, ops: t.ops }]);
  return m;
}

export function ritmoESugestao(
  base: BaseDeMateriais,
  item: string,
  textos: string,
  tonelCadastro: number | null,
  pre?: { semanas: Map<string, number[]>; tamanhos: Map<string, { kg: number; ops: number }[]>; trabalhadas: boolean[] },

  dias?: number | null
): { ritmo: RitmoDaZincagem | null; sugestao: SugestaoDaZincagem | null } {
  if (!base.consumoSemanal) return { ritmo: null, sugestao: null };
  const it = item.toUpperCase();
  const semanas = pre?.semanas ?? semanasPorItem(base);
  const tamanhos = pre?.tamanhos ?? tamanhosPorItem(base);
  const trabalhadas = pre?.trabalhadas ?? semanasTrabalhadas(base);
  const ritmo = ritmoDaZincagem(semanas.get(it) ?? [], trabalhadas);
  return { ritmo, sugestao: sugestaoDaZincagem(textos, it, ritmo, tonelPraticado(tamanhos.get(it) ?? [], tonelCadastro), dias && dias > 0 ? dias : DIAS_DE_ESTOQUE_DA_ZINCAGEM) };
}

export function preparoDoRitmo(base: BaseDeMateriais) {
  return { semanas: semanasPorItem(base), tamanhos: tamanhosPorItem(base), trabalhadas: semanasTrabalhadas(base) };
}

export interface ZincagemAnalisada {
  pintura: ZincagemTransparente;
  descrErp: string | null;
  saldo: number;
  porDeposito: { dep: string; qtd: number }[];

  alocado: number;
  opsAbertas: OpAberta[];
  aProduzir: number;
  consumoNaJanela: number;
  consumoDiario: number;
  origemDoConsumo: "recente" | "longa" | null;

  diasDeCobertura: number | null;

  reguladorEmDias: number | null;

  posicao: number | null;
  toneisAEmitir: number | null;
  kgAEmitir: number | null;
  situacao: SituacaoDaZincagem;

  aviso: "rever-regulador" | "rever-politica" | null;

  ritmo: RitmoDaZincagem | null;

  sugestao: SugestaoDaZincagem | null;

  divergencia: number | null;

  mudanca: MudancaDaZincagem | null;

  alocadoAcimaDoSaldo: number | null;

  opsDaZincagem: OpDaZincagem[];

  opsParadas: number;

  opsApagadas: string[];

  historico: { mes: string; qtd: number; parcial: boolean }[];

  mediaMensal: number | null;
}

export interface OpDaZincagem extends OpAberta {

  dias: number | null;
  parada: boolean;

  foraDaConta: boolean;
}

export function mesesAte(hoje: Date, n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

export function analisarZincagens(pinturas: ZincagemTransparente[], base: BaseDeMateriais, hoje: Date): ZincagemAnalisada[] {
  const hojeISO = isoLocal(hoje);
  const cadastro = new Map(base.itens.map((i) => [i.item, i]));
  const saldosPorItem = porItem(base.saldos);
  const consumoLongo = new Map(base.consumo.map((c) => [c.item, c.qtd]));
  const consumoRecente = new Map(base.consumoRecente.map((c) => [c.item, c.qtd]));
  const abertas = base.ops.filter((o) => (idadeDaOp(o, hojeISO) ?? 0) <= DIAS_PARA_OP_ANTIGA);
  const necessidades = necessidadesPorOp(base, abertas);
  const alocadoPorItem = new Map<string, number>();
  for (const daOp of necessidades.values()) for (const [item, n] of daOp) alocadoPorItem.set(item, (alocadoPorItem.get(item) ?? 0) + n.restante);

  const comReserva = base.opsDeZincagemComReserva ? new Set(base.opsDeZincagemComReserva) : null;
  const itensDaLista = new Set(pinturas.map((l) => l.item.toUpperCase()));
  const apagada = (o: OpAberta) => !!comReserva && itensDaLista.has(o.item.toUpperCase()) && !comReserva.has(o.op.replace(/\D/g, ""));
  const apagadasPorItem = porItem(base.ops.filter((o) => o.saldo > 0 && apagada(o)));
  const opsPorItem = porItem(abertas.filter((o) => o.saldo > 0 && !apagada(o)));
  const todasAsOpsPorItem = porItem(base.ops.filter((o) => o.saldo > 0 && !apagada(o)));
  const preparo = preparoDoRitmo(base);
  const meses = mesesAte(hoje, MESES_DO_HISTORICO);
  const mesAtual = meses[meses.length - 1];
  const mensalPorItem = new Map<string, Map<string, number>>();
  for (const c of base.consumoMensal ?? []) {
    const it = c.item.toUpperCase();
    const m = mensalPorItem.get(it) ?? new Map<string, number>();
    m.set(c.mes, (m.get(c.mes) ?? 0) + c.qtd);
    mensalPorItem.set(it, m);
  }

  return pinturas
    .filter((l) => l.ativo)
    .map((pintura) => {
      const item = pintura.item.toUpperCase();
      const porDeposito = (saldosPorItem.get(item) ?? []).map((s) => ({ dep: s.dep, qtd: arred(s.qtd, 2) })).sort((a, b) => b.qtd - a.qtd);
      const saldo = somar(porDeposito.map((d) => d.qtd));
      const alocado = alocadoPorItem.get(item) ?? 0;
      const opsAbertas = [...(opsPorItem.get(item) ?? [])].sort((a, b) => (a.inicio ?? "").localeCompare(b.inicio ?? ""));

      const aProduzir = somar(
        opsAbertas.filter((o) => {
          const d = idadeDaOp(o, hojeISO);
          return d === null || d <= DIAS_PARA_OP_DE_ZINCAGEM_PARADA;
        }).map((o) => o.saldo)
      );
      const recente = consumoRecente.get(item) ?? 0;
      const longo = consumoLongo.get(item) ?? 0;
      const origemDoConsumo: ZincagemAnalisada["origemDoConsumo"] = recente > 0 ? "recente" : longo > 0 ? "longa" : null;
      const consumoNaJanela = recente > 0 ? recente : longo;

      const { ritmo, sugestao } = ritmoESugestao(base, item, `${pintura.nome} · ${cadastro.get(item)?.descr ?? ""} · ${pintura.observacao ?? ""}`, pintura.tonelKg, preparo, pintura.diasDeEstoque);
      const consumoDiario = ritmo ? ritmo.referencia : recente > 0 ? recente / base.diasDeConsumoRecente : longo > 0 ? longo / base.diasDeConsumo : 0;
      const diasDeCobertura = consumoDiario > 0 ? saldo / consumoDiario : null;
      const regulador = pintura.estoqueReguladorKg;
      const reguladorEmDias = consumoDiario > 0 && regulador ? regulador / consumoDiario : null;

      let situacao: SituacaoDaZincagem;
      let posicao: number | null = null;
      let toneisAEmitir: number | null = null;
      let kgAEmitir: number | null = null;
      if (pintura.politica === "sob-pedido") situacao = "sob-pedido";
      else if (pintura.politica === "analisar") situacao = "analisar";
      else if (!regulador || regulador <= 0 || !pintura.tonelKg || pintura.tonelKg <= 0) situacao = "sem-regulador";
      else {
        posicao = saldo + aProduzir - regulador;
        kgAEmitir = Math.max(0, -posicao);
        toneisAEmitir = Math.ceil(kgAEmitir / pintura.tonelKg);
        situacao = toneisAEmitir > 0 ? "emitir" : "ok";
      }
      const divergencia = sugestao?.reguladorKg && regulador && regulador > 0 ? arred(regulador / sugestao.reguladorKg - 1, 3) : null;

      const mudanca = mudancaSugerida(pintura, sugestao);
      const aviso: ZincagemAnalisada["aviso"] = mudanca
        ? mudanca.politica !== pintura.politica || !mudanca.ativo
          ? "rever-politica"
          : "rever-regulador"
        : !ritmo && pintura.politica === "regulador" && regulador && regulador > 0 && diasDeCobertura !== null && diasDeCobertura > DIAS_PARA_REVER_REGULADOR
          ? "rever-regulador"
          : null;
      const alocadoAcimaDoSaldo = alocado > saldo + 0.005 ? arred(alocado - Math.max(saldo, 0), 2) : null;
      const opsDaZincagem: OpDaZincagem[] = [...(todasAsOpsPorItem.get(item) ?? [])]
        .map((o) => {
          const dias = idadeDaOp(o, hojeISO);
          return { ...o, dias, parada: dias !== null && dias > DIAS_PARA_OP_DE_ZINCAGEM_PARADA, foraDaConta: dias !== null && dias > DIAS_PARA_OP_ANTIGA };
        })
        .sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1) || a.op.localeCompare(b.op));
      const mensal = mensalPorItem.get(item);
      const historico = base.consumoMensal ? meses.map((mes) => ({ mes, qtd: arred(mensal?.get(mes) ?? 0, 1), parcial: mes === mesAtual })) : [];
      const fechados = historico.filter((h) => !h.parcial).slice(-MESES_DA_MEDIA);
      const mediaMensal = fechados.length ? arred(somar(fechados.map((h) => h.qtd)) / fechados.length, 1) : null;

      return {
        pintura,
        descrErp: cadastro.get(item)?.descr ?? null,
        saldo: arred(saldo, 2),
        porDeposito,
        alocado: arred(alocado, 2),
        opsAbertas,
        aProduzir: arred(aProduzir, 2),
        consumoNaJanela: arred(consumoNaJanela, 2),
        consumoDiario: arred(consumoDiario, 3),
        origemDoConsumo,
        diasDeCobertura: diasDeCobertura === null ? null : arred(diasDeCobertura, 0),
        reguladorEmDias: reguladorEmDias === null ? null : arred(reguladorEmDias, 0),
        posicao: posicao === null ? null : arred(posicao, 2),
        toneisAEmitir,
        kgAEmitir: kgAEmitir === null ? null : arred(kgAEmitir, 2),
        situacao,
        aviso,
        alocadoAcimaDoSaldo,
        opsDaZincagem,
        opsParadas: opsDaZincagem.filter((o) => o.parada).length,
        opsApagadas: (apagadasPorItem.get(item) ?? []).map((o) => o.op),
        historico,
        mediaMensal,
        ritmo,
        sugestao,
        divergencia,
        mudanca,
      };
    })
    .sort((a, b) => {
      const ordem: Record<SituacaoDaZincagem, number> = { emitir: 0, "sem-regulador": 1, ok: 2, analisar: 3, "sob-pedido": 4 };
      return ordem[a.situacao] - ordem[b.situacao] || (b.toneisAEmitir ?? 0) - (a.toneisAEmitir ?? 0) || a.pintura.nome.localeCompare(b.pintura.nome);
    });
}

const descricoesDaBase = new WeakMap<BaseDeMateriais, Map<string, string>>();
function cadastroDe(base: BaseDeMateriais, item: string): string {
  let m = descricoesDaBase.get(base);
  if (!m) {
    m = new Map(base.itens.map((i) => [i.item.toUpperCase(), i.descr]));
    descricoesDaBase.set(base, m);
  }
  return m.get(item.toUpperCase()) ?? "";
}

export function zincagensDisponiveisParaAdicionar(itens: ItemCadastro[], pinturas: ZincagemTransparente[]): ItemCadastro[] {
  const ja = new Set(pinturas.map((l) => l.item.toUpperCase()));
  return itens
    .filter((i) => /^LC[IR]\b/i.test(i.descr) && !ja.has(i.item) && (i.obsoleto === null || i.obsoleto === 1))
    .sort((a, b) => a.descr.localeCompare(b.descr));
}

export const MESES_PARA_AVALIAR = 3;

export interface ZincagemParaAvaliar {
  cadastro: ItemCadastro;

  consumoNaJanela: number;

  mediaMensal: number;

  mesesComConsumo: number;

  ultimoMes: string | null;
  saldo: number;

  opsDaZincagem: number;

  opsQueUsam: number;
  historico: { mes: string; qtd: number; parcial: boolean }[];
  palpite: "vale" | "pontual";

  ritmo: RitmoDaZincagem | null;
  sugestao: SugestaoDaZincagem | null;
}

export interface ZincagemNaConsulta {
  cadastro: ItemCadastro;

  controlada: boolean;

  consumo12m: number;

  mesesFechados: number;

  mediaMensal: number;

  media3m: number;

  mesesComConsumo: number;
  ultimoMes: string | null;
  saldo: number;
  opsDaZincagem: number;
  opsQueUsam: number;
  historico: { mes: string; qtd: number; parcial: boolean }[];

  ritmo: RitmoDaZincagem | null;
}

export function consultaDasZincagens(base: BaseDeMateriais, pinturas: ZincagemTransparente[], hoje: Date): ZincagemNaConsulta[] {
  const ja = new Set(pinturas.map((l) => l.item.toUpperCase()));

  const meses = mesesAte(hoje, MESES_DO_HISTORICO);
  const mesAtual = meses[meses.length - 1];
  const fechados = meses.slice(0, -1);
  const mensal = new Map<string, Map<string, number>>();
  for (const c of base.consumoMensal ?? []) {
    const it = c.item.toUpperCase();
    const m = mensal.get(it) ?? new Map<string, number>();
    m.set(c.mes, (m.get(c.mes) ?? 0) + c.qtd);
    mensal.set(it, m);
  }
  const saldos = porItem(base.saldos);

  const comReserva = base.opsDeZincagemComReserva ? new Set(base.opsDeZincagemComReserva) : null;
  const opsAbertas = base.ops.filter((o) => o.saldo > 0 && (!comReserva || !/^LC[IR]\b/i.test(cadastroDe(base, o.item)) || comReserva.has(o.op.replace(/\D/g, ""))));
  const paiAberto = new Set(opsAbertas.map((o) => o.op));
  const preparo = preparoDoRitmo(base);
  const out: ZincagemNaConsulta[] = [];
  for (const cadastro of base.itens) {
    const item = cadastro.item.toUpperCase();
    if (!/^LC[IR]\b/i.test(cadastro.descr)) continue;
    const m = mensal.get(item);
    const historico = meses.map((mes) => ({ mes, qtd: arred(m?.get(mes) ?? 0, 1), parcial: mes === mesAtual }));
    const saldo = arred(somar((saldos.get(item) ?? []).map((s) => s.qtd)), 2);
    const opsDaZincagem = opsAbertas.filter((o) => o.item.toUpperCase() === item).length;
    const opsQueUsam = new Set(base.necessidades.filter((n) => n.item.toUpperCase() === item && paiAberto.has(n.op)).map((n) => n.op)).size;
    const consumo12m = somar(meses.map((mes) => m?.get(mes) ?? 0));
    if (consumo12m <= 0 && saldo <= 0 && opsDaZincagem === 0 && opsQueUsam === 0 && !ja.has(item)) continue;
    const comConsumo = historico.filter((h) => h.qtd > 0);
    out.push({
      cadastro,
      controlada: ja.has(item),
      consumo12m: arred(consumo12m, 1),
      mesesFechados: fechados.length,
      mediaMensal: arred(somar(fechados.map((mes) => m?.get(mes) ?? 0)) / fechados.length, 1),
      media3m: arred(somar(fechados.slice(-3).map((mes) => m?.get(mes) ?? 0)) / 3, 1),
      mesesComConsumo: fechados.filter((mes) => (m?.get(mes) ?? 0) > 0).length,
      ultimoMes: comConsumo.length ? comConsumo[comConsumo.length - 1].mes : null,
      saldo,
      opsDaZincagem,
      opsQueUsam,
      historico,
      ritmo: ritmoESugestao(base, item, cadastro.descr, null, preparo).ritmo,
    });
  }
  return out.sort((a, b) => b.consumo12m - a.consumo12m || a.cadastro.descr.localeCompare(b.cadastro.descr));
}

export function zincagensParaAvaliar(base: BaseDeMateriais, pinturas: ZincagemTransparente[], hoje: Date): ZincagemParaAvaliar[] {
  const ja = new Set(pinturas.map((l) => l.item.toUpperCase()));
  const meses = mesesAte(hoje, MESES_DO_HISTORICO);
  const mesAtual = meses[meses.length - 1];
  const janela = meses.slice(-(MESES_PARA_AVALIAR + 1));
  const fechados = janela.slice(0, -1);
  const mensal = new Map<string, Map<string, number>>();
  for (const c of base.consumoMensal ?? []) {
    const it = c.item.toUpperCase();
    const m = mensal.get(it) ?? new Map<string, number>();
    m.set(c.mes, (m.get(c.mes) ?? 0) + c.qtd);
    mensal.set(it, m);
  }
  const saldos = porItem(base.saldos);

  const comReserva = base.opsDeZincagemComReserva ? new Set(base.opsDeZincagemComReserva) : null;
  const opsAbertas = base.ops.filter((o) => o.saldo > 0 && (!comReserva || !/^LC[IR]\b/i.test(cadastroDe(base, o.item)) || comReserva.has(o.op.replace(/\D/g, ""))));
  const paiAberto = new Set(opsAbertas.map((o) => o.op));
  const preparo = preparoDoRitmo(base);
  const out: ZincagemParaAvaliar[] = [];
  for (const cadastro of base.itens) {
    const item = cadastro.item.toUpperCase();
    if (!/^LC[IR]\b/i.test(cadastro.descr) || ja.has(item)) continue;
    const m = mensal.get(item);
    const historico = meses.map((mes) => ({ mes, qtd: arred(m?.get(mes) ?? 0, 1), parcial: mes === mesAtual }));
    const naJanela = somar(janela.map((mes) => m?.get(mes) ?? 0));
    if (naJanela <= 0) continue;
    const mesesComConsumo = fechados.filter((mes) => (m?.get(mes) ?? 0) > 0).length;
    const opsDaZincagem = opsAbertas.filter((o) => o.item.toUpperCase() === item).length;
    const opsQueUsam = new Set(base.necessidades.filter((n) => n.item.toUpperCase() === item && paiAberto.has(n.op)).map((n) => n.op)).size;
    const comConsumo = historico.filter((h) => h.qtd > 0);
    const { ritmo, sugestao } = ritmoESugestao(base, item, cadastro.descr, null, preparo);
    out.push({
      cadastro,
      ritmo,
      sugestao,
      consumoNaJanela: arred(naJanela, 1),
      mediaMensal: arred(somar(fechados.map((mes) => m?.get(mes) ?? 0)) / fechados.length, 1),
      mesesComConsumo,
      ultimoMes: comConsumo.length ? comConsumo[comConsumo.length - 1].mes : null,
      saldo: arred(somar((saldos.get(item) ?? []).map((s) => s.qtd)), 2),
      opsDaZincagem,
      opsQueUsam,
      historico,

      palpite: sugestao ? (sugestao.politica === "regulador" || sugestao.politica === "analisar" ? "vale" : "pontual") : mesesComConsumo >= 2 || opsDaZincagem > 0 ? "vale" : "pontual",
    });
  }
  return out.sort((a, b) => (a.palpite === b.palpite ? 0 : a.palpite === "vale" ? -1 : 1) || b.consumoNaJanela - a.consumoNaJanela);
}

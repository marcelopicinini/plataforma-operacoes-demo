import { REGRA_PADRAO, tetoDaOp, type Teto } from "@/lib/comercial/tolerancia";
import {
  analisarMateriais,
  categoriaDoItem,
  type BaseDeMateriais,
  type Categoria,
  type CompraDeItem,
  type ItemCadastro,
  type NecessidadeDaOp,
  type OpAberta,
  type SituacaoDoItem,
} from "@/lib/materiais/regua";
import { formatarDiaSemana, formatarHora } from "./calendario";
import type { CorteDoDia } from "./estimativa";
import { formatarDuracao } from "./estimativa";
import { JORNADA_PADRAO } from "./jornada";
import type { ItemProgramacao, MaquinaProgramacao } from "./parse";
import { planoDaFabrica } from "./plano";
import { prazoPeloPlano } from "./prazoDoPlano";
import { HORAS_ENVELHECENDO, HORAS_VELHO } from "./idade";
import { jornadaUtilMin, VEL_REVISAO_FINAL } from "./roteiro";
import type { EtapaDoRoteiro, FonteDoRoteiro } from "./roteiroDoItem";
import { simularUrgencia, type OpAfetada } from "./simulacao";
import { proximoDiaUtil } from "./sugerirEntrega";
import type { ConfigMaquina } from "./useParametros";

export const OP_DA_PROMESSA = "PROMESSA";

export const HORAS_DE_PREPARO_IDEAL = 8;

export const CATEGORIAS_DA_PROMESSA: Categoria[] = ["base", "suporte", "chapa", "quimico"];

const DIA_MS = 86_400_000;
const meiaNoite = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const somarDias = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const p2 = (n: number) => String(n).padStart(2, "0");

export const diaLocal = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const ddmm = (d: Date) => `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
const quando = (d: Date) => `${formatarDiaSemana(d)} ${formatarHora(d)}`;
const num = (n: number, casas = 0) => n.toLocaleString("pt-BR", { maximumFractionDigits: casas });

export type DiaSemExpedicao = (iso: string) => string | null;

const ehDiaDeExpedicao = (d: Date, naoUtil?: DiaSemExpedicao) => d.getDay() !== 0 && d.getDay() !== 6 && !naoUtil?.(diaLocal(d));

export function entregaAoCliente(fimComRevisao: Date, naoUtil?: DiaSemExpedicao): { data: Date; pulos: string[] } {
  return proximoDiaUtil(somarDias(fimComRevisao, 1), naoUtil);
}

export function limiteDoFim(desejada: Date, naoUtil?: DiaSemExpedicao): Date {
  let d = meiaNoite(desejada);
  for (let i = 0; i < 60 && !ehDiaDeExpedicao(d, naoUtil); i++) d = somarDias(d, -1);
  const vespera = somarDias(d, -1);
  return new Date(vespera.getFullYear(), vespera.getMonth(), vespera.getDate(), 23, 59, 59, 999);
}

export function diasUteisEntre(de: Date, ate: Date, naoUtil?: DiaSemExpedicao): number {
  const a = meiaNoite(de);
  const b = meiaNoite(ate);
  if (a.getTime() === b.getTime()) return 0;
  const sinal = b > a ? 1 : -1;
  let n = 0;
  for (let d = somarDias(a, sinal), i = 0; i < 800; d = somarDias(d, sinal), i++) {
    if (ehDiaDeExpedicao(d, naoUtil)) n++;
    if (d.getTime() === b.getTime()) break;
  }
  return sinal * n;
}

export function comOpVirtual(
  maquinas: readonly MaquinaProgramacao[],
  etapas: readonly EtapaDoRoteiro[],
  item: { descricao: string },
  pecas: number,
  dataDesejada: Date | null,
  descricaoDoCentro: (centro: string) => string = (c) => c
): MaquinaProgramacao[] {
  const linha = (e: EtapaDoRoteiro): ItemProgramacao => ({
    cliente: "",
    op: OP_DA_PROMESSA,
    seq: String(e.seq),
    dtTermino: dataDesejada ? ddmm(dataDesejada) : "",
    item: item.descricao,
    ferramenta: e.ferramenta,
    referencia: "",
    qtdPrev: pecas,
    erpInicio: "",
    erpFim: "",
  });
  const fora = maquinas.map((m) => ({ ...m, itens: [...m.itens] }));
  for (const e of [...etapas].sort((a, b) => a.seq - b.seq)) {
    let m = fora.find((x) => x.centro.toUpperCase() === e.centro.toUpperCase());
    if (!m) {
      m = { centro: e.centro, descricao: e.maquina || descricaoDoCentro(e.centro), itens: [] };
      fora.push(m);
    }
    m.itens.push(linha(e));
  }
  return fora;
}

export interface EtapaPrometida {
  seq: number;
  centro: string;
  maquina: string;

  naFrente: number;
  velocidade: number;
  producaoMin: number;
  ajusteMin: number;

  trocouFerramenta: boolean;

  jornadaUtilH: number;
  inicio: Date;
  fim: Date;

  esperaDias: number;
}

export interface Furando {

  nivel: number | null;
  rotulo: string | null;
  fimComRevisao: Date | null;
  entrega: Date | null;

  impossivel: boolean;

  quebras: OpAfetada[];

  afetadas: OpAfetada[];
  paradasExtras: number;
  minutosTrocaExtras: number;

  inicioDaPrimeira: Date | null;
}

export interface ResultadoDaPromessa {
  pecasPedidos: number;
  teto: Teto;
  pecasDaOp: number;
  etapas: EtapaPrometida[];

  semHorario: { seq: number; centro: string; maquina: string }[];
  fimProducao: Date | null;
  revisaoMin: number;
  fimComRevisao: Date | null;
  entrega: Date | null;
  pulosDaEntrega: string[];
  dataDesejada: Date | null;

  limiteDoFim: Date | null;

  cabeSemFurar: boolean | null;

  folgaDiasUteis: number | null;
  furando: Furando | null;

  preparoApertado: boolean;
}

export interface EntradaDaPromessa {
  maquinas: readonly MaquinaProgramacao[];
  configDe: (centro: string, descricao: string) => ConfigMaquina | null;
  descricaoDoCentro?: (centro: string) => string;

  base: Date;
  agora: Date;
  cortes?: ReadonlyMap<string, ReadonlyMap<string, CorteDoDia>>;
  item: { codigo: string; descricao: string };
  etapas: readonly EtapaDoRoteiro[];
  pecasPedidos: number;

  dataDesejada: Date | null;
  naoUtil?: DiaSemExpedicao;
}

export function prometerPrazo(e: EntradaDaPromessa): ResultadoDaPromessa {
  const teto = tetoDaOp(e.pecasPedidos, REGRA_PADRAO);
  const pecasDaOp = teto.teto;
  const maquinas = comOpVirtual(e.maquinas, e.etapas, e.item, pecasDaOp, e.dataDesejada, e.descricaoDoCentro);
  const semHorario = e.etapas
    .filter((x) => e.configDe(x.centro, x.maquina) === null)
    .map((x) => ({ seq: x.seq, centro: x.centro, maquina: x.maquina }));

  const plano = planoDaFabrica(maquinas, e.configDe, { base: e.base, cortesPorCentro: e.cortes });
  const p = prazoPeloPlano(plano, OP_DA_PROMESSA, e.configDe, e.base);

  const etapas: EtapaPrometida[] = (p?.etapas ?? []).map((x) => {
    const cfg = e.configDe(x.centro, x.maquina);
    const vel = cfg?.vel ?? 0;
    return {
      seq: x.seq,
      centro: x.centro,
      maquina: x.maquina,
      naFrente: x.posicao - 1,
      velocidade: vel,
      producaoMin: vel > 0 ? x.qtd / vel : 0,
      ajusteMin: x.ajusteMin,
      trocouFerramenta: x.trocouFerramenta,
      jornadaUtilH: cfg ? jornadaUtilMin(cfg) / 60 : 0,
      inicio: x.inicio,
      fim: x.fim,
      esperaDias: x.esperaDias,
    };
  });

  const fimComRevisao = p?.fimComRevisao ?? null;
  const entrega = fimComRevisao ? entregaAoCliente(fimComRevisao, e.naoUtil) : null;
  const limite = e.dataDesejada ? limiteDoFim(e.dataDesejada, e.naoUtil) : null;
  const cabeSemFurar = limite && fimComRevisao ? fimComRevisao.getTime() <= limite.getTime() : null;

  let furando: Furando | null = null;
  if (limite && fimComRevisao && cabeSemFurar === false) {
    const sim = simularUrgencia({ maquinas, configDe: e.configDe, base: e.base, cortes: e.cortes }, OP_DA_PROMESSA, limite);
    const c = sim.escolhido;
    const melhor = c?.fimSimulado ?? sim.melhorPossivel;

    const cenario = c ?? sim.cenarios.find((x) => x.fimSimulado && melhor && x.fimSimulado.getTime() === melhor.getTime()) ?? null;
    const primeira = cenario?.resultado.porOp.get(OP_DA_PROMESSA)?.operacoes.find((o) => o.inicio)?.inicio ?? null;
    furando = {
      nivel: c?.nivel ?? null,
      rotulo: c?.rotulo ?? cenario?.rotulo ?? null,
      fimComRevisao: melhor,
      entrega: melhor ? entregaAoCliente(melhor, e.naoUtil).data : null,
      impossivel: sim.impossivel,
      quebras: cenario?.quebras ?? [],
      afetadas: cenario?.afetadas ?? [],
      paradasExtras: cenario?.paradasExtras ?? 0,
      minutosTrocaExtras: cenario?.minutosTrocaExtras ?? 0,
      inicioDaPrimeira: primeira,
    };
  }

  const preparo = HORAS_DE_PREPARO_IDEAL * 3_600_000;
  const apertado = (d: Date | null | undefined) => !!d && d.getTime() - e.agora.getTime() < preparo;

  return {
    pecasPedidos: e.pecasPedidos,
    teto,
    pecasDaOp,
    etapas,
    semHorario,
    fimProducao: p?.fimProducao ?? null,
    revisaoMin: pecasDaOp / VEL_REVISAO_FINAL,
    fimComRevisao,
    entrega: entrega?.data ?? null,
    pulosDaEntrega: entrega?.pulos ?? [],
    dataDesejada: e.dataDesejada,
    limiteDoFim: limite,
    cabeSemFurar,
    folgaDiasUteis: e.dataDesejada && entrega ? diasUteisEntre(entrega.data, e.dataDesejada, e.naoUtil) : null,
    furando,
    preparoApertado: apertado(etapas[0]?.inicio) || apertado(furando?.inicioDaPrimeira),
  };
}

export interface LinhaDaEstrutura {
  componente: string;
  quantUsada: number;

  quantFixa: boolean;
  fatorPerda: number;
  descricao: string;
  grupo: string;
  familia: string;
  unidade: string;
}

export type SituacaoDoMaterialDaPromessa = "ok" | "pouco" | "compra-a-tempo" | "aguarda-op" | "falta" | "nao-conferido";

export interface MaterialDaPromessa {
  item: string;
  descricao: string;
  unidade: string;
  categoria: Categoria;

  precisa: number;

  disponivel: number | null;

  outrasOps: number | null;
  situacao: SituacaoDoMaterialDaPromessa;

  compraATempo: CompraDeItem | null;

  proximaCompra: CompraDeItem | null;
  porque: string;
}

export interface ConferenciaDoMaterial {
  situacao: SituacaoDoMaterialDaPromessa;
  materiais: MaterialDaPromessa[];

  frase: string;
}

const PIOR: SituacaoDoMaterialDaPromessa[] = ["falta", "aguarda-op", "compra-a-tempo", "pouco", "nao-conferido", "ok"];

const nomes = (xs: readonly LinhaDaEstrutura[]) => xs.map((x) => x.descricao || x.componente).join(" | ");

const chegada = (c: CompraDeItem) => c.chegadaPrevista ?? c.entrega;

export function conferirMaterial(e: {
  base: BaseDeMateriais | null;
  estrutura: readonly LinhaDaEstrutura[] | null;
  item: string;
  pecasDaOp: number;
  hoje: Date;

  inicioDaProducao: Date | null;

  ordem?: Map<string, { centro: string; posicao: number }>;
}): ConferenciaDoMaterial {
  if (!e.estrutura || e.estrutura.length === 0)
    return { situacao: "nao-conferido", materiais: [], frase: "Material não conferido: o item não tem estrutura na cópia do cadastro do ERP." };
  if (!e.base)
    return { situacao: "nao-conferido", materiais: [], frase: "Material não conferido: o retrato dos materiais do ERP não está disponível." };

  const cadastro = new Map(e.base.itens.map((i) => [i.item.toUpperCase(), i]));
  const cadastroDaLinha = (l: LinhaDaEstrutura): ItemCadastro =>
    cadastro.get(l.componente.toUpperCase()) ?? {
      item: l.componente.toUpperCase(),
      descr: l.descricao,
      un: l.unidade,
      grupo: l.grupo,
      fabricado: false,
      familia: l.familia,
      familiaDescr: "",
      obsoleto: null,
    };
  const relevantes = e.estrutura.filter((l) => CATEGORIAS_DA_PROMESSA.includes(categoriaDoItem(cadastroDaLinha(l))));
  if (relevantes.length === 0)
    return { situacao: "ok", materiais: [], frase: "A estrutura do item não tem matéria-prima nem componente comprado." };

  const naoConferidos: MaterialDaPromessa[] = [];
  const naoConferido = (l: LinhaDaEstrutura, porque: string): MaterialDaPromessa => {
    const c = cadastroDaLinha(l);
    return {
      item: c.item,
      descricao: c.descr,
      unidade: c.un,
      categoria: categoriaDoItem(c),
      precisa: precisaDe(l, e.pecasDaOp),
      disponivel: null,
      outrasOps: null,
      situacao: "nao-conferido",
      compraATempo: null,
      proximaCompra: null,
      porque,
    };
  };

  const bases = relevantes.filter((l) => categoriaDoItem(cadastroDaLinha(l)) === "base");
  const alternativas = bases.length > 1 ? new Set(bases.map((b) => b.componente.toUpperCase())) : new Set<string>();
  for (const b of bases.length > 1 ? bases : [])
    naoConferidos.push(naoConferido(b, `A estrutura lista ${bases.length} bases alternativas (${nomes(bases)}); qual vai é decidido na OP.`));

  const conferiveis: LinhaDaEstrutura[] = [];
  for (const l of relevantes) {
    if (alternativas.has(l.componente.toUpperCase())) continue;
    if (!cadastro.has(l.componente.toUpperCase())) {
      naoConferidos.push(naoConferido(l, "O retrato do estoque não lê este material: nenhuma OP aberta usa e ninguém requisitou nos últimos 60 dias."));
      continue;
    }
    conferiveis.push(l);
  }

  const materiais: MaterialDaPromessa[] = [];
  if (conferiveis.length > 0) {
    const item = e.item.toUpperCase();
    const virtual: OpAberta = {
      op: OP_DA_PROMESSA,
      item,
      estado: 2,
      estadoDescr: "Promessa",
      qtd: e.pecasDaOp,
      produzida: 0,
      saldo: e.pecasDaOp,
      inicio: diaLocal(e.hoje),
      fim: null,
      cliente: "",
      pedido: "",
    };

    const necessidades: NecessidadeDaOp[] = conferiveis.map((l) => ({
      op: OP_DA_PROMESSA,
      item: l.componente.toUpperCase(),
      quantUsada: l.quantFixa ? l.quantUsada / Math.max(1, e.pecasDaOp) : l.quantUsada,
      fatorPerda: l.fatorPerda,
    }));

    const itens = cadastro.has(item)
      ? e.base.itens
      : [...e.base.itens, { item, descr: item, un: "M", grupo: "70", fabricado: true, familia: "", familiaDescr: "", obsoleto: null }];
    const analise = analisarMateriais(
      { ...e.base, itens, ops: [...e.base.ops, virtual], necessidades: [...e.base.necessidades, ...necessidades] },
      { hoje: e.hoje, ordem: e.ordem, categorias: CATEGORIAS_DA_PROMESSA }
    );
    const daOp = analise.ops.find((o) => o.op === OP_DA_PROMESSA);
    const porItem = new Map(analise.itens.map((i) => [i.item, i]));
    const inicioISO = e.inicioDaProducao ? diaLocal(e.inicioDaProducao) : null;
    for (const m of daOp?.materiais ?? []) {
      const a = porItem.get(m.item);
      const disponivel = a ? a.saldo + a.terceiros : null;
      const outras = a ? Math.max(0, a.necessidade - m.precisa) : null;
      const compras = [...(a?.compras ?? [])].sort((x, y) => (chegada(x) ?? "9999").localeCompare(chegada(y) ?? "9999"));
      let situacao: SituacaoDoMaterialDaPromessa = situacaoDoItem(m.situacaoDoItem, m.faltaNestaOp, m.dependeDeOp);
      let compraATempo: CompraDeItem | null = null;
      let porque: string;
      if (m.faltaNestaOp) {

        const falta = Math.max(0, (a?.necessidade ?? m.precisa) - (disponivel ?? 0) - (a?.aProduzir ?? 0));
        let acumulado = 0;
        for (const c of compras) {
          const d = chegada(c);
          if (!d || !inicioISO || d > inicioISO) break;
          acumulado += c.saldo;
          if (acumulado + 1e-9 >= falta) {
            compraATempo = c;
            break;
          }
        }
        if (compraATempo) {
          situacao = "compra-a-tempo";
          porque = `Falta ${num(falta, 1)} ${m.un} hoje, contando as OPs que vêm antes; a compra ${compraATempo.oc} chega em ${dataCurta(chegada(compraATempo))}, antes de a produção começar.`;
        } else {
          const prox = compras[0];
          porque = prox
            ? `Falta ${num(falta, 1)} ${m.un}, contando as OPs que vêm antes; a próxima compra (${prox.oc}) chega em ${dataCurta(chegada(prox))}, depois do começo da produção ou sem cobrir a falta.`
            : `Falta ${num(falta, 1)} ${m.un}, contando as OPs que vêm antes, e não há compra a caminho.`;
        }
      } else if (m.dependeDeOp) {
        porque = `O estoque de hoje não alcança; há OP aberta produzindo este material (${(a?.opsProdutoras ?? []).slice(0, 3).join(", ")}). Depende de ela sair antes.`;
      } else if (m.situacaoDoItem === "pouco") {
        porque = "Tem para esta OP, mas sobra pouco depois dela (menos de 15 dias de consumo ou abaixo da segurança do ERP).";
      } else {
        porque = "Tem em estoque para esta OP depois das que vêm antes.";
      }
      materiais.push({
        item: m.item,
        descricao: m.descr,
        unidade: m.un,
        categoria: m.categoria,
        precisa: m.precisa,
        disponivel,
        outrasOps: outras,
        situacao,
        compraATempo,
        proximaCompra: compras[0] ?? null,
        porque,
      });
    }
  }

  const todos = [...materiais, ...naoConferidos];
  const pior = PIOR.find((s) => todos.some((m) => m.situacao === s)) ?? "ok";
  const situacao: SituacaoDoMaterialDaPromessa = materiais.length === 0 ? "nao-conferido" : pior;
  return { situacao, materiais: todos, frase: fraseDoMaterial(situacao, todos) };
}

function precisaDe(l: LinhaDaEstrutura, pecas: number): number {
  const base = l.quantFixa ? l.quantUsada : l.quantUsada * pecas;
  return Math.round(base * (1 + (l.fatorPerda || 0) / 100) * 100) / 100;
}

function situacaoDoItem(s: SituacaoDoItem, falta: boolean, depende: boolean): SituacaoDoMaterialDaPromessa {
  if (falta) return "falta";
  if (depende) return "aguarda-op";
  return s === "pouco" ? "pouco" : "ok";
}

const dataCurta = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "sem data");

function fraseDoMaterial(s: SituacaoDoMaterialDaPromessa, ms: readonly MaterialDaPromessa[]): string {
  const nc = ms.filter((m) => m.situacao === "nao-conferido").length;
  const resto = nc > 0 ? ` ${nc} ${nc === 1 ? "material ficou" : "materiais ficaram"} sem conferir.` : "";
  switch (s) {
    case "falta":
      return `Falta material e a compra não chega a tempo: ${ms.filter((m) => m.situacao === "falta").map((m) => m.descricao).join(", ")}.${resto}`;
    case "aguarda-op":
      return `Material depende de outra OP sair antes: ${ms.filter((m) => m.situacao === "aguarda-op").map((m) => m.descricao).join(", ")}.${resto}`;
    case "compra-a-tempo":
      return `Falta material hoje, mas a compra chega antes de a produção começar.${resto}`;
    case "pouco":
      return `Tem material, com pouca sobra depois desta OP.${resto}`;
    case "ok":
      return `Tem base, suporte e químico para esta OP depois das que vêm antes.${resto}`;
    default:
      return `Material não conferido.${resto}`;
  }
}

export type NivelDeConfianca = "alta" | "media" | "baixa";

export interface Confianca {
  nivel: NivelDeConfianca;
  motivos: string[];
}

export function grauDeConfianca(c: {
  fonte: FonteDoRoteiro;
  semHorario: number;

  idadeHoras: number | null;
  material: SituacaoDoMaterialDaPromessa;
  preparoApertado: boolean;
  foraDaConta: number;
}): Confianca {
  let nivel: NivelDeConfianca = "alta";
  const motivos: string[] = [];
  const cair = (para: NivelDeConfianca, motivo: string) => {
    if (para === "baixa" || (para === "media" && nivel === "alta")) nivel = para;
    motivos.push(motivo);
  };
  if (c.fonte === "cadastro") cair("media", "O caminho é o do cadastro do ERP, não o que o PCP tem dado a este item.");
  if (c.fonte === "familia") cair("baixa", "O caminho é o da família, não o do item: a máquina e a ferramenta podem ser outras.");
  if (c.semHorario > 0) cair("baixa", "Há etapa em máquina sem parâmetro cadastrado: ela ficou fora da conta, e a data sai otimista.");
  if (c.idadeHoras === null) cair("baixa", "Não há programação importada: a fila das máquinas é desconhecida.");
  else if (c.idadeHoras >= HORAS_VELHO) cair("baixa", `A programação tem mais de ${HORAS_VELHO} h: a fila de hoje pode ser outra.`);
  else if (c.idadeHoras >= HORAS_ENVELHECENDO) cair("media", `A programação tem mais de ${HORAS_ENVELHECENDO} h.`);
  if (c.material === "nao-conferido") cair("media", "O material não foi conferido inteiro.");
  if (c.preparoApertado) cair("media", `A primeira etapa começaria em menos de ${HORAS_DE_PREPARO_IDEAL} h, e o preparo da OP nova (pintura, revisão de base, amostra) não está na conta.`);
  if (c.foraDaConta > 0) motivos.push("Há etapa do roteiro do ERP que não entra como fila (preparo ou revisão): ver a conta.");
  if (motivos.length === 0) motivos.push("Caminho das últimas OPs do item, todas as máquinas com parâmetro e programação recente.");
  return { nivel, motivos };
}

export function contaAberta(r: ResultadoDaPromessa, roteiro: { frase: string; foraDaConta: string[] }): string[] {
  const f: string[] = [];
  f.push(
    `A OP sai com ${num(r.pecasDaOp)} pç: os ${num(r.pecasPedidos)} pç pedidos com a margem padrão de perda e refugo (${r.teto.explica}), a mesma tolerância com que o PCP abre a OP de um cliente sem regra própria.`
  );
  f.push(roteiro.frase);
  for (const x of roteiro.foraDaConta) f.push(`Fora da conta: ${x}.`);
  for (const x of r.etapas) {
    const ajuste = x.trocouFerramenta ? `parada de ${num(x.ajusteMin, 1)} min (troca de ferramenta)` : `setup de ${num(x.ajusteMin, 1)} min (mesma ferramenta, só o acabamento)`;
    f.push(
      `${x.seq} ${x.maquina}: ${num(r.pecasDaOp)} pç ÷ ${num(x.velocidade, 1)} pç/min = ${formatarDuracao(x.producaoMin)} + ${ajuste}. ` +
        `${x.naFrente === 0 ? "Fila vazia" : `Entra atrás de ${x.naFrente} ${x.naFrente === 1 ? "OP" : "OPs"} da fila`}; dia de ${num(x.jornadaUtilH, 1)} h úteis. ` +
        `Começa ${quando(x.inicio)} e termina ${quando(x.fim)}` +
        (x.esperaDias > 0 ? `, esperando ${num(x.esperaDias, 1)} ${x.esperaDias === 1 ? "dia" : "dias"} a etapa anterior.` : ".")
    );
  }
  for (const s of r.semHorario) f.push(`${s.seq} ${s.maquina}: sem parâmetro cadastrado, ficou fora da conta.`);
  if (r.fimProducao && r.fimComRevisao) {
    f.push(
      `Revisão final: ${num(r.pecasDaOp)} pç ÷ ${VEL_REVISAO_FINAL} pç/min = ${formatarDuracao(r.revisaoMin)}, na jornada de ${JORNADA_PADRAO.horaInicio} com ${num(JORNADA_PADRAO.jornadaHoras, 1)} h; pronta ${quando(r.fimComRevisao)}.`
    );
  }
  if (r.entrega) {
    f.push(
      `Entrega: o dia seguinte ao fim da revisão, no próximo dia útil${r.pulosDaEntrega.length ? ` (${r.pulosDaEntrega.join("; ")})` : ""}: ${formatarDiaSemana(r.entrega)}. O frete até o cliente não está contado.`
    );
  }
  if (r.dataDesejada && r.limiteDoFim) {
    f.push(`Para entregar ${formatarDiaSemana(r.dataDesejada)}, a OP tem de estar revisada até ${quando(r.limiteDoFim)}.`);
  }
  if (r.furando) {
    f.push(
      r.furando.nivel
        ? `Furando a fila: o simulador de urgência testa cinco graus, do mais suave ao mais agressivo, e parou no ${r.furando.nivel} ("${r.furando.rotulo}").`
        : `Furando a fila: nem passando na frente de todo mundo a data pedida cabe; a data mostrada é a mais cedo possível.`
    );
  }
  f.push("A velocidade é a única cadastrada para a máquina, não a da família medida no MES.");
  f.push(`O preparo da OP nova (meio turno no mínimo, um turno o ideal) não entra na conta: a regra ainda não foi modelada.`);
  return f;
}

export const textoDeQuando = (d: Date | null | undefined) => (d ? quando(d) : "");

export const textoDoDia = (d: Date | null | undefined) => (d ? formatarDiaSemana(d) : "");

export interface AfetadaNaTela {
  op: string;
  item: string;
  cliente: string;
  dtTermino: string;
  fimAntes: string;
  fimDepois: string;

  fimDepoisMs: number | null;
  diasDeslocado: number;
  folgaDepois: number | null;
  quebrou: boolean;
  jaAtrasada: boolean;
}

export const afetadaNaTela = (a: OpAfetada): AfetadaNaTela => ({
  op: a.op,
  item: a.item,
  cliente: a.cliente,
  dtTermino: a.dtTermino,
  fimAntes: textoDeQuando(a.fimAntes),
  fimDepois: textoDeQuando(a.fimDepois),
  fimDepoisMs: a.fimDepois?.getTime() ?? null,
  diasDeslocado: a.diasDeslocado,
  folgaDepois: a.folgaDepois,
  quebrou: a.quebrou,
  jaAtrasada: a.jaAtrasada,
});

export const diasCorridos = (de: Date, ate: Date) => Math.round(((ate.getTime() - de.getTime()) / DIA_MS) * 10) / 10;

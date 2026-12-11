import { canalDe, type Canal } from "@/lib/dw/comercial";
import type { FamiliaDoCliente, ItemDoPedido } from "@/lib/dw/cumprimento";
import { diasCorridosEntre, diasUteisEntre, ehDiaUtil, type Feriados } from "@/lib/datas/diasUteis";
import { mediana, percentil } from "@/lib/estatistica";
import { cadastroParaCliente, descreverReguaDeEntrega, regraDe, reguaDeEntregaDe, type LinhaDeCliente } from "@/lib/comercial/tolerancia";
import { contagemVazia, contar, julgarItemDoCliente, OPCOES_DO_CLIENTE, percentuais, type ContagemDoCliente, type OpcoesDoCliente, type PercentuaisDoCliente, type VereditoDoCliente } from "./cliente";
import { elosDoItem, SEM_ELOS, type ElosLidos, type EloDoItem } from "./elos";
import { ehNotaDeVenda, tipoDaNota } from "@/lib/dw/notaDeVenda";

export interface OpDoElo {
  op: string;
  estado: string;
  inicio: string | null;

  fimReal: string | null;

  pronto: string | null;

  prazoErp: string | null;
}

export interface LinhaDoCumprimento extends ItemDoPedido {
  canal: Canal;

  cadastro: string | null;

  regua: string;
  elos: EloDoItem[];

  opsDoElo: (OpDoElo | { op: string; fora: true })[];
  veredito: VereditoDoCliente;

  leadTime?: { uteis: number; corridos: number } | null;
}

export interface GrupoDoMes {
  mes: string;
  familia: FamiliaDoCliente;
  canal: Canal;
  contagem: ContagemDoCliente;
  pct: PercentuaisDoCliente;
}

export interface LeadTimeDoCliente {

  n: number;
  medianaUteis: number | null;
  p90Uteis: number | null;
  medianaCorridos: number | null;

  mediaUteis?: number | null;
  mediaCorridos?: number | null;

  faixas?: number[];

  foraPorEstoque?: number;
}

export const LEAD_TIME_DE_ESTOQUE = 1;

export const FAIXAS_DE_LEAD_TIME: { rotulo: string; de: number; ate: number }[] = [
  { rotulo: "até 5 du", de: -Infinity, ate: 5 },
  { rotulo: "6 du", de: 6, ate: 6 },
  { rotulo: "7 du", de: 7, ate: 7 },
  { rotulo: "8 du", de: 8, ate: 8 },
  { rotulo: "9 du", de: 9, ate: 9 },
  { rotulo: "10 du", de: 10, ate: 10 },
  { rotulo: "mais de 10 du", de: 11, ate: Infinity },
];

export function faixaDoLeadTime(uteis: number): number {
  const i = FAIXAS_DE_LEAD_TIME.findIndex((f) => uteis >= f.de && uteis <= f.ate);
  return i < 0 ? FAIXAS_DE_LEAD_TIME.length - 1 : i;
}

export interface ClienteNoResumo {
  cliente: string;
  cadastro: string | null;
  grupoErp: string | null;
  regua: string;
  porFamilia: Partial<Record<FamiliaDoCliente, { contagem: ContagemDoCliente; pct: PercentuaisDoCliente; leadTime?: LeadTimeDoCliente }>>;
  contagem: ContagemDoCliente;
  pct: PercentuaisDoCliente;
  leadTime?: LeadTimeDoCliente;

  porMes?: MesDoCliente[];
}

export interface MesDoCliente {
  mes: string;

  pecasFaturados: number;

  itens: number;
  medianaUteis: number | null;
  p90Uteis: number | null;
  medianaCorridos: number | null;
  p90Corridos: number | null;

  mediaUteis: number | null;
  mediaCorridos: number | null;

  foraPorEstoque: number;

  itensNoRecesso: number;

  maiorParada: number;
}

export const PARADA_LONGA_DIAS = 5;

type AmostrasDeLeadTime = { uteis: number[]; corridos: number[]; parados?: number[]; foraPorEstoque?: number };

const media = (xs: readonly number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

const SEM_FERIADO: readonly string[] = [];

const mesSeguinte = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
};

export function serieMensal(pecasPorMes: ReadonlyMap<string, number>, amostrasPorMes: ReadonlyMap<string, AmostrasDeLeadTime>): MesDoCliente[] {
  const meses = [...new Set([...pecasPorMes.keys(), ...amostrasPorMes.keys()])].filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();
  if (!meses.length) return [];
  const saida: MesDoCliente[] = [];
  for (let m = meses[0]; m <= meses[meses.length - 1]; m = mesSeguinte(m)) {
    const a = amostrasPorMes.get(m);
    const n = a?.uteis.length ?? 0;
    const parados = a?.parados ?? [];
    saida.push({
      mes: m,
      pecasFaturados: pecasPorMes.get(m) ?? 0,
      itens: n,
      medianaUteis: n ? mediana(a!.uteis) : null,
      p90Uteis: n ? percentil(a!.uteis, 90) : null,
      medianaCorridos: a?.corridos.length ? mediana(a.corridos) : null,
      p90Corridos: a?.corridos.length ? percentil(a.corridos, 90) : null,
      mediaUteis: media(a?.uteis ?? []),
      mediaCorridos: media(a?.corridos ?? []),
      foraPorEstoque: a?.foraPorEstoque ?? 0,
      itensNoRecesso: parados.filter((d) => d >= PARADA_LONGA_DIAS).length,
      maiorParada: parados.length ? Math.max(...parados) : 0,
    });
  }
  return saida;
}

export function resumirLeadTime(a: AmostrasDeLeadTime): LeadTimeDoCliente {
  const faixas = FAIXAS_DE_LEAD_TIME.map(() => 0);
  for (const u of a.uteis) faixas[faixaDoLeadTime(u)]++;
  return {
    n: a.uteis.length,
    medianaUteis: a.uteis.length ? mediana(a.uteis) : null,
    p90Uteis: a.uteis.length ? percentil(a.uteis, 90) : null,
    medianaCorridos: a.corridos.length ? mediana(a.corridos) : null,
    mediaUteis: media(a.uteis),
    mediaCorridos: media(a.corridos),
    faixas,
    foraPorEstoque: a.foraPorEstoque ?? 0,
  };
}

export function leadTimeDoItem(implantacao: string | null | undefined, primeiraNota: string | null | undefined, feriados: Feriados): { uteis: number; corridos: number } | null {
  if (!implantacao || !primeiraNota || primeiraNota < implantacao) return null;
  const uteis = diasUteisEntre(implantacao, primeiraNota, feriados);
  const corridos = diasCorridosEntre(implantacao, primeiraNota);
  return uteis === null || corridos === null ? null : { uteis, corridos };
}

export interface QualidadeDoCliente {
  itens: number;
  semData: number;

  entregaEmDiaNaoUtil: number;

  pedidaIgualAtendida: number;
  atendidaNegativa: number;
  comMaisDeUmaNota: number;

  notasQueNaoSaoVenda: number;

  notasSemNatureza: number;

  item700SemElo: number;
  item700ComElo: number;

  elosPorFonte: Record<"pedido_op" | "expedicao" | "automatico", number>;

  origemDiferenteDaEntrega: number;
}

export interface ResumoDoCliente {
  opcoes: OpcoesDoCliente;
  totais: Partial<Record<FamiliaDoCliente, { contagem: ContagemDoCliente; pct: PercentuaisDoCliente }>>;
  meses: GrupoDoMes[];
  clientes: ClienteNoResumo[];
  qualidade: QualidadeDoCliente;
  linhas: LinhaDoCumprimento[] | null;
}

export interface ContextoDoCliente {
  hojeISO: string;
  feriados: Feriados;
  cadastros: readonly (LinhaDeCliente & { cliente: string })[];
  elos?: ElosLidos;
  opsPorNumero?: ReadonlyMap<string, OpDoElo>;
  opcoes?: Partial<OpcoesDoCliente>;
}

export function resumirCumprimentoAoCliente(
  itens: readonly ItemDoPedido[],
  ctx: ContextoDoCliente,
  extras: {
    comLinhas?: boolean;
    filtro?: (l: LinhaDoCumprimento) => boolean;

    recorte?: (it: ItemDoPedido, v: VereditoDoCliente) => boolean;

    mensalDe?: string;

    semEstoque?: boolean;
  } = {}
): ResumoDoCliente {
  const opcoes: OpcoesDoCliente = { ...OPCOES_DO_CLIENTE, ...(ctx.opcoes ?? {}) };
  const elos = ctx.elos ?? SEM_ELOS;
  type Cadastro = LinhaDeCliente & { cliente: string };
  const porCadastro = new Map<string, Cadastro | undefined>();
  const cadastroDe = (cliente: string) => {
    if (!porCadastro.has(cliente)) porCadastro.set(cliente, cadastroParaCliente<Cadastro>([...ctx.cadastros], cliente));
    return porCadastro.get(cliente);
  };

  const totais: ResumoDoCliente["totais"] = {};
  const meses = new Map<string, GrupoDoMes>();
  const clientes = new Map<string, ClienteNoResumo>();
  const q: QualidadeDoCliente = {
    itens: 0, semData: 0, entregaEmDiaNaoUtil: 0, pedidaIgualAtendida: 0, atendidaNegativa: 0, comMaisDeUmaNota: 0,
    notasQueNaoSaoVenda: 0, notasSemNatureza: 0, item700SemElo: 0, item700ComElo: 0, elosPorFonte: { pedido_op: 0, expedicao: 0, automatico: 0 }, origemDiferenteDaEntrega: 0,
  };
  const linhas: LinhaDoCumprimento[] = [];

  const amostras = new Map<string, AmostrasDeLeadTime>();
  const deEstoque = (lt: { uteis: number }) => !!extras.semEstoque && lt.uteis <= LEAD_TIME_DE_ESTOQUE;
  const guardar = (chave: string, lt: { uteis: number; corridos: number }) => {
    const a = amostras.get(chave) ?? { uteis: [], corridos: [], foraPorEstoque: 0 };
    if (deEstoque(lt)) a.foraPorEstoque = (a.foraPorEstoque ?? 0) + 1;
    else {
      a.uteis.push(lt.uteis);
      a.corridos.push(lt.corridos);
    }
    amostras.set(chave, a);
  };

  const pecasPorMes = new Map<string, number>();
  const amostrasPorMes = new Map<string, AmostrasDeLeadTime>();

  for (const it of itens) {
    const cad = cadastroDe(it.cliente);
    const regua = reguaDeEntregaDe(cad);
    const regra = regraDe(cad);
    const v = julgarItemDoCliente(it, ctx.hojeISO, ctx.feriados, regua, regra, opcoes);
    if (extras.recorte && !extras.recorte(it, v)) continue;
    const canal = canalDe(it.usuario);
    const itemElos = it.familia === "700" ? elosDoItem(elos, { cliente: it.cliente, pedido: it.pedido, sequencia: it.sequencia, item: it.item, entrega: it.entrega }) : [];

    q.itens++;
    if (!it.entrega) q.semData++;
    else if (ehDiaUtil(it.entrega, ctx.feriados) === false) q.entregaEmDiaNaoUtil++;
    if (it.situacao === "TOTAL" && it.pedida > 0 && Math.abs(it.pedida - it.atendida) < 0.005) q.pedidaIgualAtendida++;
    if (it.atendida < 0) q.atendidaNegativa++;
    const tipos = it.notas.map((n) => tipoDaNota(n.natureza));
    if (tipos.filter((t) => t !== "nao_venda").length > 1) q.comMaisDeUmaNota++;
    q.notasQueNaoSaoVenda += tipos.filter((t) => t === "nao_venda").length;
    q.notasSemNatureza += tipos.filter((t) => t === "desconhecida").length;    if (it.entradaOrigem && it.entrega && it.entradaOrigem !== it.entrega) q.origemDiferenteDaEntrega++;
    if (it.familia === "700" && v.estado === "julgado") {
      if (itemElos.length) q.item700ComElo++;
      else q.item700SemElo++;
    }
    for (const e of itemElos) q.elosPorFonte[e.fonte]++;

    const tf = (totais[it.familia] ??= { contagem: contagemVazia(), pct: percentuais(contagemVazia()) });
    contar(tf.contagem, v);
    if (v.mes) {
      const k = `${v.mes}|${it.familia}|${canal}`;
      const g = meses.get(k) ?? { mes: v.mes, familia: it.familia, canal, contagem: contagemVazia(), pct: percentuais(contagemVazia()) };
      contar(g.contagem, v);
      meses.set(k, g);
    }
    const c = clientes.get(it.cliente) ?? {
      cliente: it.cliente, cadastro: cad?.cliente ?? null, grupoErp: it.grupoErp ?? null, regua: descreverReguaDeEntrega(regua),
      porFamilia: {}, contagem: contagemVazia(), pct: percentuais(contagemVazia()),
    };
    contar(c.contagem, v);
    const cf = (c.porFamilia[it.familia] ??= { contagem: contagemVazia(), pct: percentuais(contagemVazia()) });
    contar(cf.contagem, v);
    clientes.set(it.cliente, c);
    const lt = v.estado === "cancelado" || v.estado === "remessa" ? null : leadTimeDoItem(it.implantacao, v.primeiraNota, ctx.feriados);
    if (lt) {
      guardar(it.cliente, lt);
      guardar(`${it.cliente}|${it.familia}`, lt);
    }
    if (extras.mensalDe !== undefined && it.cliente === extras.mensalDe) {

      for (const n of it.notas) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(n.emissao) || n.qtd === null || !ehNotaDeVenda(n.natureza)) continue;
        const m = n.emissao.slice(0, 7);
        pecasPorMes.set(m, (pecasPorMes.get(m) ?? 0) + n.qtd);
      }
      if (lt && v.primeiraNota) {
        const m = v.primeiraNota.slice(0, 7);
        const a = amostrasPorMes.get(m) ?? { uteis: [], corridos: [], parados: [], foraPorEstoque: 0 };
        if (deEstoque(lt)) {
          a.foraPorEstoque = (a.foraPorEstoque ?? 0) + 1;
          amostrasPorMes.set(m, a);
        } else {
        a.uteis.push(lt.uteis);
        a.corridos.push(lt.corridos);

        const diasDeSemana = it.implantacao ? diasUteisEntre(it.implantacao, v.primeiraNota, SEM_FERIADO) : null;
        a.parados!.push(diasDeSemana === null ? 0 : Math.max(0, diasDeSemana - lt.uteis));
        amostrasPorMes.set(m, a);
        }
      }
    }

    if (extras.comLinhas) {
      const linha: LinhaDoCumprimento = {
        ...it,
        canal,
        cadastro: cad?.cliente ?? null,
        regua: descreverReguaDeEntrega(regua),
        elos: itemElos,
        opsDoElo: itemElos.map((e) => ctx.opsPorNumero?.get(e.op) ?? { op: e.op, fora: true as const }),
        veredito: v,
        leadTime: lt,
      };
      if (!extras.filtro || extras.filtro(linha)) linhas.push(linha);
    }
  }

  for (const t of Object.values(totais)) if (t) t.pct = percentuais(t.contagem);
  for (const g of meses.values()) g.pct = percentuais(g.contagem);
  for (const c of clientes.values()) {
    c.pct = percentuais(c.contagem);
    for (const f of Object.values(c.porFamilia)) if (f) f.pct = percentuais(f.contagem);
    const a = amostras.get(c.cliente);
    if (a) c.leadTime = resumirLeadTime(a);
    for (const [fam, f] of Object.entries(c.porFamilia)) {
      const af = amostras.get(`${c.cliente}|${fam}`);
      if (f && af) f.leadTime = resumirLeadTime(af);
    }
  }
  if (extras.mensalDe !== undefined) {
    const c = clientes.get(extras.mensalDe);
    if (c) c.porMes = serieMensal(pecasPorMes, amostrasPorMes);
  }

  return {
    opcoes,
    totais,
    meses: [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes) || a.familia.localeCompare(b.familia) || a.canal.localeCompare(b.canal)),
    clientes: [...clientes.values()].sort((a, b) => b.contagem.pecas - a.contagem.pecas || a.cliente.localeCompare(b.cliente)),
    qualidade: q,
    linhas: extras.comLinhas ? linhas : null,
  };
}

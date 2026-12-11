import { numeroDaOp } from "./laudoPorOp";
import { metaDeReclamacoes, procedentesNoPeriodo } from "@/lib/indicadores/metasDoMes";

export interface Reclamacao {

  id: string;
  titulo: string;

  cliente: string;
  item: string;
  descricaoItem: string;

  op: string;

  nf: string;

  ocorrencia: string | null;

  abertaEm: string | null;
  encerradaEm: string | null;
  aberta: boolean;

  etapa: string;
  procede: "sim" | "nao" | "analise";
  devolucao: boolean;
  problema: string;
  processo: string;
  unidade: string;
  origem: string;
  iniciador: string;
  qtdProblema: number | null;
  qtdPedido: number | null;
  despesa: number | null;
  resumo: string;
  descricao: string;
  possuiAmostra: boolean;

  historico?: true;
}

const texto = (v: unknown) => String(v ?? "").trim();
const numero = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const sim = (v: unknown) => /^s/i.test(texto(v));

function dia(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) {
    return new Date(v - 3 * 3_600_000).toISOString().slice(0, 10);
  }
  const s = texto(v);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{10,}$/.test(s)) return dia(Number(s));
  return null;
}

export function normalizarReclamacoes(brutas: unknown): Reclamacao[] {
  if (!Array.isArray(brutas)) return [];
  return brutas
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => {
      const procede = texto(r.reclamacao_procede).toLowerCase();
      return {
        id: texto(r.idprocess),
        titulo: texto(r.nmprocess),
        cliente: texto(r.manifestante_cliente),
        item: texto(r.produto_item),
        descricaoItem: texto(r.descricao_item),
        op: numeroDaOp(r.numero_op),
        nf: texto(r.numero_nota_fiscal).replace(/\D/g, "").replace(/^0+/, ""),
        ocorrencia: dia(r.data_ocorrencia),
        abertaEm: dia(r.dhstart),
        encerradaEm: dia(r.dhfinish),
        aberta: !/encerrad/i.test(texto(r.idsituation)),
        etapa: texto(r.nmrevisionstatus),
        procede: procede.startsWith("s") ? "sim" : procede.startsWith("n") ? "nao" : "analise",
        devolucao: sim(r.devolucao),
        problema: texto(r.problema_rnc) || "(sem problema)",
        processo: texto(r.processo_afetado) || "(sem processo)",
        unidade: texto(r.unidade),
        origem: texto(r.origem_rnc),
        iniciador: texto(r.iniciador),
        qtdProblema: numero(r.quantidade_problema),
        qtdPedido: numero(r.quantidade_pedido),
        despesa: numero(r.despesa_direta),
        resumo: texto(r.resumo_tratativas),
        descricao: texto(r.descricao_registro),
        possuiAmostra: sim(r.possui_amostra),
      } satisfies Reclamacao;
    })
    .filter((r) => r.id);
}

export const FAIXAS_DE_IDADE = [
  { ate: 15, rotulo: "até 15 dias" },
  { ate: 30, rotulo: "16 a 30 dias" },
  { ate: 60, rotulo: "31 a 60 dias" },
  { ate: Infinity, rotulo: "mais de 60 dias" },
] as const;

export const DIAS_DE_RNC_PARADA = 30;

export interface Grupo {
  chave: string;
  total: number;
  procedentes: number;
  devolucoes: number;

  qtd: number;
}

export interface ResumoDasReclamacoes {
  total: number;
  abertas: number;
  encerradas: number;
  procedentes: number;
  naoProcedem: number;
  emAnalise: number;
  devolucoes: number;
  qtdProcedente: number;
  despesa: number;

  paradas: number;
  porMes: { mes: string; total: number; procedentes: number; devolucoes: number }[];
  porProblema: Grupo[];
  porCliente: Grupo[];
  porItem: (Grupo & { descricao: string })[];
  porProcesso: Grupo[];
  porEtapa: { etapa: string; abertas: number }[];
  porIdade: { rotulo: string; abertas: number }[];
}

export const idadeEmDias = (r: Pick<Reclamacao, "abertaEm">, hojeISO: string): number | null =>
  r.abertaEm ? Math.round((Date.parse(`${hojeISO}T12:00:00Z`) - Date.parse(`${r.abertaEm}T12:00:00Z`)) / 86_400_000) : null;

export const chaveDoCliente = (cliente: string) => cliente.replace(/\s+/g, " ").trim().toUpperCase() || "(sem cliente)";

export interface Rnc extends Reclamacao {
  itens: { item: string; descricaoItem: string; nf: string; qtdProblema: number | null; qtdPedido: number | null }[];
}

const somaOuNulo = (vs: (number | null)[]) => (vs.some((v) => v !== null) ? vs.reduce<number>((s, v) => s + (v ?? 0), 0) : null);

export function porRnc(rs: readonly Reclamacao[]): Rnc[] {
  const m = new Map<string, Reclamacao[]>();
  for (const r of rs) m.set(r.id, [...(m.get(r.id) ?? []), r]);
  return [...m.values()].map((l) => ({
    ...l[0],
    descricaoItem: [...new Set(l.map((r) => r.descricaoItem).filter(Boolean))].join(" · "),
    qtdProblema: somaOuNulo(l.map((r) => r.qtdProblema)),
    qtdPedido: somaOuNulo(l.map((r) => r.qtdPedido)),

    despesa: l.reduce<number | null>((s, r) => (r.despesa === null ? s : Math.max(s ?? 0, r.despesa)), null),
    itens: l.map((r) => ({ item: r.item, descricaoItem: r.descricaoItem, nf: r.nf, qtdProblema: r.qtdProblema, qtdPedido: r.qtdPedido })),
  }));
}

export const contarRncs = (rs: readonly Pick<Reclamacao, "id">[]) => new Set(rs.map((r) => r.id)).size;

function agrupar(rs: readonly Reclamacao[], chave: (r: Reclamacao) => string): Grupo[] {
  const m = new Map<string, { g: Grupo; todas: Set<string>; procedem: Set<string>; devolvem: Set<string> }>();
  for (const r of rs) {
    const k = chave(r);
    const x = m.get(k) ?? { g: { chave: k, total: 0, procedentes: 0, devolucoes: 0, qtd: 0 }, todas: new Set<string>(), procedem: new Set<string>(), devolvem: new Set<string>() };
    x.todas.add(r.id);
    if (r.procede === "sim") {
      x.procedem.add(r.id);
      x.g.qtd += r.qtdProblema ?? 0;
    }
    if (r.devolucao) x.devolvem.add(r.id);
    m.set(k, x);
  }
  return [...m.values()]
    .map(({ g, todas, procedem, devolvem }) => ({ ...g, total: todas.size, procedentes: procedem.size, devolucoes: devolvem.size }))
    .sort((a, b) => b.total - a.total || b.procedentes - a.procedentes || a.chave.localeCompare(b.chave));
}

export function resumoDasReclamacoes(rs: readonly Reclamacao[], hojeISO: string): ResumoDasReclamacoes {
  const rncs = porRnc(rs);
  const abertas = rncs.filter((r) => r.aberta);
  const meses = new Map<string, { mes: string; total: number; procedentes: number; devolucoes: number }>();
  for (const r of rncs) {
    const mes = (r.ocorrencia ?? r.abertaEm ?? "").slice(0, 7);
    if (!mes) continue;
    const g = meses.get(mes) ?? { mes, total: 0, procedentes: 0, devolucoes: 0 };
    g.total++;
    if (r.procede === "sim") g.procedentes++;
    if (r.devolucao) g.devolucoes++;
    meses.set(mes, g);
  }
  const etapas = new Map<string, number>();
  for (const r of abertas) etapas.set(r.etapa || "(sem etapa)", (etapas.get(r.etapa || "(sem etapa)") ?? 0) + 1);
  const idades = abertas.map((r) => idadeEmDias(r, hojeISO));
  const descricao = new Map(rs.map((r) => [r.item, r.descricaoItem]));
  return {
    total: rncs.length,
    abertas: abertas.length,
    encerradas: rncs.length - abertas.length,
    procedentes: rncs.filter((r) => r.procede === "sim").length,
    naoProcedem: rncs.filter((r) => r.procede === "nao").length,
    emAnalise: rncs.filter((r) => r.procede === "analise").length,
    devolucoes: rncs.filter((r) => r.devolucao).length,
    qtdProcedente: rncs.filter((r) => r.procede === "sim").reduce((s, r) => s + (r.qtdProblema ?? 0), 0),
    despesa: rncs.reduce((s, r) => s + (r.despesa ?? 0), 0),
    paradas: idades.filter((i) => i !== null && i > DIAS_DE_RNC_PARADA).length,
    porMes: [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes)),
    porProblema: agrupar(rs, (r) => r.problema),
    porCliente: agrupar(rs, (r) => chaveDoCliente(r.cliente)),
    porItem: agrupar(rs.filter((r) => r.item), (r) => r.item).map((g) => ({ ...g, descricao: descricao.get(g.chave) ?? "" })),
    porProcesso: agrupar(rs, (r) => r.processo),
    porEtapa: [...etapas].map(([etapa, n]) => ({ etapa, abertas: n })).sort((a, b) => b.abertas - a.abertas),
    porIdade: FAIXAS_DE_IDADE.map((f, i) => ({
      rotulo: f.rotulo,
      abertas: idades.filter((d) => d !== null && d <= f.ate && (i === 0 || d > FAIXAS_DE_IDADE[i - 1].ate)).length,
    })),
  };
}

export interface Reincidencia {
  tipo: "item" | "cliente-problema";
  chave: string;
  descricao: string;
  reclamacoes: string[];

  dias: number;
}

export function reincidencias(rs: readonly Reclamacao[]): Reincidencia[] {
  const valem = rs.filter((r) => r.procede !== "nao");
  const juntar = (tipo: Reincidencia["tipo"], chave: (r: Reclamacao) => string | null, descricao: (r: Reclamacao) => string) => {
    const m = new Map<string, Reclamacao[]>();
    for (const r of valem) {
      const k = chave(r);
      if (k) m.set(k, [...(m.get(k) ?? []), r]);
    }

    return [...m]
      .map(([k, todas]) => [k, porRnc(todas)] as const)
      .filter(([, l]) => l.length >= 2)
      .map(([k, l]): Reincidencia => {
        const datas = l.map((r) => r.ocorrencia ?? r.abertaEm).filter((d): d is string => !!d).sort();
        return {
          tipo,
          chave: k,
          descricao: descricao(l[0]),
          reclamacoes: l.map((r) => r.id),
          dias: datas.length > 1 ? Math.round((Date.parse(datas[datas.length - 1]) - Date.parse(datas[0])) / 86_400_000) : 0,
        };
      });
  };
  return [
    ...juntar("item", (r) => r.item || null, (r) => r.descricaoItem),
    ...juntar("cliente-problema", (r) => `${chaveDoCliente(r.cliente)} · ${r.problema}`, (r) => `${chaveDoCliente(r.cliente)}: ${r.problema}`),
  ].sort((a, b) => b.reclamacoes.length - a.reclamacoes.length || a.chave.localeCompare(b.chave));
}

export interface LaudoDaReclamacao {
  numero: string | null;
  resultado: string | null;
  data: string | null;
  id: string;

  hidrolise: string[];
}

export interface NotaDaReclamacao {
  cliente: string;
  emissao: string | null;
  qtd: number | null;
  valor: number | null;
}

export interface Cruzamento {
  reclamacao: string;
  laudo: LaudoDaReclamacao | null;

  laudoAprovouEProcedeu: boolean;
  nota: NotaDaReclamacao | null;

  maquinas: string[];
}

export const ehNevoa = (r: Pick<Reclamacao, "problema">) => /n[ée]voa/i.test(r.problema);

export function cruzar(
  rs: readonly Reclamacao[],
  laudoPorOp: ReadonlyMap<string, LaudoDaReclamacao>,
  notaPorNfItem: ReadonlyMap<string, NotaDaReclamacao>,
  maquinasPorOp: ReadonlyMap<string, string[]>
): Cruzamento[] {
  return rs.map((r) => {
    const laudo = r.op ? laudoPorOp.get(r.op) ?? null : null;
    return {
      reclamacao: r.id,
      laudo,
      laudoAprovouEProcedeu: !!laudo?.resultado && /aprovad|^ar$/i.test(laudo.resultado) && !/reprov/i.test(laudo.resultado) && r.procede === "sim",

      nota: notaPorNfItem.get(chaveDaNota(r.nf, r.item)) ?? notaPorNfItem.get(chaveDaNota(r.nf, "*")) ?? null,
      maquinas: r.op ? maquinasPorOp.get(r.op) ?? [] : [],
    };
  });
}

export const chaveDaNota = (nf: string, item: string) => `${String(nf).replace(/\D/g, "").replace(/^0+/, "")}|${item.trim()}`;

export function reclamadoSobreFaturado(
  rs: readonly Reclamacao[],
  cruzamentos: readonly Cruzamento[],
  faturadoPorCliente: ReadonlyMap<string, number>
): { cliente: string; reclamacoes: number; qtdReclamada: number; faturado: number | null; pct: number | null }[] {
  const porId = new Map(cruzamentos.map((c) => [c.reclamacao, c]));
  const m = new Map<string, { cliente: string; ids: Set<string>; qtdReclamada: number }>();
  for (const r of rs) {
    if (r.procede !== "sim") continue;
    const cliente = porId.get(r.id)?.nota?.cliente;
    if (!cliente) continue;
    const g = m.get(cliente) ?? { cliente, ids: new Set<string>(), qtdReclamada: 0 };
    g.ids.add(r.id);
    g.qtdReclamada += r.qtdProblema ?? 0;
    m.set(cliente, g);
  }
  return [...m.values()]
    .map((g) => ({ cliente: g.cliente, reclamacoes: g.ids.size, qtdReclamada: g.qtdReclamada }))
    .map((g) => {
      const faturado = faturadoPorCliente.get(g.cliente) ?? null;
      return { ...g, faturado, pct: faturado ? Math.round((1000 * g.qtdReclamada) / faturado) / 10 : null };
    })
    .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || b.qtdReclamada - a.qtdReclamada);
}

export const mesDaReclamacao = (r: Pick<Reclamacao, "ocorrencia" | "abertaEm">) => (r.ocorrencia ?? r.abertaEm ?? "").slice(0, 7);

export interface MesDoIndicador {
  mes: string;
  rncs: number;
  procedentes: number;
  emAnalise: number;
  naoProcedem: number;

  ops: number | null;

  indicador: number | null;
  bateu: boolean | null;
  pecasProcedentes: number;
  devolucoes: number;
  despesa: number;
}

export function indicadorPorMes(rs: readonly Reclamacao[], opsPorMes: readonly { mes: string; ops: number }[], hojeISO: string): MesDoIndicador[] {
  const rncs = porRnc(rs);
  const meses = rncs.map(mesDaReclamacao).filter(Boolean).sort();
  if (!meses.length) return [];
  const ops = new Map(opsPorMes.map((o) => [o.mes, o.ops]));
  const saida: MesDoIndicador[] = [];
  for (let mes = meses[0]; mes <= hojeISO.slice(0, 7); mes = proximoMes(mes)) {
    const doMes = rncs.filter((r) => mesDaReclamacao(r) === mes);
    const procedentes = procedentesNoPeriodo(rs, `${mes}-01`, `${mes}-31`);
    const nOps = ops.get(mes) ?? null;
    const meta = nOps ? metaDeReclamacoes(procedentes, nOps) : null;
    saida.push({
      mes,
      rncs: doMes.length,
      procedentes,
      emAnalise: doMes.filter((r) => r.procede === "analise").length,
      naoProcedem: doMes.filter((r) => r.procede === "nao").length,
      ops: nOps,
      indicador: meta?.valor ?? null,
      bateu: meta?.bateu ?? null,
      pecasProcedentes: doMes.filter((r) => r.procede === "sim").reduce((s, r) => s + (r.qtdProblema ?? 0), 0),
      devolucoes: doMes.filter((r) => r.devolucao).length,
      despesa: doMes.reduce((s, r) => s + (r.despesa ?? 0), 0),
    });
  }
  return saida;
}

export const proximoMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
};

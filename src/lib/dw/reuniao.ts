import { erpSql } from "@/lib/erp/simulado/sql";
import { DIAS_DE_RECEM_LIBERADA, chaveOp, sqlProducaoPorOpDia } from "./producao";

import { itemEhLoteParcial } from "../loteParcial";

import { SomaDePerda, bomDaLinha, somarPerdaPor, type PerdaAberta } from "../producao/perda";
import { SomaDeLote, arredondarLote } from "../producao/loteMedio";

export function sqlFaturamentoVdPorDia(desdeISO: string, analistas: readonly string[]): string {
  return erpSql("sqlFaturamentoVdPorDia", { desdeISO, analistas });
}

export function sqlCarteiraProducaoPorOp(): string {
  return erpSql("sqlCarteiraProducaoPorOp", {  });
}

export function sqlOpsDoPeriodo(desdeISO: string): string {
  return sqlProducaoPorOpDia(desdeISO);
}

export function sqlMotivosPorOp(desdeISO: string): string {
  return erpSql("sqlMotivosPorOp", { desdeISO });
}

export function sqlCarteiraComercialVd(analistas: readonly string[]): string {
  return erpSql("sqlCarteiraComercialVd", { analistas });
}

export type FamiliaReuniao = "seriados" | "tecnico" | "chapa";

export const ROTULO_FAMILIA: Record<FamiliaReuniao, string> = {
  seriados: "Componentes seriados",
  tecnico: "Componentes técnicos",
  chapa: "Chapas estampadas",
};

export function familiaDaReuniao(descr: string | null | undefined): FamiliaReuniao {
  const d = descr ?? "";
  if (/\bCHAPA\b/i.test(d)) return "chapa";
  if (/\b(BUCHA|ENGRENAGEM)\b/i.test(d)) return "tecnico";
  return "seriados";
}

export interface Janela {
  rotulo: string;
  de: string;
  ate: string;
}

const dia2 = (n: number) => String(n).padStart(2, "0");

export function semanasDoMes(hojeISO: string): Janela[] {
  const [ano, mes] = hojeISO.split("-").map(Number);
  const janelas: Janela[] = [];
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  for (let d = 1; d <= ultimoDia; d++) {
    const data = new Date(Date.UTC(ano, mes - 1, d));
    if (data.getUTCDay() !== 1) continue;
    const fim = Math.min(d + 4, ultimoDia);
    janelas.push({
      rotulo: d === fim ? `${dia2(d)}/${dia2(mes)}` : `${dia2(d)} a ${dia2(fim)}/${dia2(mes)}`,
      de: `${ano}-${dia2(mes)}-${dia2(d)}`,
      ate: `${ano}-${dia2(mes)}-${dia2(fim)}`,
    });
  }

  const primeira = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay();
  if (primeira !== 1 && primeira !== 0 && primeira !== 6) {
    const fim = Math.min(1 + (5 - primeira), ultimoDia);
    const segunda = new Date(Date.UTC(ano, mes - 1, 1 - (primeira - 1))).toISOString().slice(0, 10);
    janelas.unshift({
      rotulo: `${segunda.slice(8, 10)}/${segunda.slice(5, 7)} a ${dia2(fim)}/${dia2(mes)}`,
      de: segunda,
      ate: `${ano}-${dia2(mes)}-${dia2(fim)}`,
    });
  }
  return janelas;
}

export function diasUteisDoMes(hojeISO: string): number {
  const [ano, mes] = hojeISO.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  let uteis = 0;
  for (let d = 1; d <= ultimo; d++) {
    const dow = new Date(Date.UTC(ano, mes - 1, d)).getUTCDay();
    if (dow >= 1 && dow <= 5) uteis++;
  }
  return uteis;
}

export interface ProducaoItemDia {
  dia: string;
  op: number;
  descr: string;
  aprov: number;
  refug: number;
  fora?: number;
}

export interface OpSaida {
  dia: string;
  op: number;
  descr: string;
  qtdOrdem: number | null;
}

export interface ResumoFamilia extends PerdaAberta {

  aprovado: number;

  refugado: number;

  fora: number;
  ops: number;

  loteMedio: number | null;

  lotesDeLoteParcial: number;

  loteMedioProduzido: number | null;
}

export type ResumoPorFamilia = Record<FamiliaReuniao | "geral", ResumoFamilia>;

const vazio = (): ResumoFamilia => ({
  aprovado: 0,
  refugado: 0,
  fora: 0,
  perda: null,
  perdaRefugo: null,
  perdaFora: null,
  ops: 0,
  loteMedio: null,
  lotesDeLoteParcial: 0,
  loteMedioProduzido: null,
});

export function resumirJanela(
  producao: ProducaoItemDia[],
  ops: OpSaida[],
  de: string,
  ate: string
): ResumoPorFamilia {
  const r: ResumoPorFamilia = {
    geral: vazio(), seriados: vazio(), tecnico: vazio(), chapa: vazio(),
  };

  const conjunto = () => ({ geral: new Set<number>(), seriados: new Set<number>(), tecnico: new Set<number>(), chapa: new Set<number>() });
  const somas = { geral: new SomaDePerda(), seriados: new SomaDePerda(), tecnico: new SomaDePerda(), chapa: new SomaDePerda() };

  const lotes = { geral: new SomaDeLote(), seriados: new SomaDeLote(), tecnico: new SomaDeLote(), chapa: new SomaDeLote() };
  for (const p of producao) {
    if (p.dia < de || p.dia > ate) continue;
    const f = familiaDaReuniao(p.descr);
    for (const chave of ["geral", f] as const) {
      const opNova = somas[chave].somar(p);
      lotes[chave].somarGeral(p.descr, p.aprov);
      if (opNova) lotes[chave].somarGeral(p.descr, p.refug);
    }
  }

  const opsContadas = conjunto();
  for (const o of ops) {
    if (o.dia < de || o.dia > ate) continue;
    const f = familiaDaReuniao(o.descr);

    for (const chave of ["geral", f] as const) {
      if (opsContadas[chave].has(o.op)) continue;
      opsContadas[chave].add(o.op);
      r[chave].ops++;
      lotes[chave].contarOp(o.op, o.descr, o.qtdOrdem);
    }
  }
  for (const chave of ["geral", "seriados", "tecnico", "chapa"] as const) {
    const alvo = r[chave];
    const t = somas[chave].totais;
    alvo.aprovado = t.bom;
    alvo.refugado = t.refugo;
    alvo.fora = t.fora;
    alvo.perda = t.perda;
    alvo.perdaRefugo = t.perdaRefugo;
    alvo.perdaFora = t.perdaFora;

    const lote = lotes[chave];
    alvo.lotesDeLoteParcial = lote.lotesDeLoteParcial;
    alvo.loteMedio = arredondarLote(lote.loteMedio);
    alvo.loteMedioProduzido = arredondarLote(lote.loteMedioComoOBi);
  }
  return r;
}

export interface VendaDia {
  dia: string;
  pecas: number;
  valor: number;
}

export function somarVendas(vendas: VendaDia[], de: string, ate: string): { pecas: number; valor: number } {
  let pecas = 0;
  let valor = 0;
  for (const v of vendas) {
    if (!v.dia || v.dia < de || v.dia > ate) continue;
    pecas += v.pecas || 0;
    valor += v.valor || 0;
  }
  return { pecas, valor };
}

export interface OpDeCarteira {
  op: string;
  descr: string;
  inicio: string;
  saldo: number;

  qtdOrdem?: number | null;
}

export interface CarteiraDaProgramacao {
  porFamilia: Record<FamiliaReuniao | "geral", { m: number; ops: number }>;

  importadoEm: string | null;

  semData?: { m: number; ops: number };

  basePintadaFora?: { m: number; ops: number };
}

export interface CarteiraDaReuniao {

  carteira: Record<FamiliaReuniao | "geral", { m: number; ops: number }>;

  programadasDw?: { m: number; ops: number };

  recemLiberadas?: { m: number; ops: number };

  programacao?: CarteiraDaProgramacao;

  zumbis: { m: number; ops: number };

  zumbisLista: OpDeCarteira[];

  semProgramacao: boolean;
}

export function resumirCarteiraProducao(
  linhas: OpDeCarteira[],
  opsProgramadas: ReadonlySet<string>,
  hojeISO: string
): CarteiraDaReuniao {
  const limite = new Date(`${hojeISO.slice(0, 10)}T00:00:00Z`).getTime();
  const zero = () => ({ m: 0, ops: 0 });
  const r: CarteiraDaReuniao = {
    carteira: { geral: zero(), seriados: zero(), tecnico: zero(), chapa: zero() },
    programadasDw: zero(),
    recemLiberadas: zero(),
    zumbis: zero(),
    zumbisLista: [],
    semProgramacao: opsProgramadas.size === 0,
  };
  for (const l of linhas) {
    const dias = (limite - new Date(`${l.inicio.slice(0, 10)}T00:00:00Z`).getTime()) / 86_400_000;
    const programada = opsProgramadas.has(chaveOp(l.op));
    const entra = programada || dias <= DIAS_DE_RECEM_LIBERADA;
    if (!entra) {
      r.zumbis.m += l.saldo || 0;
      r.zumbis.ops++;
      r.zumbisLista.push(l);
      continue;
    }

    const lado = programada ? r.programadasDw! : r.recemLiberadas!;
    lado.m += l.saldo || 0;
    lado.ops++;
    const f = familiaDaReuniao(l.descr);
    for (const alvo of [r.carteira.geral, r.carteira[f]]) {
      alvo.m += l.saldo || 0;
      alvo.ops++;
    }
  }
  r.zumbisLista.sort((a, b) => (b.saldo || 0) - (a.saldo || 0));
  return r;
}

export function carteiraDasLinhas(
  linhas: OpDeCarteira[],
  maquinas: { rotulo: string; chavesDeOp: ReadonlySet<string> }[]
): { rotulo: string; m: number; ops: number; loteMedio: number | null; lotesDeLoteParcial: number }[] {
  return maquinas.map((maq) => {
    let m = 0;
    let ops = 0;
    const lote = new SomaDeLote();
    for (const l of linhas) {
      if (!maq.chavesDeOp.has(chaveOp(l.op))) continue;
      m += l.saldo || 0;
      ops++;

      lote.contarOp(l.op, l.descr, l.qtdOrdem);
    }
    return {
      rotulo: maq.rotulo,
      m,
      ops,
      loteMedio: arredondarLote(lote.loteMedio),
      lotesDeLoteParcial: lote.lotesDeLoteParcial,
    };
  });
}

export function semanaAnterior(hojeISO: string): Janela {
  const hoje = new Date(`${hojeISO.slice(0, 10)}T12:00:00Z`);
  const dow = hoje.getUTCDay();

  const diasAteSexta = (dow - 5 + 7) % 7 || 7;
  const sexta = new Date(hoje.getTime() - diasAteSexta * 86_400_000);
  const segunda = new Date(sexta.getTime() - 4 * 86_400_000);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const br = (d: Date) => `${iso(d).slice(8, 10)}/${iso(d).slice(5, 7)}`;
  return { rotulo: `${br(segunda)} a ${br(sexta)}`, de: iso(segunda), ate: iso(sexta) };
}

export function mesDaSemana(semana: Janela): string {
  return mesDoDia(semana.ate);
}

export type MarcaDaSemana = "anterior" | "em_curso" | "fechada" | "futura";

export function marcaDaSemana(s: Janela, anterior: Janela, hojeISO: string): MarcaDaSemana {
  if (s.de === anterior.de) return "anterior";
  if (s.de > hojeISO) return "futura";
  return hojeISO <= s.ate ? "em_curso" : "fechada";
}

const SUFIXOS_DE_FILIAL = new Set([
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT",
  "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
  "II", "III", "IV", "FIL", "FILIAL", "LTDA", "SA",
]);

export function agruparCliente(nome: string | null | undefined): string {
  const bruto = (nome ?? "").toUpperCase().replace(/[.\-_/]+/g, " ").replace(/\s+/g, " ").trim();
  if (!bruto) return "SEM NOME";
  let s = bruto;
  s = s.replace(/\s*F\d+$/, "");
  s = s.replace(/\s*\d+$/, "");
  for (;;) {
    const tokens = s.split(" ");
    if (tokens.length <= 1) break;
    const ultimo = tokens[tokens.length - 1];
    if (!SUFIXOS_DE_FILIAL.has(ultimo)) break;
    tokens.pop();
    s = tokens.join(" ");
  }
  return s.trim() || bruto;
}

export interface VendaCliente {
  nome: string;
  pecas: number;
  valor: number;
}

export function agruparVendasPorCliente(
  linhas: VendaCliente[]
): { cliente: string; pecas: number; valor: number; nomes: string[] }[] {
  const mapa = new Map<string, { pecas: number; valor: number; nomes: Set<string> }>();
  for (const l of linhas) {
    const chave = agruparCliente(l.nome);
    const atual = mapa.get(chave) ?? { pecas: 0, valor: 0, nomes: new Set<string>() };
    atual.pecas += l.pecas || 0;
    atual.valor += l.valor || 0;
    if (l.nome) atual.nomes.add(l.nome);
    mapa.set(chave, atual);
  }
  return [...mapa.entries()]
    .map(([cliente, v]) => ({ cliente, pecas: v.pecas, valor: v.valor, nomes: [...v.nomes].sort() }))
    .sort((a, b) => b.pecas - a.pecas);
}

export function medianaPonderada(pares: { dias: number; ops: number }[], p = 0.5): number | null {
  const ordenado = [...pares].filter((x) => x.ops > 0).sort((a, b) => a.dias - b.dias);
  const total = ordenado.reduce((s, x) => s + x.ops, 0);
  if (total === 0) return null;
  const alvo = total * p;
  let acumulado = 0;
  for (const x of ordenado) {
    acumulado += x.ops;
    if (acumulado >= alvo) return x.dias;
  }
  return ordenado[ordenado.length - 1].dias;
}

export function diaAnteriorComProducao(producao: ProducaoItemDia[], hojeISO: string): string | null {
  let melhor: string | null = null;
  for (const p of producao) {
    if (p.dia >= hojeISO) continue;
    if (melhor === null || p.dia > melhor) melhor = p.dia;
  }
  return melhor;
}

export interface OpDoPeriodo {
  dia: string;
  op: number;
  descr: string;

  familia: string;
  aprov: number;
  refug: number;
  qtdOrdem: number | null;

  fora?: number;
}

export interface MotivoDeOp {
  op: number;
  motivo: string;
  pecas: number;
}

export function mesDoDia(diaISO: string): string {
  return diaISO.slice(0, 7);
}

export function mesesDisponiveis(ops: OpDoPeriodo[]): string[] {
  return [...new Set(ops.map((o) => mesDoDia(o.dia)))].sort().reverse();
}

const NOMES_DE_MES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
export function rotuloDoMes(mesISO: string): string {
  const [ano, m] = mesISO.split("-");
  const i = Number(m) - 1;
  return i >= 0 && i < 12 ? `${NOMES_DE_MES[i]}/${ano}` : mesISO;
}

export interface PerdaDeOp {
  op: number;
  descr: string;
  familia: string;

  qtdOrdem: number | null;

  aprov: number;

  aprovDia: number;

  dias: { dia: string; aprov: number }[];
  refug: number;

  fora: number;

  perdaRefugo: number | null;
  perdaFora: number | null;

  perda: number | null;

  motivos: { motivo: string; pecas: number }[];
}

export function topPerdasDoDia(
  ops: OpDoPeriodo[],
  motivos: MotivoDeOp[],
  dia: string,
  n = 10
): PerdaDeOp[] {
  const porOp = new Map<number, { motivo: string; pecas: number }[]>();
  for (const m of motivos) {
    if (!porOp.has(m.op)) porOp.set(m.op, []);
    porOp.get(m.op)!.push({ motivo: m.motivo, pecas: m.pecas || 0 });
  }

  const daOp = somarPerdaPor(ops, (o) => o.op);
  const diasPorOp = new Map<number, Map<string, number>>();
  for (const o of ops) {
    if (!diasPorOp.has(o.op)) diasPorOp.set(o.op, new Map());
    const d = diasPorOp.get(o.op)!;
    d.set(o.dia, (d.get(o.dia) ?? 0) + bomDaLinha(o));
  }
  return ops

    .filter((o) => {
      if (o.dia !== dia || itemEhLoteParcial(o.descr)) return false;
      const t = daOp.get(o.op);
      return Boolean(t && t.refugo + t.fora > 0);
    })
    .map((o) => {
      const t = daOp.get(o.op)!;
      const dias = [...(diasPorOp.get(o.op) ?? new Map<string, number>()).entries()]
        .map(([d, aprov]) => ({ dia: d, aprov }))
        .sort((a, b) => a.dia.localeCompare(b.dia));
      return {
        op: o.op,
        descr: o.descr,
        familia: o.familia,
        qtdOrdem: o.qtdOrdem,
        aprov: t.bom,
        aprovDia: bomDaLinha(o),
        dias,
        refug: t.refugo,
        fora: t.fora,
        perda: t.perda,
        perdaRefugo: t.perdaRefugo,
        perdaFora: t.perdaFora,
        motivos: (porOp.get(o.op) ?? []).sort((a, b) => b.pecas - a.pecas),
      };
    })
    .sort((a, b) => (b.perda ?? 0) - (a.perda ?? 0) || b.refug + b.fora - (a.refug + a.fora))
    .slice(0, n);
}

export interface PerdaDeFamilia {
  familia: string;

  aprov: number;
  refug: number;

  fora: number;

  perda: number;
  perdaRefugo: number | null;
  perdaFora: number | null;
  ops: number;

  parte: number;

  loteMedio: number | null;
}

export const MINIMO_PECAS_DA_FAMILIA = 200;

export const PARTE_MINIMA_DA_FAMILIA = 0.01;
export const OPS_MINIMAS_DA_FAMILIA = 2;

export interface FamiliaRepresentativa {

  parte: number;

  ops: number;
}
export const REPRESENTATIVA_PADRAO: FamiliaRepresentativa = { parte: PARTE_MINIMA_DA_FAMILIA, ops: OPS_MINIMAS_DA_FAMILIA };

export function topFamiliasDoMes(
  ops: OpDoPeriodo[],
  mes: string,
  n = 10,
  minimo = MINIMO_PECAS_DA_FAMILIA,
  representativa: FamiliaRepresentativa = REPRESENTATIVA_PADRAO
): { linhas: PerdaDeFamilia[]; forasPorBase: number; forasPorParte: number; totalDoMes: number } {

  const nomeDa = (o: OpDoPeriodo) => (o.familia || "").trim() || "(sem família no cadastro)";
  const doMes = ops.filter((o) => mesDoDia(o.dia) === mes);
  const nomes = new Map(doMes.map((o) => [o.op, nomeDa(o)]));
  const somas = [...somarPerdaPor(doMes, (o) => nomes.get(Number(o.op)) ?? "(sem família no cadastro)").entries()];

  const totalDoMes = somas.reduce((s, [, t]) => s + t.bom, 0);
  const todas: PerdaDeFamilia[] = somas.map(([familia, t]) => ({
    familia,
    aprov: t.bom,
    refug: t.refugo,
    fora: t.fora,
    perda: t.perda ?? 0,
    perdaRefugo: t.perdaRefugo,
    perdaFora: t.perdaFora,
    ops: t.ops,
    parte: totalDoMes > 0 ? t.bom / totalDoMes : 0,
    loteMedio: resumirOps(doMes.filter((o) => (nomes.get(Number(o.op)) ?? "(sem família no cadastro)") === familia), `${mes}-01`, `${mes}-31`).loteMedio,
  }));
  const comBase = todas.filter((f) => f.aprov + f.refug + f.fora >= minimo);
  const representativas = comBase.filter((f) => f.parte >= representativa.parte && f.ops >= representativa.ops);
  return {
    linhas: representativas.sort((a, b) => b.perda - a.perda).slice(0, n),
    forasPorBase: todas.length - comBase.length,
    forasPorParte: comBase.length - representativas.length,
    totalDoMes,
  };
}

export function resumirOps(ops: OpDoPeriodo[], de: string, ate: string): ResumoFamilia {

  const soma = new SomaDePerda();

  const lote = new SomaDeLote();
  for (const o of ops) {
    if (o.dia < de || o.dia > ate) continue;
    const opNova = soma.somar(o);
    lote.somarGeral(o.descr, o.aprov);
    if (!opNova) continue;
    lote.somarGeral(o.descr, o.refug);
    lote.contarOp(o.op, o.descr, o.qtdOrdem);
  }
  const t = soma.totais;
  return {
    aprovado: t.bom,
    refugado: t.refugo,
    fora: t.fora,
    perda: t.perda,
    perdaRefugo: t.perdaRefugo,
    perdaFora: t.perdaFora,
    ops: t.ops,
    loteMedio: lote.loteMedio,
    lotesDeLoteParcial: lote.lotesDeLoteParcial,
    loteMedioProduzido: arredondarLote(lote.loteMedioComoOBi),
  };
}

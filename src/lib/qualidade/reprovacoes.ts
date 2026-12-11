import { EnsaioRealizado, ResultadoTeste } from "./types";
import { avaliarValor, resultadoDoEnsaio, specDoSlot } from "./avaliar";
import type { EscalaEnsaio } from "./escala";

export type EscalaDe = (nomeTeste: string) => EscalaEnsaio | null | undefined;
import { mesDeDataTexto, normalizarNomeTeste } from "./graficos";
import { dataDoEnsaioISO } from "./datas";

export type EnsaioAnalise = Pick<
  EnsaioRealizado,
  | "id"
  | "numero"
  | "familia"
  | "produto"
  | "op"
  | "fornecedor"
  | "tipoMaterial"
  | "data"
  | "testado"
  | "testes"
  | "resultadoGeral"
>;

export type Dimensao = "familia" | "fornecedor";

export interface ContagemTeste {
  nome: string;

  medidos: number;

  reprovados: number;

  taxa: number;
}

export interface LaudoReprovado {

  id: string | null;

  numero: string;
  data: string | null;
  produto: string | null;
  op: string | null;

  testes: string[];

  falhas: FalhaDoEnsaio[];

  manual: boolean;
}

export interface GrupoReprovacao {
  chave: string;

  total: number;
  reprovados: number;
  ar: number;

  taxa: number;

  amostraBaixa: boolean;

  testeCritico: ContagemTeste | null;

  testes: ContagemTeste[];

  laudos: LaudoReprovado[];
}

export const MINIMO_CONFIAVEL = 5;

function temVeredito(e: EnsaioAnalise, escalaDe?: EscalaDe): boolean {
  if (e.testado === false) return false;
  return resultadoDoEnsaio(e, escalaDe) !== null;
}

export function apenasReprovados(ensaios: EnsaioAnalise[], escalaDe?: EscalaDe): EnsaioAnalise[] {
  return ensaios.filter((e) => e.testado !== false && resultadoDoEnsaio(e, escalaDe) === "Reprovado");
}

export function filtrarPorMeses(
  ensaios: EnsaioAnalise[],
  meses: number,
  hoje = new Date()
): EnsaioAnalise[] {
  if (!meses || meses <= 0) return ensaios;
  const limite = new Date(hoje.getFullYear(), hoje.getMonth() - (meses - 1), 1);
  const chaveLimite = `${limite.getFullYear()}-${String(limite.getMonth() + 1).padStart(2, "0")}`;
  return ensaios.filter((e) => {
    const chave = mesDeDataTexto(e.data);
    if (!chave) return true;
    return chave >= chaveLimite;
  });
}

export function filtrarPorDias(
  ensaios: EnsaioAnalise[],
  dias: number,
  hojeIso: string
): EnsaioAnalise[] {
  if (!dias || dias <= 0) return ensaios;
  const limiteMs = Date.parse(`${hojeIso}T12:00:00Z`) - (dias - 1) * 86_400_000;
  const limite = new Date(limiteMs).toISOString().slice(0, 10);
  return ensaios.filter((e) => {
    const dia = dataDoEnsaioISO(e.data);
    if (!dia) return true;
    return dia >= limite;
  });
}

export function mesesDoPeriodo(periodo: string, hojeIso: string): string[] | null {
  if (!periodo || periodo === "0") return null;
  const n = Number(periodo.slice(1));
  if (!Number.isFinite(n) || n <= 0) return null;
  const [ano, mes, dia] = hojeIso.split("-").map(Number);
  let inicio: Date;
  if (periodo.startsWith("d")) inicio = new Date(Date.UTC(ano, mes - 1, dia - (n - 1)));
  else if (periodo.startsWith("m")) inicio = new Date(Date.UTC(ano, mes - 1 - (n - 1), 1));
  else return null;
  const meses: string[] = [];
  const cursor = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth(), 1));
  const fim = new Date(Date.UTC(ano, mes - 1, 1));
  while (cursor.getTime() <= fim.getTime()) {
    meses.push(`${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}`);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return meses;
}

export function ensaiosNoPeriodo(ensaios: EnsaioAnalise[], periodo: string, hojeIso: string, hoje: Date = new Date()): EnsaioAnalise[] {
  if (periodo.startsWith("d")) return filtrarPorDias(ensaios, Number(periodo.slice(1)), hojeIso);
  if (periodo.startsWith("m")) return filtrarPorMeses(ensaios, Number(periodo.slice(1)), hoje);
  return ensaios;
}

export function filtroDosMeses(meses: readonly string[]): string {
  const partes: string[] = [];
  for (const m of meses) {
    const [a, mm] = m.split("-");
    partes.push(`data_texto.like.*/${mm}/${a}*`, `data_texto.like.${a}-${mm}-*`);
    if (mm.startsWith("0")) partes.push(`data_texto.like.*/${mm.slice(1)}/${a}*`);
  }

  partes.push("data_texto.is.null", "data_texto.not.match.[0-9]/[0-9]+/20[0-9][0-9]");
  return partes.join(",");
}

export function contarTestes(ensaios: EnsaioAnalise[], escalaDe?: EscalaDe): ContagemTeste[] {
  const mapa = new Map<string, { nome: string; medidos: number; reprovados: number }>();

  for (const e of ensaios) {
    const { medidos, reprovados } = testesDoEnsaio(e, escalaDe);
    for (const [chave, nome] of medidos) {
      if (!mapa.has(chave)) mapa.set(chave, { nome, medidos: 0, reprovados: 0 });
      mapa.get(chave)!.medidos += 1;
    }
    for (const chave of reprovados) mapa.get(chave)!.reprovados += 1;
  }

  return [...mapa.values()]
    .map((t) => ({ ...t, taxa: t.medidos > 0 ? t.reprovados / t.medidos : 0 }))
    .sort((a, b) => b.reprovados - a.reprovados || b.taxa - a.taxa);
}

function testesDoEnsaio(
  e: EnsaioAnalise,
  escalaDe?: EscalaDe
): { medidos: Map<string, string>; reprovados: Set<string> } {

  const medidos = new Map<string, string>();
  const reprovados = new Set<string>();

  for (const t of e.testes ?? []) {
    const chave = normalizarNomeTeste(t.nome ?? "");
    if (!chave) continue;
    const valores = valoresDoTeste(t);
    const algumPreenchido = valores.some((v) => v !== null && v !== undefined && v !== "");
    if (!algumPreenchido) continue;

    if (!medidos.has(chave)) medidos.set(chave, t.nome);

    const escala = escalaDe?.(t.nome ?? "") ?? null;
    const reprovou = t.subResultados
      ? Object.entries(t.subResultados).some(
          ([slot, v]) => avaliarValor(specDoSlot(t, slot), v, slot, escala, t.nome) === "reprovado"
        )
      : avaliarValor(t.especificacao, t.resultado, undefined, escala, t.nome) === "reprovado";
    if (reprovou) reprovados.add(chave);
  }

  return { medidos, reprovados };
}

export function testesReprovadosDoEnsaio(e: EnsaioAnalise, escalaDe?: EscalaDe): string[] {
  const { medidos, reprovados } = testesDoEnsaio(e, escalaDe);
  return [...reprovados].map((k) => medidos.get(k) ?? k);
}

export interface FalhaDoEnsaio {
  teste: string;

  slot: string | null;
  especificacao: string | null;
  valor: string | number | null;
}

export function falhasDoEnsaio(e: EnsaioAnalise, escalaDe?: EscalaDe): FalhaDoEnsaio[] {
  const falhas: FalhaDoEnsaio[] = [];
  for (const t of e.testes ?? []) {
    if (!t.nome) continue;
    const escala = escalaDe?.(t.nome) ?? null;
    if (t.subResultados) {
      for (const [slot, v] of Object.entries(t.subResultados)) {
        if (v === null || v === undefined || v === "") continue;
        const spec = specDoSlot(t, slot);
        if (avaliarValor(spec, v, slot, escala, t.nome) === "reprovado") falhas.push({ teste: t.nome, slot, especificacao: spec, valor: v });
      }
    } else if (t.resultado !== null && t.resultado !== undefined && t.resultado !== "") {
      if (avaliarValor(t.especificacao, t.resultado, undefined, escala, t.nome) === "reprovado") {
        falhas.push({ teste: t.nome, slot: null, especificacao: t.especificacao, valor: t.resultado });
      }
    }
  }
  return falhas;
}

function valoresDoTeste(t: ResultadoTeste): (string | number | null | undefined)[] {
  return t.subResultados ? Object.values(t.subResultados) : [t.resultado];
}

function laudosReprovados(reprovados: EnsaioAnalise[], escalaDe?: EscalaDe): LaudoReprovado[] {

  const dia = new Map<EnsaioAnalise, string>(
    reprovados.map((e) => [e, dataDoEnsaioISO(e.data) ?? ""])
  );

  return [...reprovados]
    .sort((a, b) => {
      const da = dia.get(a) ?? "";
      const db = dia.get(b) ?? "";
      if (da !== db) {
        if (!da) return 1;
        if (!db) return -1;
        return db.localeCompare(da);
      }
      return b.numero.localeCompare(a.numero);
    })
    .map((e) => {
      const testes = testesReprovadosDoEnsaio(e, escalaDe);
      return {
        id: e.id ?? null,
        numero: e.numero,
        data: e.data ?? null,
        produto: e.produto ?? null,
        op: e.op ?? null,
        testes,
        falhas: falhasDoEnsaio(e, escalaDe),

        manual: testes.length === 0,
      };
    });
}

export function agruparReprovacoes(
  ensaios: EnsaioAnalise[],
  dimensao: Dimensao,
  escalaDe?: EscalaDe
): GrupoReprovacao[] {
  const comVeredito = ensaios.filter((e) => temVeredito(e, escalaDe));
  const grupos = new Map<string, EnsaioAnalise[]>();

  for (const e of comVeredito) {
    const bruto = (dimensao === "familia" ? e.familia : e.fornecedor) ?? "";
    const chave = bruto.trim();
    if (!chave) continue;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave)!.push(e);
  }

  const resultado: GrupoReprovacao[] = [];
  for (const [chave, lista] of grupos) {
    let reprovados = 0;
    let ar = 0;
    for (const e of lista) {
      const v = resultadoDoEnsaio(e, escalaDe);
      if (v === "Reprovado") reprovados++;
      else if (v === "AR") ar++;
    }

    const osReprovados = lista.filter((e) => resultadoDoEnsaio(e, escalaDe) === "Reprovado");
    const testes = contarTestes(osReprovados, escalaDe);
    resultado.push({
      chave,
      total: lista.length,
      reprovados,
      ar,
      taxa: lista.length > 0 ? reprovados / lista.length : 0,
      amostraBaixa: lista.length < MINIMO_CONFIAVEL,
      testeCritico: testes.find((t) => t.reprovados > 0) ?? null,
      testes: testes.filter((t) => t.reprovados > 0),
      laudos: laudosReprovados(osReprovados, escalaDe),
    });
  }

  return resultado.sort(
    (a, b) => b.reprovados - a.reprovados || b.taxa - a.taxa || a.chave.localeCompare(b.chave)
  );
}

export interface ResumoGeral {
  total: number;
  reprovados: number;
  ar: number;
  taxa: number;

  semFornecedor: number;
}

export function resumoGeral(ensaios: EnsaioAnalise[], escalaDe?: EscalaDe): ResumoGeral {
  const comVeredito = ensaios.filter((e) => temVeredito(e, escalaDe));
  let reprovados = 0;
  let ar = 0;
  let semFornecedor = 0;
  for (const e of comVeredito) {
    const v = resultadoDoEnsaio(e, escalaDe);
    if (v === "Reprovado") reprovados++;
    else if (v === "AR") ar++;
    if (!(e.fornecedor ?? "").trim()) semFornecedor++;
  }
  return {
    total: comVeredito.length,
    reprovados,
    ar,
    taxa: comVeredito.length > 0 ? reprovados / comVeredito.length : 0,
    semFornecedor,
  };
}

export interface PontoMes {
  mes: string;
  total: number;
  reprovados: number;
  taxa: number;
}

export function evolucaoMensal(ensaios: EnsaioAnalise[], escalaDe?: EscalaDe): PontoMes[] {
  const mapa = new Map<string, { total: number; reprovados: number }>();
  for (const e of ensaios.filter((e) => temVeredito(e, escalaDe))) {
    const mes = mesDeDataTexto(e.data);
    if (!mes) continue;
    if (!mapa.has(mes)) mapa.set(mes, { total: 0, reprovados: 0 });
    const m = mapa.get(mes)!;
    m.total += 1;
    if (resultadoDoEnsaio(e, escalaDe) === "Reprovado") m.reprovados += 1;
  }
  return [...mapa.entries()]
    .map(([mes, v]) => ({ mes, ...v, taxa: v.total > 0 ? v.reprovados / v.total : 0 }))
    .sort((a, b) => a.mes.localeCompare(b.mes));
}

export function formatarTaxa(t: number): string {
  return `${(t * 100).toFixed(1).replace(".", ",")}%`;
}

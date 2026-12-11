import { resultadoDoEnsaio, type ResultadoGeral, type TesteComResultado } from "./avaliar";
import type { EscalaEnsaio } from "./escala";
import { itemEhLoteParcial } from "../loteParcial";
import { numeroDaOp } from "./laudoPorOp";

export const ITENS_POR_LISTA = 4;
export const DIAS_DE_REPROVACAO = 7;
export const DIAS_DE_LAUDO = 7;

export interface EnsaioDoCabecalho {
  id: string;
  op: string | null;
  produto: string | null;
  familia: string | null;

  dataISO: string | null;
  testado: boolean;
  resultadoGeral: string | null;
  testes: TesteComResultado[];
}

export interface LinhaDoCabecalho {
  id: string;
  titulo: string;
  detalhe: string;
  quando: string;
}

export interface ResumoDeEnsaios {

  total: number;
  testados: number;

  guardados: number;
  aprovados: number;
  reprovados: number;
  ar: number;

  semResultado: number;

  taxaDeReprovacao: number | null;
  reprovadosRecentes: { total: number; lista: LinhaDoCabecalho[] };
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function diasAtrasISO(hojeISO: string, n: number): string {
  const d = new Date(`${hojeISO}T12:00:00`);
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

export function resumirEnsaios(
  ensaios: readonly EnsaioDoCabecalho[],
  escalaDe: ((nome: string) => EscalaEnsaio | null | undefined) | undefined,
  hojeISO: string
): ResumoDeEnsaios {
  const mes = hojeISO.slice(0, 7);
  const desde = diasAtrasISO(hojeISO, DIAS_DE_REPROVACAO);
  const r: ResumoDeEnsaios = {
    total: 0, testados: 0, guardados: 0, aprovados: 0, reprovados: 0, ar: 0, semResultado: 0,
    taxaDeReprovacao: null, reprovadosRecentes: { total: 0, lista: [] },
  };
  const recentes: { e: EnsaioDoCabecalho; dia: string }[] = [];
  for (const e of ensaios) {
    if (!e.dataISO || e.dataISO > hojeISO) continue;
    const veredito: ResultadoGeral | null = resultadoDoEnsaio(e, escalaDe);
    if (veredito === "Reprovado" && e.dataISO >= desde) recentes.push({ e, dia: e.dataISO });
    if (e.dataISO.slice(0, 7) !== mes) continue;
    r.total++;
    if (!e.testado) {
      r.guardados++;
      continue;
    }
    r.testados++;
    if (veredito === "Aprovado") r.aprovados++;
    else if (veredito === "Reprovado") r.reprovados++;
    else if (veredito === "AR") r.ar++;
    else r.semResultado++;
  }
  const comVeredito = r.aprovados + r.ar + r.reprovados;
  r.taxaDeReprovacao = comVeredito > 0 ? r.reprovados / comVeredito : null;
  recentes.sort((a, b) => b.dia.localeCompare(a.dia));
  r.reprovadosRecentes = {
    total: recentes.length,
    lista: recentes.slice(0, ITENS_POR_LISTA).map(({ e, dia }) => ({
      id: e.id,
      titulo: e.produto?.trim() || e.familia?.trim() || "sem produto",
      detalhe: e.op ? `OP ${e.op}` : "",
      quando: ddmm(dia),
    })),
  };
  return r;
}

export function chegadasPorRegistrar(
  recebidos: readonly { dia: string; nf: string; item: string; descr: string; qtd: number; un: string; classe: { rotulo: string }; registro: unknown }[],
  hojeISO: string,
  dias = DIAS_DE_LAUDO
): { total: number; lista: LinhaDoCabecalho[] } {
  const desde = diasAtrasISO(hojeISO, dias);
  const faltam = recebidos.filter((r) => r.dia >= desde && !r.registro).sort((a, b) => b.dia.localeCompare(a.dia));
  return {
    total: faltam.length,
    lista: faltam.slice(0, ITENS_POR_LISTA).map((r) => ({
      id: `${r.nf}|${r.item}`,
      titulo: r.descr || r.item,
      detalhe: `${r.classe.rotulo} · NF ${numeroDaOp(r.nf)}`,
      quando: ddmm(r.dia),
    })),
  };
}

export interface ProduzidoDoErp {
  op: number | string;
  descr: string;
  ultimoDia: string;
}

export function laudosPorFazer(
  produzidos: readonly ProduzidoDoErp[],
  opsComLaudo: ReadonlySet<string>,
  hojeISO: string,
  dias = DIAS_DE_LAUDO
): { total: number; lista: LinhaDoCabecalho[]; loteParcial: number } {
  const desde = diasAtrasISO(hojeISO, dias);
  const semLaudo = produzidos
    .filter((p) => p.ultimoDia >= desde && !opsComLaudo.has(numeroDaOp(p.op)))
    .sort((a, b) => b.ultimoDia.localeCompare(a.ultimoDia));
  const faltam = semLaudo.filter((p) => !itemEhLoteParcial(p.descr));
  return {
    total: faltam.length,
    loteParcial: semLaudo.length - faltam.length,
    lista: faltam.slice(0, ITENS_POR_LISTA).map((p) => ({
      id: String(p.op),
      titulo: p.descr?.trim() || "sem descrição",
      detalhe: `OP ${p.op}`,
      quando: ddmm(p.ultimoDia),
    })),
  };
}

import { erpSql } from "@/lib/erp/simulado/sql";
import { HOJE_NA_FABRICA_SQL } from "./hoje";

export const ESTABELECIMENTO = 100;

export const ESTADOS_ENCERRADOS = ["Terminada", "Finalizada"] as const;

export const ESTADO_INICIADA = "Iniciada";

export const MARCA_OP_UNICA = "/* OP única (ERP-06) */";

export function sqlOpUnica(filtro = ""): string {
  return erpSql("sqlOpUnica", { filtro });
}

export function cteOpUnica(filtro = "", nome = "opUnica"): string {
  return `${nome} as (
      ${sqlOpUnica(filtro)}
    )`;
}

export function sqlOpViva(desdeSql: string, u = "u"): string {
  return `((${u}.inicio >= ${desdeSql} or coalesce(${u}.produzida, 0) > 0 or ${u}.estado = '${ESTADO_INICIADA}') and ${sqlOpExisteNoErp(u)})`;
}

export const DIAS_PARA_OP_SEM_RESERVA = 30;

export function sqlOpExisteNoErp(u = "u"): string {
  return erpSql("sqlOpExisteNoErp", { u });
}

export function sqlOpSemVidaAntesDaJanela(desdeSql: string, u = "u"): string {
  return `((${u}.inicio < ${desdeSql} or ${u}.inicio is null) and coalesce(${u}.produzida, 0) <= 0 and coalesce(${u}.estado, '') <> '${ESTADO_INICIADA}')`;
}

export interface OperacaoDoRoteiro {

  operacao: number;

  nome: string;

  grupo: string;

  maquina: string;

  tempoMaquina: number | null;

  tempoPreparo: number | null;
}

export interface OrdemAberta {
  op: string;
  item: string;
  descricao: string;
  estado: string;

  qtde: number;

  saldo: number;

  prazo: string | null;

  inicio: string | null;
  cliente: string;

  referencia: string;

  roteiro: OperacaoDoRoteiro[];

  rodandoEm: string | null;
}

export function sqlOrdensAbertas(desdeISO: string): string {
  return erpSql("sqlOrdensAbertas", { desdeISO });
}

export function sqlOpsAbertasAntesDaJanela(desdeISO: string): string {
  return erpSql("sqlOpsAbertasAntesDaJanela", { desdeISO });
}

export interface OpsAntesDaJanela {
  ops: number;

  saldo: number;

  maisAntiga: string | null;
}

export function montarAntesDaJanela(linha: { ops?: unknown; saldo?: unknown; maisAntiga?: unknown } | undefined): OpsAntesDaJanela {
  return {
    ops: numero(linha?.ops),
    saldo: numero(linha?.saldo),
    maisAntiga: dataOuNada(linha?.maisAntiga),
  };
}

export function sqlRoteiroDosItens(desdeISO: string): string {
  return erpSql("sqlRoteiroDosItens", { desdeISO });
}

export interface LinhaDaOrdem {
  op: unknown;
  item: unknown;
  descricao: unknown;
  estado: unknown;
  qtde: unknown;
  saldo: unknown;
  prazo: unknown;
  inicio: unknown;
  cliente: unknown;
  referencia: unknown;
  rodandoEm: unknown;
}

export interface LinhaDoRoteiro {
  item: unknown;
  operacao: unknown;
  nome: unknown;
  grupo: unknown;
  maquina: unknown;
  tempoMaquina: unknown;
  tempoPreparo: unknown;
}

const texto = (v: unknown): string => String(v ?? "").trim();

const chaveDoItem = (v: unknown): string => texto(v).toUpperCase();

const numero = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const numeroOuNada = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const dataOuNada = (v: unknown): string | null => {
  const s = texto(v).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  if (s.startsWith("9999") || s === "0001-01-01") return null;
  return s;
};

export function montarOrdensAbertas(
  ordens: LinhaDaOrdem[],
  roteiros: LinhaDoRoteiro[]
): OrdemAberta[] {

  const porItem = new Map<string, OperacaoDoRoteiro[]>();
  for (const l of roteiros) {
    const item = chaveDoItem(l.item);
    if (!item) continue;
    const grupo = texto(l.grupo);
    if (!grupo) continue;
    if (!porItem.has(item)) porItem.set(item, []);
    porItem.get(item)!.push({
      operacao: numero(l.operacao),
      nome: texto(l.nome),
      grupo,
      maquina: texto(l.maquina) || grupo,
      tempoMaquina: numeroOuNada(l.tempoMaquina),
      tempoPreparo: numeroOuNada(l.tempoPreparo),
    });
  }
  for (const lista of porItem.values()) lista.sort((a, b) => a.operacao - b.operacao);

  const saida: OrdemAberta[] = [];
  for (const l of ordens) {
    const op = texto(l.op);
    if (!op) continue;
    const item = texto(l.item);
    saida.push({
      op,
      item,
      descricao: texto(l.descricao),
      estado: texto(l.estado),
      qtde: numero(l.qtde),
      saldo: numero(l.saldo),
      prazo: dataOuNada(l.prazo),
      inicio: dataOuNada(l.inicio),
      cliente: texto(l.cliente),
      referencia: texto(l.referencia),
      roteiro: porItem.get(chaveDoItem(item)) ?? [],
      rodandoEm: texto(l.rodandoEm) || null,
    });
  }
  return saida;
}

export function filaDaMaquina(
  ordens: OrdemAberta[],
  maquina: string,
  saldoMinimo = 0.0001
): OrdemAberta[] {
  const alvo = maquina.trim().toUpperCase();
  if (!alvo) return [];
  return ordens.filter(
    (o) =>
      o.saldo >= saldoMinimo &&
      o.roteiro.some(
        (r) => r.maquina.toUpperCase() === alvo || r.grupo.toUpperCase() === alvo
      )
  );
}

export function maquinasComFila(
  ordens: OrdemAberta[]
): { maquina: string; grupo: string; ops: number; saldo: number }[] {
  const conta = new Map<string, { maquina: string; grupo: string; ops: number; saldo: number }>();
  for (const o of ordens) {

    const vistas = new Set<string>();
    for (const r of o.roteiro) {
      if (vistas.has(r.maquina)) continue;
      vistas.add(r.maquina);
      const atual = conta.get(r.maquina) ?? { maquina: r.maquina, grupo: r.grupo, ops: 0, saldo: 0 };
      atual.ops += 1;
      atual.saldo += o.saldo;
      conta.set(r.maquina, atual);
    }
  }
  return [...conta.values()].sort((a, b) => b.ops - a.ops || a.maquina.localeCompare(b.maquina));
}

export function ordensSemMaquina(ordens: OrdemAberta[]): {
  total: number;
  ops: string[];
  itens: string[];
} {
  const sem = ordens.filter((o) => o.roteiro.length === 0);
  return {
    total: sem.length,
    ops: sem.map((o) => o.op),
    itens: [...new Set(sem.map((o) => o.item))].filter(Boolean).sort(),
  };
}

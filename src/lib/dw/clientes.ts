import { erpSql } from "@/lib/erp/simulado/sql";
import { filtroDeCarteira, SITUACOES_JA_ENTREGUE } from "./comercial";
import { PREFIXOS_DE_CARTEIRA } from "./producao";
import { sqlNotaDeVenda } from "./notaDeVenda";
import { HOJE_NA_FABRICA_SQL } from "./hoje";
import { diasUteisEntre, type Feriados } from "@/lib/datas/diasUteis";

export const SITUACOES_DO_PROMETIDO = [...SITUACOES_JA_ENTREGUE, "ABERTO"] as const;

export const JANELA_MESES = 12;

export const BASE_MINIMA_PARA_PERCENTUAL = 8;

function mesesSeguros(meses: number): number {
  return Math.min(120, Math.max(1, Math.round(meses)));
}

export function sqlEntregasCumpridas(meses: number): string {
  return erpSql("sqlEntregasCumpridas", { meses });
}

export function sqlPendentePorCliente(): string {
  return erpSql("sqlPendentePorCliente", {  });
}

export interface EntregaCumprida {
  cliente: string;
  pedido: string;
  sequencia: string;
  item: string;
  descricao: string | null;

  prometido: string | null;

  cumprido: string | null;

  ultimoCumprido?: string | null;
  notas?: number | null;

  saldo?: number | null;
  pecas: number;
  situacao: string;
}

export const emAberto = (e: Pick<EntregaCumprida, "situacao" | "saldo">) =>
  (e.situacao ?? "").trim().toUpperCase() === "ABERTO" || ((e.situacao ?? "").trim().toUpperCase() === "PARCIAL" && (e.saldo ?? 0) > 0);

export interface ItemPendente {
  cliente: string;
  pedido: string;
  sequencia: string;
  item: string;
  descricao: string | null;
  entrega: string | null;
  entrada: string | null;
  saldo: number;
  situacao: string;
}

export interface Pontualidade {

  base: number;
  noPrazo: number;
  atrasadas: number;

  semNota: number;

  semPrometido: number;

  percentual: number | null;

  atrasoMedioDias: number | null;

  atrasoMaximoDias: number | null;

  emAbertoVencidas?: number;

  terminouNoPrazo?: number;
  percentualTerminou?: number | null;

  atrasoMedioUteis?: number | null;
  atrasoMaximoUteis?: number | null;
}

export interface ClienteResumo {
  cliente: string;

  pecasEntregues: number;
  entregas: number;
  pontualidade: Pontualidade;
  itensPendentes: number;
  pecasPendentes: number;

  pendentesVencidos: number;

  proximaEntrega: string | null;

  vencidaMaisAntiga: string | null;
}

export function diasEntre(deISO: string, ateISO: string): number | null {
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(deISO);
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(ateISO);
  if (!a || !b) return null;
  const ms =
    Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3])) -
    Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]));
  return Math.round(ms / 86400000);
}

export function atrasoDaEntrega(e: EntregaCumprida, hojeISO?: string): number | null {
  if (!e.prometido) return null;

  if (!e.cumprido) return hojeISO && emAberto(e) && e.prometido < hojeISO ? diasEntre(e.prometido, hojeISO) : null;
  return diasEntre(e.prometido, e.cumprido);
}

export function pontualidade(entregas: EntregaCumprida[], hojeISO?: string, feriados?: Feriados): Pontualidade {
  let noPrazo = 0;
  let atrasadas = 0;
  let semNota = 0;
  let semPrometido = 0;
  let somaAtraso = 0;
  let maximo: number | null = null;
  let emAbertoVencidas = 0;
  let terminouNoPrazo = 0;
  let somaUteis = 0;
  let maximoUteis: number | null = null;

  const atrasou = (dias: number, prometido: string, ate: string) => {
    atrasadas++;
    somaAtraso += dias;
    if (maximo === null || dias > maximo) maximo = dias;
    const u = Math.max(0, diasUteisEntre(prometido, ate, feriados) ?? 0);
    somaUteis += u;
    if (maximoUteis === null || u > maximoUteis) maximoUteis = u;
  };

  for (const e of entregas) {
    if (!e.prometido) {
      semPrometido++;
      continue;
    }
    if (!e.cumprido) {

      if (hojeISO && emAberto(e) && e.prometido < hojeISO) {
        const dias = diasEntre(e.prometido, hojeISO);
        if (dias !== null) {
          emAbertoVencidas++;
          atrasou(dias, e.prometido, hojeISO);
          continue;
        }
      }
      semNota++;
      continue;
    }
    const dias = diasEntre(e.prometido, e.cumprido);
    if (dias === null) {

      semPrometido++;
      continue;
    }
    if (dias <= 0) {
      noPrazo++;
    } else {
      atrasou(dias, e.prometido, e.cumprido);
    }

    const ultima = e.ultimoCumprido ?? e.cumprido;
    if ((e.situacao ?? "").trim().toUpperCase() === "TOTAL" && ultima <= e.prometido) terminouNoPrazo++;
  }

  const base = noPrazo + atrasadas;
  return {
    base,
    noPrazo,
    atrasadas,
    semNota,
    semPrometido,

    percentual: base === 0 ? null : (noPrazo / base) * 100,
    atrasoMedioDias: atrasadas === 0 ? null : somaAtraso / atrasadas,
    atrasoMaximoDias: maximo,
    emAbertoVencidas,
    terminouNoPrazo,
    percentualTerminou: base === 0 ? null : (terminouNoPrazo / base) * 100,
    atrasoMedioUteis: atrasadas === 0 ? null : somaUteis / atrasadas,
    atrasoMaximoUteis: maximoUteis,
  };
}

export function agregarPorCliente(
  entregas: EntregaCumprida[],
  pendentes: ItemPendente[],
  hojeISO: string,
  feriados?: Feriados
): ClienteResumo[] {
  const porCliente = new Map<string, { entregas: EntregaCumprida[]; pendentes: ItemPendente[] }>();
  const pegar = (nome: string) => {
    const chave = nome.trim().toUpperCase();
    let c = porCliente.get(chave);
    if (!c) {
      c = { entregas: [], pendentes: [] };
      porCliente.set(chave, c);
    }
    return c;
  };
  for (const e of entregas) pegar(e.cliente).entregas.push(e);
  for (const p of pendentes) pegar(p.cliente).pendentes.push(p);

  const linhas: ClienteResumo[] = [];
  for (const [cliente, c] of porCliente) {
    let pecasPendentes = 0;
    let vencidos = 0;
    let proxima: string | null = null;
    let vencidaMaisAntiga: string | null = null;
    for (const p of c.pendentes) {
      pecasPendentes += p.saldo;
      if (!p.entrega) continue;
      if (p.entrega < hojeISO) {
        vencidos++;
        if (vencidaMaisAntiga === null || p.entrega < vencidaMaisAntiga) vencidaMaisAntiga = p.entrega;
      } else if (proxima === null || p.entrega < proxima) {
        proxima = p.entrega;
      }
    }
    linhas.push({
      cliente,
      pecasEntregues: c.entregas.reduce((s, e) => s + (e.pecas || 0), 0),
      entregas: c.entregas.length,
      pontualidade: pontualidade(c.entregas, hojeISO, feriados),
      itensPendentes: c.pendentes.length,
      pecasPendentes,
      pendentesVencidos: vencidos,
      proximaEntrega: proxima,
      vencidaMaisAntiga,
    });
  }

  return linhas.sort(
    (a, b) =>
      b.pecasEntregues - a.pecasEntregues ||
      b.pecasPendentes - a.pecasPendentes ||
      a.cliente.localeCompare(b.cliente)
  );
}

export function pontualidadeEmTexto(p: Pontualidade): string | null {
  if (p.base === 0) return null;
  if (p.base < BASE_MINIMA_PARA_PERCENTUAL) return `${p.noPrazo} de ${p.base}`;
  return `${Math.round(p.percentual as number)}%`;
}

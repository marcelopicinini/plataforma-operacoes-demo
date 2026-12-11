import { erpSql } from "@/lib/erp/simulado/sql";
import { consultar } from "./cliente";

export type TabelaRecarregada = "movto" | "saldo" | "consumo";

const TABELAS: readonly TabelaRecarregada[] = ["movto", "saldo", "consumo"];

export type ContagemDaSentinela = Partial<Record<TabelaRecarregada, number>> & {

  recentes?: Partial<Record<TabelaRecarregada, number>>;
};

export type RetratoDaSentinela = {

  medidoEm: string;
  antes: ContagemDaSentinela;
  depois: ContagemDaSentinela;
};

export const JANELA_DA_SENTINELA_DIAS = 45;

export const RECENTES_DIAS = 10;

export const VARIACAO_DURANTE_A_LEITURA = 0.05;

export const FRACAO_MINIMA_DA_ANTERIOR = 0.85;

export const IDADE_MAXIMA_DA_ANTERIOR_MS = 4 * 24 * 3_600_000;

const NOME: Record<TabelaRecarregada, string> = {
  movto: "as movimentações de estoque",
  saldo: "o saldo de estoque",
  consumo: "o consumo",
};



export function sqlDaSentinela(tabelas: readonly TabelaRecarregada[]): string {
  return erpSql("sqlDaSentinela", { tabelas });
}

export async function contarTabelas(
  tabelas: readonly TabelaRecarregada[],
  env: Record<string, string | undefined> = process.env
): Promise<ContagemDaSentinela> {
  if (!tabelas.length) return {};
  try {
    const r = await consultar<Record<string, unknown>>(sqlDaSentinela(tabelas), env);
    if (!r.ok || !r.linhas.length) return {};
    const linha = r.linhas[0];
    const contagem: ContagemDaSentinela = {};
    const recentes: Partial<Record<TabelaRecarregada, number>> = {};
    for (const t of tabelas) {
      const n = Number(linha[t]);
      if (linha[t] !== null && Number.isFinite(n)) contagem[t] = n;
      const r = linha[`${t}_recentes`];
      if (r !== null && r !== undefined && Number.isFinite(Number(r))) recentes[t] = Number(r);
    }
    if (Object.keys(recentes).length) contagem.recentes = recentes;
    return contagem;
  } catch {
    return {};
  }
}

const mil = (n: number) => n.toLocaleString("pt-BR");

export function motivoDaSentinela(
  atual: RetratoDaSentinela,
  anterior: RetratoDaSentinela | null | undefined,
  agora: number = Date.now()
): string | null {
  const tabelas = TABELAS.filter((t) => atual.antes[t] !== undefined || atual.depois[t] !== undefined);
  for (const t of tabelas) {
    const antes = atual.antes[t];
    const depois = atual.depois[t];
    if (antes === 0 || depois === 0) {
      return `${NOME[t]} estava vazio no ERP durante a leitura (recarga da tabela)`;
    }
    if (atual.antes.recentes?.[t] === 0 || atual.depois.recentes?.[t] === 0) {
      return `${NOME[t]} no ERP não tinha nenhuma linha dos últimos ${RECENTES_DIAS} dias (a tabela está sendo recarregada, ou a fábrica parou)`;
    }
    if (antes !== undefined && depois !== undefined) {
      const maior = Math.max(antes, depois);
      if (Math.abs(antes - depois) / maior > VARIACAO_DURANTE_A_LEITURA) {
        return `${NOME[t]} mudou de tamanho durante a leitura (${mil(antes)} linhas antes, ${mil(depois)} depois): o ERP estava recarregando a tabela`;
      }
    }
  }

  if (!anterior) return null;
  const idade = agora - Date.parse(anterior.medidoEm);
  if (!Number.isFinite(idade) || idade > IDADE_MAXIMA_DA_ANTERIOR_MS) return null;
  for (const t of tabelas) {
    const base = anterior.depois[t];
    const agoraN = Math.min(atual.antes[t] ?? Infinity, atual.depois[t] ?? Infinity);
    if (base === undefined || base <= 0 || !Number.isFinite(agoraN)) continue;
    if (agoraN < base * FRACAO_MINIMA_DA_ANTERIOR) {
      return `${NOME[t]} veio com ${mil(agoraN)} linhas, e a leitura anterior tinha ${mil(base)}: o ERP estava recarregando a tabela`;
    }
  }
  return null;
}

type Leitura = object;

export type ComSentinela<T> = T & { sentinela?: RetratoDaSentinela };

export async function comSentinela<T extends Leitura>(
  tabelas: readonly TabelaRecarregada[],
  anterior: T | null,
  ler: () => Promise<T>,
  contar: (t: readonly TabelaRecarregada[]) => Promise<ContagemDaSentinela> = contarTabelas
): Promise<ComSentinela<T>> {
  const antes = await contar(tabelas);
  const dado = await ler();
  if ((dado as { ok?: unknown }).ok === false) return dado;
  const depois = await contar(tabelas);
  const sentinela: RetratoDaSentinela = { medidoEm: new Date().toISOString(), antes, depois };
  const motivo = motivoDaSentinela(sentinela, (anterior as ComSentinela<T> | null)?.sentinela);
  if (motivo) {
    return {
      ok: false,
      mensagem: `${motivo}; a leitura foi descartada e a tela segue com a anterior`,
      oQueFazer: "Nada a fazer: a próxima passada do coletor lê de novo, depois da recarga.",
      sentinela,
    } as unknown as ComSentinela<T>;
  }
  return { ...dado, sentinela };
}

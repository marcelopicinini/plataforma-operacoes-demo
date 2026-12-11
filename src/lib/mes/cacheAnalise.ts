"use client";

import type {
  DiaMaquina,
  DiscordanciaDeQuantidade,
  FatiaDia,
  OpDaMaquina,
} from "./eficiencia";

export type RespostaAnalise = {
  ok: boolean;
  dias?: DiaMaquina[];
  fatias?: FatiaDia[];
  ops?: OpDaMaquina[];
  opsRecusadas?: number;
  discordancias?: DiscordanciaDeQuantidade[];
  eventos?: number;

  daMemoria?: boolean;

  daTabela?: boolean;

  ultimaColeta?: {
    quando: string;
    ok: boolean;
    novos: number;
    mensagem: string | null;
  } | null;
  mensagem?: string;
  oQueFazer?: string;
};

const PREFIXO = "mes.analise.v2.";

const PARTES = ["dias", "fatias", "ops"] as const;
export type ParteAnalise = (typeof PARTES)[number];

const CHAVE_LEVE = PREFIXO + "leve";

const VALIDADE_MS = 60 * 60_000;

type Envelope<T> = { quando: number; valor: T };

function guardar<T>(chave: string, valor: T) {
  try {
    window.sessionStorage.setItem(chave, JSON.stringify({ quando: Date.now(), valor }));
  } catch {

  }
}

function recuperar<T>(chave: string): T | null {
  try {
    const cru = window.sessionStorage.getItem(chave);
    if (!cru) return null;
    const e = JSON.parse(cru) as Envelope<T>;
    if (Date.now() - e.quando > VALIDADE_MS) return null;
    return e.valor;
  } catch {

    return null;
  }
}

export function analiseGuardada(partes: readonly ParteAnalise[] = PARTES): RespostaAnalise | null {
  const leve = recuperar<RespostaAnalise>(CHAVE_LEVE);
  if (!leve) return null;
  const junta: Record<string, unknown> = { ...leve };
  for (const p of partes) {
    const v = recuperar<unknown>(PREFIXO + p);
    if (v === null) return null;
    junta[p] = v;
  }
  return junta as RespostaAnalise;
}

export async function buscarAnalise(
  recarregar = false,
  partes: readonly ParteAnalise[] = PARTES
): Promise<RespostaAnalise> {
  const doCache: Record<string, unknown> = {};
  const faltando: ParteAnalise[] = [];
  for (const p of partes) {
    const v = recarregar ? null : recuperar<unknown>(PREFIXO + p);
    if (v === null) faltando.push(p);
    else doCache[p] = v;
  }

  const query = new URLSearchParams();
  if (recarregar) query.set("recarregar", "1");

  query.set("partes", faltando.length ? faltando.join(",") : "nenhuma");

  try {
    const r = await fetch(`/api/mes/eficiencia?${query}`);
    const d = (await r.json()) as RespostaAnalise;
    if (!d.ok) return d;

    const { dias, fatias, ops, ...leve } = d;
    guardar(CHAVE_LEVE, leve);
    if (dias) guardar(PREFIXO + "dias", dias);
    if (fatias) guardar(PREFIXO + "fatias", fatias);
    if (ops) guardar(PREFIXO + "ops", ops);

    const junta: Record<string, unknown> = { ...doCache, ...leve };
    if (dias) junta.dias = dias;
    if (fatias) junta.fatias = fatias;
    if (ops) junta.ops = ops;
    return junta as RespostaAnalise;
  } catch {
    return { ok: false, mensagem: "não consegui falar com a plataforma" };
  }
}

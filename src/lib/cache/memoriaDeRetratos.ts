import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { desempacotar } from "./compressao";

const TABELA = "cache_consulta";

export const VIDA_NA_MEMORIA_MS = 60 * 1000;

export const TETO_DA_MEMORIA_BYTES = 150 * 1024 * 1024;

export type LinhaDoRetrato = { texto: string | null; gravadoEm: string };

type Entrada = LinhaDoRetrato & { conferidoEm: number; bytes: number; hash?: string };

const memoria = new Map<string, Entrada>();
const emCurso = new Map<string, Promise<LinhaDoRetrato | null>>();
let bytesNaMemoria = 0;
let vidaMs = VIDA_NA_MEMORIA_MS;
let tetoBytes = TETO_DA_MEMORIA_BYTES;
let contagem = { daMemoria: 0, conferidos: 0, baixados: 0 };

const hashDoTexto = (texto: string): string => createHash("sha256").update(texto).digest("base64url");

export const mesmaData = (a: string | null | undefined, b: string | null | undefined): boolean => {
  if (!a || !b) return false;
  if (a === b) return true;
  const x = Date.parse(a);
  const y = Date.parse(b);
  return Number.isFinite(x) && x === y;
};

function projetoDe(servico: SupabaseClient): string | null {
  const url = (servico as unknown as { supabaseUrl?: unknown }).supabaseUrl;
  if (typeof url === "string" && url) return url;
  if (url instanceof URL) return url.href;
  return null;
}

const chaveDaMemoria = (projeto: string, empresaId: string, chave: string) => `${projeto}|${empresaId}|${chave}`;

function guardar(k: string, linha: LinhaDoRetrato, hash?: string) {
  apagar(k);
  const bytes = linha.texto?.length ?? 0;
  if (bytes > tetoBytes / 2) return;
  memoria.set(k, { ...linha, conferidoEm: Date.now(), bytes, hash });
  bytesNaMemoria += bytes;

  for (const [velha, e] of memoria) {
    if (bytesNaMemoria <= tetoBytes) break;
    memoria.delete(velha);
    bytesNaMemoria -= e.bytes;
  }
}

function apagar(k: string) {
  const e = memoria.get(k);
  if (!e) return;
  memoria.delete(k);
  bytesNaMemoria -= e.bytes;
}

function tocar(k: string, e: Entrada) {
  memoria.delete(k);
  memoria.set(k, e);
}

async function baixar(servico: SupabaseClient, empresaId: string, chave: string): Promise<LinhaDoRetrato | null> {
  try {
    const r = await servico.from(TABELA).select("dado, gravado_em").eq("empresa_id", empresaId).eq("chave", chave).maybeSingle();
    const linha = r.data as { dado?: unknown; gravado_em: string } | null;
    if (r.error || !linha) return null;
    let texto: string | null = null;
    if (typeof linha.dado === "string") {
      try {
        texto = desempacotar(linha.dado);
      } catch {
        texto = null;
      }
    } else if (linha.dado !== null && linha.dado !== undefined) {
      texto = JSON.stringify(linha.dado);
    }
    return { texto, gravadoEm: String(linha.gravado_em) };
  } catch {
    return null;
  }
}

async function lerHash(servico: SupabaseClient, empresaId: string, chave: string): Promise<{ h: string; em: string } | null> {
  try {
    const r = await servico.from(TABELA).select("dado").eq("empresa_id", empresaId).eq("chave", `hash.${chave}`).maybeSingle();
    const d = (r.data as { dado?: unknown } | null)?.dado;
    if (r.error || typeof d !== "string") return null;
    const v = JSON.parse(desempacotar(d)) as { h?: unknown; em?: unknown };
    return typeof v.h === "string" && typeof v.em === "string" ? { h: v.h, em: v.em } : null;
  } catch {
    return null;
  }
}

export async function lerRetratoDaTabela(
  servico: SupabaseClient,
  empresaId: string,
  chave: string,
  opcoes: { conferir?: boolean } = {}
): Promise<LinhaDoRetrato | null> {
  const projeto = projetoDe(servico);
  if (!projeto) return baixar(servico, empresaId, chave);
  const k = chaveDaMemoria(projeto, empresaId, chave);

  const e = memoria.get(k);
  if (e && !opcoes.conferir && Date.now() - e.conferidoEm < vidaMs) {
    tocar(k, e);
    contagem.daMemoria++;
    return { texto: e.texto, gravadoEm: e.gravadoEm };
  }

  if (e) {
    try {
      const r = await servico.from(TABELA).select("gravado_em").eq("empresa_id", empresaId).eq("chave", chave).maybeSingle();
      if (!r.error) {
        const data = (r.data as { gravado_em?: string } | null)?.gravado_em ?? null;
        if (!data) {

          apagar(k);
          return null;
        }
        if (mesmaData(data, e.gravadoEm)) {
          e.conferidoEm = Date.now();
          tocar(k, e);
          contagem.conferidos++;
          return { texto: e.texto, gravadoEm: e.gravadoEm };
        }

        if (e.texto !== null) {
          const h = await lerHash(servico, empresaId, chave);
          e.hash ??= hashDoTexto(e.texto);
          if (h && h.h === e.hash && mesmaData(h.em, data)) {
            e.gravadoEm = data;
            e.conferidoEm = Date.now();
            tocar(k, e);
            contagem.conferidos++;
            return { texto: e.texto, gravadoEm: e.gravadoEm };
          }
        }
      }
    } catch {

    }
  }

  const pendente = emCurso.get(k);
  if (pendente) return pendente;
  const p = (async () => {
    const linha = await baixar(servico, empresaId, chave);
    contagem.baixados++;
    if (linha) guardar(k, linha);
    else apagar(k);
    return linha;
  })();
  emCurso.set(k, p);
  try {
    return await p;
  } finally {
    emCurso.delete(k);
  }
}

export function lembrarRetrato(servico: SupabaseClient, empresaId: string, chave: string, texto: string, gravadoEm: string, hash?: string): void {
  const projeto = projetoDe(servico);
  if (!projeto) return;
  guardar(chaveDaMemoria(projeto, empresaId, chave), { texto, gravadoEm }, hash);
}

export function renovarDataNaMemoria(servico: SupabaseClient, empresaId: string, chave: string, gravadoEm: string): void {
  const projeto = projetoDe(servico);
  if (!projeto) return;
  const e = memoria.get(chaveDaMemoria(projeto, empresaId, chave));
  if (!e) return;
  e.gravadoEm = gravadoEm;
  e.conferidoEm = Date.now();
}

export function esquecerRetrato(servico: SupabaseClient, empresaId: string, chave: string): void {
  const projeto = projetoDe(servico);
  if (projeto) apagar(chaveDaMemoria(projeto, empresaId, chave));
}

export function estadoDaMemoria() {
  return { chaves: memoria.size, bytes: bytesNaMemoria, ...contagem };
}

export function configurarMemoria(o: { vidaMs?: number; tetoBytes?: number }): void {
  if (o.vidaMs !== undefined) vidaMs = o.vidaMs;
  if (o.tetoBytes !== undefined) tetoBytes = o.tetoBytes;
}

export function zerarMemoria(): void {
  vidaMs = VIDA_NA_MEMORIA_MS;
  tetoBytes = TETO_DA_MEMORIA_BYTES;
  memoria.clear();
  emCurso.clear();
  bytesNaMemoria = 0;
  contagem = { daMemoria: 0, conferidos: 0, baixados: 0 };
}

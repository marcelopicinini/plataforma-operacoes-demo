import { gunzipSync, gzipSync } from "node:zlib";

export const PREFIXO_COMPRIMIDO = "gz:";

export const COMPRIMIR_A_PARTIR_DE = 2048;

export const estaComprimido = (guardado: string): boolean => guardado.startsWith(PREFIXO_COMPRIMIDO);

export function empacotar(texto: string): string {
  if (texto.length < COMPRIMIR_A_PARTIR_DE) return texto;
  return PREFIXO_COMPRIMIDO + gzipSync(Buffer.from(texto, "utf8")).toString("base64");
}

export function desempacotar(guardado: string): string {
  if (!estaComprimido(guardado)) return guardado;
  return gunzipSync(Buffer.from(guardado.slice(PREFIXO_COMPRIMIDO.length), "base64")).toString("utf8");
}

export function lerDadoGuardado<T = unknown>(dado: unknown): T {
  if (typeof dado === "string") return JSON.parse(desempacotar(dado)) as T;
  return dado as T;
}

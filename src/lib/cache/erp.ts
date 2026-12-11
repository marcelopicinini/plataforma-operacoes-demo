import { after, NextResponse } from "next/server";
import type { DoCache } from "./compartilhado";
import type { EstadoDoCache } from "./estado";

export const SERVIR_VENCIDO = {
  servirVencido: true,
  emSegundoPlano: (tarefa: () => Promise<void>) => after(tarefa),
} as const;

export function recalcularPedido(req: Request): boolean {
  const p = new URL(req.url).searchParams;
  return p.get("recalcular") === "1" || p.get("recarregar") === "1";
}

export function estadoDoCache<T>(r: DoCache<T>, motivoDaFalha?: (falha: T) => string | undefined): EstadoDoCache {

  const aviso = r.atualizacaoFalhou
    ? (r.falhaAtual !== undefined ? motivoDaFalha?.(r.falhaAtual) : undefined) ?? r.aviso ?? "o ERP não respondeu"
    : r.aviso;
  return {
    lidoEm: r.gravadoEm,
    vencido: r.vencido,
    atualizando: r.atualizando,
    aviso,

    deLeituraAnterior: r.deChaveIrma !== undefined,
  };
}

export function estadoFresco(lidoEm: string): EstadoDoCache {
  return { lidoEm, vencido: false, atualizando: false };
}

export function leituraDireta<T>(dado: T): DoCache<T> {
  return {
    dado,
    gravadoEm: new Date().toISOString(),
    daTabela: false,
    vencido: false,
    atualizando: false,
    atualizacaoFalhou: false,
  };
}

export const AVISAR_RESPOSTA_ACIMA_DE_BYTES = 3 * 1024 * 1024;

export function jsonMedido(rota: string, corpo: unknown, init?: ResponseInit): NextResponse {
  const texto = JSON.stringify(corpo);
  const bytes = Buffer.byteLength(texto, "utf8");
  if (bytes > AVISAR_RESPOSTA_ACIMA_DE_BYTES) {
    console.warn(`[resposta grande] ${rota}: ${(bytes / 1024 / 1024).toFixed(1)} MB (a Vercel corta em 4,5 MB)`);
  }
  const headers = new Headers(init?.headers);
  headers.set("content-type", "application/json");
  return new NextResponse(texto, { ...init, headers });
}

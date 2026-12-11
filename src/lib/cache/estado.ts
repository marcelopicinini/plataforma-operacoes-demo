export interface EstadoDoCache {

  lidoEm: string;

  vencido: boolean;

  atualizando: boolean;

  aviso?: string;

  deLeituraAnterior?: boolean;
}

export function estadoDoCorpo(corpo: unknown): EstadoDoCache | null {
  if (!corpo || typeof corpo !== "object") return null;
  const c = (corpo as { cache?: unknown }).cache;
  if (!c || typeof c !== "object") return null;
  const e = c as Partial<EstadoDoCache>;
  if (typeof e.lidoEm !== "string") return null;
  return {
    lidoEm: e.lidoEm,
    vencido: Boolean(e.vencido),
    atualizando: Boolean(e.atualizando),
    aviso: typeof e.aviso === "string" && e.aviso ? e.aviso : undefined,
    deLeituraAnterior: Boolean(e.deLeituraAnterior),
  };
}

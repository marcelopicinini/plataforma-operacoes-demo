export const INTERVALO_DA_COLETA_MIN = 2;

export function intervaloDaColetaEmTexto(): string {
  return `a cada ${INTERVALO_DA_COLETA_MIN} minutos`;
}

export type EventoNormalizado = {
  codigoEvento: number;
  recurso: string;
  inicio: string;
  fim: string | null;
  duracaoMin: number | null;
  estado: string;
  paradaNome: string | null;
  paradaTipo: string | null;
  ordem: string | null;
  item: string | null;
  qtdeBoas: number | null;
  performancePadrao: number | null;
};

function texto(v: unknown): string | null {
  const t = typeof v === "string" ? v.trim() : "";
  return t.length > 0 ? t : null;
}

function numero(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function normalizarEvento(cru: unknown): EventoNormalizado | null {
  if (!cru || typeof cru !== "object") return null;
  const e = cru as Record<string, unknown>;

  const codigo = numero(e.codigoEvento);
  const inicio = texto(e.inicio);
  const estado = texto(e.estado);

  const grandeza = e.grandeza as Record<string, unknown> | undefined;
  const recursoObj = grandeza?.recurso as Record<string, unknown> | undefined;
  const recurso = texto(recursoObj?.nomeRecurso);

  if (codigo === null || !inicio || !estado || !recurso) return null;

  const parada = e.parada as Record<string, unknown> | undefined;
  const tipoParada = parada?.tipoParada as Record<string, unknown> | undefined;

  const ordens = Array.isArray(e.ordens) ? (e.ordens as Record<string, unknown>[]) : [];
  const op = ordens[0]?.ordemProducao as Record<string, unknown> | undefined;
  const item = op?.item as Record<string, unknown> | undefined;

  const duracao = numero(e.duracao);

  return {
    codigoEvento: codigo,
    recurso,
    inicio,
    fim: texto(e.fim),
    duracaoMin: duracao !== null && duracao > 0 ? duracao : null,
    estado,
    paradaNome: texto(parada?.nomeParada),
    paradaTipo: texto(tipoParada?.nomeTipoParada),
    ordem: texto(op?.ordem),
    item: texto(item?.nomeItem),
    qtdeBoas: numero(e.somatorioQtdeBoasRecurso),
    performancePadrao: numero(e.performancePadrao),
  };
}

export function paginasAPedir(
  totalEventos: number,
  porPagina: number,
  quantas: number
): number[] {
  const ultima = Math.max(1, Math.ceil(totalEventos / porPagina));
  const primeira = Math.max(1, ultima - quantas + 1);
  const paginas: number[] = [];
  for (let p = primeira; p <= ultima; p++) paginas.push(p);
  return paginas;
}

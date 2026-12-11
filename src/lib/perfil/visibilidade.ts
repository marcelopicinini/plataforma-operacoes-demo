export type EstadoDeAcesso = "esperando" | "com_acesso" | "sem_acesso";

export function estadoDeAcesso(carregado: boolean, temAcesso: boolean): EstadoDeAcesso {
  if (!carregado) return "esperando";
  return temAcesso ? "com_acesso" : "sem_acesso";
}

export function apareceNaLista(carregado: boolean, temAcesso: boolean): boolean {
  return estadoDeAcesso(carregado, temAcesso) !== "sem_acesso";
}

export function filtrarPorAcesso<T>(
  itens: readonly T[],
  opcoes: { carregado: boolean; podeVer: (recurso: string) => boolean; recursoDe: (item: T) => string }
): T[] {
  return itens.filter((item) => {
    const recurso = opcoes.recursoDe(item);
    if (!recurso) return true;
    return apareceNaLista(opcoes.carregado, opcoes.podeVer(recurso));
  });
}

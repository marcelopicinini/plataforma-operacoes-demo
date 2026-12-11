export type Filtro =
  | "problemas"
  | "conflito"
  | "atrasada"
  | "reordenar"
  | "vencido"
  | "todas";

export type Vista = "op" | "maquina" | "gantt";
export const VISTAS_VALIDAS: Vista[] = ["op", "maquina", "gantt"];

export const FILTROS_VALIDOS: Filtro[] = [
  "problemas",
  "conflito",
  "atrasada",
  "reordenar",
  "vencido",
  "todas",
];

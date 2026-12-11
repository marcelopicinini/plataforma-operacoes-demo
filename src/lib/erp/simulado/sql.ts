// O ERP da demonstração é simulado: as funções que antes montavam SQL devolvem só uma
// marcação com o nome da consulta e os parâmetros, e o cliente simulado responde a partir
// da fábrica fictícia (lib/fabrica).
const PREFIXO = "-- erp-simulado:";

export function erpSql(nome: string, parametros: Record<string, unknown> = {}): string {
  let json = "{}";
  try { json = JSON.stringify(parametros, (_k, v) => (v instanceof Set ? [...v] : v instanceof Map ? Object.fromEntries(v) : v)); } catch { json = "{}"; }
  return `${PREFIXO}${nome} ${json}`;
}

export function lerMarcacao(sql: string): { nome: string; parametros: Record<string, unknown> } | null {
  const i = sql.indexOf(PREFIXO);
  if (i < 0) return null;
  const resto = sql.slice(i + PREFIXO.length);
  const esp = resto.indexOf(" ");
  const nome = esp < 0 ? resto.trim() : resto.slice(0, esp);
  let parametros: Record<string, unknown> = {};
  if (esp >= 0) { try { parametros = JSON.parse(resto.slice(esp + 1).split("\n")[0]); } catch { parametros = {}; } }
  return { nome, parametros };
}

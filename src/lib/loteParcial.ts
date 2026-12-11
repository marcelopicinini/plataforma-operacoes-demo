export function itemEhLoteParcial(descricao: string | null | undefined): boolean {
  return /LM\s*$/i.test(String(descricao ?? "").trim());
}

export function nomeCitaLoteParcial(nome: string | null | undefined): boolean {
  return itemEhLoteParcial(nome) || /\bLM\b/i.test(String(nome ?? ""));
}

export function linhaDaProgramacaoEhLoteParcial(
  maquina: string | null | undefined,
  item: string | null | undefined,
  referencia: string | null | undefined
): boolean {
  return /\bLM\b/i.test(String(maquina ?? "")) || itemEhLoteParcial(item) || /\bLM\s*$/i.test(String(referencia ?? "").trim());
}

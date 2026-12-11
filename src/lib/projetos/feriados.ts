import { completarComNacionais } from "@/lib/datas/feriados";

export function feriadosDoEngenharia(linhas: readonly { dia: string }[], anoAtual?: number): string[] {
  const daTabela = linhas.map((l) => ({ dia: String(l.dia).slice(0, 10) }));
  return completarComNacionais(daTabela, { anoAtual }).map((f) => f.dia);
}

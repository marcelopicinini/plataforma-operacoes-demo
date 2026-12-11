// Trava de leitura para consultas ao banco do ERP.
//
// A plataforma lê o ERP direto no banco de dados dele. Um erro de programação ou um
// parâmetro mal montado não pode, em hipótese nenhuma, alterar dados do ERP. Por isso
// toda consulta passa por aqui antes de sair do servidor: só passa uma única instrução
// SELECT (ou WITH ... SELECT), sem comandos de escrita, de estrutura ou de controle.
// O usuário do banco também é só de leitura; esta trava é a segunda camada.

const PROIBIDAS = [
  "insert", "update", "delete", "merge", "upsert", "replace",
  "create", "alter", "drop", "truncate", "rename", "comment",
  "grant", "revoke", "exec", "execute", "call", "do",
  "copy", "lock", "vacuum", "analyze", "set", "reset",
  "begin", "commit", "rollback", "savepoint", "into",
];

export type VereditoDaConsulta = { ok: true } | { ok: false; motivo: string };

/** Remove comentários e o conteúdo de textos entre aspas, para que palavras dentro deles não contem. */
export function semComentariosNemTextos(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ")
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/"(?:[^"]|"")*"/g, '""');
}

export function verificarSomenteLeitura(sql: string): VereditoDaConsulta {
  const limpo = semComentariosNemTextos(sql).trim().replace(/;\s*$/, "");
  if (!limpo) return { ok: false, motivo: "consulta vazia" };
  if (limpo.includes(";")) return { ok: false, motivo: "mais de uma instrução na mesma consulta" };
  const primeira = limpo.match(/^[a-z]+/i)?.[0]?.toLowerCase();
  if (primeira !== "select" && primeira !== "with") {
    return { ok: false, motivo: `só SELECT ou WITH são aceitos (veio ${primeira ?? "nada"})` };
  }
  const palavras = new Set(limpo.toLowerCase().match(/[a-z_]+/g) ?? []);
  const achada = PROIBIDAS.find((p) => palavras.has(p));
  if (achada) return { ok: false, motivo: `comando de escrita ou controle não permitido: ${achada.toUpperCase()}` };
  return { ok: true };
}

export class ConsultaRecusada extends Error {
  constructor(motivo: string) {
    super(`consulta recusada pela trava de leitura: ${motivo}`);
    this.name = "ConsultaRecusada";
  }
}

export function exigirSomenteLeitura(sql: string): void {
  const v = verificarSomenteLeitura(sql);
  if (!v.ok) throw new ConsultaRecusada(v.motivo);
}

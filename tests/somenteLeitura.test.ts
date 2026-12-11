import { describe, expect, it } from "vitest";
import { exigirSomenteLeitura, verificarSomenteLeitura } from "@/lib/integracoes/somenteLeitura";

describe("trava de leitura do ERP", () => {
  it.each([
    "select op, item from ordens where situacao = 'aberta'",
    "  SELECT 1",
    "with abertas as (select * from ordens) select count(*) from abertas;",
    "select * from ordens -- comentário com delete no fim",
    "select 'texto com update e drop dentro' as obs from dual",
  ])("aceita leitura: %s", (sql) => {
    expect(verificarSomenteLeitura(sql)).toEqual({ ok: true });
  });

  it.each([
    ["update ordens set situacao = 'x'", "SELECT"],
    ["delete from ordens", "SELECT"],
    ["select 1; drop table ordens", "mais de uma instrução"],
    ["with x as (delete from ordens returning *) select * from x", "DELETE"],
    ["select * into copia from ordens", "INTO"],
    ["/* select */ truncate ordens", "SELECT"],
    ["", "vazia"],
  ])("recusa: %s", (sql, trecho) => {
    const v = verificarSomenteLeitura(sql);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.motivo).toContain(trecho);
  });

  it("exigirSomenteLeitura lança erro com o motivo", () => {
    expect(() => exigirSomenteLeitura("drop table ordens")).toThrow(/trava de leitura/);
  });
});

import { describe, expect, it } from "vitest";
import { desempenhoDasOps, padraoDaOp, padroesDasFamilias, type ReguaDoPadrao } from "@/lib/eficiencia/oee";
import type { OpDaMaquina } from "@/lib/mes/eficiencia";
import { mediana, percentil } from "@/lib/estatistica";

const op = (p: Partial<OpDaMaquina>): OpDaMaquina => ({
  maquina: "LA-01", ordem: "1", item: "FLANGE FL-210 ZINCADO", dia: "2026-12-01",
  minutosProduzindo: 100, pecas: 1000, setupMin: 20, inicio: "", fim: "", padrao: 12.5, ...p,
});
const familiaDe = (o: Pick<OpDaMaquina, "item">) => o.item.split(" ")[0];

describe("estatística básica", () => {
  it("mediana e percentil", () => {
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([1, 2, 3, 4])).toBe(2.5);
    expect(mediana([])).toBeNull();
    expect(percentil([1, 2, 3, 4, 5], 50)).toBe(3);
  });
});

describe("OEE: desempenho", () => {
  const regua: ReguaDoPadrao = { porFamilia: new Map([["FLANGE", 10]]), daMaquina: 8, familiaDe };

  it("usa o padrão do cadastro, depois o da família, depois o da máquina", () => {
    expect(padraoDaOp(op({ padrao: 12.5 }), regua)).toEqual({ vel: 12.5, origem: "cadastro" });
    expect(padraoDaOp(op({ padrao: 0 }), regua)).toEqual({ vel: 10, origem: "familia" });
    expect(padraoDaOp(op({ padrao: 0, item: "EIXO EX-110 BRUTO" }), regua)).toEqual({ vel: 8, origem: "maquina" });
  });

  it("desempenho = tempo ideal ÷ tempo produzindo", () => {
    // 3 OPs de 1.000 pç em 100 min, padrão 12,5 pç/min → ideal 80 min cada → 80%
    const d = desempenhoDasOps([op({ ordem: "1" }), op({ ordem: "2" }), op({ ordem: "3" })], regua);
    expect(d.valor).toBeCloseTo(0.8, 5);
    expect(d.ops).toBe(3);
  });

  it("não calcula com menos de 3 OPs medidas e descarta velocidade fora da faixa física", () => {
    const d = desempenhoDasOps([op({ ordem: "1" }), op({ ordem: "2", pecas: 50_000 })], regua);
    expect(d.valor).toBeNull();
    expect(d.foraDaRegua).toBe(1);
  });

  it("padrão da família é a mediana das OPs com cadastro", () => {
    const m = padroesDasFamilias([op({ padrao: 10 }), op({ padrao: 14 }), op({ padrao: 12 }), op({ padrao: 0 })], familiaDe);
    expect(m.get("FLANGE")).toBe(12);
  });
});

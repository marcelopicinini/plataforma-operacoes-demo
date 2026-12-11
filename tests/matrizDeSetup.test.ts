import { describe, expect, it } from "vitest";
import { acabamentoDoItem, tipoDaTroca, type AtributosDaOp } from "@/lib/mes/matrizDeSetup";

const op = (p: Partial<AtributosDaOp>): AtributosDaOp => ({ ferramenta: "210", item: "FLANGE FL-210 ZINCADO", familia: "FLANGE", ehBase: false, ...p });

describe("classificação da troca entre duas OPs", () => {
  it("sem ferramenta na programação não dá para classificar", () => {
    expect(tipoDaTroca(op({ ferramenta: null }), op({}))).toBe("sem_dado");
  });
  it("troca de ferramenta dentro da mesma família", () => {
    expect(tipoDaTroca(op({}), op({ ferramenta: "225", item: "FLANGE FL-225 ZINCADO" }))).toBe("matriz");
  });
  it("troca de ferramenta e de família", () => {
    expect(tipoDaTroca(op({}), op({ ferramenta: "310", familia: "SUPORTE", item: "SUPORTE SP-310 ZINCADO" }))).toBe("matriz_e_familia");
  });
  it("mesmo item é a troca mais barata", () => {
    expect(tipoDaTroca(op({}), op({}))).toBe("mesmo_acabamento");
  });
  it("muda o acabamento na mesma ferramenta: claro para escuro e o contrário", () => {
    const bruto = op({ item: "FLANGE FL-210 BRUTO" });
    const oxidado = op({ item: "FLANGE FL-210 OXIDADO" });
    expect(tipoDaTroca(bruto, oxidado)).toBe("acabamento_para_escuro");
    expect(tipoDaTroca(oxidado, bruto)).toBe("acabamento_para_claro");
  });
  it("acabamentos diferentes da mesma classe", () => {
    expect(tipoDaTroca(op({ item: "FLANGE FL-210 ZINCADO" }), op({ item: "FLANGE FL-210 CROMADO" }))).toBe("acabamento_mesma_classe");
  });
  it("lê o acabamento do nome do item", () => {
    expect(acabamentoDoItem("EIXO EX-135 ANODIZADO")).toEqual({ cor: "ANODIZADO", tom: "medio" });
    expect(acabamentoDoItem("EIXO EX-135")).toBeNull();
  });
});

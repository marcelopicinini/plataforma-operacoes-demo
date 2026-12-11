import { describe, expect, it } from "vitest";
import { primeiraFrase } from "@/components/ui/TextoRecolhivel";

describe("explicação recolhível", () => {
  it("separa a primeira frase do resto", () => {
    const [a, b] = primeiraFrase("A carteira aparece montada todo dia. O comercial vê o que está pronto, o que falta material e o que vai atrasar.");
    expect(a).toBe("A carteira aparece montada todo dia.");
    expect(b).toMatch(/^O comercial/);
  });
  it("texto curto fica inteiro", () => {
    expect(primeiraFrase("Uma frase só, sem resto.")).toEqual(["Uma frase só, sem resto.", ""]);
  });
  it("não corta em abreviação seguida de minúscula", () => {
    const t = "Média de 12,5 pç. por minuto na linha toda, medida OP por OP. Depois vem o detalhe por família e por turno da fábrica.";
    expect(primeiraFrase(t)[0]).toBe("Média de 12,5 pç. por minuto na linha toda, medida OP por OP.");
  });
});

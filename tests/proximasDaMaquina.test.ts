import { describe, expect, it } from "vitest";
import { diaDoInicio, proximasDaMaquina, quandoComeca } from "@/lib/pcp/proximasDaMaquina";
import type { ItemProgramacao } from "@/lib/pcp/parse";
import type { ItemEstimado } from "@/lib/pcp/estimativa";

const item = (op: string, ferramenta: string): ItemProgramacao => ({
  cliente: "CLIENTE", op, seq: "10", dtTermino: "20/12/2026", item: `ITEM ${op}`, ferramenta,
  referencia: "", qtdPrev: 1000, erpInicio: "", erpFim: "",
});
const est = (h: number) => ({ inicioEm: new Date(2026, 11, 11, h, 0) }) as unknown as ItemEstimado;

describe("painel da máquina: próximas OPs", () => {
  const itens = [item("100", "210"), item("101", "210"), item("102", "225"), item("103", "225")];
  const estimativas = [est(6), est(8), est(10), est(12)];

  it("pula as já produzidas e a que está rodando, e marca troca de ferramenta", () => {
    const lista = proximasDaMaquina({ itens, estimativas, produzido: (op) => op === "100", opAtual: "101" });
    expect(lista.map((p) => p.op)).toEqual(["102", "103"]);
    expect(lista[0].trocaFerramenta).toBe(true);
    expect(lista[1].trocaFerramenta).toBe(false);
    expect(lista[0].posicao).toBe(3);
  });

  it("escreve quando começa em relação a hoje", () => {
    const agora = new Date(2026, 11, 11, 9, 0);
    expect(diaDoInicio(new Date(2026, 11, 11, 14, 0), agora)).toBe("hoje");
    expect(diaDoInicio(new Date(2026, 11, 12, 6, 0), agora)).toBe("amanhã");
    expect(quandoComeca(new Date(2026, 11, 11, 14, 5), agora)).toBe("14:05");
    expect(quandoComeca(new Date(2026, 11, 14, 6, 0), agora)).toBe("seg 14/12 06:00");
    expect(quandoComeca(null, agora)).toBe("sem horário");
  });
});

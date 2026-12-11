import { describe, expect, it } from "vitest";
import { ehDiaDeTrabalho, gerador, proximoDiaUtil, simular } from "@/lib/fabrica/modelo";
import { familiaDaReuniao } from "@/lib/dw/reuniao";

describe("fábrica fictícia", () => {
  it("o gerador é determinístico: mesma semente, mesma sequência", () => {
    const a = gerador(42), b = gerador(42);
    const sa = Array.from({ length: 5 }, () => a.r());
    const sb = Array.from({ length: 5 }, () => b.r());
    expect(sa).toEqual(sb);
  });

  it("fim de semana não é dia de trabalho", () => {
    expect(ehDiaDeTrabalho("2026-12-12")).toBe(false); // sábado
    expect(ehDiaDeTrabalho("2026-12-14")).toBe(true); // segunda
    expect(proximoDiaUtil("2026-12-11")).toBe("2026-12-14");
  });

  it("a simulação é reproduzível e coerente", () => {
    const agora = Date.UTC(2026, 11, 11, 17, 0);
    const s1 = simular([], agora);
    const s2 = simular([], agora);
    expect(s1.ops.length).toBeGreaterThan(100);
    expect(s1.ops.map((o) => o.op)).toEqual(s2.ops.map((o) => o.op));
    for (const o of s1.ops.slice(0, 200)) {
      expect(o.pecasLinha).toBeGreaterThan(0);
    }
  });

  it("segmento de cada produto na reunião de resultados", () => {
    expect(familiaDaReuniao("EIXO EX-110 ZINCADO")).toBe("seriados");
    expect(familiaDaReuniao("BUCHA BU-410 CROMADO")).toBe("tecnico");
    expect(familiaDaReuniao("CHAPA CE-610 BRUTO")).toBe("chapa");
  });
});

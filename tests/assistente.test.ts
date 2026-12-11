import { afterEach, describe, expect, it, vi } from "vitest";
import { simular } from "@/lib/fabrica/modelo";
import { FERRAMENTAS, executarFerramenta } from "@/lib/assistente/ferramentas";
import { responder } from "@/lib/assistente/agente";
import { podeUsar } from "@/lib/assistente/limite";

const agora = Date.UTC(2026, 11, 11, 17, 0);
const sim = simular([], agora);
const hoje = "2026-12-11";

describe("ferramentas do assistente", () => {
  it("cada ferramenta tem nome, descrição e esquema de parâmetros", () => {
    for (const f of FERRAMENTAS) {
      expect(f.nome).toMatch(/^[a-z_]+$/);
      expect(f.descricao.length).toBeGreaterThan(40);
      expect(f.parametros.type).toBe("object");
    }
  });

  it("desempenho traz as duas linhas com período atual e anterior", () => {
    const { resultado } = executarFerramenta(sim, "desempenho_das_linhas", { dias: 7 }, hoje) as {
      resultado: { linhas: { linha: string; atual: { pecasBoas: number } }[]; periodo: string };
    };
    expect(resultado.periodo).toBe("2026-12-05 a 2026-12-11");
    expect(resultado.linhas.map((l) => l.linha)).toEqual(["LINHA ALFA", "LINHA BETA"]);
    expect(resultado.linhas[0].atual.pecasBoas).toBeGreaterThan(0);
  });

  it("paradas: percentuais somam no máximo 100% e não incluem fim de turno", () => {
    const { resultado } = executarFerramenta(sim, "paradas_por_motivo", { linha: "BETA", dias: 30 }, hoje) as {
      resultado: { linhas: { linha: string; motivos: { motivo: string; pctDoTempoLigado: number }[] }[] };
    };
    const [beta] = resultado.linhas;
    expect(beta.linha).toBe("LINHA BETA");
    expect(beta.motivos.length).toBeGreaterThan(0);
    expect(beta.motivos.some((m) => /FIM DE TURNO/.test(m.motivo))).toBe(false);
    expect(beta.motivos.reduce((s, m) => s + m.pctDoTempoLigado, 0)).toBeLessThanOrEqual(100);
  });

  it("paradas sem linha escolhida vêm separadas por linha", () => {
    const { resultado } = executarFerramenta(sim, "paradas_por_motivo", {}, hoje) as { resultado: { linhas: { linha: string }[] } };
    expect(resultado.linhas.map((l) => l.linha)).toEqual(["LINHA ALFA", "LINHA BETA"]);
  });

  it("OP inexistente é dita como não encontrada, sem inventar", () => {
    const { resultado } = executarFerramenta(sim, "consultar_op", { op: "999" }, hoje) as { resultado: { encontrada: boolean } };
    expect(resultado.encontrada).toBe(false);
  });

  it("ferramenta desconhecida devolve erro em vez de quebrar", () => {
    const r = executarFerramenta(sim, "apagar_tudo", {}, hoje) as { resultado: { erro: string } };
    expect(r.resultado.erro).toMatch(/desconhecida/);
  });
});

describe("laço do agente (modelo simulado)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("executa a ferramenta pedida pelo modelo e devolve a resposta final com as consultas feitas", async () => {
    const respostas = [
      { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "paradas_por_motivo", args: { linha: "ALFA", dias: 7 } } }] } }] },
      { candidates: [{ content: { role: "model", parts: [{ text: "A maior parada da Linha Alfa foi troca de ferramenta." }] } }] },
    ];
    const chamadas: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => {
      chamadas.push(JSON.parse(init.body));
      return new Response(JSON.stringify(respostas.shift()), { status: 200 });
    }));
    const r = await responder("chave-de-teste", sim, [], "Qual a maior parada da Linha Alfa?");
    expect(r.texto).toContain("troca de ferramenta");
    expect(r.consultas).toEqual(["paradas por motivo da Linha alfa, últimos 7 dias"]);
    // a segunda chamada leva o resultado da ferramenta de volta ao modelo
    const segunda = chamadas[1] as { contents: { parts: { functionResponse?: { name: string } }[] }[] };
    expect(segunda.contents.at(-1)?.parts[0].functionResponse?.name).toBe("paradas_por_motivo");
  });
});

describe("limite de uso da demonstração", () => {
  it("bloqueia a sétima pergunta no mesmo minuto", () => {
    const t = 1_000_000;
    for (let i = 0; i < 6; i++) expect(podeUsar("ip-teste", t + i).ok).toBe(true);
    expect(podeUsar("ip-teste", t + 10).ok).toBe(false);
    expect(podeUsar("ip-teste", t + 61_000).ok).toBe(true);
  });
});

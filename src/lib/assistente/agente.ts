// Laço do agente: pergunta → o modelo pede ferramentas → o servidor executa → o modelo responde.
import { hojeLocal, type Simulacao } from "@/lib/fabrica/modelo";
import { FERRAMENTAS, executarFerramenta } from "./ferramentas";
import { gerar, type Conteudo } from "./gemini";

const MAXIMO_DE_RODADAS = 4;

export function instrucoesDoSistema(hoje: string): string {
  return [
    "Você é o assistente de operações de uma fábrica FICTÍCIA de metal mecânica (Linha Alfa e Linha Beta), usada numa demonstração de portfólio.",
    `Hoje é ${hoje}. Responda em português do Brasil, de forma direta, para um gestor industrial.`,
    "Regras:",
    "1. Todo número da resposta tem que vir de uma ferramenta chamada nesta conversa. Nunca estime nem invente dado.",
    "2. Se nenhuma ferramenta cobre a pergunta, diga o que você consegue consultar (desempenho das linhas, paradas, refugo, carteira e prazos, situação de uma OP).",
    "3. Diga sempre o período dos dados. Compare com o período anterior quando a ferramenta trouxer.",
    "4. Seja curto: no máximo uns 120 palavras, com uma lista quando ajudar. Termine, quando fizer sentido, com a ação que você sugere.",
    "5. Não fale de assuntos fora da operação desta fábrica.",
    "6. Atribua cada número à linha, família ou OP de onde ele veio no resultado da ferramenta; nunca transfira um número de uma linha para outra.",
  ].join("\n");
}

export interface RespostaDoAgente {
  texto: string;
  consultas: string[];
  modelo: string;
}

export async function responder(
  chave: string,
  sim: Simulacao,
  historico: { papel: "usuario" | "assistente"; texto: string }[],
  pergunta: string
): Promise<RespostaDoAgente> {
  const hoje = hojeLocal();
  const conteudos: Conteudo[] = [
    ...historico.map((h): Conteudo => ({ role: h.papel === "usuario" ? "user" : "model", parts: [{ text: h.texto }] })),
    { role: "user", parts: [{ text: pergunta }] },
  ];
  const consultas: string[] = [];
  let modelo = "";
  for (let rodada = 0; rodada < MAXIMO_DE_RODADAS; rodada++) {
    const r = await gerar(chave, instrucoesDoSistema(hoje), conteudos, FERRAMENTAS);
    modelo = r.modelo;
    conteudos.push(r.conteudo);
    const chamadas = r.conteudo.parts.flatMap((p) => ("functionCall" in p ? [p.functionCall] : []));
    if (chamadas.length === 0) {
      const texto = r.conteudo.parts.flatMap((p) => ("text" in p ? [p.text] : [])).join("").trim();
      return { texto: texto || "Não consegui montar uma resposta. Tente perguntar de outro jeito.", consultas, modelo };
    }
    const respostas = chamadas.map((c) => {
      const { rotulo, resultado } = executarFerramenta(sim, c.name, c.args ?? {}, hoje);
      consultas.push(rotulo);
      return { functionResponse: { name: c.name, response: { resultado } as Record<string, unknown> } };
    });
    conteudos.push({ role: "user", parts: respostas });
  }
  return { texto: "A pergunta pediu consultas demais. Tente uma pergunta mais específica.", consultas, modelo };
}

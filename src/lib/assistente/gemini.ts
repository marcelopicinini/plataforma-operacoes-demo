// Cliente mínimo da API do Google Gemini (REST), com chamada de ferramentas.
//
// Por que Gemini: a demonstração tem custo zero, e o plano gratuito do Gemini atende
// o volume de um portfólio. Trocar de provedor (Claude, OpenAI) mexe só neste arquivo:
// o laço do agente e as ferramentas não dependem dele.
import type { Ferramenta } from "./ferramentas";

export type Parte =
  | { text: string; thoughtSignature?: string }
  | { functionCall: { name: string; args?: Record<string, unknown> }; thoughtSignature?: string }
  | { functionResponse: { name: string; response: Record<string, unknown> } };

export interface Conteudo {
  role: "user" | "model";
  parts: Parte[];
}

// Modelos tentados em ordem: o primeiro que responder vale. GEMINI_MODEL troca o primeiro.
const MODELOS = [process.env.GEMINI_MODEL, "gemini-3.1-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest"].filter(
  (m): m is string => !!m
);

export class ErroDoModelo extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

export async function gerar(
  chave: string,
  sistema: string,
  conteudos: Conteudo[],
  ferramentas: Ferramenta[]
): Promise<{ conteudo: Conteudo; modelo: string }> {
  let ultimoErro: ErroDoModelo | null = null;
  for (const modelo of MODELOS) {
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": chave },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sistema }] },
        contents: conteudos,
        tools: [{ functionDeclarations: ferramentas.map((f) => ({ name: f.nome, description: f.descricao, parameters: f.parametros })) }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 1200 },
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (resp.status === 404) {
      ultimoErro = new ErroDoModelo(404, `modelo ${modelo} indisponível`);
      continue;
    }
    if (!resp.ok) throw new ErroDoModelo(resp.status, (await resp.text()).slice(0, 300));
    const json = (await resp.json()) as { candidates?: { content?: Conteudo }[] };
    const conteudo = json.candidates?.[0]?.content;
    if (!conteudo?.parts?.length) throw new ErroDoModelo(502, "o modelo não devolveu resposta");
    return { conteudo: { role: "model", parts: conteudo.parts }, modelo };
  }
  throw ultimoErro ?? new ErroDoModelo(500, "nenhum modelo configurado");
}

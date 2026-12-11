import { lerMarcacao } from "@/lib/erp/simulado/sql";
import { responder } from "@/lib/erp/simulado/respostas";
import { verificarSomenteLeitura } from "@/lib/integracoes/somenteLeitura";

export type Resultado<T = Record<string, unknown>> =
  | { ok: true; linhas: T[]; ms: number }
  | { ok: false; diagnostico: string; oQueFazer: string; ms: number };

export async function consultar<T = Record<string, unknown>>(
  consulta: string,
  _env?: Record<string, string | undefined>
): Promise<Resultado<T>> {
  const inicio = Date.now();
  if (/^\s*select\s+1\s+as\s+um\s*$/i.test(consulta)) return { ok: true, linhas: [{ um: 1 } as T], ms: 0 };
  const m = lerMarcacao(consulta);
  if (!m) {
    // SQL de verdade (fora do simulador) só sai do servidor se for leitura.
    const trava = verificarSomenteLeitura(consulta);
    if (!trava.ok) return { ok: false, diagnostico: trava.motivo, oQueFazer: "Revise a consulta: o ERP só aceita leitura.", ms: 0 };
    return { ok: true, linhas: [], ms: 0 };
  }
  try {
    const linhas = (await responder(m.nome, m.parametros)) as T[];
    return { ok: true, linhas, ms: Date.now() - inicio };
  } catch (e) {
    return { ok: false, diagnostico: `o ERP simulado falhou: ${e instanceof Error ? e.message : String(e)}`, oQueFazer: "Recarregue a página.", ms: Date.now() - inicio };
  }
}

export async function fechar(): Promise<void> {}

export type Buscado<T> =
  | { ok: true; dados: T }
  | { ok: false; mensagem: string; status: number | null; ms: number };

export async function buscarJson<T>(url: string): Promise<Buscado<T>> {
  const inicio = Date.now();
  let resposta: Response;
  try {
    resposta = await fetch(url);
  } catch (e) {

    const ms = Date.now() - inicio;
    return {
      ok: false,
      status: null,
      ms,
      mensagem: `não consegui falar com a plataforma (${(ms / 1000).toFixed(1)} s): ${
        e instanceof Error ? e.message : String(e)
      }`,
    };
  }

  const ms = Date.now() - inicio;
  const segundos = (ms / 1000).toFixed(1);

  if (!resposta.ok) {
    let detalhe = "";
    try {
      const texto = (await resposta.text()).trim();

      if (texto.startsWith("{")) {
        const j = JSON.parse(texto) as { erro?: string; mensagem?: string; oQueFazer?: string };
        detalhe = [j.erro ?? j.mensagem, j.oQueFazer].filter(Boolean).join(". ");
      } else if (texto) {
        detalhe = `a resposta não foi JSON (${texto.slice(0, 60).replace(/\s+/g, " ")}...)`;
      }
    } catch {
      detalhe = "e não consegui ler o corpo da resposta";
    }

    if (resposta.status === 401 || resposta.status === 307 || resposta.status === 403) {
      return {
        ok: false,
        status: resposta.status,
        ms,
        mensagem: `sessão expirada ou sem permissão (HTTP ${resposta.status}). Entre de novo.`,
      };
    }
    if (resposta.status === 504 || resposta.status === 502) {
      return {
        ok: false,
        status: resposta.status,
        ms,
        mensagem: `a consulta passou do tempo limite do servidor (HTTP ${resposta.status} depois de ${segundos} s). Não é queda de rede: a rota começou e não terminou.`,
      };
    }
    return {
      ok: false,
      status: resposta.status,
      ms,
      mensagem: `a rota respondeu HTTP ${resposta.status} em ${segundos} s${detalhe ? `. ${detalhe}` : ""}`,
    };
  }

  try {
    return { ok: true, dados: (await resposta.json()) as T };
  } catch {

    return {
      ok: false,
      status: resposta.status,
      ms,
      mensagem: `a rota respondeu 200 em ${segundos} s, mas o corpo não é JSON`,
    };
  }
}

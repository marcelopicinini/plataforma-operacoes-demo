export interface Celula {
  texto: string;

  destaque?: boolean;
}

export type CelulaOuTexto = string | Celula;

const daCelula = (c: CelulaOuTexto): Celula => (typeof c === "string" ? { texto: c } : c);

export function escaparHtml(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const BORDA = "1px solid #d0d0d0";
const ESTILO_TABELA = `border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt;`;
const ESTILO_TH = `border:${BORDA};background-color:#f2f2f2;padding:4px 8px;text-align:left;font-weight:bold;white-space:nowrap;`;
const ESTILO_TD = `border:${BORDA};padding:4px 8px;text-align:left;`;
const ESTILO_TD_DESTAQUE = `${ESTILO_TD}color:#c00000;font-weight:bold;`;

export function tabelaParaColar(
  cabecalhos: readonly string[],
  linhas: readonly CelulaOuTexto[][]
): { html: string; texto: string } {
  const th = cabecalhos.map((c) => `<th style="${ESTILO_TH}">${escaparHtml(c)}</th>`).join("");
  const tr = linhas
    .map((linha) => {
      const tds = linha
        .map((c) => {
          const { texto, destaque } = daCelula(c);
          return `<td style="${destaque ? ESTILO_TD_DESTAQUE : ESTILO_TD}">${escaparHtml(texto)}</td>`;
        })
        .join("");
      return `<tr>${tds}</tr>`;
    })
    .join("");

  const html =
    `<table border="1" cellpadding="4" cellspacing="0" style="${ESTILO_TABELA}">` +
    `<thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>`;

  const texto = [
    cabecalhos.join("\t"),
    ...linhas.map((l) => l.map((c) => daCelula(c).texto).join("\t")),
  ].join("\r\n");

  return { html, texto };
}

export async function copiarTabela(conteudo: { html: string; texto: string }): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([conteudo.html], { type: "text/html" }),
          "text/plain": new Blob([conteudo.texto], { type: "text/plain" }),
        }),
      ]);
      return true;
    }
  } catch {

  }
  try {
    await navigator.clipboard.writeText(conteudo.texto);
    return true;
  } catch {
    return false;
  }
}

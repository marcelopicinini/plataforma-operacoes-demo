export const TELA_ESTREITA = "(max-width: 767px)";

export function mapaDeColunas(cabecalho: readonly { rotulo: string; colSpan: number }[]): string[] {
  const colunas: string[] = [];
  for (const th of cabecalho) {
    const rotulo = th.rotulo.trim();
    for (let i = 0; i < Math.max(1, th.colSpan); i++) colunas.push(rotulo);
  }
  return colunas;
}

export function rotulosDaLinha(colunas: readonly string[], celulas: readonly { colSpan: number }[]): (string | null)[] {
  const rotulos: (string | null)[] = [];
  let coluna = 0;
  for (const c of celulas) {
    const largura = Math.max(1, c.colSpan);
    rotulos.push(largura === 1 && colunas[coluna] ? colunas[coluna] : null);
    coluna += largura;
  }
  return rotulos;
}

const SELETOR = "table:has(> thead th[data-ordenavel])";

function linhaDoCabecalho(tabela: HTMLTableElement): HTMLTableRowElement | null {
  const thead = tabela.tHead;
  if (!thead) return null;
  for (let i = thead.rows.length - 1; i >= 0; i--) {
    const linha = thead.rows[i];
    if (linha.querySelector("th")) return linha;
  }
  return null;
}

function textoDoTh(th: HTMLTableCellElement): string {
  return (th.textContent ?? "").replace(/[▲▼]/g, "").replace(/\s+/g, " ").trim();
}

export function rotularTabela(tabela: HTMLTableElement): void {
  const cabecalho = linhaDoCabecalho(tabela);
  if (!cabecalho) return;
  const colunas = mapaDeColunas(
    Array.from(cabecalho.cells).map((th) => ({ rotulo: textoDoTh(th), colSpan: th.colSpan }))
  );
  for (const corpo of Array.from(tabela.tBodies)) {
    for (const linha of Array.from(corpo.rows)) {
      const celulas = Array.from(linha.cells);
      const rotulos = rotulosDaLinha(colunas, celulas);
      celulas.forEach((celula, i) => {
        const rotulo = rotulos[i];
        if (rotulo === null) {
          if (celula.hasAttribute("data-rotulo")) celula.removeAttribute("data-rotulo");
        } else if (celula.getAttribute("data-rotulo") !== rotulo) {
          celula.setAttribute("data-rotulo", rotulo);
        }
      });
    }
  }
}

export function rotularTodas(raiz: ParentNode = document): void {
  raiz.querySelectorAll<HTMLTableElement>(SELETOR).forEach(rotularTabela);
}

export function ligarCartoesNoCelular(): () => void {
  if (typeof window === "undefined" || typeof MutationObserver === "undefined") return () => {};
  const midia = window.matchMedia(TELA_ESTREITA);
  let observador: MutationObserver | null = null;
  let quadro = 0;

  const agendar = () => {
    if (quadro) return;
    quadro = window.requestAnimationFrame(() => {
      quadro = 0;
      rotularTodas();
    });
  };
  const ligar = () => {
    if (observador) return;
    observador = new MutationObserver(agendar);
    observador.observe(document.body, { childList: true, subtree: true, characterData: true });
    agendar();
  };
  const desligar = () => {
    observador?.disconnect();
    observador = null;
    if (quadro) window.cancelAnimationFrame(quadro);
    quadro = 0;
  };
  const conforme = () => (midia.matches ? ligar() : desligar());

  conforme();
  midia.addEventListener("change", conforme);
  return () => {
    midia.removeEventListener("change", conforme);
    desligar();
  };
}

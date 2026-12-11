export interface ItemProgramacao {
  cliente: string;
  op: string;
  seq: string;
  dtTermino: string;
  item: string;
  ferramenta: string;
  referencia: string;
  qtdPrev: number | null;

  erpInicio: string;
  erpFim: string;

  naoAntesDe?: string;
}

export interface MaquinaProgramacao {
  centro: string;
  descricao: string;
  itens: ItemProgramacao[];

  geradoEm?: string;
}

export function decodificarRelatorio(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

function dataDeGeracao(texto: string): string | null {
  const m = texto.match(
    /(\d{2})\/(\d{2})\/(\d{4})\s*-\s*(\d{2}):(\d{2})(?::(\d{2}))?/
  );
  if (!m) return null;
  const [, d, mo, a, h, mi, s] = m;
  const data = new Date(
    Number(a),
    Number(mo) - 1,
    Number(d),
    Number(h),
    Number(mi),
    Number(s ?? 0)
  );
  return Number.isFinite(data.getTime()) ? data.toISOString() : null;
}

function rangesDoRuler(ruler: string): [number, number][] {
  const ranges: [number, number][] = [];
  let i = 0;
  while (i < ruler.length) {
    if (ruler[i] === "-") {
      const start = i;
      while (i < ruler.length && ruler[i] === "-") i++;
      ranges.push([start, i]);
    } else i++;
  }
  return ranges;
}

function numeroBR(s: string): number | null {
  const t = s.trim().replace(/\./g, "").replace(",", ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
}

export function parseProgramacao(texto: string): MaquinaProgramacao[] {
  const linhas = texto.split(/\r?\n/);
  const maquinas: MaquinaProgramacao[] = [];
  const geradoEm = dataDeGeracao(texto) ?? undefined;
  let atual: MaquinaProgramacao | null = null;
  let ranges: [number, number][] | null = null;

  for (const linha of linhas) {

    if (/apa de Sele/i.test(linha)) break;

    const mCt = linha.match(/Centro de Trabalho:\s*(\S+)\s+Descri..o:\s*(.+?)\s*$/);
    if (mCt) {

      atual = {
        centro: mCt[1].trim().toUpperCase(),
        descricao: mCt[2].trim(),
        itens: [],
        geradoEm,
      };
      maquinas.push(atual);
      ranges = null;
      continue;
    }

    const r = rangesDoRuler(linha);
    if (r.length >= 10) {
      ranges = r;
      continue;
    }

    if (!atual || !ranges) continue;
    if (!linha.trim()) continue;
    if (/Total Centro Trabalho|Cliente\s+OrdProdu|Folha:/.test(linha)) continue;
    if (linha.trim().startsWith("-")) continue;

    const campo = (k: number) =>
      ranges![k] ? linha.slice(ranges![k][0], ranges![k][1]).trim() : "";

    const op = campo(1);
    const item = campo(4);
    if (!op && !item) continue;

    atual.itens.push({
      cliente: campo(0),
      op,
      seq: campo(2),
      dtTermino: campo(3),
      item,
      ferramenta: campo(5),
      referencia: campo(6),
      qtdPrev: numeroBR(campo(7)),
      erpInicio: [campo(8), campo(9)].filter(Boolean).join(" "),
      erpFim: [campo(10), campo(11)].filter(Boolean).join(" "),
    });
  }

  return maquinas;
}

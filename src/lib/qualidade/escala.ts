export type TipoMedida = "numerico" | "ordinal" | "binario";

export type SentidoMelhor = "maior" | "menor" | "faixa";

export interface EscalaEnsaio {
  tipoMedida: TipoMedida | null;
  unidade?: string | null;

  sentidoMelhor?: SentidoMelhor | null;

  escalaValores: string[];
  rotuloOk?: string | null;
  rotuloFalha?: string | null;
  medeDirecoes: boolean;
  medePosicoes: boolean;

  posicoesValores?: string[];

  medeCiclos?: boolean;
}

export const ESCALA_INDEFINIDA: EscalaEnsaio = {
  tipoMedida: null,
  escalaValores: [],
  medeDirecoes: false,
  medePosicoes: false,
  posicoesValores: [],
  medeCiclos: false,
};

export function chaveValor(v: string): string {
  return v
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function posicaoNaEscala(escala: string[], valor: string): number {
  const alvo = chaveValor(valor);
  return escala.findIndex((v) => chaveValor(v) === alvo);
}

const NAO_AVALIADO = new Set(["na", "n/a", "nao avaliado", "naoavaliado", "-", "--", "x"]);

export function ehNaoAvaliado(v: string | number | null | undefined): boolean {
  if (v === null || v === undefined) return false;
  return NAO_AVALIADO.has(chaveValor(String(v)));
}

export type Operador = "min" | "max" | "faixa" | "mais_menos";

export interface SpecEstruturada {
  operador: Operador;

  valor?: number | null;

  valor2?: number | null;

  valorMinimo?: string | null;
}

export function textoDaSpec(
  spec: SpecEstruturada,
  escala: EscalaEnsaio
): string {
  const un = escala.unidade ? ` ${escala.unidade}` : "";
  const n = (v: number | null | undefined) =>
    v === null || v === undefined ? "" : String(v).replace(".", ",");

  if (escala.tipoMedida === "ordinal") {
    return spec.valorMinimo ? `Mín. ${spec.valorMinimo}` : "";
  }
  if (escala.tipoMedida === "binario") {
    return escala.rotuloOk ?? "";
  }
  switch (spec.operador) {
    case "min":
      return `Mín. ${n(spec.valor)}${un}`;
    case "max":
      return `Máx. ${n(spec.valor)}${un}`;
    case "faixa":
      return `${n(spec.valor)} a ${n(spec.valor2)}${un}`;
    case "mais_menos":
      return `${n(spec.valor)} ± ${n(spec.valor2)}${un}`;
  }
}

export type Veredito = "ok" | "reprovado" | "nao_avaliado" | null;

export function avaliarPelaEscala(
  valor: string | number | null | undefined,
  spec: SpecEstruturada | null,
  escala: EscalaEnsaio
): Veredito {
  if (valor === null || valor === undefined || String(valor).trim() === "")
    return null;
  if (ehNaoAvaliado(valor)) return "nao_avaliado";
  if (!escala.tipoMedida) return null;

  if (escala.tipoMedida === "binario") {
    const k = chaveValor(String(valor));
    const ok = escala.rotuloOk ? chaveValor(escala.rotuloOk) : "";
    const falha = escala.rotuloFalha ? chaveValor(escala.rotuloFalha) : "";

    if (ok && k === ok) return "ok";
    if (falha && k === falha) return "reprovado";

    if (ok && k.includes(ok)) return "ok";
    if (falha && k.includes(falha)) return "reprovado";

    return null;
  }

  if (escala.tipoMedida === "ordinal") {
    if (!spec?.valorMinimo) return null;
    const pos = posicaoNaEscala(escala.escalaValores, String(valor));
    const min = posicaoNaEscala(escala.escalaValores, spec.valorMinimo);
    if (pos === -1 || min === -1) return null;
    return pos >= min ? "ok" : "reprovado";
  }

  const n = paraNumero(valor);
  if (n === null || !spec) return null;
  switch (spec.operador) {
    case "min":
      return spec.valor == null ? null : n >= spec.valor ? "ok" : "reprovado";
    case "max":
      return spec.valor == null ? null : n <= spec.valor ? "ok" : "reprovado";
    case "faixa":
      if (spec.valor == null || spec.valor2 == null) return null;
      return n >= spec.valor && n <= spec.valor2 ? "ok" : "reprovado";
    case "mais_menos": {
      if (spec.valor == null || spec.valor2 == null) return null;
      const d = Math.abs(n - spec.valor);
      return d <= spec.valor2 ? "ok" : "reprovado";
    }
  }
}

function paraNumero(v: string | number): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = v.trim();
  if (!/^-?[\d.,]+$/.test(t)) return null;
  const limpo =
    t.includes(",") && t.includes(".")
      ? t.replace(/\./g, "").replace(",", ".")
      : t.replace(",", ".");
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

export function specOrdinalDoTexto(
  texto: string | null | undefined,
  escala: EscalaEnsaio
): SpecEstruturada | null {
  if (!texto || escala.tipoMedida !== "ordinal") return null;

  const normalizado = texto.replace(/grau\s*/gi, "G");

  const temMin = /m[íi]n/i.test(normalizado);
  const trecho = temMin
    ? normalizado.slice(normalizado.search(/m[íi]n/i))
    : normalizado;

  const candidatos = [...escala.escalaValores].sort((a, b) => b.length - a.length);
  const alvo = semAcento(trecho.toLowerCase());
  for (const v of candidatos) {
    if (regexDoValor(v).test(alvo)) return { operador: "min", valorMinimo: v };
  }
  return null;
}

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function regexDoValor(valor: string): RegExp {
  const corpo = semAcento(valor.toLowerCase())
    .replace(/\s+/g, "")
    .split("")
    .map((c) => c.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"))
    .join("\\s*");

  return new RegExp(`(^|[^\\p{L}])${corpo}([^\\p{L}]|$)`, "u");
}

export const ESCALAS_PRONTAS: { nome: string; valores: string[] }[] = [
  {
    nome: "Escala de cinzas (G1 a G5, com meio-grau)",
    valores: ["G1", "G1/2", "G2", "G2/3", "G3", "G3/4", "G4", "G4/5", "G5"],
  },
  {
    nome: "Notas A a E (A = melhor)",
    valores: ["E", "D", "C", "B", "A"],
  },
  { nome: "1 a 5 (5 = melhor)", valores: ["1", "2", "3", "4", "5"] },
  {
    nome: "1 a 10 (10 = melhor)",
    valores: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
  },
];

export const DIRECOES = ["L", "T"] as const;

export const POSICOES_PADRAO = ["Início", "Fim"] as const;
export const POSICOES_COM_MEIO = ["Início", "Meio", "Fim"] as const;

export function rotulosDeCelula(escala: {
  medeDirecoes: boolean;
  medePosicoes: boolean;
  posicoesValores?: string[];
}): string[] {
  const dirs = escala.medeDirecoes ? [...DIRECOES] : [""];
  const lista = escala.posicoesValores?.length
    ? escala.posicoesValores
    : [...POSICOES_PADRAO];
  const poss = escala.medePosicoes ? lista : [""];
  const saida: string[] = [];
  for (const p of poss)
    for (const d of dirs) saida.push([d, p].filter(Boolean).join(" "));
  return saida;
}

export function interpretarRotuloAntigo(
  rotulo: string
): { direcao: string | null; posicao: string | null } {
  const r = rotulo.trim().replace(/\s*=.*$/, "");
  const m = r.match(/^([LT])\s*(i|f|m|e|d|1|2|3)?$/i);
  if (!m) return { direcao: null, posicao: null };
  const dir = m[1].toUpperCase();
  const suf = (m[2] ?? "").toLowerCase();
  const posicao =
    suf === "i" || suf === "1" || suf === "e"
      ? "Início"
      : suf === "f" || suf === "3" || suf === "d"
        ? "Fim"
        : suf === "m" || suf === "2"
          ? "Meio"
          : null;
  return { direcao: dir, posicao };
}

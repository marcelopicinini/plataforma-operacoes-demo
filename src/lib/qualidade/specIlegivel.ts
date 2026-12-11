import type { Achado, BuscarEscala, MedicaoIlegivel } from "./consistencia";
import { specOrdinalDoTexto } from "./escala";

export const RECURSOS_QUE_CORRIGEM = ["qualidade.ensaio", "qualidade.modelos", "qualidade.catalogo"] as const;

export function podeCorrigir(podeEditar: (recurso: string) => boolean): boolean {
  return RECURSOS_QUE_CORRIGEM.some((r) => podeEditar(r));
}

export const CAMINHO_DA_LISTA = "/qualidade/especificacoes-ilegiveis";

export const linkDoLaudo = (laudoId: string) => `/qualidade/consulta?ensaio=${encodeURIComponent(laudoId)}`;

export type OndeCorrigir = "catalogo" | "modelo" | "laudo";

export const ONDE_CORRIGIR: Record<OndeCorrigir, { tela: string; endereco: string; recurso: string; alcance: string }> = {
  catalogo: {
    tela: "Catálogo de tipos de Ensaios",
    endereco: "/qualidade/catalogo",
    recurso: "qualidade.catalogo",
    alcance: "Vale na hora para todos os laudos com este ensaio, inclusive os já criados.",
  },
  modelo: {
    tela: "Criar/editar Modelos",
    endereco: "/qualidade/novo-modelo",
    recurso: "qualidade.modelos",
    alcance:
      "Vale para os laudos criados daqui em diante. Os já criados guardam a cópia antiga: abrir cada um pelo número na lista, Editar, e o lápis (✎) ao lado da especificação libera a frase inteira.",
  },
  laudo: {
    tela: "o próprio laudo",
    endereco: "/qualidade/consulta",
    recurso: "qualidade.consulta",
    alcance: "Abrir o laudo pelo número na lista, clicar em Editar, corrigir e salvar.",
  },
};

export const FORMATOS_QUE_O_SISTEMA_LE: { exemplo: string; explica: string }[] = [
  { exemplo: "Mín. 65", explica: "um limite só; o máximo é Máx. 5" },
  { exemplo: "1,30 ± 0,10", explica: "valor e tolerância, também em % (410 ± 10%)" },
  { exemplo: "1,20 a 1,40", explica: "faixa; também 300 - 450 ou Mín. 60 / Máx. 300" },
  { exemplo: "Mín. 65 L / 40 T", explica: "um limite por sentido, quando o ensaio mede L e T" },
];

export type TipoDeProblema =
  | "resultado-fora-do-rotulo"
  | "escala-sem-minimo"
  | "resultado-fora-da-escala"
  | "nota"
  | "qualitativa"
  | "tolerancia-com-mais"
  | "limite-sem-numero"
  | "sentido-sem-medida"
  | "resultado-nao-numerico"
  | "outro";

export interface Diagnostico {
  tipo: TipoDeProblema;

  porQue: string;

  oQueFazer: string;
  onde: OndeCorrigir;

  sugestao: string | null;
}

const NUMERO = /\d+(?:[.,]\d+)?/g;
const temNumero = (s: string) => /\d/.test(s);
const ehNota = (v: unknown) => /^\s*[A-E]\s*$/i.test(String(v));
const ehNumero = (v: unknown) =>
  typeof v === "number" || /^\s*-?\d+(?:[.,]\d+)*\s*$/.test(String(v));

function somaNoFormato(a: string, b: string): string | null {
  const n = (s: string) => Number(s.replace(",", "."));
  const casas = Math.max(...[a, b].map((s) => (/[.,](\d+)$/.exec(s)?.[1].length ?? 0)));
  const soma = n(a) + n(b);
  if (!Number.isFinite(soma)) return null;
  return soma.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function valoresMaisComuns(medicoes: Pick<MedicaoIlegivel, "valor">[], quantos = 4): string[] {
  const conta = new Map<string, number>();
  for (const m of medicoes) {
    const v = String(m.valor).trim();
    conta.set(v, (conta.get(v) ?? 0) + 1);
  }
  return [...conta].sort((a, b) => b[1] - a[1]).slice(0, quantos).map(([v]) => v);
}

export function diagnosticar(
  spec: string,
  medicoes: Pick<MedicaoIlegivel, "ensaio" | "valor" | "slot">[],
  escalaDe?: BuscarEscala
): Diagnostico {
  const ensaios = [...new Set(medicoes.map((m) => m.ensaio))];
  const nomes = ensaios.map((e) => `"${e}"`).join(" e ") || "o ensaio";
  const escalas = ensaios.map((e) => escalaDe?.(e) ?? null);
  const comuns = valoresMaisComuns(medicoes);
  const texto = spec.trim();

  const binaria = escalas.find((e) => e?.tipoMedida === "binario");
  if (binaria) {
    const ok = binaria.rotuloOk || "o rótulo de aprovado";
    const falha = binaria.rotuloFalha || "o de reprovado";
    return {
      tipo: "resultado-fora-do-rotulo",
      porQue: `O Catálogo já declara este ensaio como passa/não-passa, e o resultado precisa conter "${ok}" ou "${falha}". Hoje aparece: ${comuns.join(", ")}.`,
      oQueFazer: `No laudo, reescrever o resultado com um dos dois rótulos (ex.: "225 ciclos - ${ok}").`,
      onde: "laudo",
      sugestao: null,
    };
  }

  const ordinal = escalas.find((e) => e?.tipoMedida === "ordinal");
  if (ordinal) {
    const lista = ordinal.escalaValores ?? [];
    const exemplo = lista.length ? lista[Math.max(0, lista.length - 2)] : "G4";
    if (!specOrdinalDoTexto(texto, ordinal)) {
      return {
        tipo: "escala-sem-minimo",
        porQue: `O Catálogo declara este ensaio por escala (${lista.join(", ")}), e a especificação não diz qual é o mínimo aceito.`,
        oQueFazer: `Escrever o mínimo com um valor da escala, ex.: "Mín. ${exemplo}". Se houver ciclos, eles ficam no campo de ciclos.`,
        onde: "modelo",
        sugestao: `Mín. ${exemplo}`,
      };
    }
    return {
      tipo: "resultado-fora-da-escala",
      porQue: `O resultado não é um valor da escala declarada (${lista.join(", ")}). Hoje aparece: ${comuns.join(", ")}.`,
      oQueFazer: "No laudo, registrar o resultado com um valor da escala.",
      onde: "laudo",
      sugestao: null,
    };
  }

  if (medicoes.length > 0 && medicoes.every((m) => ehNota(m.valor))) {
    const letra = /\(\s*([A-E])\s*\)/i.exec(texto)?.[1]?.toUpperCase() ?? null;
    return letra
      ? {
          tipo: "nota",
          porQue: `O resultado é uma nota (A melhor, E pior), e ${nomes} ainda não tem escala declarada no Catálogo.`,
          oQueFazer: `No Catálogo, declarar ${nomes} com a escala "Notas A a E". A nota mínima (${letra}) já está na especificação.`,
          onde: "catalogo",
          sugestao: null,
        }
      : {
          tipo: "nota",
          porQue: `O resultado é uma nota (A melhor, E pior), e a especificação não diz a nota mínima.`,
          oQueFazer: `No modelo, acrescentar a nota mínima, ex.: "${texto.replace(/\.$/, "")} (B)". E declarar ${nomes} no Catálogo com a escala "Notas A a E".`,
          onde: "modelo",
          sugestao: `${texto.replace(/\.$/, "")} (B)`,
        };
  }

  if (!temNumero(texto)) {
    if (/m[íi]n|m[áa]x/i.test(texto)) {
      return {
        tipo: "limite-sem-numero",
        porQue: "A especificação anuncia um limite, mas o número está faltando.",
        oQueFazer: 'No modelo, completar com o número, ex.: "Mín. 2,0".',
        onde: "modelo",
        sugestao: null,
      };
    }
    const rotulo = texto.replace(/\.$/, "");
    return {
      tipo: "qualitativa",
      porQue: `"${rotulo}" é um critério visual, sem número, e ${nomes} não é passa/não-passa no Catálogo.`,
      oQueFazer: `No Catálogo, cadastrar ${nomes} como passa/não-passa, com o rótulo de aprovado igual ao que o laboratório escreve quando passa (hoje aparece: ${comuns.join(", ")}) e o de reprovado (ex.: "Com danos").`,
      onde: "catalogo",
      sugestao: null,
    };
  }

  const mais = /^(\d+(?:[.,]\d+)?)\s*\+\s*(\d+(?:[.,]\d+)?)/.exec(texto);
  if (mais && !texto.includes("±")) {
    const sugestao = `${mais[1]} ± ${mais[2]}`;
    const soParaCima = somaNoFormato(mais[1], mais[2]);
    return {
      tipo: "tolerancia-com-mais",
      porQue: 'O sistema lê tolerância escrita com "±", e aqui está com "+".',
      oQueFazer: `No modelo, trocar por "${sugestao}".${
        soParaCima ? ` Se a tolerância for só para cima, escrever a faixa "${mais[1]} a ${soParaCima}".` : ""
      } Nos laudos já criados, corrigir a especificação em Editar.`,
      onde: "modelo",
      sugestao,
    };
  }

  if (/\d\s*[LT](?![A-Za-zÀ-ú])/.test(texto) && medicoes.every((m) => !m.slot)) {
    return {
      tipo: "sentido-sem-medida",
      porQue: "A especificação tem um limite para L e outro para T, e o laudo registrou um valor só.",
      oQueFazer: "No modelo, deixar o ensaio medindo L e T separados, ou escrever um limite só se ele mede um valor.",
      onde: "modelo",
      sugestao: null,
    };
  }

  const naoNumericos = medicoes.length > 0 && medicoes.every((m) => !ehNumero(m.valor));
  if (naoNumericos && /\(\s*[A-E]\s*\)/i.test(texto)) {
    return {
      tipo: "resultado-fora-da-escala",
      porQue: `A especificação pede uma nota (A melhor, E pior) e o resultado não é uma nota. Hoje aparece: ${comuns.join(", ")}.`,
      oQueFazer: "No laudo, registrar o resultado como a nota (uma letra de A a E).",
      onde: "laudo",
      sugestao: null,
    };
  }

  if (naoNumericos) {
    return {
      tipo: "resultado-nao-numerico",
      porQue: `A especificação é numérica e o resultado não é um número. Hoje aparece: ${comuns.join(", ")}.`,
      oQueFazer: "No laudo, corrigir o resultado para o número medido.",
      onde: "laudo",
      sugestao: null,
    };
  }

  const numeros = texto.match(NUMERO) ?? [];
  return {
    tipo: "outro",
    porQue:
      numeros.length > 2
        ? "A especificação tem números demais para o sistema saber qual é o limite deste laudo."
        : "A especificação está escrita num formato que o sistema não reconhece.",
    oQueFazer: "No modelo, reescrever num dos formatos que o sistema lê (veja os exemplos no topo).",
    onde: "modelo",
    sugestao: null,
  };
}

export function origemDoGrupo(medicoes: Pick<MedicaoIlegivel, "origem" | "familia">[]): {
  igual: number;
  diferente: number;
  semModelo: number;
  familias: { familia: string; n: number }[];
} {
  const familias = new Map<string, number>();
  let igual = 0;
  let diferente = 0;
  let semModelo = 0;
  for (const m of medicoes) {
    if (m.origem === "igual") igual++;
    else if (m.origem === "diferente") diferente++;
    else if (m.origem === "sem-modelo") semModelo++;
    const f = (m.familia ?? "").trim() || "(sem família)";
    familias.set(f, (familias.get(f) ?? 0) + 1);
  }
  return {
    igual,
    diferente,
    semModelo,
    familias: [...familias].sort((a, b) => b[1] - a[1]).map(([familia, n]) => ({ familia, n })),
  };
}

export function todasAsMedicoes(achado: Achado | null): MedicaoIlegivel[] {
  return (achado?.ocorrencias ?? []).flatMap((o) => o.medicoes ?? []);
}

export function ehRecente(criadoEm: string | null, dias: number, hoje = new Date()): boolean {
  const t = criadoEm ? new Date(criadoEm).getTime() : NaN;
  return Number.isFinite(t) && t >= hoje.getTime() - dias * 86_400_000;
}

const chaveDoLaudo = (m: Pick<MedicaoIlegivel, "laudoId" | "numero">) => m.laudoId ?? `n:${m.numero ?? "?"}`;

export function resumoDoAchado(
  achado: Achado | null,
  dias = 7,
  hoje = new Date()
): { laudos: number; medicoes: number; grupos: number; laudosRecentes: number } {
  const todas = todasAsMedicoes(achado);
  const laudos = new Set(todas.map(chaveDoLaudo));
  const recentes = new Set(todas.filter((m) => ehRecente(m.criadoEm, dias, hoje)).map(chaveDoLaudo));
  return {
    laudos: laudos.size,
    medicoes: todas.length,
    grupos: achado?.ocorrencias.length ?? 0,
    laudosRecentes: recentes.size,
  };
}

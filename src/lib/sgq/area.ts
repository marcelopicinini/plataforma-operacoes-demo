import { validadeDoDocumento, type SituacaoValidade, type Validade } from "./validade";

export const ANO_MINIMO = 2000;

export const ANO_MAXIMO = 2100;

export function dataPlausivel(iso: string | null | undefined): boolean {
  if (iso == null || iso === "") return true;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const ano = parseInt(m[1], 10);
  return ano >= ANO_MINIMO && ano <= ANO_MAXIMO;
}

export type SituacaoNaTela = SituacaoValidade | "data_invalida";

export interface ValidadeConferida extends Omit<Validade, "situacao"> {
  situacao: SituacaoNaTela;

  datasImpossiveis: string[];
}

interface EntradaValidade {
  periodicidadeDocumento: number | null | undefined;
  periodicidadeTipo: number | null | undefined;
  temRevisao: boolean;
  dataRevisao: string | null;
  dataProximaGravada: string | null;
}

export function validadeConferida(entrada: EntradaValidade, hoje: string): ValidadeConferida {
  const datasImpossiveis = [entrada.dataRevisao, entrada.dataProximaGravada].filter(
    (d): d is string => d != null && d !== "" && !dataPlausivel(d)
  );
  if (datasImpossiveis.length > 0) {
    return { situacao: "data_invalida", proxima: null, dias: null, datasImpossiveis };
  }
  return { ...validadeDoDocumento(entrada, hoje), datasImpossiveis };
}

export const DIAS_RECENTE = 30;

export const DIAS_ENTULHO = 365;

export type FaixaAtraso = "recente" | "acumulado" | "entulho";

export function faixaDoAtraso(diasDeAtraso: number): FaixaAtraso {
  if (diasDeAtraso <= DIAS_RECENTE) return "recente";
  if (diasDeAtraso <= DIAS_ENTULHO) return "acumulado";
  return "entulho";
}

export const AREA_VAZIA = "";

export function chaveDeArea(texto: string | null | undefined): string {
  return (texto ?? "").trim().replace(/\s+/g, " ").toUpperCase();
}

export interface DocumentoDaArea {
  area: string | null;
  situacao: SituacaoNaTela;

  diasDeAtraso: number | null;
}

export interface GrupoDeArea {

  chave: string;

  nome: string;

  grafias: string[];
  documentos: number;

  comPrazo: number;
  vencidos: number;
  recentes: number;
  acumulados: number;
  entulho: number;

  piorAtraso: number;

  temSetor: boolean;

  composta: boolean;
}

const COM_PRAZO: ReadonlySet<SituacaoNaTela> = new Set<SituacaoNaTela>([
  "vencido",
  "vence_logo",
  "em_dia",
]);

export function agruparPorArea(
  docs: readonly DocumentoDaArea[],
  nomesDeSetor: readonly string[]
): GrupoDeArea[] {
  const setores = new Set(nomesDeSetor.map((n) => chaveDeArea(n)));
  const acumulador = new Map<
    string,
    Omit<GrupoDeArea, "nome" | "grafias" | "temSetor" | "composta"> & {
      grafias: Map<string, number>;
    }
  >();

  for (const doc of docs) {
    const chave = chaveDeArea(doc.area);
    let g = acumulador.get(chave);
    if (!g) {
      g = {
        chave,
        grafias: new Map(),
        documentos: 0,
        comPrazo: 0,
        vencidos: 0,
        recentes: 0,
        acumulados: 0,
        entulho: 0,
        piorAtraso: 0,
      };
      acumulador.set(chave, g);
    }
    const grafia = (doc.area ?? "").trim().replace(/\s+/g, " ");
    if (grafia) g.grafias.set(grafia, (g.grafias.get(grafia) ?? 0) + 1);
    g.documentos++;
    if (COM_PRAZO.has(doc.situacao)) g.comPrazo++;
    if (doc.situacao !== "vencido") continue;

    g.vencidos++;
    if (doc.diasDeAtraso == null) continue;
    const atraso = Math.abs(doc.diasDeAtraso);
    if (atraso > g.piorAtraso) g.piorAtraso = atraso;
    const faixa = faixaDoAtraso(atraso);
    if (faixa === "recente") g.recentes++;
    else if (faixa === "acumulado") g.acumulados++;
    else g.entulho++;
  }

  return [...acumulador.values()]
    .map((g): GrupoDeArea => {

      const grafias = [...g.grafias.entries()].sort(
        (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
      );
      const nome = grafias[0]?.[0] ?? "";
      return {
        chave: g.chave,
        nome,
        grafias: grafias.length > 1 ? grafias.map(([n]) => n) : [],
        documentos: g.documentos,
        comPrazo: g.comPrazo,
        vencidos: g.vencidos,
        recentes: g.recentes,
        acumulados: g.acumulados,
        entulho: g.entulho,
        piorAtraso: g.piorAtraso,
        temSetor: g.chave !== AREA_VAZIA && setores.has(g.chave),
        composta: nome.includes("/"),
      };
    })
    .sort(
      (a, b) =>
        b.vencidos - a.vencidos ||
        b.piorAtraso - a.piorAtraso ||
        b.documentos - a.documentos ||
        a.nome.localeCompare(b.nome, "pt-BR")
    );
}

export function areasParaMapear(grupos: readonly GrupoDeArea[]): GrupoDeArea[] {
  return grupos
    .filter((g) => g.chave !== AREA_VAZIA && !g.temSetor)
    .slice()
    .sort((a, b) => b.documentos - a.documentos || a.nome.localeCompare(b.nome, "pt-BR"));
}

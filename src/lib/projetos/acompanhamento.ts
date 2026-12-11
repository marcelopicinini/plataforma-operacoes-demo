import type { Estado, Ficha } from "./tipos";
import type { Representante } from "./solicitacao";

import { NA_PROGRAMACAO, semDataDefinida } from "./fila";
import { tabelaParaColar } from "@/lib/ui/tabelaParaColar";

export const COLUNAS_DO_REPRESENTANTE = [
  { id: "entrada", rotulo: "Dt Entrada" },
  { id: "entrega", rotulo: "Dt Entrega" },
  { id: "ficha", rotulo: "Ficha" },
  { id: "versao", rotulo: "Versão" },
  { id: "cliente", rotulo: "Cliente" },
  { id: "marca", rotulo: "Marca" },
  { id: "familia", rotulo: "Família" },
  { id: "cor", rotulo: "Variante Comercial" },
  { id: "pranchetas", rotulo: "Pranchetas" },
  { id: "provas", rotulo: "Peças" },
  { id: "tamanho", rotulo: "Tam peças" },
  { id: "situacao", rotulo: "Situação" },
] as const;

export type ColunaDoRepresentante = (typeof COLUNAS_DO_REPRESENTANTE)[number]["id"];

export type FonteDaEntrega =
  | "programada"
  | "prevista"
  | "pedida"
  | "sem_data"

  | "nao_programada"

  | "sem_data_definida";

export interface DataDeEntrega {

  dia: string | null;

  hora: string | null;
  fonte: FonteDaEntrega;
}

export const TEXTO_NAO_PROGRAMADA = "ainda não programado";

export const TEXTO_SEM_DATA = "sem data definida";

export function naoProgramada(
  f: Pick<Ficha, "prioridade" | "programada_para" | "estado">
): boolean {
  if (f.programada_para) return false;
  if (!NA_PROGRAMACAO.includes(f.estado)) return false;
  return f.prioridade === null || f.prioridade === undefined;
}

export function dataDeEntrega(
  f: Pick<Ficha, "programada_para" | "programada_hora" | "entrega_prevista" | "data_solicitada" | "prioridade" | "estado"> & { sem_data_motivo?: string | null }
): DataDeEntrega {
  const dia = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : null);

  if (semDataDefinida(f)) return { dia: null, hora: null, fonte: "sem_data_definida" };
  if (f.programada_para) return { dia: dia(f.programada_para), hora: f.programada_hora?.trim() || null, fonte: "programada" };

  if (naoProgramada(f)) return { dia: null, hora: null, fonte: "nao_programada" };
  if (f.entrega_prevista) return { dia: dia(f.entrega_prevista), hora: null, fonte: "prevista" };
  if (f.data_solicitada) return { dia: dia(f.data_solicitada), hora: null, fonte: "pedida" };
  return { dia: null, hora: null, fonte: "sem_data" };
}

export const chave = (v: string | null | undefined): string =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");

const PESO_DA_SITUACAO: Record<string, number> = {
  "sem data definida": 5,
  "Aguardando programação": 4,
  "Na fila": 3,
  "Em desenvolvimento": 2,
  "Pronta para enviar": 1,
};

export function valorDaColunaDoRepresentante(
  f: Ficha,
  coluna: string,
  rotuloDoEstado: (e: Estado) => string
): number | string | null {
  const l = linhaDoRepresentante(f, rotuloDoEstado);
  switch (coluna) {

    case "entrada":
      return f.entrada_em ?? null;
    case "entrega":
      return dataDeEntrega(f).dia;
    case "ficha":
      return f.ficha;
    case "versao":
      return f.versao;
    case "pranchetas":
      return f.qtd_prancheta ?? null;
    case "provas":
      return f.qtd_provas ?? null;
    case "situacao":
      return PESO_DA_SITUACAO[l.situacao] ?? 0;
    default:
      return l[coluna as ColunaDoRepresentante] || null;
  }
}

export function situacoesDaLista(
  fichas: readonly Ficha[],
  rotuloDoEstado: (e: Estado) => string
): { situacao: string; quantas: number }[] {
  const m = new Map<string, number>();
  for (const f of fichas) {
    const s = linhaDoRepresentante(f, rotuloDoEstado).situacao;
    m.set(s, (m.get(s) ?? 0) + 1);
  }
  return [...m.entries()]
    .map(([situacao, quantas]) => ({ situacao, quantas }))
    .sort((a, b) => (PESO_DA_SITUACAO[b.situacao] ?? 0) - (PESO_DA_SITUACAO[a.situacao] ?? 0) || b.quantas - a.quantas);
}

export function representantesDasFichas(fichas: readonly Ficha[]): { nome: string; quantas: number }[] {
  const m = new Map<string, { nome: string; quantas: number }>();
  for (const f of fichas) {
    const k = chave(f.representante);
    if (k === "") continue;
    const atual = m.get(k);
    if (atual) atual.quantas++;
    else m.set(k, { nome: (f.representante ?? "").trim(), quantas: 1 });
  }
  return [...m.values()].sort((a, b) => b.quantas - a.quantas || a.nome.localeCompare(b.nome));
}

export function ehDoRepresentante(f: Ficha, v: Pick<Representante, "nome" | "clientes" | "marcas">): boolean {
  const nome = chave(v.nome);
  if (nome !== "" && chave(f.representante) === nome) return true;
  const clientes = (v.clientes ?? []).map(chave).filter(Boolean);
  if (clientes.includes(chave(f.cliente))) return true;
  const marcas = (v.marcas ?? []).map(chave).filter(Boolean);
  return marcas.length > 0 && marcas.includes(chave(f.marca));
}

export interface Recorte {

  visiveis: Ficha[];

  recortado: boolean;

  deFora: number;
}

export function recortar(fichas: readonly Ficha[], vinculo: Pick<Representante, "nome" | "clientes" | "marcas"> | null): Recorte {
  if (!vinculo) return { visiveis: [...fichas], recortado: false, deFora: 0 };
  const visiveis = fichas.filter((f) => ehDoRepresentante(f, vinculo));
  return { visiveis, recortado: true, deFora: fichas.length - visiveis.length };
}

export const ESTADOS_EM_ANDAMENTO: Estado[] = [
  "aguardando",
  "desenvolvendo",
  "aguardando_envio",
  "aguardando_retorno",
];

export function combinaAcompanhamento(f: Ficha, busca: string): boolean {
  const termos = chave(busca).split(" ").filter(Boolean);
  if (termos.length === 0) return true;
  const alvo = chave(
    [f.ficha, f.cliente, f.marca, f.representante, f.produto, f.geometria, f.variante_base, f.familia_base, f.variante_comercial].filter(Boolean).join(" ")
  );
  return termos.every((t) => alvo.includes(t));
}

export function ordenarPorEntrega(fichas: readonly Ficha[]): Ficha[] {
  return [...fichas].sort((a, b) => {
    const da = dataDeEntrega(a).dia ?? "9999-12-31";
    const db = dataDeEntrega(b).dia ?? "9999-12-31";
    if (da !== db) return da < db ? -1 : 1;
    if (a.ficha !== b.ficha) return a.ficha - b.ficha;
    if (a.versao !== b.versao) return a.versao - b.versao;
    return a.seq - b.seq;
  });
}

export function linhaDoRepresentante(
  f: Ficha,
  rotuloDoEstado: (e: Estado) => string
): Record<ColunaDoRepresentante, string> {
  const e = dataDeEntrega(f);
  const dataBr = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR") : "");
  return {
    entrada: dataBr(f.entrada_em),

    entrega:
      e.fonte === "sem_data_definida"
        ? (f.sem_data_motivo ?? "").trim() || TEXTO_SEM_DATA
        : e.fonte === "nao_programada"
          ? TEXTO_NAO_PROGRAMADA
          : [dataBr(e.dia), e.hora].filter(Boolean).join(" - "),

    ficha: (f as { repeticao?: number | null }).repeticao
      ? `${f.ficha} (${(f as { repeticao?: number | null }).repeticao}ª rep.)`
      : String(f.ficha),
    versao: String(f.versao),
    cliente: f.cliente,
    marca: f.marca ?? "",

    familia: [f.produto, f.geometria, f.variante_base?.trim() || f.familia_base].map((v) => (v ?? "").trim()).filter(Boolean).join(" · "),
    cor: f.variante_comercial,
    pranchetas: f.qtd_prancheta === null ? "" : String(f.qtd_prancheta),
    provas: f.qtd_provas === null || f.qtd_provas === 0 ? "" : String(f.qtd_provas),
    tamanho: f.qtd_provas ? (f.tamanho_provas ?? "") : "",

    situacao: semDataDefinida(f)
      ? TEXTO_SEM_DATA
      : naoProgramada(f)
        ? "Aguardando programação"
        : rotuloDoEstado(f.estado),
  };
}

export function passouDaData(f: Ficha, hojeISO: string): boolean {

  const d = dataDeEntrega(f).dia;
  return d !== null && d < hojeISO && ESTADOS_EM_ANDAMENTO.includes(f.estado);
}

export function tabelaParaColarDoRepresentante(
  fichas: readonly Ficha[],
  rotuloDoEstado: (e: Estado) => string,
  hojeISO: string
): { html: string; texto: string } {
  return tabelaParaColar(
    COLUNAS_DO_REPRESENTANTE.map((c) => c.rotulo),
    fichas.map((f) => {
      const l = linhaDoRepresentante(f, rotuloDoEstado);
      const atrasada = passouDaData(f, hojeISO);
      return COLUNAS_DO_REPRESENTANTE.map((c) =>
        c.id === "entrega" ? { texto: l[c.id], destaque: atrasada } : l[c.id]
      );
    })
  );
}

export function textoParaColar(fichas: readonly Ficha[], rotuloDoEstado: (e: Estado) => string): string {

  return tabelaParaColarDoRepresentante(fichas, rotuloDoEstado, "0001-01-01").texto;
}

import type { EnsaioRealizado, ResultadoTeste } from "./types";
import { chaveDaCopia, versaoDaCopia, type DefinicaoDaCopia } from "@/lib/app/copiaDeTabela";

export const COLUNAS_DOS_ENSAIOS =
  "id, numero, familia, produto, op, outras_ops, tipo_material, fornecedor, cliente, data_texto, criado_em, arquivo, testes, observacoes_qualidade, caixa, testado, resultado_geral, atualizado_em";

export const COPIA_DOS_ENSAIOS: DefinicaoDaCopia = {
  tabela: "ensaios",
  colunas: COLUNAS_DOS_ENSAIOS,
  versao: versaoDaCopia(1, COLUNAS_DOS_ENSAIOS),
  prefixo: "qualidade.ensaios",
  tela: "qualidade.ensaios",
};

export const chaveDaCopiaDosEnsaios = (usuarioId: string) => chaveDaCopia(COPIA_DOS_ENSAIOS.prefixo, usuarioId);

export interface LinhaDeEnsaio {
  id: string;
  numero: string | null;
  familia: string | null;
  produto: string | null;
  op: string | null;
  tipo_material: string | null;
  fornecedor: string | null;
  cliente?: string | null;
  outras_ops?: string[] | null;
  data_texto: string | null;
  criado_em: string | null;
  arquivo: string | null;
  testes: ResultadoTeste[] | null;
  observacoes_qualidade: string | null;
  caixa: string | null;
  testado: boolean | null;
  resultado_geral: string | null;
  atualizado_em?: string | null;
}

export function ensaioDaLinha(r: Record<string, unknown>): EnsaioRealizado {
  return {
    id: r.id as string,
    numero: r.numero as string,
    familia: r.familia as string | null,
    produto: r.produto as string | null,
    op: r.op as string | null,
    tipoMaterial: (r.tipo_material as string | null) ?? null,
    fornecedor: (r.fornecedor as string | null) ?? null,
    cliente: (r.cliente as string | null) ?? null,
    outrasOps: (r.outras_ops as string[] | null) ?? [],
    data: (r.data_texto as string | null) ?? null,
    arquivo: (r.arquivo as string | null) ?? undefined,
    testes: (r.testes as ResultadoTeste[]) ?? [],
    observacoesQualidade: (r.observacoes_qualidade as string | null) ?? null,
    caixa: (r.caixa as string | null) ?? null,
    testado: (r.testado as boolean | null) ?? true,
    resultadoGeral: (r.resultado_geral as string | null) ?? null,
    criadoEm: (r.criado_em as string | null) ?? null,
  };
}

export function camposDoEnsaio(e: EnsaioRealizado): Partial<LinhaDeEnsaio> {
  return {
    produto: e.produto ?? null,
    op: e.op ?? null,
    testes: e.testes ?? [],
    fornecedor: e.fornecedor ?? null,
    cliente: e.cliente ?? null,
    outras_ops: e.outrasOps ?? [],
    observacoes_qualidade: e.observacoesQualidade ?? null,
    caixa: e.caixa ?? null,
    resultado_geral: e.resultadoGeral ?? null,
  };
}

export function compararComoOBanco(a: EnsaioRealizado, b: EnsaioRealizado): number {
  const x = a.numero ?? null;
  const y = b.numero ?? null;
  if (x === y) return 0;
  if (x === null) return -1;
  if (y === null) return 1;
  return x < y ? 1 : -1;
}

export function ensaiosDaCopia(linhas: readonly Record<string, unknown>[], { soTestados }: { soTestados: boolean }): EnsaioRealizado[] {
  const escolhidas = soTestados ? linhas.filter((r) => r.testado === true) : linhas;
  return escolhidas.map(ensaioDaLinha).sort(compararComoOBanco);
}

import type { Ficha } from "./tipos";
import { SELECT_DA_LISTA } from "./historicoProjetos";
import * as geral from "@/lib/app/copiaDeTabela";

export { MARGEM_DA_RETOMADA_MS, CONFERIR_EXISTENTES_A_CADA_MS, desdeQuandoPedir, maisNovo, precisaConferir } from "@/lib/app/copiaDeTabela";

export const COLUNAS_DA_COPIA = `${SELECT_DA_LISTA}, atualizado_em`;

export const VERSAO_DA_COPIA = geral.versaoDaCopia(1, COLUNAS_DA_COPIA);

export const COPIA_DO_HISTORICO: geral.DefinicaoDaCopia = {
  tabela: "projetos_ficha",
  colunas: COLUNAS_DA_COPIA,
  versao: VERSAO_DA_COPIA,
  prefixo: "projetos.historico",
  tela: "projetos.historico",
};

export function mesclar(copia: readonly Ficha[], chegaram: readonly Ficha[]): { fichas: Ficha[]; trocadas: number; novas: number } {
  const r = geral.mesclar(copia, chegaram);
  return { fichas: r.linhas, trocadas: r.trocadas, novas: r.novas };
}

export function conferirExistentes(copia: readonly Ficha[], existentes: ReadonlySet<string>): { fichas: Ficha[]; apagadas: number; faltando: string[] } {
  const r = geral.conferirExistentes(copia, existentes);
  return { fichas: r.linhas, apagadas: r.apagadas, faltando: r.faltando };
}

export const chaveDaCopia = (usuarioId: string) => geral.chaveDaCopia(COPIA_DO_HISTORICO.prefixo, usuarioId);

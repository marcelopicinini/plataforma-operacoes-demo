import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventoCru } from "./eficiencia";
import { simulacaoAtual } from "@/lib/fabrica/servidor";

export const COLUNAS_EVENTO =
  "codigo_evento, recurso, estado, duracao_min, parada_nome, parada_tipo, ordem, item, performance_padrao, qtde_boas, inicio";

export const POR_PAGINA = 1000;

export const MAXIMO_DE_PAGINAS = 200;

export const FAIXAS_EM_PARALELO = 8;

export type LinhaCrua = EventoCru & { codigo_evento: number };

export type Janela = { inicio: string; fim: string };

export type Leitura =
  | { ok: true; eventos: LinhaCrua[]; paginas: number; truncado: boolean }
  | { ok: false; erro: string; faltaTabela: boolean };

export async function lerEventos(
  _sb: SupabaseClient,
  _empresaId: string,
  janela?: Janela
): Promise<Leitura> {
  const sim = await simulacaoAtual();
  const eventos = (janela
    ? sim.eventos.filter((e) => e.inicio >= janela.inicio && e.inicio <= janela.fim)
    : sim.eventos) as unknown as LinhaCrua[];
  return { ok: true, eventos, paginas: 1, truncado: false };
}

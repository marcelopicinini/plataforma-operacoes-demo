import type { SupabaseClient } from "@supabase/supabase-js";
import { lerPaginado } from "@/lib/supabase/paginar";
import type { Desfecho, Estado } from "./tipos";
import type { RepeticaoDaMedia } from "./mediasDoEngenharia";
import { JANELAS_DA_MEDIA, janelaDe } from "./mediasDoEngenharia";

export const COLUNAS_DO_CABECALHO =
  "ficha,estado,entrada_em,enviada_em,retorno_em,eng_fim,motivo_situacao,desfecho" as const;

export interface FichaLidaNoCabecalho {
  ficha: number;
  estado: Estado;
  entrada_em: string;
  enviada_em: string | null;
  retorno_em: string | null;
  eng_fim: string | null;
  motivo_situacao: string | null;
  desfecho: Desfecho | null;
}

export interface LidoNoCabecalho {
  fichas: FichaLidaNoCabecalho[];
  repeticoes: RepeticaoDaMedia[];

  solicitacoesAbertas: number | null;
  erro: string | null;
}

export function desdeDoCabecalho(hoje: string): string {
  const doAno = `${hoje.slice(0, 4)}-01-01`;
  const daJanela = janelaDe(hoje, Math.max(...JANELAS_DA_MEDIA)).de;
  return daJanela < doAno ? daJanela : doAno;
}

export async function lerCabecalhoDoEngenharia(sb: SupabaseClient, hoje: string): Promise<LidoNoCabecalho> {
  const desde = desdeDoCabecalho(hoje);

  const filtro = `estado.in.(aguardando_envio,aguardando_retorno),entrada_em.gte.${desde},enviada_em.gte.${desde},eng_fim.gte.${desde}T00:00:00-03:00`;

  const [fichas, reps, sol] = await Promise.all([
    lerPaginado<FichaLidaNoCabecalho>((de, ate, contar) =>
      sb
        .from("projetos_ficha")
        .select(COLUNAS_DO_CABECALHO, contar ? { count: "exact" } : undefined)
        .or(filtro)

        .order("ficha").order("versao").order("seq")
        .range(de, ate) as unknown as PromiseLike<{
        data: FichaLidaNoCabecalho[] | null;
        count?: number | null;
        error: { code?: string; message: string } | null;
      }>
    ),
    sb
      .from("projetos_repeticao")
      .select("entrada_em,eng_fim,entregue_em,estado")
      .or(`entrada_em.gte.${desde},entregue_em.gte.${desde},eng_fim.gte.${desde}T00:00:00-03:00`)
      .limit(5000),
    sb.from("projetos_solicitacao").select("id", { count: "exact", head: true }).eq("estado", "aberta"),
  ]);

  const falhas: string[] = [];
  if (!fichas.ok) falhas.push(`fichas: ${fichas.erro.message}`);
  else if (fichas.truncou) falhas.push("a leitura das fichas bateu no teto de páginas: os números estão incompletos");

  if (reps.error) falhas.push(`repetições: ${reps.error.message}`);

  return {
    fichas: fichas.ok ? fichas.linhas : [],
    repeticoes: ((reps.data ?? []) as RepeticaoDaMedia[]).map((r) => ({ ...r, entrada_em: String(r.entrada_em ?? "") })),
    solicitacoesAbertas: sol.error ? null : (sol.count ?? 0),
    erro: falhas.length ? falhas.join(" · ") : null,
  };
}

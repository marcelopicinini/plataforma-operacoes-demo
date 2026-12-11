import type { SupabaseClient } from "@supabase/supabase-js";
import { completarComNacionais, FERIADOS_SEMENTE, type Feriado, type OrigemDoFeriado } from "@/lib/datas/feriados";
import { dataLocalISO } from "@/lib/pessoal/semana";
import type { LinhaDeCliente } from "@/lib/comercial/tolerancia";
import { montarElos, SEM_ELOS, type ElosLidos, type LinhaDoRastrear } from "./elos";
import type { FotoDoTxt } from "./programacao";
import { TABELA_DOS_DESCONSIDERADOS, type ClienteDesconsiderado } from "./desconsiderados";
import { lerRetratoDaTabela } from "@/lib/cache/memoriaDeRetratos";
import { CENTROS_PARA_PARADA_GERAL } from "./tela";

const NAO_EXISTE = new Set(["42P01", "PGRST205", "42703", "PGRST204"]);
const naoExiste = (e: { code?: string | null } | null | undefined) => !!e && NAO_EXISTE.has(e.code ?? "");

export interface CalendarioLido {
  feriados: Feriado[];

  fonte: "tabela" | "constantes";
  aviso: string | null;

  paradas: { dia: string; centros: number }[];
}

const ORIGENS: readonly OrigemDoFeriado[] = ["planilha_controladoria", "nacional", "estadual_rs", "facultativo", "admin"];

export async function lerCalendario(servico: SupabaseClient, empresaId: string): Promise<CalendarioLido> {
  let feriados: Feriado[] = [...FERIADOS_SEMENTE];
  let fonte: CalendarioLido["fonte"] = "constantes";
  let aviso: string | null = null;
  const r = await servico.from("calendario_feriado").select("dia, nome, origem").eq("empresa_id", empresaId).order("dia").limit(5000);
  if (r.error) {
    aviso = naoExiste(r.error)
      ? "Falta rodar a migração supabase/205-calendario-de-feriados-e-regua-do-cliente.sql: o calendário usado é o da plataforma (planilha do indicador oficial e feriados nacionais calculados), sem o que o admin cadastrar."
      : `O calendário não respondeu (${r.error.message}); usado o da plataforma.`;
  } else if ((r.data ?? []).length) {
    fonte = "tabela";
    feriados = (r.data ?? []).map((l) => ({
      dia: String(l.dia).slice(0, 10),
      nome: String(l.nome ?? ""),
      origem: (ORIGENS as readonly string[]).includes(String(l.origem)) ? (l.origem as OrigemDoFeriado) : "admin",
    }));
  } else {
    aviso = "Sem calendário de feriados próprio da fábrica: usados os feriados nacionais.";
  }

  feriados = completarComNacionais(feriados);

  const paradas: CalendarioLido["paradas"] = [];
  const p = await servico.from("pcp_parada_fabrica").select("dia, centro").eq("empresa_id", empresaId).limit(20000);
  if (!p.error) {
    const por = new Map<string, Set<string>>();
    for (const l of p.data ?? []) {
      const dia = String(l.dia).slice(0, 10);
      const s = por.get(dia) ?? new Set<string>();
      s.add(String(l.centro ?? ""));
      por.set(dia, s);
    }
    for (const [dia, s] of [...por.entries()].sort()) paradas.push({ dia, centros: s.size });
  }
  return { feriados, fonte, aviso, paradas };
}

export { CENTROS_PARA_PARADA_GERAL };

export function paradasGerais(c: CalendarioLido, minimo = CENTROS_PARA_PARADA_GERAL): string[] {
  return c.paradas.filter((p) => p.centros >= minimo).map((p) => p.dia);
}

export interface CadastroLido {
  linhas: (LinhaDeCliente & { cliente: string })[];

  comReguaDeEntrega: boolean;
  aviso: string | null;
}

export async function lerCadastroDeClientes(servico: SupabaseClient, empresaId: string): Promise<CadastroLido> {
  const completas = "cliente, regra, percentual_acima, fixo_m, faixas, aceita_abaixo_pct, aceita_abaixo_m, folga_data_dias_uteis, julga_por, observacao_da_regra";

  const comPrazo = await servico.from("comercial_cliente").select(`${completas}, prazo_entrega_dias_corridos`).eq("empresa_id", empresaId).limit(2000);
  if (!comPrazo.error) return { linhas: (comPrazo.data ?? []) as unknown as CadastroLido["linhas"], comReguaDeEntrega: true, aviso: null };
  const r = await servico.from("comercial_cliente").select(completas).eq("empresa_id", empresaId).limit(2000);
  if (!r.error) return { linhas: (r.data ?? []) as unknown as CadastroLido["linhas"], comReguaDeEntrega: true, aviso: null };
  const antigas = await servico.from("comercial_cliente").select("cliente, regra, percentual_acima, fixo_m, faixas").eq("empresa_id", empresaId).limit(2000);
  if (antigas.error) {
    return { linhas: [], comReguaDeEntrega: false, aviso: `O cadastro de clientes não respondeu (${antigas.error.message}): vale o padrão da casa para todos.` };
  }
  return {
    linhas: (antigas.data ?? []) as unknown as CadastroLido["linhas"],
    comReguaDeEntrega: false,
    aviso: "Falta rodar a migração 205: a tolerância abaixo e a folga na data de cada cliente ainda não existem no banco, e vale o padrão da casa.",
  };
}

export interface DesconsideradosLidos {
  clientes: ClienteDesconsiderado[];

  semTabela: boolean;
  aviso: string | null;
}

export async function lerClientesDesconsiderados(servico: SupabaseClient, empresaId: string): Promise<DesconsideradosLidos> {
  const r = await servico
    .from(TABELA_DOS_DESCONSIDERADOS)
    .select("id, cliente, motivo, criado_por, criado_em")
    .eq("empresa_id", empresaId)
    .order("cliente")
    .limit(2000);
  if (r.error) {
    return naoExiste(r.error)
      ? { clientes: [], semTabela: true, aviso: "Falta rodar a migração 221 (supabase/221-lead-time-cliente-fora.sql): nenhum cliente pode ser desconsiderado ainda." }
      : { clientes: [], semTabela: false, aviso: `A lista de clientes desconsiderados não respondeu (${r.error.message}): todos os clientes entram na conta.` };
  }
  return { clientes: (r.data ?? []) as ClienteDesconsiderado[], semTabela: false, aviso: null };
}

export async function lerElos(servico: SupabaseClient, empresaId: string): Promise<{ elos: ElosLidos; avisos: string[] }> {
  const avisos: string[] = [];
  const po = await servico.from("pedido_op").select("pedido, sequencia, item, op, pecas").eq("empresa_id", empresaId).limit(20000);
  if (po.error) avisos.push(naoExiste(po.error) ? "Sem a migração 184 (pedido_op): o vínculo confirmado pedido × OP não entra." : `pedido_op: ${po.error.message}`);
  const ev = await servico.from("expedicao_vinculo").select("entrega, cliente, item, op").eq("empresa_id", empresaId).limit(20000);
  if (ev.error) avisos.push(`expedicao_vinculo: ${ev.error.message}`);
  let rastrear: LinhaDoRastrear[] = [];

  const rr = await servico
    .from("cache_consulta")
    .select("chave")
    .eq("empresa_id", empresaId)
    .like("chave", "pcp.rastrear.v%")
    .not("chave", "like", "%.atualizando")
    .order("gravado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  const chaveDoRastrear = (rr.data as { chave?: string } | null)?.chave;
  const linhaDoRastrear = !rr.error && chaveDoRastrear ? await lerRetratoDaTabela(servico, empresaId, chaveDoRastrear) : null;
  if (linhaDoRastrear) {
    try {
      const d = JSON.parse(linhaDoRastrear.texto ?? "null") as { linhas?: LinhaDoRastrear[] } | null;
      rastrear = Array.isArray(d?.linhas) ? d.linhas : [];
    } catch {
      avisos.push("O retrato do Rastrear não pôde ser lido: o vínculo automático não entra.");
    }
  }
  if (po.error && ev.error && !rastrear.length) return { elos: SEM_ELOS, avisos };
  return {
    elos: montarElos(
      (po.data ?? []) as { pedido: unknown; sequencia: unknown; item: unknown; op: unknown; pecas?: unknown }[],
      (ev.data ?? []) as { entrega: unknown; cliente: unknown; item: unknown; op: unknown }[],
      rastrear
    ),
    avisos,
  };
}

const VALIDADE_DAS_FOTOS_MS = 15 * 60 * 1000;
const fotosGuardadas = new Map<string, { quando: number; fotos: FotoDoTxt[] }>();

export const DIAS_DE_FOTOS = 400;

export function corteDasFotos(agora: Date = new Date()): string {
  return dataLocalISO(new Date(agora.getTime() - DIAS_DE_FOTOS * 86_400_000));
}

export async function lerFotosDoTxt(servico: SupabaseClient, empresaId: string): Promise<{ fotos: FotoDoTxt[]; erro: string | null }> {
  const g = fotosGuardadas.get(empresaId);
  if (g && Date.now() - g.quando < VALIDADE_DAS_FOTOS_MS) return { fotos: g.fotos, erro: null };

  const fotos: FotoDoTxt[] = [];
  const desde = corteDasFotos();
  for (let de = 0; de < 40_000; de += 200) {
    const r = await servico
      .from("programacao_snapshot")
      .select("id, referencia, importado_em, itens")
      .eq("empresa_id", empresaId)
      .gte("referencia", desde)
      .order("referencia", { ascending: false })
      .order("id", { ascending: false })
      .range(de, de + 199);
    if (r.error) return { fotos: fotos.reverse(), erro: r.error.message };
    const d = (r.data ?? []) as FotoDoTxt[];
    fotos.push(...d.map((f) => ({ referencia: String(f.referencia).slice(0, 10), importado_em: f.importado_em ?? null, itens: f.itens })));
    if (d.length < 200) break;
  }
  fotos.reverse();
  fotosGuardadas.set(empresaId, { quando: Date.now(), fotos });
  return { fotos, erro: null };
}

export async function lerRetratoGuardado<T>(servico: SupabaseClient, empresaId: string, chave: string): Promise<{ dado: T; gravadoEm: string } | null> {

  const linha = await lerRetratoDaTabela(servico, empresaId, chave);
  if (!linha || linha.texto === null) return null;
  try {
    const dado = JSON.parse(linha.texto) as T;
    return { dado, gravadoEm: linha.gravadoEm };
  } catch {
    return null;
  }
}

import type { SupabaseClient } from "@supabase/supabase-js";

export const ETIQUETAS = [
  { id: "a_vista", rotulo: "à vista", explica: "Não fatura antes de o pagamento entrar: a expedição só libera depois de alguém confirmar o pagamento.", tom: "ruim" },
  { id: "reserva", rotulo: "reserva", explica: "Material reservado para este cliente.", tom: "cliente" },
  { id: "antecipar", rotulo: "antecipar", explica: "O cliente quer antes: faturar assim que houver material.", tom: "espera" },
  { id: "aguarda_data", rotulo: "aguarda data", explica: "O cliente ainda vai dizer quando quer: não faturar sem falar com o comercial.", tom: "espera" },
  { id: "promessa", rotulo: "promessa", explica: "Data prometida ao cliente: prioridade para cumprir.", tom: "espera" },
  { id: "laudo", rotulo: "laudo", explica: "Sai com laudo do CQ.", tom: "fila" },
  { id: "urgente", rotulo: "urgente", explica: "Urgente.", tom: "ruim" },
  { id: "solicitar_baixa", rotulo: "solicitar baixa", explica: "O saldo deve ser eliminado no ERP.", tom: "neutro" },
] as const;
export type Etiqueta = (typeof ETIQUETAS)[number]["id"];
export const ROTULO_DA_ETIQUETA = Object.fromEntries(ETIQUETAS.map((e) => [e.id, e])) as Record<Etiqueta, (typeof ETIQUETAS)[number]>;

export interface Impressao {
  id: string;
  pedido: string;
  sequencia: number;
  item: string;
  cliente: string | null;
  pecas: number | null;
  impressoEm: string;
  impressoPorNome: string | null;
  origem: "plataforma" | "planilha";

  separadoEm: string | null;
}

export interface Anotacao {
  id: string;
  pedido: string;
  sequencia: number;
  item: string;
  etiquetas: Etiqueta[];
  dataCliente: string | null;
  dataFaturar: string | null;
  texto: string | null;
  pagamentoOkEm: string | null;
  origem: "plataforma" | "planilha";
  atualizadoEm: string;
}

export const chaveDoItem = (pedido: string, sequencia: number, item: string) => `${String(pedido).trim()}|${sequencia}|${String(item).trim()}`;

export interface DoComercial {
  impressoes: Map<string, Impressao>;
  anotacoes: Map<string, Anotacao>;

  semTabela: boolean;
  erro: string | null;
}

export interface SituacaoDoComercial {
  impresso: Impressao | null;
  etiquetas: Etiqueta[];

  aguardaPagamento: boolean;

  clienteQuerOutraData: string | null;
  dataFaturar: string | null;
  texto: string | null;
}

export function situacaoDoComercial(chave: string, entregaDoErp: string | null, dc: Pick<DoComercial, "impressoes" | "anotacoes"> | null): SituacaoDoComercial {
  const imp = dc?.impressoes.get(chave) ?? null;
  const a = dc?.anotacoes.get(chave) ?? null;
  const etiquetas = a?.etiquetas ?? [];
  return {
    impresso: imp,
    etiquetas,
    aguardaPagamento: etiquetas.includes("a_vista") && !a?.pagamentoOkEm,
    clienteQuerOutraData: a?.dataCliente && a.dataCliente !== entregaDoErp ? a.dataCliente : null,
    dataFaturar: a?.dataFaturar ?? null,
    texto: a?.texto?.trim() || null,
  };
}

const SEM_TABELA = new Set(["42P01", "PGRST205"]);

export async function lerDoComercial(sb: SupabaseClient, empresaId?: string): Promise<DoComercial> {
  let qi = sb.from("comercial_impressao").select("id, pedido, sequencia, item, cliente, pecas, impresso_em, impresso_por_nome, origem, separado_em").is("desfeita_em", null);
  let qa = sb.from("comercial_anotacao").select("id, pedido, sequencia, item, etiquetas, data_cliente, data_faturar, texto, pagamento_ok_em, origem, atualizado_em");
  if (empresaId) {
    qi = qi.eq("empresa_id", empresaId);
    qa = qa.eq("empresa_id", empresaId);
  }
  const [ri, ra] = await Promise.all([qi.order("impresso_em", { ascending: true }), qa]);
  const vazio: DoComercial = { impressoes: new Map(), anotacoes: new Map(), semTabela: false, erro: null };
  if (ri.error || ra.error) {
    const e = ri.error ?? ra.error;
    return { ...vazio, semTabela: SEM_TABELA.has(e?.code ?? ""), erro: SEM_TABELA.has(e?.code ?? "") ? null : (e?.message ?? "erro") };
  }
  for (const x of ri.data ?? []) {
    const imp: Impressao = {
      id: String(x.id),
      pedido: String(x.pedido),
      sequencia: Number(x.sequencia),
      item: String(x.item),
      cliente: x.cliente ? String(x.cliente) : null,
      pecas: x.pecas === null ? null : Number(x.pecas),
      impressoEm: String(x.impresso_em),
      impressoPorNome: x.impresso_por_nome ? String(x.impresso_por_nome) : null,
      origem: x.origem === "planilha" ? "planilha" : "plataforma",
      separadoEm: x.separado_em ? String(x.separado_em) : null,
    };
    vazio.impressoes.set(chaveDoItem(imp.pedido, imp.sequencia, imp.item), imp);
  }
  for (const x of ra.data ?? []) {
    const a: Anotacao = {
      id: String(x.id),
      pedido: String(x.pedido),
      sequencia: Number(x.sequencia),
      item: String(x.item),
      etiquetas: ((x.etiquetas ?? []) as string[]).filter((e): e is Etiqueta => e in ROTULO_DA_ETIQUETA),
      dataCliente: x.data_cliente ? String(x.data_cliente).slice(0, 10) : null,
      dataFaturar: x.data_faturar ? String(x.data_faturar).slice(0, 10) : null,
      texto: x.texto ? String(x.texto) : null,
      pagamentoOkEm: x.pagamento_ok_em ? String(x.pagamento_ok_em) : null,
      origem: x.origem === "planilha" ? "planilha" : "plataforma",
      atualizadoEm: String(x.atualizado_em),
    };
    vazio.anotacoes.set(chaveDoItem(a.pedido, a.sequencia, a.item), a);
  }
  return vazio;
}

export interface ItemParaImprimir {
  pedido: string;
  sequencia: number;
  item: string;
  cliente: string;
  pendente: number;
}

async function quemSou(sb: SupabaseClient): Promise<{ id: string | null; nome: string | null }> {
  const { data } = await sb.auth.getUser();
  const id = data.user?.id ?? null;
  if (!id) return { id: null, nome: null };
  const p = await sb.from("perfis").select("nome, email").eq("id", id).maybeSingle();
  return { id, nome: (p.data?.nome as string | null) || (p.data?.email as string | null) || null };
}

export async function marcarImpressos(sb: SupabaseClient, itens: readonly ItemParaImprimir[]): Promise<string | null> {
  if (!itens.length) return null;
  const eu = await quemSou(sb);
  const r = await sb
    .from("comercial_impressao")
    .insert(itens.map((i) => ({ pedido: i.pedido, sequencia: i.sequencia, item: i.item, cliente: i.cliente, pecas: i.pendente, impresso_por: eu.id, impresso_por_nome: eu.nome })))
    .select("id");
  if (r.error) return SEM_TABELA.has(r.error.code) ? "Falta rodar a migração supabase/256-impressao-e-anotacao-do-comercial.sql." : `Não gravei a impressão: ${r.error.message}`;
  if (!r.data?.length) return "A impressão não foi gravada: seu grupo não tem permissão de editar a Entrada de pedidos nem a Expedição.";
  return null;
}

export async function desfazerImpressao(sb: SupabaseClient, impressaoId: string): Promise<string | null> {
  const eu = await quemSou(sb);
  const r = await sb.from("comercial_impressao").update({ desfeita_em: new Date().toISOString(), desfeita_por: eu.id }).eq("id", impressaoId).select("id");
  if (r.error) return `Não desfiz: ${r.error.message}`;
  if (!r.data?.length) return "Não desfiz: seu grupo não tem permissão.";
  return null;
}

export async function marcarSeparado(sb: SupabaseClient, impressaoId: string, separado: boolean): Promise<string | null> {
  const eu = await quemSou(sb);
  const r = await sb
    .from("comercial_impressao")
    .update(separado ? { separado_em: new Date().toISOString(), separado_por: eu.id } : { separado_em: null, separado_por: null })
    .eq("id", impressaoId)
    .select("id");
  if (r.error) return `Não gravei: ${r.error.message}`;
  if (!r.data?.length) return "Não gravei: seu grupo não tem permissão de editar a Expedição.";
  return null;
}

export interface MudancaDaAnotacao {
  etiquetas: Etiqueta[];
  dataCliente: string | null;
  dataFaturar: string | null;
  texto: string | null;

  pagamentoOk?: boolean;
}

export async function salvarAnotacao(sb: SupabaseClient, chave: { pedido: string; sequencia: number; item: string }, m: MudancaDaAnotacao): Promise<string | null> {
  const eu = await quemSou(sb);
  const linha: Record<string, unknown> = {
    pedido: chave.pedido,
    sequencia: chave.sequencia,
    item: chave.item,
    etiquetas: m.etiquetas,
    data_cliente: m.dataCliente,
    data_faturar: m.dataFaturar,
    texto: m.texto?.trim() || null,
    atualizado_em: new Date().toISOString(),
    atualizado_por: eu.id,
  };
  if (m.pagamentoOk === true) Object.assign(linha, { pagamento_ok_em: new Date().toISOString(), pagamento_ok_por: eu.id });
  if (m.pagamentoOk === false) Object.assign(linha, { pagamento_ok_em: null, pagamento_ok_por: null });
  const existe = await sb.from("comercial_anotacao").select("id").eq("pedido", chave.pedido).eq("sequencia", chave.sequencia).eq("item", chave.item).maybeSingle();
  if (existe.error && SEM_TABELA.has(existe.error.code)) return "Falta rodar a migração supabase/256-impressao-e-anotacao-do-comercial.sql.";
  const r = existe.data?.id
    ? await sb.from("comercial_anotacao").update(linha).eq("id", existe.data.id).select("id")
    : await sb.from("comercial_anotacao").insert(linha).select("id");
  if (r.error) return `Não gravei a anotação: ${r.error.message}`;
  if (!r.data?.length) return "A anotação não foi gravada: seu grupo não tem permissão de editar a Entrada de pedidos nem a Expedição.";
  return null;
}

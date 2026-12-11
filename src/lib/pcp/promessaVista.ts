import type { SupabaseClient } from "@supabase/supabase-js";
import type { MudancaDePromessa, PromessaVista } from "@/lib/dw/atendimento";

const SEM_TABELA = new Set(["42P01", "PGRST205"]);
const PAGINA = 1000;
const LOTE = 500;

const BLOCO_DE_PEDIDOS = 200;

export const FALTA_A_161 = "Falta rodar a migração supabase/161-atendimento-ao-cliente.sql: sem ela a plataforma não guarda a data de entrega que vê.";

export interface ItemVisto {
  cliente: string;
  pedido: string;
  sequencia: string;
  item: string;

  entrega: string | null;

  cancelado: boolean;
}

export const chaveDaPromessaVista = (cliente: string, pedido: string, sequencia: string, item: string) => `${cliente}|${pedido}|${sequencia}|${item}`;

const texto = (v: unknown): string => String(v ?? "").trim();
const data = (v: unknown): string | null => { const t = texto(v); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null; };
const numero = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export interface ResultadoDaMemoria {

  mapa: Map<string, PromessaVista>;
  novos: number;
  mudaram: number;
  erro: string | null;
}

export async function registrarDatasVistas(
  servico: SupabaseClient,
  empresaId: string,
  itens: readonly ItemVisto[],
  soDoCliente?: string
): Promise<ResultadoDaMemoria> {
  const mapa = new Map<string, PromessaVista>();
  const atuais = new Map<string, PromessaVista>();

  const pedidos = [...new Set(itens.filter((l) => !l.cancelado && l.cliente && l.pedido).map((l) => l.pedido))].sort();
  for (let b = 0; b < pedidos.length; b += BLOCO_DE_PEDIDOS) {
    const bloco = pedidos.slice(b, b + BLOCO_DE_PEDIDOS);
    for (let de = 0; ; de += PAGINA) {
      let q = servico.from("pcp_promessa_vista").select("cliente, pedido, sequencia, item, solicitada, mudancas, historico, primeira_vista_em").eq("empresa_id", empresaId).in("pedido", bloco);
      if (soDoCliente !== undefined) q = q.eq("cliente", soDoCliente);
      const pag = await q.order("cliente").order("pedido").order("sequencia").order("item").range(de, de + PAGINA - 1);
      if (pag.error) return { mapa, novos: 0, mudaram: 0, erro: SEM_TABELA.has(pag.error.code ?? "") ? FALTA_A_161 : pag.error.message };
      for (const a of pag.data ?? []) {
        atuais.set(chaveDaPromessaVista(texto(a.cliente), texto(a.pedido), texto(a.sequencia), texto(a.item)), {
          solicitada: data(a.solicitada),
          mudancas: numero(a.mudancas),
          historico: Array.isArray(a.historico) ? (a.historico as MudancaDePromessa[]) : [],
          primeiraVistaEm: texto(a.primeira_vista_em),
        });
      }
      if ((pag.data ?? []).length < PAGINA) break;
    }
  }

  const agora = new Date().toISOString();
  const gravar = new Map<string, Record<string, unknown>>();
  let novos = 0;
  let mudaram = 0;
  for (const l of itens) {
    if (l.cancelado || !l.cliente || !l.pedido) continue;
    const k = chaveDaPromessaVista(l.cliente, l.pedido, l.sequencia, l.item);
    if (mapa.has(k)) continue;
    const ja = atuais.get(k);
    const linha = (p: PromessaVista) => ({
      empresa_id: empresaId, cliente: l.cliente, pedido: l.pedido, sequencia: l.sequencia, item: l.item,
      solicitada: p.solicitada, primeira_vista_em: p.primeiraVistaEm, ultima_vista_em: agora, mudancas: p.mudancas, historico: p.historico,
    });
    if (!ja) {
      const p: PromessaVista = { solicitada: l.entrega, mudancas: 0, historico: [], primeiraVistaEm: agora };
      gravar.set(k, linha(p));
      mapa.set(k, p);
      novos++;
      continue;
    }
    if (ja.solicitada !== l.entrega) {
      const p: PromessaVista = { solicitada: l.entrega, mudancas: ja.mudancas + 1, historico: [...ja.historico, { de: ja.solicitada, para: l.entrega, em: agora }], primeiraVistaEm: ja.primeiraVistaEm };
      gravar.set(k, linha(p));
      mapa.set(k, p);
      mudaram++;
    } else {
      mapa.set(k, ja);
    }
  }

  const lista = [...gravar.values()];
  for (let i = 0; i < lista.length; i += LOTE) {
    const parte = lista.slice(i, i + LOTE);
    const r = await servico.from("pcp_promessa_vista").upsert(parte, { onConflict: "empresa_id,cliente,pedido,sequencia,item" }).select("id");
    if (r.error) return { mapa, novos, mudaram, erro: `gravação da memória das datas: ${r.error.message}` };
    if ((r.data ?? []).length !== parte.length) return { mapa, novos, mudaram, erro: `gravação da memória das datas: ${(r.data ?? []).length} de ${parte.length} linhas gravadas` };
  }
  return { mapa, novos, mudaram, erro: null };
}

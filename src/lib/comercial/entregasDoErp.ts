import type { SupabaseClient } from "@supabase/supabase-js";
import { consultar } from "@/lib/dw/cliente";
import { comCache } from "@/lib/cache/compartilhado";
import { comSentinela } from "@/lib/dw/sentinela";
import { SERVIR_VENCIDO } from "@/lib/cache/erp";
import {
  sqlPedidosAbertos,
  sqlEstoqueVendavel,
  sqlOpsAbertasPorItem,
  sqlLotesVendaveis,
  classificarTudo,
  type ItemClassificado,
  type PedidoAberto,
  type EstoqueDoItem,
  type OpAbertaDoItem,
  type LoteVendavel,
} from "@/lib/dw/comercial";
import { DIAS_DE_OP_VIVA } from "@/lib/dw/producao";
import { separarResiduos, type ResiduoFaturado } from "./residuo";
import type { LinhaDeCliente } from "./tolerancia";

async function lerCadastrosDosClientes(servico: SupabaseClient, empresaId: string): Promise<LinhaDeCliente[]> {
  const { data, error } = await servico.from("comercial_cliente").select("*").eq("empresa_id", empresaId);
  return error ? [] : ((data ?? []) as LinhaDeCliente[]);
}

export const CHAVE_DAS_ENTREGAS = "dw.comercial.entregas.v5";

const VALIDADE_MS = 10 * 60 * 1000;

export type DoErp =
  | {
      ok: true;
      itens: ItemClassificado[];
      lotes: LoteVendavel[];

      nomes?: Record<string, string>;
      ms: number;

      residuos?: ResiduoFaturado[];
    }
  | { ok: false; mensagem: string };

export function lerEntregasDoErp(servico: SupabaseClient, empresaId: string, recalcular = false) {
  return comCache<DoErp>(
    servico,
    {
      empresaId,

      chave: CHAVE_DAS_ENTREGAS,

      familiaDaChave: "dw.comercial.entregas.",
      validadeMs: VALIDADE_MS,

      recalcular,

      guardarSe: (d) => d.ok,

      ...SERVIR_VENCIDO,
    },
    (anterior) => comSentinela(["saldo"], anterior, async (): Promise<DoErp> => {

      const pedidos = await consultar<PedidoAberto>(sqlPedidosAbertos(), process.env);
      const estoques = await consultar<EstoqueDoItem>(sqlEstoqueVendavel(), process.env);
      const programados = await consultar<OpAbertaDoItem>(sqlOpsAbertasPorItem(DIAS_DE_OP_VIVA), process.env);
      const lotes = await consultar<LoteVendavel>(sqlLotesVendaveis(), process.env);

      if (!pedidos.ok || !estoques.ok || !programados.ok || !lotes.ok) {
        const detalhe = [
          !pedidos.ok ? `pedidos: ${pedidos.diagnostico}` : null,
          !estoques.ok ? `estoque: ${estoques.diagnostico}` : null,
          !programados.ok ? `programação: ${programados.diagnostico}` : null,
          !lotes.ok ? `lotes: ${lotes.diagnostico}` : null,
        ]
          .filter(Boolean)
          .join(" · ");
        return { ok: false as const, mensagem: `O ERP não respondeu: ${detalhe}` };
      }

      const { abertos, residuos } = separarResiduos(pedidos.linhas ?? [], await lerCadastrosDosClientes(servico, empresaId));

      const nomes: Record<string, string> = {};
      for (const l of lotes.linhas ?? []) {
        const item = String(l.item ?? "").trim();
        if (item && l.descricao && !nomes[item]) nomes[item] = String(l.descricao).trim();
      }
      return {
        ok: true as const,
        ms: pedidos.ms + estoques.ms + programados.ms + lotes.ms,
        nomes,
        itens: classificarTudo(abertos, estoques.linhas ?? [], programados.linhas ?? []),
        residuos,
        lotes: (lotes.linhas ?? []).map((l) => ({
          item: String(l.item ?? "").trim(),
          dep: String(l.dep ?? "").trim(),
          local: String(l.local ?? "").trim(),
          lote: String(l.lote ?? "").trim(),
          qtd: Number(l.qtd ?? 0),
          fabricacao: l.fabricacao ? String(l.fabricacao).trim() : null,
        })),
      };
    })
  );
}

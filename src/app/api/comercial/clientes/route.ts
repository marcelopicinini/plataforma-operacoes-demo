import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { consultar } from "@/lib/dw/cliente";
import { comCache } from "@/lib/cache/compartilhado";
import { estadoDoCache, recalcularPedido, SERVIR_VENCIDO, jsonMedido } from "@/lib/cache/erp";
import { lerCalendario } from "@/lib/leadTime/servidor";
import { calendarioCompleto } from "@/lib/datas/feriados";
import {
  sqlEntregasCumpridas,
  sqlPendentePorCliente,
  agregarPorCliente,
  pontualidade,
  atrasoDaEntrega,
  JANELA_MESES,
  type ClienteResumo,
  type EntregaCumprida,
  type ItemPendente,
  type Pontualidade,
} from "@/lib/dw/clientes";

export const maxDuration = 60;

const VALIDADE_MS = 20 * 60 * 1000;

function hojeNaFabrica(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
}

type Atrasada = EntregaCumprida & { atrasoDias: number | null };

type DoErp =
  | {
      ok: true;
      clientes: ClienteResumo[];
      pendentes: ItemPendente[];
      atrasadas: Atrasada[];
      geral: Pontualidade;
      janelaMeses: number;

      hoje: string;
      ms: number;
    }
  | { ok: false; mensagem: string };

export async function GET(req: Request) {

  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], ["comercial.clientes", "pcp.leadTime", "comercial.leadTime"]);
  if (!acesso.ok) return acesso.resposta;

  const doCache = await comCache<DoErp>(
    acesso.servico,
    {
      empresaId: acesso.empresaId,

      chave: `dw.comercial.clientes.${JANELA_MESES}pç.v4`,

      familiaDaChave: "dw.comercial.clientes.",
      validadeMs: VALIDADE_MS,

      recalcular: recalcularPedido(req),

      guardarSe: (d) => d.ok,

      ...SERVIR_VENCIDO,
    },
    async (): Promise<DoErp> => {
      const [cumpridas, pendentes] = await Promise.all([
        consultar<EntregaCumprida>(sqlEntregasCumpridas(JANELA_MESES), process.env),
        consultar<ItemPendente>(sqlPendentePorCliente(), process.env),
      ]);

      if (!cumpridas.ok || !pendentes.ok) {
        const detalhe = [
          !cumpridas.ok ? `entregas: ${cumpridas.diagnostico}` : null,
          !pendentes.ok ? `pendentes: ${pendentes.diagnostico}` : null,
        ]
          .filter(Boolean)
          .join(" · ");
        return { ok: false as const, mensagem: `O ERP não respondeu: ${detalhe}` };
      }

      const entregas = cumpridas.linhas ?? [];
      const abertos = pendentes.linhas ?? [];
      const hojeISO = hojeNaFabrica();

      const calendario = calendarioCompleto((await lerCalendario(acesso.servico, acesso.empresaId)).feriados);

      const atrasadas = entregas
        .map((e) => ({ ...e, atrasoDias: atrasoDaEntrega(e, hojeISO) }))
        .filter((e) => e.atrasoDias !== null && e.atrasoDias > 0)
        .sort((a, b) => (b.prometido ?? "").localeCompare(a.prometido ?? ""));

      return {
        ok: true as const,
        clientes: agregarPorCliente(entregas, abertos, hojeISO, calendario),
        pendentes: abertos,
        atrasadas,
        geral: pontualidade(entregas, hojeISO, calendario),
        janelaMeses: JANELA_MESES,
        hoje: hojeISO,
        ms: cumpridas.ms + pendentes.ms,
      };
    }
  );

  if (!doCache.dado.ok) {

    return jsonMedido("/api/comercial/clientes",
      { ok: false, erro: doCache.dado.mensagem, mensagem: doCache.dado.mensagem, cache: estadoDoCache(doCache) },
      { status: 200, headers: SEM_CACHE }
    );
  }

  return jsonMedido("/api/comercial/clientes",
    {
      ...doCache.dado,

      lidoEm: doCache.gravadoEm,

      cache: estadoDoCache(doCache, (f) => (f.ok ? undefined : f.mensagem)),
      daTabela: doCache.daTabela,
    },
    { status: 200, headers: SEM_CACHE }
  );
}

import { ordemDeReserva, type ItemClassificado, type OpAbertaDoItem } from "@/lib/dw/comercial";
import { situacaoDoPrazo, type SituacaoPrazo } from "@/lib/pcp/prazo";
import { diasCorridosEntre } from "@/lib/datas/diasUteis";

export type FonteDaPrevisao = "plano" | "erp";

export interface OpQueCobre {
  op: string;

  pecas: number;

  fim: string | null;
  fonte: FonteDaPrevisao | null;

  origem: "vinculo" | "estimativa";
}

export interface VinculoDoPedido {
  op: string;
  pecas: number;
}

export type SituacaoDaEntrega = "pronto" | "parcial" | "producao" | "sem_cobertura";

export interface EntregaPendente {
  chave: string;
  cliente: string;
  pedido: string;
  sequencia: number;
  item: string;
  referencia: string;
  descricao: string;

  entrada: string | null;
  entrega: string | null;
  pendente: number;

  emEstoque: number;

  emProducao: number;

  descoberto: number;
  ops: OpQueCobre[];

  previsao: string | null;
  fonteDaPrevisao: FonteDaPrevisao | null;
  situacao: SituacaoDaEntrega;

  vencida: boolean;

  prazo: SituacaoPrazo | null;

  vaiAtrasar: boolean;
}

export interface ResumoDasEntregas {
  linhas: number;
  pedidos: number;
  pecas: number;
  prontas: number;
  vencidas: number;
  vaoAtrasar: number;
  semCobertura: number;
}

const chaveDe = (i: Pick<ItemClassificado, "pedido" | "sequencia" | "item">) => `${i.pedido}|${i.sequencia}|${i.item}`;

const soDigitos = (op: string) => op.replace(/\D/g, "");

export function previsaoDaOp(
  op: OpAbertaDoItem,
  previsaoDoPlano: (op: string) => string | null
): { fim: string | null; fonte: FonteDaPrevisao | null } {
  const doPlano = previsaoDoPlano(op.op);
  if (doPlano) return { fim: doPlano, fonte: "plano" };
  if (op.termino) return { fim: op.termino, fonte: "erp" };
  return { fim: null, fonte: null };
}

export function montarEntregasPendentes(
  itens: readonly ItemClassificado[],
  previsaoDoPlano: (op: string) => string | null,
  hoje: string,

  vinculos: ReadonlyMap<string, readonly VinculoDoPedido[]> = new Map()
): EntregaPendente[] {

  const porItem = new Map<string, ItemClassificado[]>();
  for (const i of itens) porItem.set(i.item, [...(porItem.get(i.item) ?? []), i]);

  const cobertura = new Map<string, OpQueCobre[]>();
  for (const [, doItem] of porItem) {

    const ops = (doItem[0]?.ops ?? [])
      .map((o) => ({ ...o, chave: soDigitos(o.op), ...previsaoDaOp(o, previsaoDoPlano) }))
      .sort((a, b) => (a.fim ?? "9999-99-99").localeCompare(b.fim ?? "9999-99-99") || a.op.localeCompare(b.op));
    const sobra = ops.map((o) => o.saldo);
    const fila = [...doItem].sort(ordemDeReserva);

    const firmes = new Map<string, OpQueCobre[]>();
    for (const p of fila) {
      const cobre: OpQueCobre[] = [];
      for (const v of vinculos.get(`${p.pedido}|${p.sequencia}`) ?? []) {
        const k = ops.findIndex((o) => o.chave === v.op);
        if (k < 0) {

          cobre.push({ op: v.op, pecas: v.pecas, fim: null, fonte: null, origem: "vinculo" });
          continue;
        }
        sobra[k] = Math.max(0, sobra[k] - v.pecas);
        cobre.push({ op: ops[k].op, pecas: v.pecas, fim: ops[k].fim, fonte: ops[k].fonte, origem: "vinculo" });
      }
      firmes.set(chaveDe(p), cobre);
    }

    for (const p of fila) {
      const cobre = firmes.get(chaveDe(p)) ?? [];
      const jaCoberto = cobre.reduce((s, o) => s + o.pecas, 0);
      let falta = Math.max(0, p.pendente - p.reservado - jaCoberto);
      for (let k = 0; k < ops.length && falta > 0; k++) {
        if (sobra[k] <= 0) continue;
        const usa = Math.min(sobra[k], falta);
        sobra[k] -= usa;
        falta -= usa;
        cobre.push({ op: ops[k].op, pecas: usa, fim: ops[k].fim, fonte: ops[k].fonte, origem: "estimativa" });
      }
      cobertura.set(chaveDe(p), cobre);
    }
  }

  return itens
    .map((i): EntregaPendente => {
      const ops = cobertura.get(chaveDe(i)) ?? [];
      const emEstoque = Math.min(i.reservado, i.pendente);
      const emProducao = ops.reduce((s, o) => s + o.pecas, 0);
      const descoberto = Math.max(0, i.pendente - emEstoque - emProducao);

      const semData = ops.some((o) => !o.fim);
      const ultima = semData ? null : ops.reduce<OpQueCobre | null>((u, o) => (!u || (o.fim ?? "") > (u.fim ?? "") ? o : u), null);
      const previsao = ultima?.fim ?? null;
      const situacao: SituacaoDaEntrega =
        descoberto > 0 ? "sem_cobertura" : emEstoque >= i.pendente ? "pronto" : emEstoque > 0 ? "parcial" : "producao";
      return {
        chave: chaveDe(i),
        cliente: i.cliente,
        pedido: i.pedido,
        sequencia: i.sequencia,
        item: i.item,
        referencia: i.referencia,
        descricao: i.descricao ?? "",
        entrada: i.entrada,
        entrega: i.entrega,
        pendente: i.pendente,
        emEstoque,
        emProducao,
        descoberto,
        ops,
        previsao,
        fonteDaPrevisao: ultima?.fonte ?? null,
        situacao,
        vencida: !!i.entrega && i.entrega < hoje,
        prazo: previsao && i.entrega ? situacaoDoPrazo(diasCorridosEntre(previsao, i.entrega)) : null,
        vaiAtrasar: !!previsao && !!i.entrega && situacaoDoPrazo(diasCorridosEntre(previsao, i.entrega)) === "vai-atrasar",
      };
    })
    .filter((e) => e.pendente > 0)
    .sort((a, b) => (a.entrega ?? "9999-99-99").localeCompare(b.entrega ?? "9999-99-99") || a.cliente.localeCompare(b.cliente) || a.pedido.localeCompare(b.pedido));
}

export function resumirEntregas(lista: readonly EntregaPendente[]): ResumoDasEntregas {
  return {
    linhas: lista.length,
    pedidos: new Set(lista.map((e) => e.pedido)).size,
    pecas: Math.round(lista.reduce((s, e) => s + e.pendente, 0)),
    prontas: lista.filter((e) => e.situacao === "pronto").length,
    vencidas: lista.filter((e) => e.vencida).length,
    vaoAtrasar: lista.filter((e) => e.vaiAtrasar).length,
    semCobertura: lista.filter((e) => e.situacao === "sem_cobertura").length,
  };
}

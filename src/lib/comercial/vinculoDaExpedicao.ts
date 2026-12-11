import { aplicarVinculos, chaveEntrega, type EntregaCasada } from "@/lib/dw/producao";

export interface SemConfirmacao {
  vinculo: EntregaCasada["vinculo"];
  opConfirmada?: string;
  pronta: boolean;

  ordem: string[];
}

type Linha = Pick<EntregaCasada, "entrega" | "cliente" | "item" | "qtde" | "vinculo" | "candidatas" | "pronta" | "opConfirmada" | "confirmadaPor"> & {
  semConfirmacao?: SemConfirmacao;
};

export function semConfirmacaoDe(base: Pick<EntregaCasada, "vinculo" | "opConfirmada" | "pronta" | "candidatas">): SemConfirmacao {
  return {
    vinculo: base.vinculo,
    ...(base.opConfirmada ? { opConfirmada: base.opConfirmada } : {}),
    pronta: base.pronta,
    ordem: base.candidatas.map((c) => c.op),
  };
}

const daCarteira = (l: Linha) => l.vinculo === "confirmada" && l.confirmadaPor === "carteira";

export function linhaSemConfirmacao<T extends Linha>(l: T): T {
  if (l.confirmadaPor !== "expedicao" || l.vinculo !== "confirmada" || !l.semConfirmacao) {
    if (!l.semConfirmacao) return l;
    const { semConfirmacao, ...resto } = l;
    void semConfirmacao;
    return resto as T;
  }
  const s = l.semConfirmacao;
  const posicao = new Map(s.ordem.map((op, i) => [op, i]));
  const candidatas = [...l.candidatas].sort((a, b) => (posicao.get(a.op) ?? 1e9) - (posicao.get(b.op) ?? 1e9));
  const { semConfirmacao, confirmadaPor, opConfirmada, ...resto } = l;
  void semConfirmacao;
  void confirmadaPor;
  void opConfirmada;
  return {
    ...resto,
    vinculo: s.vinculo,
    ...(s.opConfirmada ? { opConfirmada: s.opConfirmada } : {}),
    pronta: s.pronta,
    candidatas,
  } as T;
}

export function confirmacoesDasLinhas(linhas: readonly Linha[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const l of linhas) {
    if (l.vinculo === "confirmada" && l.confirmadaPor === "expedicao" && l.opConfirmada) m.set(chaveEntrega(l), l.opConfirmada);
  }
  return m;
}

export function aplicarConfirmacoesDaExpedicao<T extends Linha>(bases: readonly T[], confirmadas: ReadonlyMap<string, string>): T[] {
  return bases.map((b) => {
    if (daCarteira(b)) return b;
    const op = confirmadas.get(chaveEntrega(b));
    if (!op) return b;
    const [aplicada] = aplicarVinculos([b as unknown as EntregaCasada], new Map([[chaveEntrega(b), op]]));
    return { ...b, ...aplicada, confirmadaPor: "expedicao" as const } as T;
  });
}

export function confirmacoesDaTabela(linhas: readonly { entrega: string; cliente: string; item: string; op: string }[]): Map<string, string> {
  return new Map(linhas.map((v) => [chaveEntrega({ entrega: String(v.entrega).slice(0, 10), cliente: String(v.cliente), item: String(v.item) }), String(v.op)]));
}

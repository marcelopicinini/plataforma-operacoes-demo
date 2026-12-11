export interface ProntoDaOp {
  op: string;
  pronto: string | null;
}

export interface ProntoDoItem {

  pronto: string | null;

  op: string | null;

  semPronto: string[];
}

export function prontoDaOpDoRetrato(o: { primeiraEntrada: string | null; primeiraEntradaAprovada?: string | null }): string | null {
  return o.primeiraEntradaAprovada === undefined ? o.primeiraEntrada : o.primeiraEntradaAprovada;
}

export function prontoDoItem(ops: readonly ProntoDaOp[]): ProntoDoItem {
  if (!ops.length) return { pronto: null, op: null, semPronto: [] };
  const semPronto = ops.filter((o) => !o.pronto).map((o) => o.op);
  if (semPronto.length) return { pronto: null, op: null, semPronto };
  const ultima = [...ops].sort((a, b) => (b.pronto ?? "").localeCompare(a.pronto ?? ""))[0];
  return { pronto: ultima.pronto, op: ultima.op, semPronto: [] };
}

export function donoPeloPronto(pronto: string | null, dataJulgada: string | null): "industria" | "faturamento" {
  if (!pronto) return "industria";
  return dataJulgada !== null && pronto <= dataJulgada ? "faturamento" : "industria";
}

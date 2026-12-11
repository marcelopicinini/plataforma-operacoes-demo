export function numeroDaOp(v: unknown): string {
  return String(v ?? "").replace(/\D/g, "").replace(/^0+/, "");
}

export function grafiasDaOp(op: string): string[] {
  const chave = numeroDaOp(op);
  if (!chave) return [];

  const comPonto = chave.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return [...new Set([chave, chave.padStart(7, "0"), chave.padStart(10, "0"), comPonto])];
}

export function opsDoLaudo(op: unknown, outras?: readonly unknown[] | null): string[] {
  return [...new Set([numeroDaOp(op), ...(outras ?? []).map(numeroDaOp)].filter(Boolean))];
}

export function filtroDoLaudoPelaOp(ops: readonly string[], extras: readonly string[] = []): string {
  const aspas = (v: string) => `"${v.replace(/["\\]/g, "")}"`;
  const grafias = [...new Set([...ops.flatMap(grafiasDaOp), ...extras.map((e) => e.trim()).filter(Boolean)])];
  const chaves = [...new Set(ops.map(numeroDaOp).filter(Boolean))];
  if (!grafias.length || !chaves.length) return "op.in.()";
  return `op.in.(${grafias.map(aspas).join(",")}),outras_ops.ov.{${chaves.join(",")}}`;
}

export function lerOutrasOps(texto: string, principal: unknown): string[] {
  const prin = numeroDaOp(principal);
  const lidas = (texto.match(/\d[\d.]*/g) ?? []).map(numeroDaOp).filter((n) => n && n !== prin);
  return [...new Set(lidas)];
}

export function textoDasOps(op: string | null | undefined, outras?: readonly string[] | null): string {

  const principal = (op ?? "").trim().replace(/^NF\s+/i, "");
  const resto = (outras ?? []).filter((o) => o && o !== numeroDaOp(principal));
  return [principal, ...resto].filter(Boolean).join(" + ");
}

export interface LaudoDaOp {
  op: string;

  numero: string | null;

  resultado: string | null;
  data: string | null;

  id: string;
}

export function laudoReprovado(l: LaudoDaOp | undefined | null): boolean {
  return !!l?.resultado && /reprov/i.test(l.resultado);
}

export function laudoQueVale(laudos: readonly LaudoDaOp[]): Record<string, LaudoDaOp> {
  const mapa: Record<string, LaudoDaOp> = {};
  for (const l of laudos) {
    const chave = numeroDaOp(l.op);
    if (!chave) continue;
    mapa[chave] = { ...l, op: chave };
  }
  return mapa;
}

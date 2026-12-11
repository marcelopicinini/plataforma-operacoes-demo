export function identidadeDaOp(v: string | number | null | undefined): string {
  const texto = String(v ?? "").trim();
  const digitos = texto.replace(/\D/g, "");
  return digitos || texto.toUpperCase();
}

export function identidadeDaSeq(v: string | number | null | undefined): string {
  return String(Number(String(v ?? "").replace(/\D/g, "")) || 0);
}

export function chaveDoCorte(op: string, seq?: string | number | null): string {
  const s = String(seq ?? "").trim();
  return s ? `${op}#${identidadeDaSeq(s)}` : op;
}

export function corteDaLinha<T>(
  mapa: ReadonlyMap<string, T> | undefined,
  op: string,
  seq?: string | number | null
): T | undefined {
  if (!mapa || mapa.size === 0) return undefined;
  const alvo = identidadeDaOp(op);
  const s = String(seq ?? "").trim();
  const alvoSeq = s ? identidadeDaSeq(s) : null;
  let antiga: T | undefined;
  for (const [k, v] of mapa) {
    const i = k.indexOf("#");
    const kOp = i < 0 ? k : k.slice(0, i);
    if (identidadeDaOp(kOp) !== alvo) continue;
    if (i < 0) antiga = antiga ?? v;
    else if (alvoSeq !== null && k.slice(i + 1) === alvoSeq) return v;
  }
  return antiga;
}

export function identidadeDoCentro(centro: string | null | undefined): string {
  return String(centro ?? "").trim().toUpperCase();
}

export function porCentro<T>(
  mapa: ReadonlyMap<string, T> | undefined,
  centro: string | null | undefined
): T | undefined {
  if (!mapa || !centro) return undefined;
  const direto = mapa.get(centro);
  if (direto !== undefined) return direto;
  const alvo = identidadeDoCentro(centro);
  for (const [k, v] of mapa) if (identidadeDoCentro(k) === alvo) return v;
  return undefined;
}

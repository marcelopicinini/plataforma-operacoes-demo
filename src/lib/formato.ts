export function dataBr(iso: string | null | undefined, vazio = "—"): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : vazio;
}

export function dataCurtaBr(iso: string | null | undefined, vazio = ""): string {
  const m = /^\d{2}(\d{2})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : vazio;
}

export function dataHoraBr(iso: string | null | undefined, vazio = "—"): string {
  if (!iso) return vazio;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return vazio;
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function inteiro(
  n: number | null | undefined,
  opcoes: { zeroVisivel?: boolean; vazio?: string } = {}
): string {
  const vazio = opcoes.vazio ?? "";
  if (n === null || n === undefined || !Number.isFinite(n)) return vazio;
  const arredondado = Math.round(n);
  if (arredondado === 0 && !opcoes.zeroVisivel) return vazio;
  return arredondado.toLocaleString("pt-BR");
}

export function duasCasas(n: number | null | undefined, vazio = ""): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return vazio;
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function decimal(n: number | null | undefined, casas = 1, vazio = ""): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return vazio;
  return n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function porcento(n: number | null | undefined, casas = 1, vazio = ""): string {
  const d = decimal(n, casas, "");
  return d === "" ? vazio : `${d}%`;
}

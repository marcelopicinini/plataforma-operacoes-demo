export interface FotoDoTxt {
  referencia: string;
  importado_em?: string | null;
  itens: readonly { op?: unknown; dtTermino?: unknown }[] | null;
}

export interface DatasDoPcp {

  primeira: string;

  ultima: string;

  datas: string[];

  vistaDe: string;
  vistaAte: string;
}

const DIA_MS = 86_400_000;

export function ddmmParaIso(ddmm: unknown, referenciaISO: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(String(ddmm ?? "").trim());
  if (!m) return null;
  const d = Number(m[1]);
  const me = Number(m[2]);
  if (d < 1 || d > 31 || me < 1 || me > 12) return null;
  const valida = (a: number) => {
    const t = Date.UTC(a, me - 1, d);
    const x = new Date(t);
    return x.getUTCMonth() === me - 1 && x.getUTCDate() === d ? t : null;
  };
  if (m[3]) {
    const a = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    const t = valida(a);
    return t === null ? null : new Date(t).toISOString().slice(0, 10);
  }
  const ref = Date.parse(`${referenciaISO.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(ref)) return null;
  const anoRef = new Date(ref).getUTCFullYear();
  let melhor: number | null = null;
  for (const a of [anoRef - 1, anoRef, anoRef + 1]) {
    const t = valida(a);
    if (t === null) continue;
    if (melhor === null || Math.abs(t - ref) < Math.abs(melhor - ref)) melhor = t;
  }
  return melhor === null ? null : new Date(melhor).toISOString().slice(0, 10);
}

export const opDoTxt = (v: unknown) => String(v ?? "").replace(/\D/g, "");

export function datasDoPcpPorOp(fotos: readonly FotoDoTxt[]): Map<string, DatasDoPcp> {
  const ordenadas = [...fotos]
    .filter((f) => /^\d{4}-\d{2}-\d{2}/.test(String(f.referencia ?? "")))
    .sort((a, b) => a.referencia.localeCompare(b.referencia) || String(a.importado_em ?? "").localeCompare(String(b.importado_em ?? "")));
  const por = new Map<string, DatasDoPcp>();
  for (const f of ordenadas) {
    const ref = f.referencia.slice(0, 10);
    for (const it of f.itens ?? []) {
      const op = opDoTxt(it.op);
      if (!op) continue;
      const iso = ddmmParaIso(it.dtTermino, ref);
      if (!iso) continue;
      const a = por.get(op);
      if (!a) {
        por.set(op, { primeira: iso, ultima: iso, datas: [iso], vistaDe: ref, vistaAte: ref });
        continue;
      }
      if (a.datas[a.datas.length - 1] !== iso) a.datas.push(iso);
      a.ultima = iso;
      a.vistaAte = ref;
    }
  }
  return por;
}

export function primeiraFoto(fotos: readonly FotoDoTxt[]): string | null {
  let menor: string | null = null;
  for (const f of fotos) {
    const r = String(f.referencia ?? "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(r) && (menor === null || r < menor)) menor = r;
  }
  return menor;
}

export const diasEntreIso = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DIA_MS);

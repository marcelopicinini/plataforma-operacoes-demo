export type OndePasta = "central" | "producao" | "arquivo_morto" | "retirado" | "descartado";

export const ROTULO_ONDE: Record<OndePasta, string> = {
  central: "Central de Padrões",
  producao: "na Produção",
  arquivo_morto: "Arquivo Morto",
  retirado: "Com alguém",

  descartado: "Descartado",
};

export type RetiradaTipo = "padrao" | "pasta_toda";

export const ROTULO_RETIRADA: Record<RetiradaTipo, string> = {
  padrao: "o padrão",
  pasta_toda: "a pasta toda",
};

export function normalizarOnde(texto: string | null | undefined): OndePasta | null {
  const t = (texto ?? "").trim().toUpperCase();
  if (!t) return null;
  if (t.includes("MORTO")) return "arquivo_morto";
  if (t.includes("CENTRAL")) return "central";
  if (t.includes("PRODU")) return "producao";
  return null;
}

export function serialExcelParaISO(v: unknown): string | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 20000 || v > 80000) return null;
  const ms = Date.UTC(1899, 11, 30) + Math.round(v) * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function chaveSeparacao(centro: string, op: string, seq: string | number): string {
  const d = (x: string | number) => String(x ?? "").replace(/[^0-9]/g, "");
  return `${centro.trim().toUpperCase()}|${d(op)}|${d(seq)}`;
}

export function normalizarTexto(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

export const LIMITE_DO_ITEM_NA_PROGRAMACAO = 35;

export function itemVeioCortado(item: string | null | undefined): boolean {
  return String(item ?? "").trim().length >= LIMITE_DO_ITEM_NA_PROGRAMACAO - 1;
}

export function pastaCasaComItem(
  item: string | null | undefined,
  familia: string | null | undefined,
  cor: string | null | undefined
): boolean {
  if (!familiaCasaComItem(item, familia)) return false;
  const c = normalizarTexto(cor);
  if (c === "") return true;
  const i = normalizarTexto(item);
  if (` ${i} `.includes(` ${c} `)) return true;

  if (!itemVeioCortado(item)) return false;
  const f = normalizarTexto(familia);
  const resto = ` ${i} `.replace(` ${f} `, " ").trim().split(/\s+/).filter(Boolean);
  const doAcabamento = c.split(/\s+/).filter(Boolean);
  if (resto.length === 0 || resto.length > doAcabamento.length) return false;
  for (let k = 0; k < resto.length - 1; k++) if (resto[k] !== doAcabamento[k]) return false;
  return doAcabamento[resto.length - 1].startsWith(resto[resto.length - 1]);
}

export function familiaCasaComItem(
  item: string | null | undefined,
  familia: string | null | undefined
): boolean {
  const f = normalizarTexto(familia);
  if (!f) return false;
  return ` ${normalizarTexto(item)} `.includes(` ${f} `);
}

export interface OpDaPasta {
  op: string;
  em: string;

  comPadrao?: boolean;
}

export function opComOPadrao(ops: readonly OpDaPasta[] | null | undefined): OpDaPasta | null {
  const lista = (ops ?? []).filter((o) => o && o.op);
  return lista.find((o) => o.comPadrao) ?? lista[0] ?? null;
}

const soDigitosDaOp = (x: string) => String(x ?? "").replace(/\D/g, "");

export function marcarPadraoCom(ops: readonly OpDaPasta[] | null | undefined, op: string): OpDaPasta[] {
  const lista = (ops ?? []).filter((o) => o && o.op);
  if (!lista.some((o) => soDigitosDaOp(o.op) === soDigitosDaOp(op))) return [...lista];
  return lista.map((o) => ({ ...o, comPadrao: soDigitosDaOp(o.op) === soDigitosDaOp(op) }));
}

export interface PastaCandidata {
  id: string;
  familia: string;
  cor: string;
  onde: OndePasta;

  ops_producao?: OpDaPasta[] | null;
}

export type AcaoDaPasta =

  | { tipo: "descer"; pasta: PastaCandidata }

  | { tipo: "acrescentar-op"; pasta: PastaCandidata }

  | { tipo: "esta-com-alguem"; pasta: PastaCandidata }

  | { tipo: "no-arquivo-morto"; pasta: PastaCandidata }

  | { tipo: "descartada"; pasta: PastaCandidata }

  | { tipo: "ambigua"; candidatas: PastaCandidata[] }

  | { tipo: "familia-sem-a-cor"; daFamilia: PastaCandidata[] }

  | { tipo: "nao-existe" };

export function acaoParaItem(item: string, pastas: readonly PastaCandidata[]): AcaoDaPasta {
  const casam = pastas.filter((p) => pastaCasaComItem(item, p.familia, p.cor));

  if (casam.length === 1) {
    const p = casam[0];
    if (p.onde === "central") return { tipo: "descer", pasta: p };
    if (p.onde === "producao") return { tipo: "acrescentar-op", pasta: p };
    if (p.onde === "retirado") return { tipo: "esta-com-alguem", pasta: p };
    if (p.onde === "descartado") return { tipo: "descartada", pasta: p };
    return { tipo: "no-arquivo-morto", pasta: p };
  }
  if (casam.length > 1) {

    const vivas = casam.filter((p) => p.onde !== "arquivo_morto" && p.onde !== "descartado");
    if (vivas.length === 1) {
      const p = vivas[0];
      if (p.onde === "central") return { tipo: "descer", pasta: p };
      if (p.onde === "producao") return { tipo: "acrescentar-op", pasta: p };
      return { tipo: "esta-com-alguem", pasta: p };
    }
    return { tipo: "ambigua", candidatas: vivas.length > 1 ? vivas : casam };
  }

  const daFamilia = pastas.filter((p) => familiaCasaComItem(item, p.familia));
  if (daFamilia.length > 0) return { tipo: "familia-sem-a-cor", daFamilia };
  return { tipo: "nao-existe" };
}

export function acrescentarOp(
  atuais: readonly OpDaPasta[] | null | undefined,
  op: string,
  em: string,

  padraoVaiJunto = false
): OpDaPasta[] {
  const lista = (atuais ?? []).filter((o) => o && o.op);
  const nova = String(op ?? "").trim();
  if (!nova) return [...lista];
  if (lista.some((o) => soDigitosDaOp(o.op) === soDigitosDaOp(nova))) return padraoVaiJunto ? marcarPadraoCom(lista, nova) : [...lista];
  if (padraoVaiJunto) return [...lista.map((o) => ({ ...o, comPadrao: false })), { op: nova, em, comPadrao: true }];
  return [...lista, { op: nova, em }];
}

export function ultimaProducaoEfetiva(p: {
  ultima_producao: string | null;
  desceu_em?: string | null;
  ops_producao?: readonly OpDaPasta[] | null;
}): { data: string | null; pelaPlataforma: boolean } {
  const daPlataforma = [p.desceu_em ?? null, ...(p.ops_producao ?? []).map((o) => o?.em ?? null)]
    .filter((d): d is string => !!d && /^\d{4}-\d{2}-\d{2}/.test(d))
    .map((d) => d.slice(0, 10))
    .sort()
    .pop() ?? null;
  const coluna = p.ultima_producao ? p.ultima_producao.slice(0, 10) : null;
  if (daPlataforma && (!coluna || daPlataforma > coluna)) return { data: daPlataforma, pelaPlataforma: true };
  return { data: coluna, pelaPlataforma: false };
}

export type FiltroDeProducao = "qualquer" | "11m" | "12m" | "antes" | "sem_data";

export function corteDoFiltro(filtro: FiltroDeProducao, hojeISO: string, antesDe: string | null = null): string | null {
  if (filtro === "antes") return antesDe && /^\d{4}-\d{2}-\d{2}$/.test(antesDe) ? antesDe : null;
  if (filtro !== "11m" && filtro !== "12m") return null;
  const [a, m, d] = hojeISO.slice(0, 10).split("-").map(Number);
  const volta = filtro === "11m" ? 11 : 12;
  const alvo = new Date(Date.UTC(a, m - 1 - volta, 1));
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimoDia));
  return alvo.toISOString().slice(0, 10);
}

export function passaNoFiltroDeProducao(
  ultima: string | null,
  filtro: FiltroDeProducao,
  hojeISO: string,
  antesDe: string | null = null
): boolean {
  if (filtro === "qualquer") return true;
  if (filtro === "sem_data") return !ultima;
  const corte = corteDoFiltro(filtro, hojeISO, antesDe);
  if (!corte) return true;
  return !!ultima && ultima < corte;
}

export function opsEmTexto(ops: readonly OpDaPasta[] | null | undefined): string {
  const lista = (ops ?? []).filter((o) => o && o.op);
  if (lista.length === 0) return "";
  const br = (iso: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
    return m ? `${m[3]}/${m[2]}` : "";
  };

  const dona = lista.length > 1 ? opComOPadrao(lista) : null;
  return lista.map((o) => `OP ${o.op}${o.em ? ` (${br(o.em)})` : ""}${dona && o === dona ? " [com o padrão]" : ""}`).join(" · ");
}

export function normalizarGaveta(v: string | null | undefined): string | null {
  return (v ?? "").trim().toUpperCase() || null;
}

export function temPendencia(
  pasta: { id: string; localizacao: string | null },
  rascunhos: Readonly<Record<string, string>>
): boolean {
  if (!(pasta.id in rascunhos)) return false;
  return normalizarGaveta(rascunhos[pasta.id]) !== normalizarGaveta(pasta.localizacao);
}

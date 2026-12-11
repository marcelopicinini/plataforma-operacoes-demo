import { chaveDaOperacao } from "./conciliar";
import { ESTADOS_ENCERRADOS } from "../dw/ordensAbertas";

export const DIAS_FORA_DO_TXT = 7;

export const DIAS_DE_VALIDADE_DA_PROGRAMACAO = 2;

export const FRACAO_MINIMA_DO_TOTAL = 0.6;

export const FRACAO_MINIMA_DA_MAQUINA = 0.5;

export const MINIMO_PARA_COMPARAR_MAQUINA = 10;

export const HORAS_DE_VALIDADE_DO_RETRATO = 6;

export const CONCLUIDA_FORA_DO_TXT = "fora do txt";

export const CHAVE_DA_ULTIMA_LIMPEZA = "pcp.limpezaDaFila";

const DIA_MS = 86_400_000;
const soDigitos = (v: unknown): string => String(v ?? "").replace(/\D/g, "");

export interface MaquinaDaFoto {
  centro: string;
  itens: unknown;
}

export interface LinhaDaFila {
  id: string;
  op: string;
  seq: string | number;
  centro: string;
}

function itensDe(m: MaquinaDaFoto): { op: string; seq: string }[] {
  if (!Array.isArray(m.itens)) return [];
  return (m.itens as { op?: unknown; seq?: unknown }[]).map((i) => ({ op: String(i?.op ?? ""), seq: String(i?.seq ?? "") }));
}

export function chavesDe(maquinas: MaquinaDaFoto[]): Set<string> {
  const s = new Set<string>();
  for (const m of maquinas) for (const i of itensDe(m)) s.add(chaveDaOperacao(i.op, i.seq));
  return s;
}

function contarPorCentro(maquinas: MaquinaDaFoto[]): Map<string, number> {
  const n = new Map<string, number>();
  for (const m of maquinas) n.set(m.centro, (n.get(m.centro) ?? 0) + itensDe(m).length);
  return n;
}

const dataCurta = (ms: number) =>
  new Date(ms).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export type GuardaDaProgramacao =
  | { ok: true; maquinasDeFora: { centro: string; motivo: string }[] }
  | { ok: false; motivo: string };

export function guardaDaProgramacao(p: {
  atual: MaquinaDaFoto[];
  importadoEm: string | null;
  anterior: { referencia: string; maquinas: MaquinaDaFoto[] } | null;
  agora: number;
}): GuardaDaProgramacao {
  if (p.atual.length === 0) return { ok: false, motivo: "não há programação importada" };
  const t = p.importadoEm ? Date.parse(p.importadoEm) : NaN;
  if (!Number.isFinite(t)) return { ok: false, motivo: "não sei quando a programação foi importada" };
  if (p.agora - t > DIAS_DE_VALIDADE_DA_PROGRAMACAO * DIA_MS) {
    return {
      ok: false,
      motivo: `a programação foi importada em ${dataCurta(t)}, há mais de ${DIAS_DE_VALIDADE_DA_PROGRAMACAO} dias: a limpeza espera a próxima importação`,
    };
  }
  if (!p.anterior) return { ok: false, motivo: "não há foto anterior da programação para conferir se a importação veio inteira" };

  const agora = contarPorCentro(p.atual);
  const antes = contarPorCentro(p.anterior.maquinas);
  let totalAgora = 0;
  let totalAntes = 0;
  for (const [centro, n] of agora) {
    totalAgora += n;
    totalAntes += antes.get(centro) ?? 0;
  }
  if (totalAntes > 0 && totalAgora < FRACAO_MINIMA_DO_TOTAL * totalAntes) {
    return {
      ok: false,
      motivo:
        `a programação de agora tem ${totalAgora} operações nas suas máquinas, contra ${totalAntes} na foto de ` +
        `${diaCurto(p.anterior.referencia)} (menos de ${Math.round(FRACAO_MINIMA_DO_TOTAL * 100)}%): pode ser uma importação feita pela metade`,
    };
  }

  const maquinasDeFora: { centro: string; motivo: string }[] = [];
  for (const [centro, n] of agora) {
    const a = antes.get(centro) ?? 0;
    if (a >= MINIMO_PARA_COMPARAR_MAQUINA && n < FRACAO_MINIMA_DA_MAQUINA * a) {
      maquinasDeFora.push({ centro, motivo: `${n} operações contra ${a} na foto de ${diaCurto(p.anterior.referencia)}` });
    }
  }
  return { ok: true, maquinasDeFora };
}

export function diasAntes(iso: string, dias: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d) - dias * DIA_MS).toISOString().slice(0, 10);
}

export function fotoDoCorte(referencias: string[], hoje: string, dias = DIAS_FORA_DO_TXT): string | null {
  const limite = diasAntes(hoje, dias);
  let corte: string | null = null;
  for (const r of referencias) if (r <= limite && (corte === null || r > corte)) corte = r;
  return corte;
}

export function fotosDeComparacao(
  fotos: { referencia: string; importadoEm: string | null }[],
  importadoEmDaProgramacao: string | null
): { atual: string | null; anterior: string | null } {
  if (fotos.length === 0) return { atual: null, anterior: null };
  const alvo = importadoEmDaProgramacao ? Date.parse(importadoEmDaProgramacao) : NaN;
  let atual: string | null = null;
  for (const f of fotos) {
    const t = f.importadoEm ? Date.parse(f.importadoEm) : NaN;
    if (Number.isFinite(alvo) && t === alvo && (atual === null || f.referencia > atual)) atual = f.referencia;
  }
  if (atual === null) atual = fotos.reduce((mx, f) => (f.referencia > mx ? f.referencia : mx), fotos[0].referencia);
  let anterior: string | null = null;
  for (const f of fotos) if (f.referencia < atual && (anterior === null || f.referencia > anterior)) anterior = f.referencia;
  return { atual, anterior };
}

export interface Candidatas {

  porTxt: LinhaDaFila[];

  opForaDoTxt: LinhaDaFila[];

  foraDoAlcance: number;
}

export function separarCandidatas(
  programacao: MaquinaDaFoto[],
  fila: LinhaDaFila[],
  maquinasDeFora: Iterable<string> = []
): Candidatas {
  const naProgramacao = chavesDe(programacao);
  const opsNoTxt = new Set<string>();
  for (const m of programacao) for (const i of itensDe(m)) opsNoTxt.add(soDigitos(i.op));
  const centros = new Set(programacao.map((m) => m.centro));
  for (const c of maquinasDeFora) centros.delete(c);

  const porTxt: LinhaDaFila[] = [];
  const opForaDoTxt: LinhaDaFila[] = [];
  let foraDoAlcance = 0;
  for (const l of fila) {
    if (naProgramacao.has(chaveDaOperacao(l.op, l.seq))) continue;
    if (!centros.has(l.centro)) {
      foraDoAlcance++;
      continue;
    }
    if (opsNoTxt.has(soDigitos(l.op))) porTxt.push(l);
    else opForaDoTxt.push(l);
  }
  return { porTxt, opForaDoTxt, foraDoAlcance };
}

export interface DecisaoDasOpsForaDoTxt {
  porErp: LinhaDaFila[];
  foraDoTxt: LinhaDaFila[];

  aguardando: LinhaDaFila[];
}

export function decidirOpsForaDoTxt(
  linhas: LinhaDaFila[],
  estadoPorOp: Map<string, string> | null,
  vistasDesdeOCorte: Set<string> | null
): DecisaoDasOpsForaDoTxt {
  const encerrados = new Set<string>(ESTADOS_ENCERRADOS);
  const porErp: LinhaDaFila[] = [];
  const foraDoTxt: LinhaDaFila[] = [];
  const aguardando: LinhaDaFila[] = [];
  for (const l of linhas) {
    const estado = estadoPorOp?.get(soDigitos(l.op));
    if (estado !== undefined && encerrados.has(estado)) porErp.push(l);
    else if (vistasDesdeOCorte && !vistasDesdeOCorte.has(chaveDaOperacao(l.op, l.seq))) foraDoTxt.push(l);
    else aguardando.push(l);
  }
  return { porErp, foraDoTxt, aguardando };
}

export function estadosDoRetrato(dado: unknown): { geradoEm: string; mapa: Map<string, string> } | null {
  const d = dado as { ok?: unknown; geradoEm?: unknown; colunas?: unknown; linhas?: unknown } | null;
  if (!d || d.ok !== true || typeof d.geradoEm !== "string" || !Array.isArray(d.colunas) || !Array.isArray(d.linhas)) return null;
  const iOp = d.colunas.indexOf("op");
  const iEstado = d.colunas.indexOf("estado");
  if (iOp < 0 || iEstado < 0) return null;
  const mapa = new Map<string, string>();
  for (const l of d.linhas as unknown[]) {
    if (!Array.isArray(l)) continue;
    const op = soDigitos(l[iOp]);
    if (op) mapa.set(op, String(l[iEstado] ?? "").trim());
  }
  return { geradoEm: d.geradoEm, mapa };
}

export function retratoServe(geradoEm: string, agora: number, horas = HORAS_DE_VALIDADE_DO_RETRATO): boolean {
  const t = Date.parse(geradoEm);
  return Number.isFinite(t) && agora - t <= horas * 3_600_000 && t <= agora + 5 * 60_000;
}

export interface UltimaLimpeza {
  passadaEm: string;

  pulada: string | null;
  porTxt: number;
  porErp: number;
  foraDoTxt: number;
  aguardando: number;
  foraDoAlcance: number;

  fonte: "erp" | "retrato" | null;
  avisos: string[];
}

export function resumoDaUltimaLimpeza(u: UltimaLimpeza | null): string {
  if (!u) return "A limpeza automática ainda não rodou";
  const t = Date.parse(u.passadaEm);
  const quando = Number.isFinite(t) ? dataCurta(t) : "data desconhecida";
  if (u.pulada) return `Última limpeza automática em ${quando}: nada mudou (${u.pulada})`;
  const concluidas = u.porTxt + u.porErp + u.foraDoTxt;
  return `Última limpeza automática em ${quando}: ${concluidas} etapa(s) concluída(s)`;
}

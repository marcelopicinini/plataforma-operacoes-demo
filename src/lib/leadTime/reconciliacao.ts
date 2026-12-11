import { replicarOp, type EntradaDaReplica, type Eficacia, type OpNaReplica } from "./controladoria";
import type { Feriados } from "@/lib/datas/diasUteis";
import type { LinhaDaOp } from "./producao";

export const ABA_DA_PLANILHA = "BD";

export interface LinhaDaPlanilha {
  op: string;
  item: string;
  descricao: string;
  estado: string;
  qtdOp: number;
  aprovada: number;
  dtReneg: string | null;
  dtReal: string;
  emissao: string;

  periodo: string;
  eficaciaDaPlanilha: number | null;
  leadTimeDaPlanilha: number | null;
}

export type PlanilhaLida =
  | { ok: true; aba: string; linhas: LinhaDaPlanilha[]; periodos: { periodo: string; ops: number }[]; ignoradas: number; avisos: string[] }
  | { ok: false; mensagem: string };

const normal = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const COLUNAS = {
  op: ["ord prod", "ordem producao", "op"],
  item: ["item"],
  descricao: ["descricao"],
  estado: ["estado"],
  qtdOp: ["qtd op"],
  aprovada: ["qtd prod ap"],
  dtReneg: ["dt reneg"],
  dtReal: ["dt real"],
  emissao: ["data emissao"],
  eficacia: ["eficacia"],
  leadTime: ["lead time"],
  periodo: ["periodo"],
} as const;
type Coluna = keyof typeof COLUNAS;
const OBRIGATORIAS: Coluna[] = ["op", "qtdOp", "aprovada", "dtReneg", "dtReal", "emissao"];

export function dataDaCelula(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < 1) return null;
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86_400_000).toISOString().slice(0, 10);
  }
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  }
  const t = String(v).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

const numero = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const bruto = String(v ?? "").trim();

  const t = bruto.includes(",") ? bruto.replace(/\./g, "").replace(",", ".") : bruto;
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

function acharCabecalho(linhas: readonly unknown[][]): { linha: number; indice: Partial<Record<Coluna, number>> } | null {
  for (let i = 0; i < Math.min(30, linhas.length); i++) {
    const titulos = (linhas[i] ?? []).map(normal);
    const indice: Partial<Record<Coluna, number>> = {};
    for (const c of Object.keys(COLUNAS) as Coluna[]) {
      const j = titulos.findIndex((t) => (COLUNAS[c] as readonly string[]).includes(t));
      if (j >= 0) indice[c] = j;
    }
    if (OBRIGATORIAS.every((c) => indice[c] !== undefined)) return { linha: i, indice };
  }
  return null;
}

export function lerPlanilhaDaControladoria(abas: readonly { nome: string; linhas: unknown[][] }[]): PlanilhaLida {
  const ordem = [...abas].sort((a, b) => Number(b.nome.trim().toUpperCase() === ABA_DA_PLANILHA) - Number(a.nome.trim().toUpperCase() === ABA_DA_PLANILHA));
  for (const aba of ordem) {
    const cab = acharCabecalho(aba.linhas);
    if (!cab) continue;
    const ix = cab.indice;
    const cel = (l: unknown[], c: Coluna) => (ix[c] === undefined ? null : l[ix[c] as number]);
    const linhas: LinhaDaPlanilha[] = [];
    let ignoradas = 0;
    for (const l of aba.linhas.slice(cab.linha + 1)) {
      if (!l || l.every((x) => x === null || x === "")) continue;
      const op = String(cel(l, "op") ?? "").replace(/\D/g, "");
      const dtReal = dataDaCelula(cel(l, "dtReal"));
      const emissao = dataDaCelula(cel(l, "emissao"));
      const qtdOp = numero(cel(l, "qtdOp"));
      if (!op || !dtReal || !emissao || qtdOp === null) {
        ignoradas++;
        continue;
      }
      const periodoBruto = String(cel(l, "periodo") ?? "").trim();
      const periodo = /^\d{4}\.\d{2}$/.test(periodoBruto) ? periodoBruto : `${emissao.slice(0, 4)}.${emissao.slice(5, 7)}`;
      linhas.push({
        op,
        item: String(cel(l, "item") ?? "").trim(),
        descricao: String(cel(l, "descricao") ?? "").trim(),
        estado: String(cel(l, "estado") ?? "").trim(),
        qtdOp,
        aprovada: numero(cel(l, "aprovada")) ?? 0,
        dtReneg: dataDaCelula(cel(l, "dtReneg")),
        dtReal,
        emissao,
        periodo,
        eficaciaDaPlanilha: numero(cel(l, "eficacia")),
        leadTimeDaPlanilha: numero(cel(l, "leadTime")),
      });
    }
    if (!linhas.length) return { ok: false, mensagem: `A aba ${aba.nome} tem o cabeçalho do indicador oficial, mas nenhuma OP com Ord Prod, Qtd. OP, Dt. Real e DATA EMISSÃO.` };
    const porPeriodo = new Map<string, number>();
    for (const l of linhas) porPeriodo.set(l.periodo, (porPeriodo.get(l.periodo) ?? 0) + 1);
    const avisos: string[] = [];
    if (ix.eficacia === undefined) avisos.push("A planilha não tem a coluna EFICACIA: a eficácia dela foi refeita pelas fórmulas, sem o valor que o Excel calculou para conferir.");
    const repetidas = linhas.length - new Set(linhas.map((l) => l.op)).size;
    if (repetidas > 0) avisos.push(`${repetidas} ${repetidas === 1 ? "OP aparece" : "OPs aparecem"} mais de uma vez na planilha: vale a primeira linha de cada.`);
    return {
      ok: true,
      aba: aba.nome,
      linhas,
      periodos: [...porPeriodo.entries()].map(([periodo, ops]) => ({ periodo, ops })).sort((a, b) => b.periodo.localeCompare(a.periodo)),
      ignoradas,
      avisos,
    };
  }
  return {
    ok: false,
    mensagem:
      "Não achei o cabeçalho da planilha do indicador oficial (Ord Prod, Qtd. OP, Qtd. Prod Ap, Dt. Reneg, Dt. Real, DATA EMISSÃO) em nenhuma aba. Confira se é o arquivo \"Eficacia e Lead Time - Industria\".",
  };
}

const entradaDe = (l: LinhaDaPlanilha): EntradaDaReplica => ({ op: l.op, qtdOp: l.qtdOp, aprovada: l.aprovada, dtReneg: l.dtReneg, dtReal: l.dtReal, emissao: l.emissao });

export function conferirFormulas(linhas: readonly LinhaDaPlanilha[], feriados: Feriados): { conferidas: number; eficaciaIgual: number; leadTimeIgual: number; diferentes: { op: string; planilha: number; refeita: number }[] } {
  let conferidas = 0, eficaciaIgual = 0, leadTimeIgual = 0;
  const diferentes: { op: string; planilha: number; refeita: number }[] = [];
  for (const l of linhas) {
    if (l.eficaciaDaPlanilha === null) continue;
    conferidas++;
    const r = replicarOp(entradaDe(l), feriados);
    if (r.eficacia === l.eficaciaDaPlanilha) eficaciaIgual++;
    else diferentes.push({ op: l.op, planilha: l.eficaciaDaPlanilha, refeita: r.eficacia });
    if (l.leadTimeDaPlanilha === null || r.leadTime === l.leadTimeDaPlanilha) leadTimeIgual++;
  }
  return { conferidas, eficaciaIgual, leadTimeIgual, diferentes };
}

export type CausaDaDiferenca =
  | "igual"
  | "aprovada_vs_produzida"
  | "qtd_op_diferente"
  | "dt_real_diferente"
  | "dt_reneg_diferente"
  | "sem_dt_reneg"
  | "plataforma_nao_julga"
  | "op_so_na_planilha"
  | "op_fora_da_planilha"
  | "outra";

export const ROTULO_DA_CAUSA: Record<CausaDaDiferenca, string> = {
  igual: "igual",
  aprovada_vs_produzida: "aprovada × produzida",
  qtd_op_diferente: "Qtd. OP diferente",
  dt_real_diferente: "Dt. Real diferente",
  dt_reneg_diferente: "Dt. Reneg diferente",
  sem_dt_reneg: "sem Dt. Reneg",
  plataforma_nao_julga: "a plataforma não julga",
  op_so_na_planilha: "OP só na planilha",
  op_fora_da_planilha: "OP fora da planilha",
  outra: "outra causa",
};

export const EXPLICA_A_CAUSA: Record<CausaDaDiferenca, string> = {
  igual: "a plataforma deu a mesma eficácia que a planilha",
  aprovada_vs_produzida: "a quantidade aprovada da plataforma é outra (a planilha usa a aprovada do relatório; a plataforma, a candidata escolhida na régua)",
  qtd_op_diferente: "a quantidade da OP não é a mesma nas duas",
  dt_real_diferente: "o fim real é outro dia (a planilha às vezes fecha antes da última entrada no estoque)",
  dt_reneg_diferente: "a última data do PCP é outra (TXT da programação × Dt. Reneg)",
  sem_dt_reneg: "uma das duas não tem a data do PCP (vazia vale zero na planilha e leva 0,5 ou 0)",
  plataforma_nao_julga: "na plataforma a OP está aberta ou sem fim real, e a réplica não a julga",
  op_so_na_planilha: "a OP não está no retrato da plataforma (400 dias de OPs de produto acabado)",
  op_fora_da_planilha: "a plataforma julgou a OP neste mês e a planilha não a tem (o recorte do relatório)",
  outra: "a eficácia difere sem nenhuma das causas conhecidas: vale abrir a OP",
};

export interface OpReconciliada {
  op: string;
  causa: CausaDaDiferenca;

  notas: string[];
  planilha: (LinhaDaPlanilha & { refeita: OpNaReplica }) | null;
  plataforma: OpNaReplica | null;
  linha: Pick<LinhaDaOp, "op" | "item" | "descricao" | "estado" | "candidatasAprovada" | "candidatasFim" | "fontes" | "pcp" | "prazoErp"> | null;
  eficaciaPlanilha: Eficacia | null;
  eficaciaPlataforma: Eficacia | null;
}

export interface ResultadoDaReconciliacao {
  periodo: string;
  ops: OpReconciliada[];
  contagem: Record<CausaDaDiferenca, number>;
  opsNaPlanilha: number;
  casadas: number;

  eficaciaPlanilha: number | null;

  eficaciaPlataformaMesmasOps: number | null;
  opsJulgadasNasDuas: number;

  fontesQueBatem: {
    base: number;
    aprovada: Record<"tiMenosRefugada" | "produzidaMenosRefugoOperacao" | "estoque" | "produzida", number>;
    fim: Record<"ultimaEntrada" | "ultimaEntradaAprovada" | "fimOperacao" | "fimRevisao" | "terminoOrdProd" | "ultimoMovimentoTi", number>;
    dtReneg: Record<"ultimaDoPcp" | "primeiraDoPcp" | "prazoErp", number>;
  };
}

const mesma = (a: number | null | undefined, b: number | null | undefined, folga = 0.5) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= folga;

export function reconciliar(
  planilha: readonly LinhaDaPlanilha[],
  plataforma: readonly LinhaDaOp[],
  periodo: string,
  feriadosDaPlanilha: Feriados
): ResultadoDaReconciliacao {
  const doMes = new Map<string, LinhaDaPlanilha>();
  for (const l of planilha) if (l.periodo === periodo && !doMes.has(l.op)) doMes.set(l.op, l);
  const porOp = new Map(plataforma.map((l) => [l.op, l]));
  const ops: OpReconciliada[] = [];
  const fontes: ResultadoDaReconciliacao["fontesQueBatem"] = {
    base: 0,
    aprovada: { tiMenosRefugada: 0, produzidaMenosRefugoOperacao: 0, estoque: 0, produzida: 0 },
    fim: { ultimaEntrada: 0, ultimaEntradaAprovada: 0, fimOperacao: 0, fimRevisao: 0, terminoOrdProd: 0, ultimoMovimentoTi: 0 },
    dtReneg: { ultimaDoPcp: 0, primeiraDoPcp: 0, prazoErp: 0 },
  };
  const resumoDaLinha = (l: LinhaDaOp): OpReconciliada["linha"] => ({
    op: l.op, item: l.item, descricao: l.descricao, estado: l.estado, candidatasAprovada: l.candidatasAprovada,
    candidatasFim: l.candidatasFim, fontes: l.fontes, pcp: l.pcp, prazoErp: l.prazoErp,
  });

  for (const s of doMes.values()) {
    const refeita = replicarOp(entradaDe(s), feriadosDaPlanilha);
    const eficaciaPlanilha = (s.eficaciaDaPlanilha === 0 || s.eficaciaDaPlanilha === 0.5 || s.eficaciaDaPlanilha === 1 ? s.eficaciaDaPlanilha : refeita.eficacia) as Eficacia;
    const lp = porOp.get(s.op);
    const base = { op: s.op, planilha: { ...s, refeita }, eficaciaPlanilha };
    if (!lp) {
      ops.push({ ...base, causa: "op_so_na_planilha", notas: [], plataforma: null, linha: null, eficaciaPlataforma: null });
      continue;
    }

    fontes.base++;
    const ca = lp.candidatasAprovada;
    if (mesma(ca.tiMenosRefugada, s.aprovada)) fontes.aprovada.tiMenosRefugada++;
    if (mesma(ca.produzidaMenosRefugoOperacao, s.aprovada)) fontes.aprovada.produzidaMenosRefugoOperacao++;
    if (mesma(ca.estoque, s.aprovada)) fontes.aprovada.estoque++;
    if (mesma(ca.produzida, s.aprovada)) fontes.aprovada.produzida++;
    for (const k of Object.keys(fontes.fim) as (keyof typeof fontes.fim)[]) if (lp.candidatasFim[k] === s.dtReal) fontes.fim[k]++;
    if (s.dtReneg && lp.pcp.ultima === s.dtReneg) fontes.dtReneg.ultimaDoPcp++;
    if (s.dtReneg && lp.pcp.primeira === s.dtReneg) fontes.dtReneg.primeiraDoPcp++;
    if (s.dtReneg && lp.prazoErp === s.dtReneg) fontes.dtReneg.prazoErp++;

    const p = lp.replica;
    const linha = resumoDaLinha(lp);
    if (!p) {
      ops.push({ ...base, causa: "plataforma_nao_julga", notas: [`na plataforma: ${lp.estado || "sem estado"}${lp.fimReal ? "" : ", sem fim real"}`], plataforma: null, linha, eficaciaPlataforma: null });
      continue;
    }
    const notas: string[] = [];
    if (!mesma(p.qtdOp, s.qtdOp)) notas.push(`Qtd. OP: planilha ${s.qtdOp}, plataforma ${p.qtdOp}`);
    if (!mesma(p.aprovada, s.aprovada)) notas.push(`aprovada: planilha ${s.aprovada}, plataforma ${Math.round(p.aprovada * 10) / 10} (${lp.fontes.aprovada})`);
    if (p.dtReal !== s.dtReal) notas.push(`Dt. Real: planilha ${s.dtReal}, plataforma ${p.dtReal}`);
    if (p.dtReneg !== s.dtReneg) notas.push(`Dt. Reneg: planilha ${s.dtReneg ?? "vazia"}, plataforma ${p.dtReneg ?? "vazia"} (${lp.fontes.ultima})`);
    if (p.periodo !== s.periodo) notas.push(`mês da emissão: planilha ${s.periodo}, plataforma ${p.periodo}`);

    let causa: CausaDaDiferenca = "igual";
    if (p.eficacia !== eficaciaPlanilha) {
      if (refeita.noPrazo !== p.noPrazo) {
        causa = (s.dtReneg === null) !== (p.dtReneg === null) ? "sem_dt_reneg" : s.dtReal !== p.dtReal ? "dt_real_diferente" : s.dtReneg !== p.dtReneg ? "dt_reneg_diferente" : "outra";
      } else if (refeita.naQuantidade !== p.naQuantidade) {
        causa = !mesma(s.qtdOp, p.qtdOp) ? "qtd_op_diferente" : "aprovada_vs_produzida";
      } else causa = "outra";
    }
    ops.push({ ...base, causa, notas, plataforma: p, linha, eficaciaPlataforma: p.eficacia });
  }

  for (const l of plataforma) {
    if (doMes.has(l.op) || !l.replica || l.replica.periodo !== periodo) continue;
    ops.push({ op: l.op, causa: "op_fora_da_planilha", notas: [l.loteParcial ? "LM" : "", l.qtdOrdem < 50 ? "abaixo de 50 pç" : ""].filter(Boolean), planilha: null, plataforma: l.replica, linha: resumoDaLinha(l), eficaciaPlanilha: null, eficaciaPlataforma: l.replica.eficacia });
  }

  const contagem = Object.fromEntries((Object.keys(ROTULO_DA_CAUSA) as CausaDaDiferenca[]).map((c) => [c, 0])) as Record<CausaDaDiferenca, number>;
  for (const o of ops) contagem[o.causa]++;
  const daPlanilha = ops.filter((o) => o.planilha);
  const nasDuas = daPlanilha.filter((o) => o.eficaciaPlataforma !== null);
  const media = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length) * 100 : null);
  return {
    periodo,
    ops,
    contagem,
    opsNaPlanilha: doMes.size,
    casadas: fontes.base,
    eficaciaPlanilha: media(daPlanilha.map((o) => o.eficaciaPlanilha ?? 0)),
    eficaciaPlataformaMesmasOps: media(nasDuas.map((o) => o.eficaciaPlataforma ?? 0)),
    opsJulgadasNasDuas: nasDuas.length,
    fontesQueBatem: fontes,
  };
}

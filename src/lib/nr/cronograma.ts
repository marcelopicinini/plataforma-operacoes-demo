export interface MaquinaDoCronograma {

  id?: string;

  chave: string;

  origem?: string | null;
  nome: string;
  quantidade: number;
  tag: string | null;
  patrimonio: string | null;
  setor: string | null;
  engenheiro: string | null;

  temApr: boolean;
  custoApr: number | null;
  custoLaudo: number | null;
  planoDeAcao: string | null;
  investimentoRealizado: number | null;

  orcamento: OrcamentoDaMaquina;
  prazoInicial: string | null;
  status: StatusDaMaquina;
}

export type OrcamentoDaMaquina =
  | { tipo: "orcada"; valor: number }
  | { tipo: "sem_orcamento" }
  | { tipo: "nao_precisa" };

export type StatusDaMaquina = "concluido" | "nao_iniciado" | "em_andamento" | "desconhecido";

const limpo = (v: unknown): string => String(v ?? "").replace(/\s+/g, " ").trim();

export function numeroDaPlanilha(cru: unknown): number | null {
  if (typeof cru === "number") return Number.isFinite(cru) ? cru : null;
  const t = limpo(cru);
  if (t === "") return null;
  const v = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(v) ? v : null;
}

export function orcamentoDaCelula(cru: unknown): OrcamentoDaMaquina {
  const t = limpo(cru);
  if (t === "") return { tipo: "nao_precisa" };
  const v = numeroDaPlanilha(cru);
  if (v !== null) {

    return v > 0 ? { tipo: "orcada", valor: v } : { tipo: "nao_precisa" };
  }

  return { tipo: "sem_orcamento" };
}

export function statusDaCelula(cru: unknown): StatusDaMaquina {
  const t = limpo(cru).toLowerCase();
  if (t === "") return "desconhecido";
  if (t.startsWith("conclu")) return "concluido";
  if (t.includes("andamento")) return "em_andamento";

  if (t.includes("iniciad") || t.includes("inciad")) return "nao_iniciado";
  return "desconhecido";
}

export function chaveDaMaquina(m: {
  nome: string;
  tag?: string | null;
  patrimonio?: string | null;
  setor?: string | null;
}): string {
  const partes = [limpo(m.nome), limpo(m.tag), limpo(m.patrimonio), limpo(m.setor)]
    .map((p) => p.toUpperCase())

    .map((p) => (p === "S/NP" ? "" : p));
  return partes.filter(Boolean).join("|");
}

export const COLUNAS_DO_CRONOGRAMA = {
  maquina: 0,
  qtde: 1,
  tag: 2,
  np: 3,
  setor: 4,
  engenheiro: 5,
  apr: 6,
  custoApr: 7,
  custoLaudo: 8,
  planoDeAcao: 9,
  realizado: 10,
  aRealizar: 11,
  prazo: 12,
  status: 13,
} as const;

export function ehLinhaDeMaquina(linha: readonly unknown[], indice: number): boolean {
  if (indice < 2) return false;
  if (limpo(linha[COLUNAS_DO_CRONOGRAMA.maquina]) === "") return false;
  const semSetor = limpo(linha[COLUNAS_DO_CRONOGRAMA.setor]) === "";
  const semStatus = limpo(linha[COLUNAS_DO_CRONOGRAMA.status]) === "";
  return !(semSetor && semStatus);
}

export function lerLinhaDoCronograma(linha: readonly unknown[]): MaquinaDoCronograma {
  const C = COLUNAS_DO_CRONOGRAMA;
  const nome = limpo(linha[C.maquina]);
  const tag = limpo(linha[C.tag]) || null;
  const patrimonioCru = limpo(linha[C.np]);
  const patrimonio = patrimonioCru === "" || patrimonioCru.toUpperCase() === "S/NP" ? null : patrimonioCru;
  const setor = limpo(linha[C.setor]) || null;
  const qtde = numeroDaPlanilha(linha[C.qtde]);
  return {
    chave: chaveDaMaquina({ nome, tag, patrimonio, setor }),
    nome,

    quantidade: qtde !== null && qtde > 0 ? Math.round(qtde) : 1,
    tag,
    patrimonio,
    setor,
    engenheiro: limpo(linha[C.engenheiro]) || null,
    temApr: /^ok$/i.test(limpo(linha[C.apr])),
    custoApr: numeroDaPlanilha(linha[C.custoApr]),
    custoLaudo: numeroDaPlanilha(linha[C.custoLaudo]),
    planoDeAcao: limpo(linha[C.planoDeAcao]) || null,
    investimentoRealizado: numeroDaPlanilha(linha[C.realizado]),
    orcamento: orcamentoDaCelula(linha[C.aRealizar]),
    prazoInicial: limpo(linha[C.prazo]) || null,
    status: statusDaCelula(linha[C.status]),
  };
}

export const ORIGEM_TELA = "editada na tela";

export function maquinaDoBanco(x: Record<string, unknown>): MaquinaDoCronograma {
  const tipo = String(x.orcamento ?? "nao_precisa");
  const valor = typeof x.investimento_a_realizar === "number" ? x.investimento_a_realizar : Number(x.investimento_a_realizar);
  const orcamento: OrcamentoDaMaquina =
    tipo === "orcada" && Number.isFinite(valor) && valor > 0
      ? { tipo: "orcada", valor }
      : tipo === "sem_orcamento"
        ? { tipo: "sem_orcamento" }
        : { tipo: "nao_precisa" };
  const texto = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
  const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
  return {
    id: x.id === undefined || x.id === null ? undefined : String(x.id),
    chave: String(x.chave ?? ""),
    origem: texto(x.origem_arquivo),
    nome: String(x.nome ?? ""),
    quantidade: Number(x.quantidade ?? 1) || 1,
    tag: texto(x.tag),
    patrimonio: texto(x.patrimonio),
    setor: texto(x.setor),
    engenheiro: texto(x.engenheiro),
    temApr: x.tem_apr === true,
    custoApr: num(x.custo_apr),
    custoLaudo: num(x.custo_laudo),
    planoDeAcao: texto(x.plano_de_acao),
    investimentoRealizado: num(x.investimento_realizado),
    orcamento,
    prazoInicial: texto(x.prazo_inicial),
    status: (String(x.status ?? "desconhecido") as StatusDaMaquina) ?? "desconhecido",
  };
}

export interface ResumoDoCronograma {

  maquinas: number;
  comOrcamento: number;
  semOrcamento: number;

  semInvestimentoARealizar: number;

  semDado: number;
  concluidas: number;
  naoIniciadas: number;
  emAndamento: number;
  comApr: number;
  semApr: number;

  totalOrcado: number;
  totalRealizado: number;
}

export const FAMILIAS_DE_MAQUINAS_PEQUENAS: { nome: string; casa: (nome: string) => boolean }[] = [
  { nome: "Furadeiras", casa: (n) => /furadeira/i.test(n) },
  { nome: "Agitadores", casa: (n) => /agitador/i.test(n) && !/misturador/i.test(n) },
  { nome: "Secadoras", casa: (n) => /^\s*secadoras?\b/i.test(n) },
  { nome: "Máquinas de costura", casa: (n) => /costura/i.test(n) },
];

export const familiaDaMaquina = (nome: string): string | null => FAMILIAS_DE_MAQUINAS_PEQUENAS.find((f) => f.casa(nome))?.nome ?? null;

export function familiasNoCronograma(maquinas: readonly Pick<MaquinaDoCronograma, "nome">[]): { familia: string; quantas: number }[] {
  const m = new Map<string, number>();
  for (const x of maquinas) {
    const f = familiaDaMaquina(x.nome);
    if (f) m.set(f, (m.get(f) ?? 0) + 1);
  }
  return [...m].map(([familia, quantas]) => ({ familia, quantas }));
}

export function resumoDoCronograma(maquinas: readonly MaquinaDoCronograma[]): ResumoDoCronograma {

  const chave = (m: MaquinaDoCronograma) => familiaDaMaquina(m.nome) ?? `linha:${m.chave}`;
  const conta = (f: (m: MaquinaDoCronograma) => boolean) => new Set(maquinas.filter(f).map(chave)).size;
  return {
    maquinas: new Set(maquinas.map(chave)).size,
    comOrcamento: conta((m) => m.orcamento.tipo === "orcada"),
    semOrcamento: conta((m) => m.orcamento.tipo === "sem_orcamento"),
    semInvestimentoARealizar: conta((m) => m.orcamento.tipo === "nao_precisa" && m.status === "concluido"),
    semDado: conta((m) => m.orcamento.tipo === "nao_precisa" && m.status !== "concluido"),
    concluidas: conta((m) => m.status === "concluido"),
    naoIniciadas: conta((m) => m.status === "nao_iniciado"),
    emAndamento: conta((m) => m.status === "em_andamento"),
    comApr: conta((m) => m.temApr),
    semApr: conta((m) => !m.temApr),
    totalOrcado: maquinas.reduce((s, m) => s + (m.orcamento.tipo === "orcada" ? m.orcamento.valor : 0), 0),
    totalRealizado: maquinas.reduce((s, m) => s + (m.investimentoRealizado ?? 0), 0),
  };
}

export function porSetor(maquinas: readonly MaquinaDoCronograma[]): { setor: string; quantas: number; semOrcamento: number }[] {
  const m = new Map<string, { setor: string; quantas: number; semOrcamento: number }>();
  for (const maq of maquinas) {

    const k = (maq.setor ?? "(sem setor)").toUpperCase();
    const atual = m.get(k) ?? { setor: k, quantas: 0, semOrcamento: 0 };
    atual.quantas++;
    if (maq.orcamento.tipo === "sem_orcamento") atual.semOrcamento++;
    m.set(k, atual);
  }
  return [...m.values()].sort((a, b) => b.quantas - a.quantas || a.setor.localeCompare(b.setor, "pt-BR"));
}

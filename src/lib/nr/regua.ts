import type { BaseNr, ClasseRisco, Criticidade, Equipamento, Investimento, ObrigacaoLegal, Pendencia, Proposta, StatusPendencia, Categoria } from "./tipos";
import { HRN_ALTO, HRN_ATENCAO, HRN_SIGNIFICATIVO } from "./tipos";

export function classeDoHrn(hrn: number | null): ClasseRisco | null {
  if (hrn === null || !Number.isFinite(hrn)) return null;
  if (hrn >= HRN_ALTO) return "alto";
  if (hrn >= HRN_SIGNIFICATIVO) return "significativo";
  if (hrn >= HRN_ATENCAO) return "atencao";
  return "baixo";
}

export function mesesEntre(deISO: string, ateISO: string): number {
  const de = new Date(`${deISO}T12:00:00Z`);
  const ate = new Date(`${ateISO}T12:00:00Z`);
  return (ate.getUTCFullYear() - de.getUTCFullYear()) * 12 + (ate.getUTCMonth() - de.getUTCMonth()) - (ate.getUTCDate() < de.getUTCDate() ? 1 : 0);
}

export function idadeDaApr(e: Equipamento, hojeISO: string): number | null {
  return e.aprEmitidaEm ? mesesEntre(e.aprEmitidaEm, hojeISO) : null;
}

export function propostaVencida(p: Proposta, hojeISO: string): boolean {
  return !!p.venceEm && p.venceEm < hojeISO && (p.decisao === "pendente" || p.decisao === "em_negociacao");
}

export const contaNaSoma = (p: Pendencia): boolean => p.status !== "nao_aplica" && !p.alternativaDe;
export const aberta = (p: Pendencia): boolean => p.status !== "nao_aplica" && p.status !== "concluido";

const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function mesAno(iso: string | null): string | null {
  if (!iso || !/^\d{4}-\d{2}/.test(iso)) return null;
  return `${MES_CURTO[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}`;
}

export function rotuloDoValor(p: Pick<Pendencia, "origemValor" | "competenciaValor">): string {
  const quando = mesAno(p.competenciaValor);
  switch (p.origemValor) {
    case "proposta_formal":
      return `proposta formal${quando ? ` (${quando})` : ""}`;
    case "estimativa_interna":
      return `estimativa interna${quando ? ` (${quando})` : ""}`;
    case "sem_orcamento":
      return "sem orçamento";
    default:
      return "sem valor";
  }
}

const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export interface CarteiraDePropostas {
  propostas: number;
  valor: number;
  aguardando: number;
  aguardandoValor: number;
  aprovado: number;
  aprovadoValor: number;
  vencidasAguardando: number;

  semFormalidade: number;
}

export interface CarteiraPredial {
  itens: number;
  valor: number;

  semValor: number;

  alternativasForaDaSoma: string[];

  competencias: string[];

  responsabilidadeIndefinida: boolean;
}

export interface Kpis {
  itensRastreaveis: number;
  abertos: number;
  concluidos: number;
  emAndamento: number;
  pctConclusao: number | null;
  riscoAltoAberto: number;
  maiorHrnAberto: number | null;

  vencidas: number;

  proximasEtapas: number;

  etapasAtrasadas: number;
  porStatus: Record<StatusPendencia, number>;
  porCategoria: { categoria: Categoria; total: number; abertos: number; concluidos: number; valor: number | null }[];
  carteiraMaquinas: CarteiraDePropostas;
  carteiraPredial: CarteiraPredial;
  semOrcamento: { grupos: number; unidades: number };

  orcamento: {

    total: number;

    orcadas: number;

    comValorProprio: number;

    porProposta: number;
    semOrcamento: number;

    pct: number | null;

    faltaPorCategoria: { categoria: Categoria; quantas: number }[];
  };

  aprMaisAntigaMeses: number | null;
  prazosLegais12m: number;
}

export function kpis(base: BaseNr, hojeISO: string): Kpis {
  const p = base.pendencias.filter((x) => x.status !== "nao_aplica");
  const abertas = p.filter(aberta);
  const concluidas = p.filter((x) => x.status === "concluido");
  const em30 = (() => {
    const d = new Date(`${hojeISO}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 30);
    return d.toISOString().slice(0, 10);
  })();

  const porStatus = { pendente: 0, orcado: 0, aprovado: 0, em_execucao: 0, concluido: 0, nao_aplica: 0 } as Record<StatusPendencia, number>;
  for (const x of base.pendencias) porStatus[x.status]++;

  const categorias = [...new Set(base.pendencias.map((x) => x.categoria))];
  const porCategoria = categorias.map((categoria) => {
    const dela = p.filter((x) => x.categoria === categoria);
    const comValor = dela.filter((x) => contaNaSoma(x) && x.valorEstimado !== null);
    return { categoria, total: dela.length, abertos: dela.filter(aberta).length, concluidos: dela.filter((x) => x.status === "concluido").length, valor: comValor.length ? soma(comValor.map((x) => x.valorEstimado ?? 0)) : null };
  });

  const fornecedorOk = new Map(base.fornecedores.map((f) => [f.id, f.formalidadeOk]));
  const maquinas = base.propostas.filter((x) => x.bloco === "maquinas_altura" && x.decisao !== "substituido");
  const aguardando = maquinas.filter((x) => x.decisao === "pendente" || x.decisao === "em_negociacao");
  const aprovadas = maquinas.filter((x) => x.decisao === "aprovado");
  const carteiraMaquinas: CarteiraDePropostas = {
    propostas: maquinas.length,
    valor: soma(maquinas.map((x) => x.valorTotal)),
    aguardando: aguardando.length,
    aguardandoValor: soma(aguardando.map((x) => x.valorTotal)),
    aprovado: aprovadas.length,
    aprovadoValor: soma(aprovadas.map((x) => x.valorTotal)),
    vencidasAguardando: maquinas.filter((x) => propostaVencida(x, hojeISO)).length,
    semFormalidade: aguardando.filter((x) => x.fornecedorId && fornecedorOk.get(x.fornecedorId) === false).length,
  };

  const predial = p.filter((x) => x.categoria === "predio_investimento");
  const predialNaSoma = predial.filter(contaNaSoma);
  const b21 = base.pendencias.find((x) => x.categoria === "predio_investimento" && /responsabilidade/i.test(x.titulo ?? ""));
  const carteiraPredial: CarteiraPredial = {
    itens: predialNaSoma.length,
    valor: soma(predialNaSoma.map((x) => x.valorEstimado ?? 0)),
    semValor: predialNaSoma.filter((x) => x.valorEstimado === null).length,
    alternativasForaDaSoma: predial.filter((x) => x.alternativaDe).map((x) => `${x.codigo} (alternativa de ${x.alternativaDe})`),
    competencias: [...new Set(predialNaSoma.map((x) => mesAno(x.competenciaValor)).filter((x): x is string => !!x))],
    responsabilidadeIndefinida: !!b21 && aberta(b21),
  };

  const gruposSemOrcamento = base.equipamentos.filter((e) => e.grupo === "grupo_sem_orcamento");
  const hrns = abertas.map((x) => x.hrn).filter((h): h is number => h !== null);

  return {
    itensRastreaveis: p.length,
    abertos: abertas.length,
    concluidos: concluidas.length,
    emAndamento: p.filter((x) => x.status === "em_execucao").length,
    pctConclusao: p.length ? concluidas.length / p.length : null,
    riscoAltoAberto: abertas.filter((x) => x.classeRisco === "alto").length,
    maiorHrnAberto: hrns.length ? Math.max(...hrns) : null,
    vencidas: abertas.filter((x) => x.prazo && x.prazo < hojeISO).length,
    proximasEtapas: abertas.filter((x) => x.proximaEtapaEm && x.proximaEtapaEm >= hojeISO && x.proximaEtapaEm <= em30).length,
    etapasAtrasadas: abertas.filter((x) => x.proximaEtapaEm && x.proximaEtapaEm < hojeISO).length,
    porStatus,
    porCategoria,
    carteiraMaquinas,
    carteiraPredial,
    semOrcamento: { grupos: gruposSemOrcamento.length, unidades: soma(gruposSemOrcamento.map((e) => e.quantidade)) },
    orcamento: orcamentoDas(p, base),
    aprMaisAntigaMeses: (() => {
      const idades = base.equipamentos.map((e) => idadeDaApr(e, hojeISO)).filter((x): x is number => x !== null);
      return idades.length ? Math.max(...idades) : null;
    })(),
    prazosLegais12m: prazosProximos(base.obrigacoes, hojeISO, 365).length,
  };
}

export function orcamentoDas(rastreaveis: readonly Pendencia[], base: BaseNr): Kpis["orcamento"] {
  const cobertas = new Set<string>();
  for (const pr of base.propostas) for (const id of pr.pendenciaIds) cobertas.add(id);
  const comValorProprio = rastreaveis.filter((x) => x.valorEstimado !== null);
  const porProposta = rastreaveis.filter((x) => cobertas.has(x.id));
  const orcadas = rastreaveis.filter((x) => x.valorEstimado !== null || cobertas.has(x.id));
  const sem = rastreaveis.filter((x) => x.valorEstimado === null && !cobertas.has(x.id));
  const porCategoria = new Map<Categoria, number>();
  for (const x of sem) porCategoria.set(x.categoria, (porCategoria.get(x.categoria) ?? 0) + 1);
  return {
    total: rastreaveis.length,
    orcadas: orcadas.length,
    comValorProprio: comValorProprio.length,
    porProposta: porProposta.length,
    semOrcamento: sem.length,
    pct: rastreaveis.length > 0 ? orcadas.length / rastreaveis.length : null,
    faltaPorCategoria: [...porCategoria.entries()]
      .map(([categoria, quantas]) => ({ categoria, quantas }))
      .sort((a, b) => b.quantas - a.quantas),
  };
}

export function topRiscos(pendencias: readonly Pendencia[], n = 5): Pendencia[] {
  return pendencias.filter((p) => aberta(p) && p.hrn !== null).sort((a, b) => (b.hrn ?? 0) - (a.hrn ?? 0)).slice(0, n);
}

export function prazosProximos(obrigacoes: readonly ObrigacaoLegal[], hojeISO: string, dias: number): (ObrigacaoLegal & { diasRestantes: number })[] {
  const limite = new Date(`${hojeISO}T12:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + dias);
  const lim = limite.toISOString().slice(0, 10);
  return obrigacoes
    .filter((o) => o.aplicavel && o.prazo && o.status !== "concluido" && o.status !== "nao_aplica" && o.prazo <= lim)
    .map((o) => ({ ...o, diasRestantes: Math.round((new Date(`${o.prazo}T12:00:00Z`).getTime() - new Date(`${hojeISO}T12:00:00Z`).getTime()) / 86_400_000) }))
    .sort((a, b) => (a.prazo ?? "").localeCompare(b.prazo ?? ""));
}

export interface ResumoDoEquipamento {
  equipamento: Equipamento;
  cenarios: number;
  alto: number;
  significativo: number;
  atencao: number;
  documentosFaltando: number;
  itens: number;
  concluidos: number;
  pctAvanco: number | null;
  maiorHrn: number | null;
  orcado: number | null;

  proposta: Proposta | null;

  aprIdadeMeses: number | null;
}

export function resumoPorEquipamento(base: BaseNr, hojeISO: string): ResumoDoEquipamento[] {
  return base.equipamentos
    .map((e) => {
      const dele = base.pendencias.filter((p) => p.equipamentoId === e.id && p.status !== "nao_aplica");
      const cen = dele.filter((p) => p.categoria === "risco_maquina");
      const hrns = dele.map((p) => p.hrn).filter((h): h is number => h !== null);
      return {
        equipamento: e,
        cenarios: cen.length,
        alto: cen.filter((p) => p.classeRisco === "alto").length,
        significativo: cen.filter((p) => p.classeRisco === "significativo").length,
        atencao: cen.filter((p) => p.classeRisco === "atencao").length,
        documentosFaltando: dele.filter((p) => p.categoria === "documento_maquina").length,
        itens: dele.length,
        concluidos: dele.filter((p) => p.status === "concluido").length,
        pctAvanco: dele.length ? dele.filter((p) => p.status === "concluido").length / dele.length : null,
        maiorHrn: hrns.length ? Math.max(...hrns) : null,
        orcado: e.valorTotal,
        proposta: base.propostas.find((x) => x.equipamentoId === e.id) ?? null,

        aprIdadeMeses: e.aprEmitidaEm ? mesesEntre(e.aprEmitidaEm, hojeISO) : null,
      };
    })
    .sort((a, b) => (b.orcado ?? -1) - (a.orcado ?? -1) || (b.maiorHrn ?? 0) - (a.maiorHrn ?? 0));
}

export interface BlocoDeInvestimento {
  bloco: string;
  rotulos: string[];
  cronograma2023: number;
  estatistica2026: number;
  lancado: number;
  divergencia: number;
  conciliado: boolean;
}

export function seriesDeInvestimento(investimentos: readonly Investimento[]): { blocos: BlocoDeInvestimento[]; totais: { cronograma2023: number; estatistica2026: number; lancado: number; divergencia: number }; naoConciliados: number } {
  const porBloco = new Map<string, Investimento[]>();
  for (const i of investimentos) porBloco.set(i.bloco, [...(porBloco.get(i.bloco) ?? []), i]);
  const blocos = [...porBloco.entries()]
    .map(([bloco, xs]) => {
      const c = soma(xs.filter((x) => x.serie === "cronograma_2023").map((x) => x.valor));
      const e = soma(xs.filter((x) => x.serie === "estatistica_2026").map((x) => x.valor));
      return { bloco, rotulos: [...new Set(xs.map((x) => x.periodo))].sort(), cronograma2023: c, estatistica2026: e, lancado: soma(xs.filter((x) => x.serie === "lancamento").map((x) => x.valor)), divergencia: c - e, conciliado: xs.every((x) => x.conciliado) };
    })
    .sort((a, b) => a.bloco.localeCompare(b.bloco));
  const totais = { cronograma2023: soma(blocos.map((b) => b.cronograma2023)), estatistica2026: soma(blocos.map((b) => b.estatistica2026)), lancado: soma(blocos.map((b) => b.lancado)), divergencia: 0 };
  totais.divergencia = totais.cronograma2023 - totais.estatistica2026;
  return { blocos, totais, naoConciliados: blocos.filter((b) => !b.conciliado && Math.abs(b.divergencia) > 0.005).length };
}

export function impedimentoParaConcluir(depois: Pick<Pendencia, "status" | "concluidaEm" | "evidenciaUrl" | "observacao">): string | null {
  if (depois.status !== "concluido") return null;
  if (!depois.concluidaEm) return "Para concluir, informe a data em que foi concluída.";
  if (!depois.evidenciaUrl?.trim() && !depois.observacao?.trim()) return "Para concluir, registre a evidência (link do documento ou foto) ou, no mínimo, uma observação dizendo o que foi feito.";
  return null;
}

export function impedimentoParaNaoAplicar(depois: Pick<Pendencia, "status" | "observacao">): string | null {
  if (depois.status !== "nao_aplica") return null;
  if (!depois.observacao?.trim()) return "Para marcar como 'não se aplica', escreva o motivo na observação: o item sai de todos os totais.";
  return null;
}

export interface FiltroDePendencias {

  bloco: Bloco | "";
  categoria: Categoria | "";
  classe: ClasseRisco | "";
  status: StatusPendencia | "abertas" | "";
  equipamentoId: string;
  localId: string;
  responsavel: string;
  soVencidas: boolean;
  soComEtapa: boolean;

  soSemOrcamento: boolean;
  busca: string;
}

export const FILTRO_VAZIO: FiltroDePendencias = { bloco: "", categoria: "", classe: "", status: "abertas", equipamentoId: "", localId: "", responsavel: "", soVencidas: false, soComEtapa: false, soSemOrcamento: false, busca: "" };

const PESO_CRITICIDADE = { alto: 3, significativo: 2, atencao: 1 } as const;

export function ordenarPendencias(lista: readonly Pendencia[]): Pendencia[] {
  return [...lista].sort((a, b) => {
    const h = (b.hrn ?? -1) - (a.hrn ?? -1);
    if (h !== 0) return h;
    const c = (b.criticidade ? PESO_CRITICIDADE[b.criticidade] : 0) - (a.criticidade ? PESO_CRITICIDADE[a.criticidade] : 0);
    if (c !== 0) return c;
    return (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999") || a.codigo.localeCompare(b.codigo);
  });
}

export function filtrarPendencias(base: BaseNr, f: FiltroDePendencias, hojeISO: string): Pendencia[] {
  const termo = f.busca.trim().toLowerCase();
  const nomeDoEquip = new Map(base.equipamentos.map((e) => [e.id, `${e.nome} ${e.tag ?? ""} ${e.setor ?? ""}`.toLowerCase()]));

  const cobertas = new Set<string>();
  for (const pr of base.propostas) for (const id of pr.pendenciaIds) cobertas.add(id);
  return ordenarPendencias(
    base.pendencias.filter((p) => {
      if (f.soSemOrcamento && (p.valorEstimado !== null || cobertas.has(p.id))) return false;
      if (f.bloco && blocoDaPendencia(p) !== f.bloco) return false;
      if (f.categoria && p.categoria !== f.categoria) return false;
      if (f.classe && p.classeRisco !== f.classe) return false;
      if (f.status === "abertas" ? !aberta(p) : f.status && p.status !== f.status) return false;
      if (f.equipamentoId && p.equipamentoId !== f.equipamentoId) return false;
      if (f.localId && p.localId !== f.localId) return false;
      if (f.responsavel && (p.responsavel ?? "").toLowerCase() !== f.responsavel.toLowerCase()) return false;
      if (f.soVencidas && !(p.prazo && p.prazo < hojeISO && aberta(p))) return false;
      if (f.soComEtapa && !p.proximaEtapaEm) return false;
      if (termo) {
        const alvo = `${p.codigo} ${p.titulo} ${p.descricaoRisco ?? ""} ${p.acaoProposta ?? ""} ${p.normas.join(" ")} ${p.responsavel ?? ""} ${p.equipamentoId ? nomeDoEquip.get(p.equipamentoId) ?? "" : ""}`.toLowerCase();
        if (!alvo.includes(termo)) return false;
      }
      return true;
    })
  );
}

export function pendenciasDaProposta(p: Proposta, base: BaseNr): Pendencia[] {
  const ids = new Set(p.pendenciaIds);
  return base.pendencias.filter((x) => ids.has(x.id));
}
export function propostasDaPendencia(p: Pendencia, base: BaseNr): Proposta[] {
  return base.propostas.filter((x) => x.pendenciaIds.includes(p.id));
}

export type Bloco = "maquinas" | "predial" | "normas";

export const BLOCOS: { id: Bloco; rotulo: string; quemExecuta: string; explica: string; categorias: Categoria[] }[] = [
  {
    id: "maquinas",
    rotulo: "Máquinas",
    quemExecuta: "engenharia e manutenção",
    explica: "Os cenários de risco das APRs (com HRN), os documentos que cada máquina não tem, e os grupos de equipamento ainda sem orçamento.",
    categorias: ["risco_maquina", "documento_maquina", "equipamento_sem_orcamento"],
  },
  {
    id: "predial",
    rotulo: "Prédio",
    quemExecuta: "obra, e o proprietário do imóvel",
    explica: "O investimento predial levantado em nov/2023, a lista de verificação predial e o trabalho em altura (linhas de vida, escadas).",
    categorias: ["predio_investimento", "predio_verificacao", "trabalho_altura"],
  },
  {
    id: "normas",
    rotulo: "NRs",
    quemExecuta: "SESMT, RH e qualidade",
    explica: "O que a norma exige do parque inteiro e não é de uma máquina nem de uma obra: CLP de segurança, sinalização, capacitação, procedimentos, revalidações. Aqui também entram as obrigações legais com prazo e os documentos a levantar.",
    categorias: ["sistema_programa"],
  },
];

const BLOCO_DA_CATEGORIA: Record<Categoria, Bloco> = Object.fromEntries(
  BLOCOS.flatMap((b) => b.categorias.map((c) => [c, b.id]))
) as Record<Categoria, Bloco>;

export function blocoDaPendencia(p: Pick<Pendencia, "categoria">): Bloco {
  return BLOCO_DA_CATEGORIA[p.categoria];
}

// Pendência de trabalho em altura que é a mesma obra de um item predial: código → códigos espelhados.
// Na base fictícia não há espelhos; a regra existe para não somar a mesma obra duas vezes.
export const ESPELHOS_ALTURA_PREDIAL: Readonly<Record<string, readonly string[]>> = {};

export function ehEspelhoDoPredial(p: Pick<Pendencia, "codigo">, base: BaseNr): boolean {
  const espelhados = ESPELHOS_ALTURA_PREDIAL[p.codigo];
  if (!espelhados) return false;
  const codigos = new Set(base.pendencias.map((x) => x.codigo));
  return espelhados.every((c) => codigos.has(c));
}

export interface ResumoDoBloco {
  bloco: Bloco;

  total: number;
  abertas: number;
  concluidas: number;
  emExecucao: number;

  porStatus: Record<StatusPendencia, number>;

  naoSeAplica: number;

  riscoAlto: number;

  comOrcamento: number;
  semOrcamento: number;

  semOrcamentoLista: Pendencia[];

  valorPropostaFormal: number;
  valorEstimativaInterna: number;

  espelhosForaDaSoma: string[];
  alternativasForaDaSoma: string[];

  propostas: { quantidade: number; valor: number; aguardando: number; aguardandoValor: number };
  porCategoria: { categoria: Categoria; total: number; abertas: number; comOrcamento: number; semOrcamento: number }[];
}

export function blocoDaProposta(pr: Proposta, base: BaseNr): Bloco {
  const cobertas = pendenciasDaProposta(pr, base);
  if (cobertas.length) {
    const contagem = new Map<Bloco, number>();
    for (const c of cobertas) contagem.set(blocoDaPendencia(c), (contagem.get(blocoDaPendencia(c)) ?? 0) + 1);
    return [...contagem.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  if (pr.equipamentoId) return "maquinas";
  return pr.bloco === "predial" ? "predial" : "maquinas";
}

export function visaoGeral(base: BaseNr): ResumoDoBloco[] {
  const rastreaveis = base.pendencias.filter((x) => x.status !== "nao_aplica");
  const cobertas = new Set<string>();
  for (const pr of base.propostas) for (const id of pr.pendenciaIds) cobertas.add(id);
  const temOrcamento = (x: Pendencia) => x.valorEstimado !== null || cobertas.has(x.id);
  const vivas = base.propostas.filter((x) => x.decisao !== "substituido");

  return BLOCOS.map(({ id: bloco, categorias }) => {
    const dele = rastreaveis.filter((x) => blocoDaPendencia(x) === bloco);
    const abertas = dele.filter(aberta);
    const porStatus = { pendente: 0, orcado: 0, aprovado: 0, em_execucao: 0, concluido: 0, nao_aplica: 0 } as Record<StatusPendencia, number>;
    for (const x of dele) porStatus[x.status]++;
    const naSoma = dele.filter((x) => contaNaSoma(x) && !ehEspelhoDoPredial(x, base));
    const dasPropostas = vivas.filter((pr) => blocoDaProposta(pr, base) === bloco);
    const aguardando = dasPropostas.filter((pr) => pr.decisao === "pendente" || pr.decisao === "em_negociacao");
    return {
      bloco,
      total: dele.length,
      abertas: abertas.length,
      concluidas: dele.filter((x) => x.status === "concluido").length,
      emExecucao: dele.filter((x) => x.status === "em_execucao").length,
      porStatus,
      naoSeAplica: base.pendencias.filter((x) => x.status === "nao_aplica" && blocoDaPendencia(x) === bloco).length,
      riscoAlto: abertas.filter((x) => x.classeRisco === "alto").length,
      comOrcamento: dele.filter(temOrcamento).length,
      semOrcamento: dele.filter((x) => !temOrcamento(x)).length,
      semOrcamentoLista: ordenarPendencias(abertas.filter((x) => !temOrcamento(x))),
      valorPropostaFormal: soma(naSoma.filter((x) => x.origemValor === "proposta_formal").map((x) => x.valorEstimado ?? 0)),
      valorEstimativaInterna: soma(naSoma.filter((x) => x.origemValor === "estimativa_interna").map((x) => x.valorEstimado ?? 0)),
      espelhosForaDaSoma: dele.filter((x) => ehEspelhoDoPredial(x, base)).map((x) => x.codigo),
      alternativasForaDaSoma: dele.filter((x) => x.alternativaDe).map((x) => x.codigo),
      propostas: {
        quantidade: dasPropostas.length,
        valor: soma(dasPropostas.map((pr) => pr.valorTotal)),
        aguardando: aguardando.length,
        aguardandoValor: soma(aguardando.map((pr) => pr.valorTotal)),
      },
      porCategoria: categorias
        .map((categoria) => {
          const dc = dele.filter((x) => x.categoria === categoria);
          return { categoria, total: dc.length, abertas: dc.filter(aberta).length, comOrcamento: dc.filter(temOrcamento).length, semOrcamento: dc.filter((x) => !temOrcamento(x)).length };
        })
        .filter((c) => c.total > 0),
    };
  });
}

export function criticidadeDoGrau(grau: number): Criticidade {
  if (!Number.isInteger(grau) || grau < 1 || grau > 5) throw new Error(`Grau de risco fora da matriz do laudo (1 a 5): ${grau}`);
  if (grau >= 4) return "alto";
  if (grau === 3) return "significativo";
  return "atencao";
}

export interface PautaDaReuniao {
  decidir: Proposta[];
  darDono: Pendencia[];
  cobrar: (Pendencia & { quando: string; motivo: "etapa" | "prazo" })[];
  prazosLegais: (ObrigacaoLegal & { diasRestantes: number })[];
  feitoHoje: BaseNr["historico"];
}

export function pautaDaReuniao(base: BaseNr, hojeISO: string, diasDeCobranca = 30): PautaDaReuniao {
  const limite = new Date(`${hojeISO}T12:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + diasDeCobranca);
  const lim = limite.toISOString().slice(0, 10);
  const decidir = base.propostas
    .filter((p) => p.decisao === "pendente" || p.decisao === "em_negociacao")
    .sort((a, b) => Number(propostaVencida(b, hojeISO)) - Number(propostaVencida(a, hojeISO)) || b.valorTotal - a.valorTotal);
  const alto = (p: Pendencia) => p.classeRisco === "alto";
  const darDono = base.pendencias
    .filter((p) => aberta(p) && alto(p) && (!p.responsavel || !p.prazo))
    .sort((a, b) => (b.hrn ?? 0) - (a.hrn ?? 0) || a.codigo.localeCompare(b.codigo));
  const cobrar = base.pendencias
    .filter(aberta)
    .flatMap((p) => {
      const datas: { quando: string; motivo: "etapa" | "prazo" }[] = [];
      if (p.proximaEtapaEm && p.proximaEtapaEm <= lim) datas.push({ quando: p.proximaEtapaEm, motivo: "etapa" });
      if (p.prazo && p.prazo <= lim) datas.push({ quando: p.prazo, motivo: "prazo" });
      if (!datas.length) return [];
      const primeira = datas.sort((a, b) => a.quando.localeCompare(b.quando))[0];
      return [{ ...p, ...primeira }];
    })
    .sort((a, b) => a.quando.localeCompare(b.quando));
  const feitoHoje = base.historico.filter((h) => new Date(h.quando).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) === hojeISO);
  return { decidir, darDono, cobrar, prazosLegais: prazosProximos(base.obrigacoes, hojeISO, 365), feitoHoje };
}

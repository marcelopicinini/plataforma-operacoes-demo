import type { ChamadoVivo } from "./chamadoVivo";
import { nomesDoChamado } from "./chamadoVivo";
import { ehPreventiva } from "./tipo";

export type ChavePeriodo = "d7" | "d30" | "mes" | "d90" | "tudo";

export const PERIODOS: { chave: ChavePeriodo; rotulo: string; ajuda: string }[] = [
  { chave: "d7", rotulo: "7 dias", ajuda: "desde a semana passada" },
  { chave: "d30", rotulo: "30 dias", ajuda: "os últimos 30 dias corridos" },
  { chave: "mes", rotulo: "Este mês", ajuda: "do dia 1º até hoje" },
  { chave: "d90", rotulo: "90 dias", ajuda: "o trimestre corrido" },
  { chave: "tudo", rotulo: "Tudo", ajuda: "todo o histórico disponível" },
];

export interface Janela {

  de: Date | null;

  ate: Date;
  rotulo: string;
}

export function janelaDoPeriodo(chave: ChavePeriodo, agora: Date): Janela {
  const rotulo = PERIODOS.find((p) => p.chave === chave)?.rotulo ?? "Tudo";
  if (chave === "tudo") return { de: null, ate: agora, rotulo };
  if (chave === "mes") {
    return { de: new Date(agora.getFullYear(), agora.getMonth(), 1), ate: agora, rotulo };
  }
  const dias = Number(chave.slice(1));

  const de = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - (dias - 1));
  return { de, ate: agora, rotulo };
}

export function entregueEm(c: ChamadoVivo): Date | null {
  if (c.estado !== "concluido") return null;
  return dataDaEntrega(c.realizadoEm, c.fechadoEm);
}

export function dataDaEntrega<T>(realizado: T | null | undefined, fechado: T | null | undefined): T | null {
  return realizado ?? fechado ?? null;
}

export function entregueNaJanela(c: ChamadoVivo, j: Janela): boolean {
  const d = entregueEm(c);
  if (!d) return false;
  if (j.de && d < j.de) return false;
  return d <= j.ate;
}

export interface EntregaDaPessoa {
  tecnico: string;

  concluidos: number;

  preventivas: number;

  corretivas: number;

  horas: number;
  comHoras: number;
}

export interface EntregaDoPeriodo {
  janela: Janela;

  total: number;
  preventivas: number;
  corretivas: number;

  porPessoa: EntregaDaPessoa[];

  concluidosSemData: number;
}

function agregarPorPessoa(naJanela: readonly ChamadoVivo[]): EntregaDaPessoa[] {
  const porNome = new Map<string, EntregaDaPessoa>();
  for (const c of naJanela) {
    const preventiva = ehPreventiva(c.tipo);

    const nomes = nomesDoChamado(c);
    for (const nome of nomes.length > 0 ? nomes : ["(sem técnico)"]) {
      const a =
        porNome.get(nome) ??
        { tecnico: nome, concluidos: 0, preventivas: 0, corretivas: 0, horas: 0, comHoras: 0 };
      a.concluidos += 1;
      if (preventiva) a.preventivas += 1;
      else a.corretivas += 1;
      if (c.horasTrabalhadas !== null) {
        a.horas += c.horasTrabalhadas;
        a.comHoras += 1;
      }
      porNome.set(nome, a);
    }
  }
  return [...porNome.values()].sort((a, b) => b.concluidos - a.concluidos);
}

export function entregaDoPeriodo(
  chamados: readonly ChamadoVivo[],
  chave: ChavePeriodo,
  agora: Date
): EntregaDoPeriodo {
  const janela = janelaDoPeriodo(chave, agora);
  const naJanela = chamados.filter((c) => entregueNaJanela(c, janela));
  const preventivas = naJanela.filter((c) => ehPreventiva(c.tipo)).length;
  return {
    janela,
    total: naJanela.length,
    preventivas,
    corretivas: naJanela.length - preventivas,
    porPessoa: agregarPorPessoa(naJanela),
    concluidosSemData: chamados.filter((c) => c.estado === "concluido" && !entregueEm(c)).length,
  };
}

export function entregaAnterior(
  chamados: readonly ChamadoVivo[],
  chave: ChavePeriodo,
  agora: Date
): EntregaDoPeriodo | null {
  if (chave === "tudo") return null;
  const atual = janelaDoPeriodo(chave, agora);
  if (!atual.de) return null;
  const duracao = atual.ate.getTime() - atual.de.getTime();
  const anterior: Janela = {
    de: new Date(atual.de.getTime() - duracao),
    ate: new Date(atual.de.getTime() - 1),
    rotulo: `${atual.rotulo} anterior`,
  };
  const naJanela = chamados.filter((c) => entregueNaJanela(c, anterior));
  const preventivas = naJanela.filter((c) => ehPreventiva(c.tipo)).length;
  return {
    janela: anterior,
    total: naJanela.length,
    preventivas,
    corretivas: naJanela.length - preventivas,
    porPessoa: agregarPorPessoa(naJanela),

    concluidosSemData: 0,
  };
}

export interface MesDaEntrega {

  chave: string;
  rotulo: string;

  saiu: number;

  entrou: number;

  porPessoa: EntregaDaPessoa[];

  parcial: boolean;
}

export function entregaMensal(
  chamados: readonly ChamadoVivo[],
  meses: number,
  agora: Date
): MesDaEntrega[] {
  const corretivas = chamados.filter((c) => !ehPreventiva(c.tipo));
  const saida: MesDaEntrega[] = [];

  for (let i = meses - 1; i >= 0; i--) {
    const inicio = new Date(agora.getFullYear(), agora.getMonth() - i, 1);
    const fim = new Date(agora.getFullYear(), agora.getMonth() - i + 1, 0, 23, 59, 59);
    const chave = `${inicio.getFullYear()}-${String(inicio.getMonth() + 1).padStart(2, "0")}`;
    const janela: Janela = { de: inicio, ate: fim, rotulo: chave };

    const concluidos = corretivas.filter((c) => entregueNaJanela(c, janela));
    const abertos = corretivas.filter(
      (c) => c.abertoEm !== null && c.abertoEm >= inicio && c.abertoEm <= fim
    );

    saida.push({
      chave,
      rotulo: inicio.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
      saiu: concluidos.length,
      entrou: abertos.length,
      porPessoa: agregarPorPessoa(concluidos),

      parcial: i === 0 || fim > agora,
    });
  }
  return saida;
}

export interface Procedencia {
  totalDeChamados: number;
  concluidos: number;
  concluidosComData: number;
  concluidosSemData: number;

  donosSemData: { tecnico: string; quantos: number }[];

  semDataQuePreventiva: number;

  corretivasVivas: number;
  preventivasVivas: number;

  comHoras: number;

  comCusto: number;
}

export function procedencia(chamados: readonly ChamadoVivo[]): Procedencia {
  const concluidos = chamados.filter((c) => c.estado === "concluido");
  const semData = concluidos.filter((c) => !entregueEm(c));

  const donos = new Map<string, number>();
  for (const c of semData) {
    const nomes = nomesDoChamado(c);
    for (const n of nomes.length > 0 ? nomes : ["(sem nome)"]) {
      donos.set(n, (donos.get(n) ?? 0) + 1);
    }
  }

  const vivos = chamados.filter((c) =>
    ["aberto", "em_andamento", "aguardando_peca", "aguardando_fornecedor"].includes(c.estado)
  );

  return {
    totalDeChamados: chamados.length,
    concluidos: concluidos.length,
    concluidosComData: concluidos.length - semData.length,
    concluidosSemData: semData.length,
    donosSemData: [...donos.entries()]
      .map(([tecnico, quantos]) => ({ tecnico, quantos }))
      .sort((a, b) => b.quantos - a.quantos),
    semDataQuePreventiva: semData.filter((c) => ehPreventiva(c.tipo)).length,
    corretivasVivas: vivos.filter((c) => !ehPreventiva(c.tipo)).length,
    preventivasVivas: vivos.filter((c) => ehPreventiva(c.tipo)).length,
    comHoras: concluidos.filter((c) => c.horasTrabalhadas !== null).length,
    comCusto: chamados.filter((c) => (c.custoEstimado ?? 0) > 0).length,
  };
}

export function diasAteEntregar(
  chamados: readonly ChamadoVivo[]
): { mediana: number; amostra: number } | null {
  const dias = chamados
    .map((c) => {
      const fim = entregueEm(c);
      if (!fim || !c.abertoEm) return null;
      return Math.max(0, Math.round((fim.getTime() - c.abertoEm.getTime()) / 86_400_000));
    })
    .filter((d): d is number => d !== null)
    .sort((a, b) => a - b);
  if (dias.length === 0) return null;
  return { mediana: dias[Math.floor(dias.length / 2)], amostra: dias.length };
}

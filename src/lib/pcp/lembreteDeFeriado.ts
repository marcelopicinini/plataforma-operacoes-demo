import type { Pendencia } from "@/lib/pendencias/tipos";

export const DIAS_DE_ANTECEDENCIA_DO_LEMBRETE = 21;

export const DIAS_PARA_URGENTE = 7;

export const TIPO_DO_AVISO_DE_FERIADO = "pcp.feriado_sem_decisao";

export const CAMINHO_DA_PARADA = "/pcp/sequenciar";

export function caminhoDaParadaDoDia(dia: string): string {
  return `${CAMINHO_DA_PARADA}?parada=${dia}`;
}

export interface DiaDoCalendario {

  dia: string;
  nome: string;
}

export interface EntradaDoLembrete {

  hoje: string;

  feriados: readonly DiaDoCalendario[];

  diasComParada: Iterable<string>;

  diasTrabalhados: Iterable<string>;

  rodaNoSabado: boolean;

  rodaNoDomingo: boolean;

  janelaDias?: number;
}

export interface LembreteDeFeriado {

  dia: string;

  nome: string;

  diaDaSemana: string;

  faltamDias: number;
  urgencia: "agora" | "esta_semana";

  fimDeSemana: boolean;

  texto: string;
}

const DIA_MS = 86_400_000;
const NOMES_DA_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function msDoDia(dia: string): number {
  return Date.parse(`${dia.slice(0, 10)}T12:00:00Z`);
}

export function diaDaSemanaDe(dia: string): number {
  const ms = msDoDia(dia);
  return Number.isNaN(ms) ? Number.NaN : new Date(ms).getUTCDay();
}

export function diasEntre(de: string, ate: string): number {
  return Math.round((msDoDia(ate) - msDoDia(de)) / DIA_MS);
}

export function diaEMes(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

export function rotuloDoFeriado(nome: string): string {
  const n = nome.trim();
  if (!n) return "Feriado";
  if (/^(feriado|parada|f[ée]rias|recesso|ponto facultativo)/i.test(n)) return n.charAt(0).toUpperCase() + n.slice(1);
  return `Feriado de ${n}`;
}

export function textoDoLembrete(nome: string, dia: string): string {
  const dow = diaDaSemanaDe(dia);
  const semana = Number.isNaN(dow) ? "" : ` (${NOMES_DA_SEMANA[dow]})`;
  return `${rotuloDoFeriado(nome)} em ${diaEMes(dia)}${semana}: marque a parada de fábrica ou confirme que a fábrica vai trabalhar`;
}

export function lembretesDeFeriado(e: EntradaDoLembrete): LembreteDeFeriado[] {
  const janela = Math.max(0, Math.floor(e.janelaDias ?? DIAS_DE_ANTECEDENCIA_DO_LEMBRETE));
  const hoje = e.hoje.slice(0, 10);
  const comParada = new Set([...e.diasComParada].map((d) => String(d).slice(0, 10)));
  const trabalhados = new Set([...e.diasTrabalhados].map((d) => String(d).slice(0, 10)));

  const nomesPorDia = new Map<string, string[]>();
  for (const f of e.feriados) {
    const dia = String(f.dia).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) continue;
    const lista = nomesPorDia.get(dia) ?? [];
    const nome = String(f.nome ?? "").trim();
    if (nome && !lista.some((x) => x.toLowerCase() === nome.toLowerCase())) lista.push(nome);
    nomesPorDia.set(dia, lista);
  }

  const saida: LembreteDeFeriado[] = [];
  for (const [dia, nomes] of nomesPorDia) {
    const faltam = diasEntre(hoje, dia);
    if (Number.isNaN(faltam) || faltam < 0 || faltam > janela) continue;
    const dow = diaDaSemanaDe(dia);
    const fimDeSemana = dow === 0 || dow === 6;
    if (dow === 6 && !e.rodaNoSabado) continue;
    if (dow === 0 && !e.rodaNoDomingo) continue;
    if (comParada.has(dia) || trabalhados.has(dia)) continue;
    const nome = nomes.join(" e ") || "Feriado";
    saida.push({
      dia,
      nome,
      diaDaSemana: NOMES_DA_SEMANA[dow],
      faltamDias: faltam,
      urgencia: faltam <= DIAS_PARA_URGENTE ? "agora" : "esta_semana",
      fimDeSemana,
      texto: textoDoLembrete(nome, dia),
    });
  }
  return saida.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
}

export function quantoFalta(faltamDias: number): string {
  if (faltamDias <= 0) return "é hoje";
  if (faltamDias === 1) return "é amanhã";
  return `faltam ${faltamDias} dias`;
}

export function pendenciasDeFeriado(lembretes: readonly LembreteDeFeriado[]): Pendencia[] {
  return lembretes.map((l) => ({
    id: `pcp:feriado:${l.dia}`,
    verbo: "Marcar a parada de fábrica ou confirmar o trabalho em",
    alvo: `${rotuloDoFeriado(l.nome).replace(/^Feriado de /, "")}, ${diaEMes(l.dia)} (${l.diaDaSemana})`,
    detalhe:
      `${quantoFalta(l.faltamDias)}. O feriado do calendário não para as máquinas sozinho: ` +
      "até alguém marcar a parada, o plano conta este dia como dia de trabalho." +
      (l.fimDeSemana ? ` Só pesa para as máquinas que rodam ${l.diaDaSemana}.` : ""),
    urgencia: l.urgencia,
    dias: null,
    modulo: "pcp",
    link: caminhoDaParadaDoDia(l.dia),
    peso: 1000 - l.faltamDias,
  }));
}

export function textoDoAvisoDeFeriado(l: LembreteDeFeriado): { titulo: string; texto: string } {
  return {
    titulo: `${rotuloDoFeriado(l.nome)} em ${diaEMes(l.dia)} (${l.diaDaSemana}) sem decisão de parada`,
    texto:
      `${l.texto}. ${quantoFalta(l.faltamDias).replace(/^./, (c) => c.toUpperCase())}. ` +
      "O feriado do calendário não para as máquinas sozinho: até alguém marcar a parada de fábrica, " +
      "o plano e as datas das OPs contam este dia como dia de trabalho. Se a fábrica vai trabalhar " +
      "(feriado trocado de data), registre isso no Sequenciar e o lembrete se cala.",
  };
}

export function fimDeSemanaQueRoda(
  linhas: readonly { sabado_inicio?: unknown; sabado_fim?: unknown; domingo_inicio?: unknown; domingo_fim?: unknown }[]
): { sabado: boolean; domingo: boolean } {
  return {
    sabado: linhas.some((r) => !!r.sabado_inicio && !!r.sabado_fim),
    domingo: linhas.some((r) => !!r.domingo_inicio && !!r.domingo_fim),
  };
}

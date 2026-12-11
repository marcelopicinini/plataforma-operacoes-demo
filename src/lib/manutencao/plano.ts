export const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
] as const;

export interface TarefaPlano {
  id?: string;
  setor: string;
  maquina: string;
  componente: string;
  servico: string;
  meses: number[];

  horasIntervalo: number | null;
  ativo: boolean;
}

export function frequenciaDe(meses: number[]): string {
  const ns = [...new Set(meses)].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b);
  if (ns.length === 0) return "Sem mês definido";
  if (ns.length === 1) return "Anual";
  if (ns.length === 12) return "Mensal";

  const passos = ns.map((m, i) =>
    i + 1 < ns.length ? ns[i + 1] - m : 12 - m + ns[0]
  );
  const regular = passos.every((p) => p === passos[0]);
  if (!regular) return `${ns.length}x no ano`;

  const NOME: Record<number, string> = {
    1: "Mensal",
    2: "Bimestral",
    3: "Trimestral",
    4: "Quadrimestral",
    6: "Semestral",
    12: "Anual",
  };
  return NOME[passos[0]] ?? `A cada ${passos[0]} meses`;
}

export function tarefasDoMes(
  tarefas: TarefaPlano[],
  mes: number,
  horasPorMaquina: Map<string, number> = new Map(),
  horasNaUltimaExecucao: Map<string, number> = new Map()
): { tarefa: TarefaPlano; motivo: "calendario" | "horas" | "ambos" }[] {
  const saida: { tarefa: TarefaPlano; motivo: "calendario" | "horas" | "ambos" }[] = [];

  for (const t of tarefas) {
    if (!t.ativo) continue;

    const porCalendario = t.meses.includes(mes);
    const porHoras = vencePorHoras(t, horasPorMaquina, horasNaUltimaExecucao);
    if (!porCalendario && !porHoras) continue;

    saida.push({
      tarefa: t,
      motivo: porCalendario && porHoras ? "ambos" : porCalendario ? "calendario" : "horas",
    });
  }
  return saida;
}

export function vencePorHoras(
  t: TarefaPlano,
  horasPorMaquina: Map<string, number>,
  horasNaUltimaExecucao: Map<string, number>
): boolean {
  if (!t.horasIntervalo) return false;
  const atual = horasPorMaquina.get(chaveMaquina(t.maquina));
  if (atual === undefined) return false;
  const desde = horasNaUltimaExecucao.get(chaveTarefa(t)) ?? 0;
  return atual - desde >= t.horasIntervalo;
}

export function horasAteVencer(
  t: TarefaPlano,
  horasPorMaquina: Map<string, number>,
  horasNaUltimaExecucao: Map<string, number>
): number | null {
  if (!t.horasIntervalo) return null;
  const atual = horasPorMaquina.get(chaveMaquina(t.maquina));
  if (atual === undefined) return null;
  const desde = horasNaUltimaExecucao.get(chaveTarefa(t)) ?? 0;
  return t.horasIntervalo - (atual - desde);
}

export function chaveMaquina(nome: string): string {
  return (nome ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function chaveTarefa(t: { maquina: string; componente: string }): string {
  return `${chaveMaquina(t.maquina)}::${chaveMaquina(t.componente)}`;
}

export function tituloDoChamado(t: TarefaPlano, mes: number): string {
  return `${t.maquina} - ${t.componente} - ${MESES[mes - 1]}`;
}

import { chaveMaquina, chaveTarefa, type TarefaPlano } from "./plano";

export interface LeituraDoHorimetro {
  maquina: string;
  ano: number;
  mes: number;
  horas: number | string;
}

export interface ExecucaoDoPlano {
  plano_id: string | null;
  plano_ids?: string[] | null;

  realizado_em: string | null;
  plano_ano?: number | null;
  plano_mes?: number | null;
}

const indiceDoMes = (ano: number, mes: number): number => ano * 12 + (mes - 1);

export function mesDaExecucao(e: ExecucaoDoPlano): number | null {
  const m = /^(\d{4})-(\d{2})/.exec(String(e.realizado_em ?? ""));
  if (m) return indiceDoMes(Number(m[1]), Number(m[2]));
  const ano = Number(e.plano_ano);
  const mes = Number(e.plano_mes);
  if (Number.isInteger(ano) && ano > 0 && Number.isInteger(mes) && mes >= 1 && mes <= 12) return indiceDoMes(ano, mes);
  return null;
}

export function horasNaUltimaExecucao(
  tarefas: readonly Pick<TarefaPlano, "id" | "maquina" | "componente">[],
  feitas: readonly ExecucaoDoPlano[],
  leituras: readonly LeituraDoHorimetro[]
): Map<string, number> {

  const porMaquina = new Map<string, { mes: number; horas: number }[]>();
  for (const l of leituras) {
    const horas = Number(l.horas);
    const ano = Number(l.ano);
    const mes = Number(l.mes);
    if (!Number.isFinite(horas) || !Number.isInteger(ano) || !Number.isInteger(mes)) continue;
    const k = chaveMaquina(l.maquina);
    if (!porMaquina.has(k)) porMaquina.set(k, []);
    porMaquina.get(k)!.push({ mes: indiceDoMes(ano, mes), horas });
  }
  for (const lista of porMaquina.values()) lista.sort((a, b) => a.mes - b.mes);

  const tarefaPorId = new Map(tarefas.map((t) => [t.id, t]));

  const ultima = new Map<string, { tarefa: Pick<TarefaPlano, "maquina" | "componente">; mes: number | null }>();
  for (const f of feitas) {
    const ids = new Set<string>([...(f.plano_id ? [f.plano_id] : []), ...(f.plano_ids ?? [])]);
    const mes = mesDaExecucao(f);
    for (const id of ids) {
      const t = tarefaPorId.get(id);
      if (!t) continue;
      const k = chaveTarefa(t);
      const atual = ultima.get(k);
      if (!atual || (mes !== null && (atual.mes === null || mes > atual.mes))) ultima.set(k, { tarefa: t, mes });
    }
  }

  const saida = new Map<string, number>();
  for (const [k, { tarefa, mes }] of ultima) {
    const lista = porMaquina.get(chaveMaquina(tarefa.maquina));
    if (!lista?.length) continue;
    let horas: number;
    if (mes === null) {
      horas = lista[lista.length - 1].horas;
    } else {
      const ateOMes = lista.filter((l) => l.mes <= mes);
      horas = ateOMes.length ? ateOMes[ateOMes.length - 1].horas : lista[0].horas;
    }
    saida.set(k, horas);
  }
  return saida;
}

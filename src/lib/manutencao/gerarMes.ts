import { MESES, tarefasDoMes, type TarefaPlano } from "./plano";
import { INICIO_DO_REGISTRO_NA_PLATAFORMA } from "./preventivaPresumida";

export const A_PARTIR_DE = {
  ano: Number(INICIO_DO_REGISTRO_NA_PLATAFORMA.slice(0, 4)),
  mes: Number(INICIO_DO_REGISTRO_NA_PLATAFORMA.slice(5, 7)),
};

export function antesDaVirada(ano: number, mes: number): boolean {
  return ano * 12 + mes < A_PARTIR_DE.ano * 12 + A_PARTIR_DE.mes;
}

export interface ChamadoAGerar {
  plano_id: string;

  plano_ids: string[];
  plano_ano: number;
  plano_mes: number;
  origem: "plataforma";
  solicitante: string;
  setor: string | null;
  local: string;
  descricao: string;
  urgencia: string;
  tipo: string;
  estado: string;
  aberto_em: string;
}

export interface PlanoDoMes {
  gerar: ChamadoAGerar[];

  jaExistiam: number;

  porHoras: number;

  antesDaVirada: boolean;

  agrupadas: number;
}

export function chamadosDoMes(
  tarefas: TarefaPlano[],
  ano: number,
  mes: number,
  jaGerados: Set<string>,
  horasPorMaquina: Map<string, number> = new Map(),
  horasNaUltimaExecucao: Map<string, number> = new Map(),
  agoraISO: string = new Date().toISOString(),

  agrupar: boolean = false
): PlanoDoMes {

  if (antesDaVirada(ano, mes)) {
    return { gerar: [], jaExistiam: 0, porHoras: 0, antesDaVirada: true, agrupadas: 0 };
  }

  const vencidas = tarefasDoMes(tarefas, mes, horasPorMaquina, horasNaUltimaExecucao);

  const pendentes: { tarefa: TarefaPlano; motivo: "calendario" | "horas" | "ambos" }[] = [];
  let jaExistiam = 0;
  let porHoras = 0;

  for (const { tarefa, motivo } of vencidas) {
    if (!tarefa.id) continue;
    if (jaGerados.has(tarefa.id)) {
      jaExistiam++;
      continue;
    }
    if (motivo === "horas") porHoras++;
    pendentes.push({ tarefa, motivo });
  }

  const porMaquina = new Map<string, { tarefa: TarefaPlano; motivo: "calendario" | "horas" | "ambos" }[]>();
  for (const p of pendentes) {

    const chave = agrupar ? p.tarefa.maquina : p.tarefa.id!;
    if (!porMaquina.has(chave)) porMaquina.set(chave, []);
    porMaquina.get(chave)!.push(p);
  }

  const gerar: ChamadoAGerar[] = [];
  let agrupadas = 0;

  for (const doGrupo of porMaquina.values()) {
    const primeira = doGrupo[0].tarefa;
    if (doGrupo.length > 1) agrupadas += doGrupo.length - 1;

    gerar.push({

      plano_id: primeira.id!,
      plano_ids: doGrupo.map((d) => d.tarefa.id!),
      plano_ano: ano,
      plano_mes: mes,
      origem: "plataforma",

      solicitante: `Preventiva ${MESES[mes - 1]}/${ano}`,

      setor: doGrupo.find((d) => d.tarefa.setor)?.tarefa.setor || null,
      local: primeira.maquina,
      descricao:
        doGrupo.length === 1
          ? descricaoDe(primeira, doGrupo[0].motivo)
          : descricaoAgrupada(doGrupo),
      urgencia: "Baixa",
      tipo: "Preventiva",
      estado: "aberto",
      aberto_em: agoraISO,
    });
  }

  return { gerar, jaExistiam, porHoras, antesDaVirada: false, agrupadas };
}

function descricaoAgrupada(
  doGrupo: { tarefa: TarefaPlano; motivo: "calendario" | "horas" | "ambos" }[]
): string {
  const componentes = doGrupo.map((d) => d.tarefa.componente).filter(Boolean);
  const cabeca = `${doGrupo.length} preventivas nesta máquina no mês: ${componentes.join(", ")}`;
  const linhas = doGrupo.map((d) => `- ${descricaoDe(d.tarefa, d.motivo)}`);
  return [cabeca, "", ...linhas].join("\n");
}

function descricaoDe(t: TarefaPlano, motivo: "calendario" | "horas" | "ambos"): string {
  const base = t.servico?.trim() || t.componente;
  if (motivo !== "horas") return base;
  return `${base} (venceu por horas de máquina: a cada ${t.horasIntervalo}h)`;
}

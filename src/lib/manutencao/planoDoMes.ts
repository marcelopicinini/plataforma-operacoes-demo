import { nasceuDoPlano, planosDoChamado, type ChamadoDaFicha } from "./fichaDaMaquina";
import { MESES, type TarefaPlano } from "./plano";
import { inicioDoRegistro, mesesDoPlano, situacaoDaOcorrencia, type Ocorrencia } from "./preventivaPresumida";

export type ChamadoDoPlano = Pick<ChamadoDaFicha, "id" | "estado" | "aberto_em" | "plano_id" | "plano_ids" | "plano_ano" | "plano_mes"> & {
  tecnico?: string | null;
};

const VIVOS = ["aberto", "em_andamento", "aguardando_peca", "aguardando_fornecedor"];

export interface OcorrenciaPendente {
  tarefa: TarefaPlano;
  ano: number;
  mes: number;
  atrasada: boolean;

  chamado: { id: string; estado: string; tecnico: string | null } | null;
}

export interface PendenciasDoMes {
  ano: number;
  mes: number;

  rotulo: string;

  previstas: number;

  feitas: number;

  presumidas: number;

  pendentes: OcorrenciaPendente[];
  atrasadas: number;
}

const anoDoChamado = (c: ChamadoDoPlano, padrao: number) => {
  if (c.plano_ano) return c.plano_ano;
  const a = Number((c.aberto_em ?? "").slice(0, 4));
  return Number.isFinite(a) && a > 1900 ? a : padrao;
};

const chaveOc = (id: string, o: Ocorrencia) => `${id}::${o.ano}::${o.mes}`;

function registros(chamados: readonly ChamadoDoPlano[], anoPadrao: number) {
  const concluidas = new Set<string>();
  const emPe = new Map<string, { id: string; estado: string; tecnico: string | null }>();
  for (const c of chamados) {
    const ficha = c as ChamadoDaFicha;
    if (!nasceuDoPlano(ficha) || c.plano_mes === null) continue;
    const o = { ano: anoDoChamado(c, anoPadrao), mes: c.plano_mes };
    for (const id of planosDoChamado(ficha)) {
      if (c.estado === "concluido") concluidas.add(chaveOc(id, o));
      else if (VIVOS.includes(c.estado)) emPe.set(chaveOc(id, o), { id: c.id, estado: c.estado, tecnico: (c.tecnico ?? "").trim() || null });
    }
  }
  return { concluidas, emPe };
}

export function pendenciasDoMes(
  tarefas: readonly TarefaPlano[],
  chamados: readonly ChamadoDoPlano[],
  ano: number,
  mes: number,
  hoje: Date,
  inicio: Date = inicioDoRegistro()
): PendenciasDoMes {
  const { concluidas, emPe } = registros(chamados, ano);
  let previstas = 0;
  let feitas = 0;
  let presumidas = 0;
  const pendentes: OcorrenciaPendente[] = [];
  for (const t of tarefas) {
    if (!t.ativo || !t.id || !mesesDoPlano(t.meses).includes(mes)) continue;
    previstas++;
    const o = { ano, mes };
    const sit = situacaoDaOcorrencia(o, concluidas.has(chaveOc(t.id, o)), hoje, inicio);
    if (sit === "feita") feitas++;
    else if (sit === "presumida") presumidas++;
    else pendentes.push({ tarefa: t, ano, mes, atrasada: sit === "atrasada", chamado: emPe.get(chaveOc(t.id, o)) ?? null });
  }
  pendentes.sort(
    (a, b) =>
      Number(b.atrasada) - Number(a.atrasada) ||
      a.tarefa.maquina.localeCompare(b.tarefa.maquina, "pt-BR") ||
      a.tarefa.componente.localeCompare(b.tarefa.componente, "pt-BR")
  );
  return {
    ano,
    mes,
    rotulo: `${MESES[mes - 1]} de ${ano}`,
    previstas,
    feitas,
    presumidas,
    pendentes,
    atrasadas: pendentes.filter((p) => p.atrasada).length,
  };
}

export function mesSeguinte(ano: number, mes: number): { ano: number; mes: number } {
  return mes === 12 ? { ano: ano + 1, mes: 1 } : { ano, mes: mes + 1 };
}

export function atrasadasAnteriores(
  tarefas: readonly TarefaPlano[],
  chamados: readonly ChamadoDoPlano[],
  hoje: Date,
  inicio: Date = inicioDoRegistro()
): OcorrenciaPendente[] {
  const saida: OcorrenciaPendente[] = [];
  const atual = hoje.getFullYear() * 12 + hoje.getMonth();
  for (let v = inicio.getFullYear() * 12 + inicio.getMonth(); v < atual; v++) {
    const ano = Math.floor(v / 12);
    const mes = (v % 12) + 1;
    saida.push(...pendenciasDoMes(tarefas, chamados, ano, mes, hoje, inicio).pendentes.filter((p) => p.atrasada));
  }
  return saida;
}

export type MotivoDoMesPadrao = "mes_atual" | "mes_seguinte" | "nada_pendente";

export function mesPadraoDoPlano(
  tarefas: readonly TarefaPlano[],
  chamados: readonly ChamadoDoPlano[],
  hoje: Date,
  inicio: Date = inicioDoRegistro()
): { ano: number; mes: number; motivo: MotivoDoMesPadrao } {
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth() + 1;
  if (pendenciasDoMes(tarefas, chamados, ano, mes, hoje, inicio).pendentes.length > 0 || atrasadasAnteriores(tarefas, chamados, hoje, inicio).length > 0) {
    return { ano, mes, motivo: "mes_atual" };
  }
  const seg = mesSeguinte(ano, mes);
  if (pendenciasDoMes(tarefas, chamados, seg.ano, seg.mes, hoje, inicio).pendentes.length > 0) {
    return { ...seg, motivo: "mes_seguinte" };
  }
  return { ano, mes, motivo: "nada_pendente" };
}

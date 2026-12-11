import { diasAberto, estaTravado, estaVivo, nomesDoChamado, type ChamadoVivo } from "./chamadoVivo";
import { classeDaUrgencia } from "./prazo";

export function rankUrgencia(urgencia: string): number {
  const c = classeDaUrgencia(urgencia);
  return c === "maquina parada" ? 4 : c === "alta" ? 3 : c === "media" ? 2 : c === "baixa" ? 1 : 0;
}

export interface MinhasDemandas {

  comVoce: ChamadoVivo[];

  semNinguem: ChamadoVivo[];

  resto: ChamadoVivo[];
}

const mesmoNome = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");

export function ehDoTecnico(c: ChamadoVivo, tecnico: string): boolean {
  return nomesDoChamado(c).some((n) => mesmoNome(n, tecnico));
}

export function pesoEstado(c: ChamadoVivo): number {
  if (c.estado === "em_andamento") return 0;
  if (c.estado === "aberto") return 1;
  if (estaTravado(c)) return 2;
  return 3;
}

export function ordenarPorUrgencia(lista: ChamadoVivo[], agora: Date): ChamadoVivo[] {
  return [...lista].sort((a, b) => {
    const ua = rankUrgencia(a.urgencia);
    const ub = rankUrgencia(b.urgencia);
    if (ua !== ub) return ub - ua;
    const ea = pesoEstado(a);
    const eb = pesoEstado(b);
    if (ea !== eb) return ea - eb;

    const da = diasAberto(a, agora);
    const db = diasAberto(b, agora);
    if (da === null && db === null) return 0;
    if (da === null) return 1;
    if (db === null) return -1;
    return db - da;
  });
}

export function separarMinhasDemandas(
  chamados: ChamadoVivo[],
  tecnico: string | null,
  agora: Date
): MinhasDemandas {
  if (!tecnico || !tecnico.trim()) return { comVoce: [], semNinguem: [], resto: [...chamados] };
  const comVoce: ChamadoVivo[] = [];
  const semNinguem: ChamadoVivo[] = [];
  const resto: ChamadoVivo[] = [];
  for (const c of chamados) {
    if (!estaVivo(c)) resto.push(c);
    else if (ehDoTecnico(c, tecnico)) comVoce.push(c);
    else if (!(c.tecnico ?? "").trim()) semNinguem.push(c);
    else resto.push(c);
  }
  return {
    comVoce: ordenarPorUrgencia(comVoce, agora),
    semNinguem: ordenarPorUrgencia(semNinguem, agora),
    resto,
  };
}

export function tecnicoDoUsuario(
  tecnicos: { nome: string; ativo: boolean; usuarioId: string | null }[],
  usuarioId: string | null | undefined
): string | null {
  if (!usuarioId) return null;
  return tecnicos.find((t) => t.ativo && t.usuarioId === usuarioId)?.nome ?? null;
}

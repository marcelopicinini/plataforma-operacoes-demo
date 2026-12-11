import { estaTravado, estaVivo, pesoUrgencia, type ChamadoVivo } from "./chamadoVivo";
import { situacaoPeloPrazo } from "./prazo";
import { resumoPreventivas, type ResumoPreventivas } from "./reuniao";
import { ehPreventiva } from "./tipo";
import { entregueEm } from "./periodo";

export function inicioDeOntem(agora: Date): Date {
  const d = new Date(agora);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - 1);
  return d;
}

export const DIAS_PARADO = 15;
export const DIAS_ESPERANDO = 7;

export const ITENS_POR_LISTA = 12;

export interface LinhaDoCabecalho {
  id: string;
  local: string;
  descricao: string;
  setor: string;
  urgente: boolean;

  porque: string;
}

export interface CabecalhoDaManutencao {

  abertos: number;
  semDono: number;
  emAndamento: number;
  aguardandoPeca: number;
  aguardandoFornecedor: number;
  novos: { total: number; lista: LinhaDoCabecalho[] };
  urgentes: number;
  atrasados: number;
  parados: number;

  atencao: { total: number; lista: LinhaDoCabecalho[] };
  concluidosNaSemana: number;
  preventivas: ResumoPreventivas;
}

const horasDesde = (d: Date | null, agora: Date) => (d ? (agora.getTime() - d.getTime()) / 3_600_000 : null);

function haQuanto(horas: number): string {
  if (horas < 1) return "agora há pouco";
  if (horas < 24) return `há ${Math.floor(horas)} h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? "ontem" : `há ${dias} dias`;
}

const linha = (c: ChamadoVivo, porque: string): LinhaDoCabecalho => ({
  id: c.id,
  local: (c.local || "").trim() || "sem local",
  descricao: (c.descricao || "").trim(),
  setor: (c.setor || "").trim(),
  urgente: pesoUrgencia(c.urgencia) >= 3,
  porque,
});

export function montarCabecalho(chamados: readonly ChamadoVivo[], agora: Date): CabecalhoDaManutencao {
  const corretivas = chamados.filter((c) => !ehPreventiva(c.tipo));
  const vivas = corretivas.filter(estaVivo);

  const desde = inicioDeOntem(agora).getTime();
  const novos = corretivas
    .filter((c) => c.estado !== "cancelado" && c.abertoEm !== null && c.abertoEm.getTime() >= desde)
    .map((c) => ({ c, h: horasDesde(c.abertoEm, agora) }))
    .filter((x): x is { c: ChamadoVivo; h: number } => x.h !== null && x.h >= 0)
    .sort((a, b) => a.h - b.h);

  type Marcado = { c: ChamadoVivo; urgente: boolean; atrasado: boolean; parado: boolean; dias: number; porque: string };
  const marcados: Marcado[] = vivas.map((c) => {
    const urgente = pesoUrgencia(c.urgencia) >= 3;
    const prazo = situacaoPeloPrazo({ tipo: c.tipo, urgencia: c.urgencia, abertura: c.abertoEm }, agora);
    const dias = prazo?.diasAberto ?? 0;
    const esperando = estaTravado(c) && c.aguardandoDesde ? Math.floor((agora.getTime() - c.aguardandoDesde.getTime()) / 86_400_000) : null;
    const parado = dias > DIAS_PARADO || (esperando !== null && esperando > DIAS_ESPERANDO);
    const atrasado = prazo?.estado === "atrasado";
    const porque =
      esperando !== null && esperando > DIAS_ESPERANDO
        ? `${esperando}d esperando ${c.estado === "aguardando_peca" ? "peça" : "fornecedor"}`
        : atrasado
          ? `atrasado · ${dias}d aberto`
          : urgente
            ? `urgente · ${dias}d aberto`
            : `${dias}d aberto`;
    return { c, urgente, atrasado, parado, dias, porque };
  });
  const precisa = marcados
    .filter((m) => m.urgente || m.atrasado || m.parado)
    .sort((a, b) => Number(b.urgente && b.atrasado) - Number(a.urgente && a.atrasado) || Number(b.urgente) - Number(a.urgente) || b.dias - a.dias);

  const semana = agora.getTime() - 7 * 86_400_000;

  return {
    abertos: vivas.length,
    semDono: vivas.filter((c) => c.estado === "aberto" && !(c.tecnico ?? "").trim()).length,
    emAndamento: vivas.filter((c) => c.estado === "em_andamento").length,
    aguardandoPeca: vivas.filter((c) => c.estado === "aguardando_peca").length,
    aguardandoFornecedor: vivas.filter((c) => c.estado === "aguardando_fornecedor").length,
    novos: { total: novos.length, lista: novos.slice(0, ITENS_POR_LISTA).map((x) => linha(x.c, haQuanto(x.h))) },
    urgentes: marcados.filter((m) => m.urgente).length,
    atrasados: marcados.filter((m) => m.atrasado).length,
    parados: marcados.filter((m) => m.parado).length,
    atencao: { total: precisa.length, lista: precisa.slice(0, ITENS_POR_LISTA).map((m) => linha(m.c, m.porque)) },

    concluidosNaSemana: corretivas.filter((c) => (entregueEm(c)?.getTime() ?? -Infinity) >= semana).length,
    preventivas: resumoPreventivas(chamados, agora),
  };
}

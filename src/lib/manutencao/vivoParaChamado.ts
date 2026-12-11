import type { Chamado } from "./chamados";
import { nomesDoChamado, type ChamadoVivo, type EstadoChamado } from "./chamadoVivo";

const STATUS_DO_ESTADO: Record<EstadoChamado, string> = {
  aberto: "Em aberto",
  em_andamento: "Em execução",
  aguardando_peca: "Aguardando peça",
  aguardando_fornecedor: "Aguardando fornecedor",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

export function vivoParaChamado(v: ChamadoVivo): Chamado {
  return {
    abertura: v.abertoEm,
    tipo: v.tipo,
    solicitante: v.solicitante,
    setor: v.setor,
    local: v.local,
    descricao: v.descricao,
    urgencia: v.urgencia,
    status: STATUS_DO_ESTADO[v.estado] ?? v.estado,
    tecnicos: nomesDoChamado(v),
    dataProgramada: v.dataProgramada,

    conclusao: v.realizadoEm ?? v.fechadoEm,
    servicoRealizado: v.servicoRealizado ?? "",
  };
}

export function chamadosDoPainel(vivos: readonly ChamadoVivo[]): Chamado[] {
  return vivos.filter((v) => v.estado !== "cancelado").map(vivoParaChamado);
}

export function ultimoMovimento(vivos: readonly ChamadoVivo[]): Date | null {
  let ultimo: Date | null = null;
  for (const v of vivos) {
    for (const d of [v.abertoEm, v.iniciadoEm, v.realizadoEm, v.fechadoEm, v.tecnicoEm]) {
      if (d && (!ultimo || d > ultimo)) ultimo = d;
    }
  }
  return ultimo;
}

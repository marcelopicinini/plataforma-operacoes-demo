import type { Desfecho, Estado } from "./tipos";

export type RespostaDoCliente = "respondida" | "sem_resposta" | "cancelada" | "outra";

export interface FichaDaResposta {
  estado: Estado;
  desfecho?: Desfecho | null;
  motivo_situacao?: string | null;
}

export function canceladaPorFaltaDeResposta(motivo: string | null | undefined): boolean {
  const t = (motivo ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
  return /\bsem (retorno|resposta)\b/.test(t);
}

export function respostaDoCliente(f: FichaDaResposta): RespostaDoCliente {
  if (f.estado === "aprovado" || f.estado === "reprovado") return "respondida";
  if (f.estado === "aguardando_retorno") return "sem_resposta";
  if (f.estado === "cancelado") {
    if (f.desfecho === "reprovado_encerrado") return "respondida";
    return canceladaPorFaltaDeResposta(f.motivo_situacao) ? "sem_resposta" : "cancelada";
  }
  return "outra";
}

export interface ResumoDasRespostas {
  enviadas: number;
  respondidas: number;
  aprovadas: number;

  reprovadas: number;
  semResposta: number;

  esperando: number;

  canceladasSemRetorno: number;

  canceladas: number;
  outras: number;

  taxaDeResposta: number | null;

  taxaSemResposta: number | null;

  aprovacaoDasRespondidas: number | null;
}

export function resumoDasRespostas(enviadas: readonly FichaDaResposta[]): ResumoDasRespostas {
  const r: ResumoDasRespostas = {
    enviadas: enviadas.length,
    respondidas: 0,
    aprovadas: 0,
    reprovadas: 0,
    semResposta: 0,
    esperando: 0,
    canceladasSemRetorno: 0,
    canceladas: 0,
    outras: 0,
    taxaDeResposta: null,
    taxaSemResposta: null,
    aprovacaoDasRespondidas: null,
  };
  for (const f of enviadas) {
    const s = respostaDoCliente(f);
    if (s === "respondida") {
      r.respondidas++;
      if (f.estado === "aprovado") r.aprovadas++;
      else r.reprovadas++;
    } else if (s === "sem_resposta") {
      r.semResposta++;
      if (f.estado === "aguardando_retorno") r.esperando++;
      else r.canceladasSemRetorno++;
    } else if (s === "cancelada") r.canceladas++;
    else r.outras++;
  }
  if (r.enviadas > 0) {
    r.taxaDeResposta = r.respondidas / r.enviadas;
    r.taxaSemResposta = r.semResposta / r.enviadas;
  }
  if (r.respondidas > 0) r.aprovacaoDasRespondidas = r.aprovadas / r.respondidas;
  return r;
}

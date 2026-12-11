import { inicioDoRegistro, preventivaPresumidaNoDia } from "./preventivaPresumida";
import { ehPreventiva } from "./tipo";

export type Estado = "atrasado" | "atencao" | "no_prazo";

export interface Situacao {
  estado: Estado;

  motivo: string;

  diasAberto: number;
}

export interface ParaPrazo {
  tipo: string;
  urgencia: string;
  abertura: Date | null;
}

export const PRAZOS_CORRETIVA: Record<string, { atencao: number; atrasado: number }> = {

  "maquina parada": { atencao: 2, atrasado: 3 },
  alta: { atencao: 2, atrasado: 3 },
  media: { atencao: 4, atrasado: 7 },
  baixa: { atencao: 7, atrasado: 15 },
};

const normalizar = (s: string) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

export type ClasseDeUrgencia = "maquina parada" | "alta" | "media" | "baixa";

export function classeDaUrgencia(urgencia: string | null | undefined): ClasseDeUrgencia | null {
  const u = normalizar(urgencia ?? "");
  if (/parad|emerg/.test(u)) return "maquina parada";
  if (/alta|urgent|critic/.test(u)) return "alta";
  if (/media|medio|moderad/.test(u)) return "media";
  if (/baixa|baixo/.test(u)) return "baixa";
  return null;
}

function prazoDaUrgencia(urgencia: string) {
  return PRAZOS_CORRETIVA[classeDaUrgencia(urgencia) ?? "media"];
}

export function fimDoMes(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
}

export function diasEntre(de: Date, ate: Date): number {
  return Math.round((ate.getTime() - de.getTime()) / 86_400_000);
}

export function situacaoPeloPrazo(c: ParaPrazo, hoje: Date, inicio: Date = inicioDoRegistro()): Situacao | null {
  if (!c.abertura) return null;
  const diasAberto = diasEntre(c.abertura, hoje);

  if (ehPreventiva(c.tipo)) {

    if (preventivaPresumidaNoDia(c.abertura, hoje, inicio)) return null;

    const limite = fimDoMes(c.abertura);

    const restam = diasEntre(new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate())), limite);
    if (restam < 0)
      return { estado: "atrasado", motivo: `${-restam}d além do fim do mês de abertura`, diasAberto };
    if (restam <= 7)
      return { estado: "atencao", motivo: `última semana do mês (${restam}d)`, diasAberto };
    return { estado: "no_prazo", motivo: `${restam}d até o fim do mês`, diasAberto };
  }

  const prazo = prazoDaUrgencia(c.urgencia);
  if (diasAberto >= prazo.atrasado)
    return { estado: "atrasado", motivo: `${diasAberto}d aberto (limite ${prazo.atrasado}d)`, diasAberto };
  if (diasAberto >= prazo.atencao)
    return { estado: "atencao", motivo: `${diasAberto}d aberto (atrasa em ${prazo.atrasado}d)`, diasAberto };
  return { estado: "no_prazo", motivo: `${diasAberto}d aberto`, diasAberto };
}

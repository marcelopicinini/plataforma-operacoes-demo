import type { EventoCru } from "../mes/eficiencia";
import { DESLOCAMENTO_DO_MES_MS } from "../mes/horaDoMes";
import { fatiarNaMeiaNoite, type EstadoSensor } from "./estado";

export type LinhaSensorEvento = {
  maquina: string;
  estado: EstadoSensor | string;
  inicio: string;
  fim: string | null;
  motivo?: string | null;
};

export type TrechoSemSinal = { maquina: string; inicio: string; fim: string | null; minutos: number };

export const PARADA_SETUP_PADRAO = "SETUP OPERACIONAL";
export const PARADA_DESLIGADA = "MÁQUINA DESLIGADA";

export const TIPO_DO_MOTIVO: Record<string, string> = {
  "SETUP OPERACIONAL": "Setup",
  LIMPEZA: "Setup",
  "TROCA DE FERRAMENTA": "Troca de ferramenta",
  "FIM DE TURNO": "Relativa ao recurso",
  "AJUSTE DE PRENSA": "Ajuste de Cor",
  "FALHA NO ALIMENTADOR": "Falha de alimentação",
  "MANUTENÇÃO": "Manutenção",
  AQUECIMENTO: "Aquecimento",
  "FALTA DE MATERIAL": "Falta de M.P.",
  "REUNIÃO/TREINAMENTO": "Reunião/Treinamento",
  ENGENHARIA: "Engenharia",
  "MÁQUINA DESLIGADA": "Desconexão",
};

export function tipoDoMotivo(motivo: string): string {
  return TIPO_DO_MOTIVO[motivo.trim().toUpperCase()] ?? motivo.trim();
}

export type OpcoesComoMes = {

  agora?: number;

  de?: number;

  ate?: number;

  opNoInstante?: (maquina: string, instanteMs: number) => { ordem: string | null; item?: string | null } | null;
};

export function instanteParaMes(ms: number): string {
  return new Date(ms - DESLOCAMENTO_DO_MES_MS).toISOString();
}

export function comoEventosDoMes(
  linhas: LinhaSensorEvento[],
  opcoes: OpcoesComoMes = {}
): { eventos: EventoCru[]; semSinal: TrechoSemSinal[] } {
  const agora = opcoes.agora ?? Date.now();
  const de = opcoes.de ?? -Infinity;
  const ate = opcoes.ate ?? Infinity;
  const eventos: EventoCru[] = [];
  const semSinal: TrechoSemSinal[] = [];

  const ordenadas = [...linhas].sort((a, b) => a.inicio.localeCompare(b.inicio));
  for (const l of ordenadas) {
    const ini = new Date(l.inicio).getTime();
    if (!Number.isFinite(ini)) continue;
    const fimReal = l.fim ? new Date(l.fim).getTime() : null;
    const fimConta = fimReal !== null && Number.isFinite(fimReal) ? fimReal : Math.max(agora, ini);
    const a = Math.max(ini, de);
    const b = Math.min(fimConta, ate);
    if (!(b > a)) continue;

    if (l.estado === "sem_sinal") {
      semSinal.push({
        maquina: l.maquina,
        inicio: new Date(a).toISOString(),
        fim: fimReal === null && b === fimConta ? null : new Date(b).toISOString(),
        minutos: (b - a) / 60_000,
      });
      continue;
    }
    if (l.estado !== "produzindo" && l.estado !== "setup" && l.estado !== "desligada") continue;

    for (const p of fatiarNaMeiaNoite(a, b)) {
      const op = opcoes.opNoInstante?.(l.maquina, p.inicio) ?? null;
      const base = {
        recurso: l.maquina,
        duracao_min: (p.fim - p.inicio) / 60_000,
        ordem: op?.ordem ?? null,
        item: op?.item ?? null,
        qtde_boas: null,
        inicio: instanteParaMes(p.inicio),
      };
      if (l.estado === "produzindo") {
        eventos.push({ ...base, estado: "PRODUCAO", parada_nome: null, parada_tipo: null });
      } else if (l.estado === "setup") {
        const nome = l.motivo?.trim() ? l.motivo.trim() : PARADA_SETUP_PADRAO;
        eventos.push({ ...base, estado: "PARADA", parada_nome: nome, parada_tipo: tipoDoMotivo(nome) });
      } else {
        eventos.push({ ...base, estado: "PARADA", parada_nome: PARADA_DESLIGADA, parada_tipo: TIPO_DO_MOTIVO[PARADA_DESLIGADA] });
      }
    }
  }
  return { eventos, semSinal };
}

import { resumirPorDia, type EventoCru } from "../mes/eficiencia";
import { MINIMO_PARA_CONTAR_MIN } from "../mes/paradas";
import { instanteParaMes, PARADA_DESLIGADA, PARADA_SETUP_PADRAO, type TrechoSemSinal } from "./comoMes";
import type { EstadoSensor } from "./estado";
import { chaveMaquina } from "../manutencao/plano";

export interface IntervaloDoSensor {
  id: string;
  maquina: string;
  estado: EstadoSensor | string;

  inicio: string;

  fim: string | null;
  motivo: string | null;
  motivo_em?: string | null;
}

export interface DispositivoDoSensor {
  id: string;
  maquina: string;
  serial: string;
  mac?: string | null;
  modelo?: string | null;
  ativo: boolean;
  ip: string | null;
  ultimo_contato: string | null;
}

const ms = (iso: string | null | undefined): number => (iso ? new Date(iso).getTime() : NaN);

export const MINIMO_PARA_CLASSIFICAR_MIN = MINIMO_PARA_CONTAR_MIN;

export const JANELA_DOS_PENDENTES_MS = 12 * 3_600_000;

export interface SetupParaClassificar {

  alvo: IntervaloDoSensor | null;

  emAndamento: boolean;

  pendentes: IntervaloDoSensor[];
}

export function setupParaClassificar(linhas: readonly IntervaloDoSensor[], agoraMs: number): SetupParaClassificar {
  const ordenadas = [...linhas].filter((l) => Number.isFinite(ms(l.inicio))).sort((a, b) => ms(b.inicio) - ms(a.inicio));
  const atual = ordenadas[0] ?? null;
  const emAndamento = atual !== null && atual.fim === null && atual.estado === "setup";

  const pendentes = ordenadas.filter((l) => {
    if (l.estado !== "setup" || l.fim === null) return false;
    if ((l.motivo ?? "").trim()) return false;
    const inicio = ms(l.inicio);
    const fim = ms(l.fim);
    if (!Number.isFinite(fim) || fim < agoraMs - JANELA_DOS_PENDENTES_MS) return false;
    return (fim - inicio) / 60_000 >= MINIMO_PARA_CLASSIFICAR_MIN;
  });

  return {
    alvo: emAndamento ? atual : (pendentes[0] ?? null),
    emAndamento,
    pendentes,
  };
}

export const SILENCIO_E_SEM_SINAL_MS = 3 * 60_000;

export interface EstadoAgora {
  estado: EstadoSensor;

  desde: string;

  motivo: string | null;

  id: string | null;

  classificado: boolean;
}

export function estadoAgora(
  linhas: readonly IntervaloDoSensor[],
  ultimoContato: string | null,
  agoraMs: number
): EstadoAgora | null {
  const ordenadas = [...linhas].filter((l) => Number.isFinite(ms(l.inicio))).sort((a, b) => ms(b.inicio) - ms(a.inicio));
  const atual = ordenadas[0];
  if (!atual) return null;

  const contato = ms(ultimoContato);
  const calado = !Number.isFinite(contato) || agoraMs - contato > SILENCIO_E_SEM_SINAL_MS;

  const semSucessor = atual.fim !== null;

  if (atual.estado === "sem_sinal") {
    return { estado: "sem_sinal", desde: atual.inicio, motivo: null, id: atual.id, classificado: false };
  }
  if (calado || semSucessor) {

    const desdeMs = semSucessor
      ? Math.max(ms(atual.inicio), ms(atual.fim))
      : Math.max(ms(atual.inicio), Number.isFinite(contato) ? contato : -Infinity);
    return { estado: "sem_sinal", desde: new Date(desdeMs).toISOString(), motivo: null, id: null, classificado: false };
  }

  const estado = atual.estado as EstadoSensor;
  const motivoGravado = (atual.motivo ?? "").trim();
  return {
    estado,
    desde: atual.inicio,
    motivo:
      estado === "setup" ? motivoGravado || PARADA_SETUP_PADRAO : estado === "desligada" ? PARADA_DESLIGADA : null,
    id: atual.id,
    classificado: estado === "setup" && motivoGravado !== "",
  };
}

export function comoAgoraDoMes(e: EstadoAgora): {
  situacao: "produzindo" | "parada" | "outro";
  ordem: null;
  item: null;
  motivo: string | null;
  desde: string;
  padraoDoItem: null;
} {
  return {
    situacao: e.estado === "produzindo" ? "produzindo" : e.estado === "sem_sinal" ? "outro" : "parada",
    ordem: null,
    item: null,
    motivo: e.estado === "sem_sinal" ? "SEM SINAL DO SENSOR" : e.motivo,
    desde: instanteParaMes(ms(e.desde)),
    padraoDoItem: null,
  };
}

export interface ResumoDoDia {
  produzindoMin: number;

  paradaMin: number;
  desligadaMin: number;
  semSinalMin: number;

  fracaoProduzindo: number | null;

  porMotivo: { motivo: string; minutos: number }[];
}

export function resumoDoDia(
  eventos: EventoCru[],
  semSinal: readonly TrechoSemSinal[],
  maquina: string,
  dia: string
): ResumoDoDia {
  const alvo = maquina.trim();
  const doDia = resumirPorDia(eventos).find((d) => d.maquina === alvo && d.dia === dia) ?? null;
  let paradaMin = 0;
  let desligadaMin = 0;
  const porMotivo = new Map<string, number>();
  for (const p of doDia?.paradas ?? []) {
    if (p.balde === "producao") {
      paradaMin += p.minutos;
      porMotivo.set(p.motivo, (porMotivo.get(p.motivo) ?? 0) + p.minutos);
    } else {
      desligadaMin += p.minutos;
    }
  }
  const produzindoMin = doDia?.minutosProduzindo ?? 0;
  const ligado = produzindoMin + paradaMin;
  const semSinalMin = semSinal
    .filter((s) => s.maquina.trim() === alvo && instanteParaMes(ms(s.inicio)).slice(0, 10) === dia)
    .reduce((t, s) => t + s.minutos, 0);
  return {
    produzindoMin,
    paradaMin,
    desligadaMin,
    semSinalMin,
    fracaoProduzindo: ligado > 0 ? produzindoMin / ligado : null,
    porMotivo: [...porMotivo.entries()].map(([motivo, minutos]) => ({ motivo, minutos })).sort((a, b) => b.minutos - a.minutos),
  };
}

export function diaDaFabrica(agoraMs: number): string {
  return instanteParaMes(agoraMs).slice(0, 10);
}

export function inicioDoDiaDaFabrica(agoraMs: number): number {
  return new Date(`${diaDaFabrica(agoraMs)}T00:00:00-03:00`).getTime();
}

export type CorDoContato = "verde" | "ambar" | "vermelho" | "nunca";

export function corDoContato(ultimoContato: string | null | undefined, agoraMs: number): CorDoContato {
  const t = ms(ultimoContato);
  if (!Number.isFinite(t)) return "nunca";
  const idade = agoraMs - t;
  if (idade < 60_000) return "verde";
  if (idade < 10 * 60_000) return "ambar";
  return "vermelho";
}

export function ehDaMaquina(nomeNoCadastro: string, maquina: { descricao: string; centro?: string | null }): boolean {
  const c = chaveMaquina(nomeNoCadastro);
  if (!c) return false;
  return c === chaveMaquina(maquina.descricao) || (!!maquina.centro && c === chaveMaquina(maquina.centro));
}

export function dispositivoDaMaquina<T extends Pick<DispositivoDoSensor, "maquina" | "ativo">>(
  dispositivos: readonly T[],
  maquina: { descricao: string; centro?: string | null }
): T | null {
  return dispositivos.find((d) => d.ativo && ehDaMaquina(d.maquina, maquina)) ?? null;
}

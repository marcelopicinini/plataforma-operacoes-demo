export const DIAS_DE_AVISO = 60;

export function somarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.split("-").map((x) => parseInt(x, 10));
  const alvoMes = m - 1 + meses;
  const ano = a + Math.floor(alvoMes / 12);
  const mes = ((alvoMes % 12) + 12) % 12;

  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const dia = Math.min(d, ultimo);
  return new Date(Date.UTC(ano, mes, dia)).toISOString().slice(0, 10);
}

export function mesesEfetivos(
  doDocumento: number | null | undefined,
  doTipo: number | null | undefined
): number | null {
  if (doDocumento != null && doDocumento > 0) return doDocumento;
  if (doTipo != null && doTipo > 0) return doTipo;
  return null;
}

export type SituacaoValidade =
  | "vencido"
  | "vence_logo"
  | "em_dia"
  | "nao_vence"
  | "sem_data"
  | "sem_revisao";

export interface Validade {
  situacao: SituacaoValidade;

  proxima: string | null;

  dias: number | null;
}

const MS_POR_DIA = 86_400_000;

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / MS_POR_DIA);
}

export function validadeDoDocumento(
  entrada: {
    periodicidadeDocumento: number | null | undefined;
    periodicidadeTipo: number | null | undefined;
    temRevisao: boolean;
    dataRevisao: string | null;
    dataProximaGravada: string | null;
  },
  hoje: string
): Validade {
  const meses = mesesEfetivos(entrada.periodicidadeDocumento, entrada.periodicidadeTipo);
  if (meses === null) return { situacao: "nao_vence", proxima: null, dias: null };
  if (!entrada.temRevisao) return { situacao: "sem_revisao", proxima: null, dias: null };

  const proxima =
    entrada.dataProximaGravada ??
    (entrada.dataRevisao ? somarMeses(entrada.dataRevisao, meses) : null);
  if (!proxima) return { situacao: "sem_data", proxima: null, dias: null };

  const dias = diasEntre(hoje, proxima);
  if (dias < 0) return { situacao: "vencido", proxima, dias };
  if (dias <= DIAS_DE_AVISO) return { situacao: "vence_logo", proxima, dias };
  return { situacao: "em_dia", proxima, dias };
}

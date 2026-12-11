export const HORAS_ATRAS_DO_UTC = 3;

export const HOJE_NA_FABRICA_SQL = `convert(date, dateadd(hour, -${HORAS_ATRAS_DO_UTC}, getutcdate()))`;

export function hojeNaFabricaISO(agora: Date = new Date()): string {
  return new Date(agora.getTime() - HORAS_ATRAS_DO_UTC * 3_600_000).toISOString().slice(0, 10);
}

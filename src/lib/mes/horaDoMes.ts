export function horaDoMes(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(+d)) return "";
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export function dataHoraDoMes(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(+d)) return "";
  const dia = d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });
  return `${dia} ${horaDoMes(iso)}`;
}

export const DESLOCAMENTO_DO_MES_MS = 3 * 3_600_000;

export function minutosDesdeOEvento(
  iso: string | null | undefined,
  agoraMs: number = Date.now()
): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (isNaN(t)) return null;
  return Math.floor((agoraMs - (t + DESLOCAMENTO_DO_MES_MS)) / 60_000);
}

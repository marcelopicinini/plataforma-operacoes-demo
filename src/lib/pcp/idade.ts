export type NivelIdade = "recente" | "envelhecendo" | "velho";

export interface Idade {
  nivel: NivelIdade;
  horas: number;

  rotulo: string;
}

export const HORAS_ENVELHECENDO = 12;
export const HORAS_VELHO = 24;

export function idadeDoDado(iso: string | null | undefined, agora = new Date()): Idade | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;

  const horas = Math.max(0, (agora.getTime() - t) / 3_600_000);

  if (horas < HORAS_ENVELHECENDO) return { nivel: "recente", horas, rotulo: "" };

  if (horas < HORAS_VELHO)
    return {
      nivel: "envelhecendo",
      horas,
      rotulo: `importada há ${Math.floor(horas)}h, já houve geração nova no ERP`,
    };

  const dias = Math.floor(horas / 24);
  return {
    nivel: "velho",
    horas,
    rotulo:
      dias >= 1
        ? `importada há ${dias} dia${dias > 1 ? "s" : ""}: reimporte antes de decidir`
        : `importada há ${Math.floor(horas)}h: reimporte antes de decidir`,
  };
}

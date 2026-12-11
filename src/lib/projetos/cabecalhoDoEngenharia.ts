import { ehDemandaInterna, type Estado } from "./tipos";

export const DIAS_PARA_COBRAR = 15;

export const DIAS_PARA_DECIDIR = 60;

export type FaixaComOCliente = "recente" | "cobrar" | "decidir";

export const FAIXAS_COM_O_CLIENTE: Record<"cobrar" | "decidir", { rotulo: string }> = {
  cobrar: { rotulo: `com o cliente há ${DIAS_PARA_COBRAR} a ${DIAS_PARA_DECIDIR - 1} dias` },
  decidir: { rotulo: `com o cliente há ${DIAS_PARA_DECIDIR} dias ou mais` },
};

export function diasCorridos(iso: string | null, hoje: string): number | null {
  if (!iso) return null;
  const a = new Date(`${iso.slice(0, 10)}T12:00:00`).getTime();
  const b = new Date(`${hoje}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.floor((b - a) / 86_400_000);
}

export function faixaComOCliente(
  f: { estado: Estado; enviada_em: string | null },
  hoje: string
): FaixaComOCliente | null {
  if (f.estado !== "aguardando_retorno") return null;
  const d = diasCorridos(f.enviada_em, hoje);
  if (d === null) return null;
  if (d >= DIAS_PARA_DECIDIR) return "decidir";
  if (d >= DIAS_PARA_COBRAR) return "cobrar";
  return "recente";
}

export interface FichaDoCabecalho {
  ficha: number;
  estado: Estado;
  entrada_em: string;
  enviada_em: string | null;
}

export interface ResumoDoAno {
  entraram: number;
  entraramNoMes: number;
  enviadasNoMes: number;
}

export function resumoDoAno(fichas: readonly FichaDoCabecalho[], hoje: string): ResumoDoAno {
  const ano = hoje.slice(0, 4);
  const mes = hoje.slice(0, 7);
  let entraram = 0;
  let entraramNoMes = 0;
  let enviadasNoMes = 0;
  for (const f of fichas) {
    if (ehDemandaInterna(f)) continue;
    if ((f.enviada_em ?? "").slice(0, 7) === mes) enviadasNoMes++;
    if ((f.entrada_em ?? "").slice(0, 4) !== ano) continue;
    entraram++;
    if (f.entrada_em.slice(0, 7) === mes) entraramNoMes++;
  }
  return { entraram, entraramNoMes, enviadasNoMes };
}

export function mesDe(hoje: string): { de: string; ate: string } {
  const [a, m] = hoje.split("-").map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  return { de: `${hoje.slice(0, 7)}-01`, ate: `${hoje.slice(0, 7)}-${String(ultimo).padStart(2, "0")}` };
}

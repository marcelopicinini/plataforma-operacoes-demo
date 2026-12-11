export const INICIO_DO_REGISTRO_NA_PLATAFORMA = "2026-09-01";

export function inicioDoRegistro(iso: string = INICIO_DO_REGISTRO_NA_PLATAFORMA): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
}

export const ROTULO_PRESUMIDA = "registrada fora da plataforma";

export function vencimentoDaOcorrencia(ano: number, mes: number): Date {
  return new Date(ano, mes, 0);
}

export function ocorrenciaPresumidaFeita(ano: number, mes: number, inicio: Date = inicioDoRegistro()): boolean {
  return vencimentoDaOcorrencia(ano, mes) < inicio;
}

export function preventivaAbertaAntesDoRegistro(abertura: Date | null, inicio: Date = inicioDoRegistro()): boolean {
  if (!abertura || !Number.isFinite(abertura.getTime())) return false;
  return vencimentoDaOcorrencia(abertura.getFullYear(), abertura.getMonth() + 1) < inicio;
}

export function preventivaPresumidaNoDia(abertura: Date | null, hoje: Date, inicio: Date = inicioDoRegistro()): boolean {
  if (hoje < inicio) return false;
  return preventivaAbertaAntesDoRegistro(abertura, inicio);
}

export interface Ocorrencia {
  ano: number;
  mes: number;
}

const valor = (o: Ocorrencia) => o.ano * 12 + (o.mes - 1);

export function mesesDoPlano(meses: readonly number[]): number[] {
  return [...new Set(meses)].filter((m) => Number.isInteger(m) && m >= 1 && m <= 12).sort((a, b) => a - b);
}

export function proximaOcorrencia(meses: readonly number[], depois: Ocorrencia): Ocorrencia | null {
  const ms = mesesDoPlano(meses);
  if (!ms.length) return null;
  const alvo = valor(depois);
  for (let ano = depois.ano; ano <= depois.ano + 1; ano++) {
    for (const mes of ms) if (valor({ ano, mes }) > alvo) return { ano, mes };
  }
  return null;
}

export function ultimaPresumida(meses: readonly number[], inicio: Date = inicioDoRegistro()): Ocorrencia | null {
  const ano = inicio.getFullYear();
  for (const mes of [...mesesDoPlano(meses)].reverse()) if (ocorrenciaPresumidaFeita(ano, mes, inicio)) return { ano, mes };
  return null;
}

export function diasAteVencer(o: Ocorrencia, hoje: Date): number {
  const v = vencimentoDaOcorrencia(o.ano, o.mes);
  const d = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
  return Math.round((d(v) - d(hoje)) / 86_400_000);
}

export type SituacaoDaOcorrencia = "feita" | "presumida" | "atrasada" | "pendente";

export function situacaoDaOcorrencia(
  o: Ocorrencia,
  registrada: boolean,
  hoje: Date,
  inicio: Date = inicioDoRegistro()
): SituacaoDaOcorrencia {
  if (registrada) return "feita";
  if (ocorrenciaPresumidaFeita(o.ano, o.mes, inicio)) return "presumida";
  return diasAteVencer(o, hoje) < 0 ? "atrasada" : "pendente";
}

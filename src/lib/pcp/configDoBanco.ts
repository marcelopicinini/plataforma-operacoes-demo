import { JORNADA_PADRAO } from "./jornada";
import type { ConfigMaquina } from "./useParametros";
import type { CorteDoDia } from "./estimativa";
import { chaveDoCorte } from "./identidade";

type Linha = Record<string, unknown>;
type DiaExtra = { inicio: string; fim: string } | null;

export function extrasDasLinhas(linhas: readonly Linha[]): Map<string, { sabado: DiaExtra; domingo: DiaExtra }> {
  const fora = new Map<string, { sabado: DiaExtra; domingo: DiaExtra }>();
  const dia = (i: unknown, f: unknown): DiaExtra => (i && f ? { inicio: String(i), fim: String(f) } : null);
  for (const r of linhas) {
    fora.set(String(r.centro), { sabado: dia(r.sabado_inicio, r.sabado_fim), domingo: dia(r.domingo_inicio, r.domingo_fim) });
  }
  return fora;
}

export function paradasDasLinhas(linhas: readonly Linha[]): Map<string, Set<string>> {
  const fora = new Map<string, Set<string>>();
  for (const l of linhas) {
    const c = String(l.centro);
    const s = fora.get(c) ?? new Set<string>();
    s.add(String(l.dia).slice(0, 10));
    fora.set(c, s);
  }
  return fora;
}

export function cortesDasLinhas(linhas: readonly Linha[]): Map<string, Map<string, CorteDoDia>> {
  const fora = new Map<string, Map<string, CorteDoDia>>();
  for (const l of linhas) {
    const doCentro = fora.get(String(l.centro)) ?? new Map<string, CorteDoDia>();
    doCentro.set(chaveDoCorte(String(l.op), l.seq as string | null), {
      op: String(l.op),
      seq: String(l.seq ?? ""),
      pecasParaAmanha: Number(l.pecas_para_amanha ?? 0),
      diaCalculado: (l.dia_calculado as number | null) ?? null,
      marcadoEm: (l.atualizado_em ?? l.criado_em ?? null) as string | null,
      criadoEm: (l.criado_em ?? null) as string | null,
    });
    fora.set(String(l.centro), doCentro);
  }
  return fora;
}

export function configDasLinhas(
  parametros: readonly Linha[],
  extras: ReadonlyMap<string, { sabado: DiaExtra; domingo: DiaExtra }>,
  paradasPorCentro: ReadonlyMap<string, Set<string>>
): (centro: string, descricao: string) => ConfigMaquina | null {
  const salvos = new Map<string, Linha>();
  for (const r of parametros) salvos.set(String(r.centro), r);
  return (centro: string, descricao: string): ConfigMaquina | null => {
    void descricao;
    const r = salvos.get(centro);
    if (!r) return null;
    const extra = extras.get(centro);
    const paradas = paradasPorCentro.get(centro);
    const calendario =
      extra || paradas
        ? { sabado: extra?.sabado ?? null, domingo: extra?.domingo ?? null, paradas: paradas ?? new Set<string>() }
        : undefined;
    return {
      ...(calendario ? { calendario } : {}),
      vel: Number(r.velocidade),
      setupMin: Number(r.setup_min),
      paradaMin: Number(r.parada_min),
      horaInicio: String(r.hora_inicio ?? JORNADA_PADRAO.horaInicio),
      jornadaHoras: Number(r.jornada_horas ?? JORNADA_PADRAO.jornadaHoras),
      inicioDeDiaMin: Number(r.inicio_de_dia_min ?? 0),
      fimDeDiaMin: Number(r.fim_de_dia_min ?? 0),
      intercalaIntervalo: Boolean(r.intercala_intervalo ?? true),
      intervaloMin: Number(r.intervalo_min ?? 60),
    };
  };
}

import type { ChamadoVivo } from "./chamadoVivo";
import { naturezaDaDemanda } from "./natureza";
import { localOficial } from "./normalizarLocal";
import { chaveEquipamento, equipamentoConhecido, EQUIPAMENTO_OUTROS } from "./equipamentos";
import { INICIO_DO_REGISTRO_NA_PLATAFORMA } from "./preventivaPresumida";
import { recursoDaLinha } from "@/lib/eficiencia/tipos";
import { DESLOCAMENTO_DO_MES_MS } from "@/lib/mes/horaDoMes";
import { baldeDe } from "@/lib/mes/paradas";
import { hojeNaFabricaISO, HORAS_ATRAS_DO_UTC } from "@/lib/dw/hoje";
import { mediana } from "@/lib/estatistica";

const MINUTO_MS = 60_000;
const HORA_MS = 3_600_000;
const DIA_MS = 86_400_000;

export type ChamadoDaConfiabilidade = Pick<
  ChamadoVivo,
  | "id"
  | "abertoEm"
  | "local"
  | "tipo"
  | "estado"
  | "urgencia"
  | "descricao"
  | "tecnicoEm"
  | "iniciadoEm"
  | "realizadoEm"
  | "fechadoEm"
  | "horasTrabalhadas"
>;

export interface ChamadoNoBanco {
  id: string;
  aberto_em: string | null;
  local: string | null;
  tipo: string | null;
  estado: string;
  urgencia: string | null;
  descricao: string | null;
  iniciado_em: string | null;
  realizado_em: string | null;
  fechado_em: string | null;

  tecnico_em?: string | null;

  horas_trabalhadas?: number | string | null;
}

const dataOuNulo = (s: string | null | undefined) => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function chamadoDoBanco(l: ChamadoNoBanco): ChamadoDaConfiabilidade {
  const horas = l.horas_trabalhadas === null || l.horas_trabalhadas === undefined ? null : Number(l.horas_trabalhadas);
  return {
    id: l.id,
    abertoEm: dataOuNulo(l.aberto_em),
    local: l.local ?? "",
    tipo: l.tipo ?? "",
    estado: l.estado as ChamadoVivo["estado"],
    urgencia: l.urgencia ?? "",
    descricao: l.descricao ?? "",
    tecnicoEm: dataOuNulo(l.tecnico_em),
    iniciadoEm: dataOuNulo(l.iniciado_em),
    realizadoEm: dataOuNulo(l.realizado_em),
    fechadoEm: dataOuNulo(l.fechado_em),
    horasTrabalhadas: horas !== null && Number.isFinite(horas) ? horas : null,
  };
}

export function maquinaDoLocal(local: string | null | undefined, cadastro: readonly string[] = []): string | null {
  const texto = (localOficial(String(local ?? "")) ?? String(local ?? "")).trim();
  if (!texto) return null;
  if (chaveEquipamento(texto) === chaveEquipamento(EQUIPAMENTO_OUTROS)) return null;
  const semAcento = texto.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const linha = /\blinha\s*0?(\d{1,2})\b/i.exec(semAcento);
  const nome = linha ? `Linha ${Number(linha[1])}` : texto;
  return equipamentoConhecido(nome, [...cadastro]) ?? nome;
}

export function parteDaMaquina(local: string | null | undefined, cadastro: readonly string[] = []): string | null {
  const maquina = maquinaDoLocal(local, cadastro);
  if (!maquina) return null;
  const texto = (localOficial(String(local ?? "")) ?? String(local ?? "")).trim();
  return chaveEquipamento(texto) === chaveEquipamento(maquina) ? null : texto;
}

export function ehFalha(c: ChamadoDaConfiabilidade, cadastro: readonly string[] = []): boolean {
  return (
    naturezaDaDemanda(c.tipo) === "industrial" &&
    c.estado !== "cancelado" &&
    c.abertoEm !== null &&
    maquinaDoLocal(c.local, cadastro) !== null
  );
}

export function temHora(d: Date | null | undefined): d is Date {
  if (!d || Number.isNaN(d.getTime())) return false;
  return !(d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0);
}

export function diaDaAbertura(d: Date): string {

  const dataPura: Date = d;
  return temHora(d) ? hojeNaFabricaISO(d) : dataPura.toISOString().slice(0, 10);
}

export function fimDoDiaNaFabrica(dia: Date): Date {
  const iso = dia.toISOString().slice(0, 10);
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1, HORAS_ATRAS_DO_UTC) - 1);
}

export function fimDoReparo(c: Pick<ChamadoDaConfiabilidade, "estado" | "fechadoEm" | "realizadoEm">): Date | null {
  if (c.estado !== "concluido") return null;
  if (!temHora(c.fechadoEm)) return null;
  if (!c.realizadoEm || Number.isNaN(c.realizadoEm.getTime())) return c.fechadoEm;
  const teto = fimDoDiaNaFabrica(c.realizadoEm);
  return c.fechadoEm.getTime() <= teto.getTime() ? c.fechadoEm : teto;
}

export interface TemposDoChamado {
  abertura: Date;

  atendido: Date | null;
  fim: Date | null;

  esperaH: number | null;

  atendimentoH: number | null;

  totalH: number | null;

  semHora: "abertura sem hora" | "não concluído" | "conclusão sem hora" | "datas fora de ordem" | null;
}

export function temposDoChamado(c: ChamadoDaConfiabilidade): TemposDoChamado | null {
  if (!c.abertoEm || Number.isNaN(c.abertoEm.getTime())) return null;
  const abertura = c.abertoEm;
  const comHora = temHora(abertura);

  let atendido: Date | null = null;
  for (const d of [c.tecnicoEm, c.iniciadoEm]) {
    if (temHora(d) && d.getTime() >= abertura.getTime()) {
      atendido = d;
      break;
    }
  }

  let fim = fimDoReparo(c);
  let semHora: TemposDoChamado["semHora"] = null;
  if (!comHora) semHora = "abertura sem hora";
  else if (c.estado !== "concluido") semHora = "não concluído";
  else if (!fim) semHora = "conclusão sem hora";
  else if (fim.getTime() < abertura.getTime()) {
    semHora = "datas fora de ordem";
    fim = null;
  }
  if (atendido && fim && atendido.getTime() > fim.getTime()) atendido = null;

  const horas = (de: Date | null, ate: Date | null) =>
    comHora && de && ate ? (ate.getTime() - de.getTime()) / HORA_MS : null;

  return {
    abertura,
    atendido,
    fim,
    esperaH: horas(abertura, atendido),
    atendimentoH: horas(atendido, fim),
    totalH: horas(abertura, fim),
    semHora,
  };
}

export interface EventoDoMes {
  recurso: string | null;
  inicio: string;
  duracao_min: number | string | null;
  estado: string | null;
  parada_nome: string | null;
  parada_tipo: string | null;
}

export function ehParadaDeManutencao(nome: string | null | undefined, tipo: string | null | undefined): boolean {
  const limpar = (s: string | null | undefined) =>
    String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return limpar(tipo).includes("manutenc") || limpar(nome).includes("manutenc");
}

export const EMENDA_MIN = 5;

export interface ParadaDeManutencao {
  recurso: string;

  inicio: string;

  fim: string;
  minutos: number;

  eventos: number;
}

const minutosDe = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function paradasDeManutencao(eventos: readonly EventoDoMes[]): ParadaDeManutencao[] {
  const brutas = eventos
    .filter((e) => (e.estado ?? "").toUpperCase() === "PARADA" && ehParadaDeManutencao(e.parada_nome, e.parada_tipo))
    .map((e) => {
      const inicio = Date.parse(e.inicio) + DESLOCAMENTO_DO_MES_MS;
      const min = minutosDe(e.duracao_min);
      return { recurso: (e.recurso ?? "").trim().toUpperCase(), inicio, fim: inicio + min * MINUTO_MS, min };
    })
    .filter((p) => p.recurso && Number.isFinite(p.inicio))
    .sort((a, b) => a.recurso.localeCompare(b.recurso) || a.inicio - b.inicio);

  const saida: { recurso: string; inicio: number; fim: number; minutos: number; eventos: number }[] = [];
  for (const p of brutas) {
    const ultima = saida[saida.length - 1];
    if (ultima && ultima.recurso === p.recurso && p.inicio - ultima.fim <= EMENDA_MIN * MINUTO_MS) {
      ultima.fim = Math.max(ultima.fim, p.fim);
      ultima.minutos += p.min;
      ultima.eventos += 1;
    } else {
      saida.push({ recurso: p.recurso, inicio: p.inicio, fim: p.fim, minutos: p.min, eventos: 1 });
    }
  }
  return saida.map((p) => ({
    recurso: p.recurso,
    inicio: new Date(p.inicio).toISOString(),
    fim: new Date(p.fim).toISOString(),
    minutos: p.minutos,
    eventos: p.eventos,
  }));
}

export interface DiaDoMes {
  recurso: string;

  dia: string;
  minutosProduzindo: number;

  minutosParadaProducao: number;

  minutosManutencao: number;
}

export function diasDoMes(eventos: readonly EventoDoMes[]): DiaDoMes[] {
  const mapa = new Map<string, DiaDoMes>();
  for (const e of eventos) {
    const recurso = (e.recurso ?? "").trim().toUpperCase();
    const t = Date.parse(e.inicio);
    if (!recurso || !Number.isFinite(t)) continue;
    const dia = new Date(t).toISOString().slice(0, 10);
    const chave = `${recurso}|${dia}`;
    let d = mapa.get(chave);
    if (!d) {
      d = { recurso, dia, minutosProduzindo: 0, minutosParadaProducao: 0, minutosManutencao: 0 };
      mapa.set(chave, d);
    }
    const min = minutosDe(e.duracao_min);
    const estado = (e.estado ?? "").toUpperCase();
    if (estado === "PRODUCAO") d.minutosProduzindo += min;
    else if (estado === "PARADA") {
      const balde = baldeDe({
        parada: { nomeParada: e.parada_nome ?? "", tipoParada: { nomeTipoParada: e.parada_tipo ?? "" } },
      });
      if (balde !== "producao") continue;
      d.minutosParadaProducao += min;
      if (ehParadaDeManutencao(e.parada_nome, e.parada_tipo)) d.minutosManutencao += min;
    }
  }
  return [...mapa.values()].sort((a, b) => a.recurso.localeCompare(b.recurso) || a.dia.localeCompare(b.dia));
}

export const ANTES_MAX_H = 2;

export const DEPOIS_MAX_H = 12;

export type ComoLigou = "contem" | "antes" | "depois";

export const ROTULO_LIGACAO: Record<ComoLigou, string> = {
  contem: "parada em curso na abertura",
  antes: "parada até 2 h antes da abertura",
  depois: "parada depois da abertura (intervenção)",
};

export interface Ligacao {
  parada: ParadaDeManutencao;
  como: ComoLigou;

  distanciaMin: number;

  outrasNaJanela: number;
}

export function ligarAParada(
  abertura: Date,
  fim: Date | null,
  paradas: readonly ParadaDeManutencao[],
  depoisMaxH: number = DEPOIS_MAX_H
): Ligacao | null {
  const a = abertura.getTime();
  const limiteDepois = Math.min(a + depoisMaxH * HORA_MS, fim ? fim.getTime() : Infinity);
  const candidatas: { parada: ParadaDeManutencao; como: ComoLigou; distanciaMin: number; peso: number }[] = [];
  for (const p of paradas) {
    const i = Date.parse(p.inicio);
    const f = Date.parse(p.fim);
    if (i <= a && a <= f) candidatas.push({ parada: p, como: "contem", distanciaMin: 0, peso: 0 });
    else if (f < a && a - f <= ANTES_MAX_H * HORA_MS)
      candidatas.push({ parada: p, como: "antes", distanciaMin: (a - f) / MINUTO_MS, peso: 1 });
    else if (i > a && i <= limiteDepois)
      candidatas.push({ parada: p, como: "depois", distanciaMin: (i - a) / MINUTO_MS, peso: 2 });
  }
  if (!candidatas.length) return null;
  candidatas.sort((x, y) => x.peso - y.peso || x.distanciaMin - y.distanciaMin);
  const [melhor] = candidatas;
  return {
    parada: melhor.parada,
    como: melhor.como,
    distanciaMin: melhor.distanciaMin,
    outrasNaJanela: candidatas.length - 1,
  };
}

export type PorQueSemLigacao =
  | "máquina sem MES"
  | "abertura sem hora"
  | "fora do período lido do MES"
  | "nenhuma parada MANUTENÇÃO na janela";

export interface LinhaDaFalha {
  id: string;
  maquina: string;
  parte: string | null;
  recurso: string | null;
  urgencia: string;
  estado: ChamadoVivo["estado"];
  descricao: string;

  dia: string;
  tempos: TemposDoChamado;
  horasTrabalhadas: number | null;
  ligacao: Ligacao | null;

  compartilhada: boolean;
  semLigacao: PorQueSemLigacao | null;

  contaNoMttr: boolean;
}

export function contaNoMttr(diaDaAbertura: string): boolean {
  return diaDaAbertura >= INICIO_DO_REGISTRO_NA_PLATAFORMA;
}

export interface PeriodoDoMes {
  inicio: Date;
  fim: Date;
}

export function linhasDasFalhas(
  chamados: readonly ChamadoDaConfiabilidade[],
  paradas: readonly ParadaDeManutencao[],
  periodoDoMes: PeriodoDoMes | null,
  cadastro: readonly string[] = []
): LinhaDaFalha[] {
  const porRecurso = new Map<string, ParadaDeManutencao[]>();
  for (const p of paradas) {
    if (!porRecurso.has(p.recurso)) porRecurso.set(p.recurso, []);
    porRecurso.get(p.recurso)!.push(p);
  }

  const linhas: LinhaDaFalha[] = [];
  for (const c of chamados) {
    if (!ehFalha(c, cadastro)) continue;
    const tempos = temposDoChamado(c);
    if (!tempos) continue;
    const maquina = maquinaDoLocal(c.local, cadastro)!;
    const recurso = recursoDaLinha(maquina);

    let ligacao: Ligacao | null = null;
    let semLigacao: PorQueSemLigacao | null = null;
    if (!recurso) semLigacao = "máquina sem MES";
    else if (!temHora(tempos.abertura)) semLigacao = "abertura sem hora";
    else if (
      !periodoDoMes ||
      tempos.abertura.getTime() < periodoDoMes.inicio.getTime() ||
      tempos.abertura.getTime() > periodoDoMes.fim.getTime()
    )
      semLigacao = "fora do período lido do MES";
    else {
      ligacao = ligarAParada(tempos.abertura, tempos.fim, porRecurso.get(recurso) ?? []);
      if (!ligacao) {

        const fimDaJanela = Math.min(
          tempos.abertura.getTime() + DEPOIS_MAX_H * HORA_MS,
          tempos.fim ? tempos.fim.getTime() : Infinity
        );
        semLigacao = fimDaJanela > periodoDoMes.fim.getTime() ? "fora do período lido do MES" : "nenhuma parada MANUTENÇÃO na janela";
      }
    }

    const dia = diaDaAbertura(tempos.abertura);
    linhas.push({
      id: c.id,
      maquina,
      parte: parteDaMaquina(c.local, cadastro),
      recurso,
      urgencia: c.urgencia,
      estado: c.estado,
      descricao: c.descricao,
      dia,
      tempos,
      horasTrabalhadas: c.horasTrabalhadas,
      ligacao,
      compartilhada: false,
      semLigacao,
      contaNoMttr: contaNoMttr(dia),
    });
  }

  const usos = new Map<string, number>();
  const chaveDa = (p: ParadaDeManutencao) => `${p.recurso}|${p.inicio}`;
  for (const l of linhas) if (l.ligacao) usos.set(chaveDa(l.ligacao.parada), (usos.get(chaveDa(l.ligacao.parada)) ?? 0) + 1);
  for (const l of linhas) if (l.ligacao) l.compartilhada = (usos.get(chaveDa(l.ligacao.parada)) ?? 0) > 1;

  return linhas.sort((a, b) => b.tempos.abertura.getTime() - a.tempos.abertura.getTime());
}

export interface Janela {
  inicio: Date;
  fim: Date;
}

export interface IndicadorDaMaquina {
  maquina: string;
  recurso: string | null;

  chamados: number;

  falhas: number;

  mttrH: number | null;
  mttrMedianaH: number | null;

  amostraMttr: number;

  antesDoRegistro: number;
  esperaMediaH: number | null;
  amostraEspera: number;
  atendimentoMedioH: number | null;
  amostraAtendimento: number;

  mtbfCalendarioDias: number | null;
  diasNoPeriodo: number;

  horasProduzindo: number | null;

  mtbfProduzindoH: number | null;

  ligados: number;
  ligaveis: number;

  mttrMesMin: number | null;

  minutosManutencao: number | null;

  minutosEmTurno: number | null;

  disponibilidadePerdida: number | null;
}

const media = (v: readonly number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);

function diasDaJanela(j: Janela): { de: string; ate: string } {
  return { de: hojeNaFabricaISO(j.inicio), ate: hojeNaFabricaISO(j.fim) };
}

export function indicadoresPorMaquina(
  linhas: readonly LinhaDaFalha[],
  dias: readonly DiaDoMes[],
  janela: Janela
): IndicadorDaMaquina[] {
  const { de, ate } = diasDaJanela(janela);
  const diasNoPeriodo = Math.max(0, (janela.fim.getTime() - janela.inicio.getTime()) / DIA_MS);
  const dentro = linhas.filter((l) => l.dia >= de && l.dia <= ate);

  const porMaquina = new Map<string, LinhaDaFalha[]>();
  for (const l of dentro) {
    if (!porMaquina.has(l.maquina)) porMaquina.set(l.maquina, []);
    porMaquina.get(l.maquina)!.push(l);
  }

  const saida: IndicadorDaMaquina[] = [];
  for (const [maquina, ls] of porMaquina) {
    const recurso = ls[0].recurso;
    const falhas = new Set(ls.map((l) => l.dia)).size;
    const medidos = ls.filter((l) => l.contaNoMttr);
    const totais = medidos.map((l) => l.tempos.totalH).filter((x): x is number => x !== null);
    const esperas = medidos.map((l) => l.tempos.esperaH).filter((x): x is number => x !== null);
    const atendimentos = medidos.map((l) => l.tempos.atendimentoH).filter((x): x is number => x !== null);

    let horasProduzindo: number | null = null;
    let minutosManutencao: number | null = null;
    let minutosEmTurno: number | null = null;
    if (recurso) {
      const doRecurso = dias.filter((d) => d.recurso === recurso && d.dia >= de && d.dia <= ate);
      if (doRecurso.length) {
        const prod = doRecurso.reduce((s, d) => s + d.minutosProduzindo, 0);
        horasProduzindo = prod / 60;
        minutosManutencao = doRecurso.reduce((s, d) => s + d.minutosManutencao, 0);
        minutosEmTurno = prod + doRecurso.reduce((s, d) => s + d.minutosParadaProducao, 0);
      }
    }
    const ligaveis = ls.filter((l) => l.ligacao || l.semLigacao === "nenhuma parada MANUTENÇÃO na janela");
    const ligados = ligaveis.filter((l) => l.ligacao);

    saida.push({
      maquina,
      recurso,
      chamados: ls.length,
      falhas,
      mttrH: media(totais),
      mttrMedianaH: mediana(totais),
      amostraMttr: totais.length,
      antesDoRegistro: ls.length - medidos.length,
      esperaMediaH: media(esperas),
      amostraEspera: esperas.length,
      atendimentoMedioH: media(atendimentos),
      amostraAtendimento: atendimentos.length,
      mtbfCalendarioDias: falhas > 0 ? diasNoPeriodo / falhas : null,
      diasNoPeriodo,
      horasProduzindo,
      mtbfProduzindoH: horasProduzindo !== null && falhas > 0 ? horasProduzindo / falhas : null,
      ligados: ligados.length,
      ligaveis: ligaveis.length,
      mttrMesMin: media(ligados.map((l) => l.ligacao!.parada.minutos)),
      minutosManutencao,
      minutosEmTurno,
      disponibilidadePerdida:
        minutosManutencao !== null && minutosEmTurno ? (minutosManutencao / minutosEmTurno) * 100 : null,
    });
  }
  return saida.sort((a, b) => b.falhas - a.falhas || b.chamados - a.chamados || a.maquina.localeCompare(b.maquina, "pt-BR"));
}

export function perdaPorManutencaoNoMes(
  dias: readonly DiaDoMes[],
  janela: Janela
): { recurso: string; minutosManutencao: number; minutosEmTurno: number; disponibilidadePerdida: number | null }[] {
  const { de, ate } = diasDaJanela(janela);
  const mapa = new Map<string, { manut: number; turno: number }>();
  for (const d of dias) {
    if (d.dia < de || d.dia > ate) continue;
    const o = mapa.get(d.recurso) ?? { manut: 0, turno: 0 };
    o.manut += d.minutosManutencao;
    o.turno += d.minutosProduzindo + d.minutosParadaProducao;
    mapa.set(d.recurso, o);
  }
  return [...mapa.entries()]
    .map(([recurso, o]) => ({
      recurso,
      minutosManutencao: o.manut,
      minutosEmTurno: o.turno,
      disponibilidadePerdida: o.turno > 0 ? (o.manut / o.turno) * 100 : null,
    }))
    .sort((a, b) => a.recurso.localeCompare(b.recurso));
}

export function mesesDaJanela(j: Janela): { mes: string; janela: Janela; parcial: boolean }[] {
  const saida: { mes: string; janela: Janela; parcial: boolean }[] = [];
  const primeiro = hojeNaFabricaISO(j.inicio);
  let [a, m] = primeiro.split("-").map(Number);
  for (let guarda = 0; guarda < 120; guarda++) {
    const inicioMes = new Date(Date.UTC(a, m - 1, 1, HORAS_ATRAS_DO_UTC));
    if (inicioMes.getTime() > j.fim.getTime()) break;
    const fimMes = new Date(Date.UTC(a, m, 1, HORAS_ATRAS_DO_UTC) - 1);
    const inicio = inicioMes.getTime() < j.inicio.getTime() ? j.inicio : inicioMes;
    const fim = fimMes.getTime() > j.fim.getTime() ? j.fim : fimMes;
    saida.push({
      mes: `${a}-${String(m).padStart(2, "0")}`,
      janela: { inicio, fim },
      parcial: fim.getTime() !== fimMes.getTime() || inicio.getTime() !== inicioMes.getTime(),
    });
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return saida;
}

export interface PontoDaTendencia {
  mes: string;
  parcial: boolean;
  falhas: number;
  mttrH: number | null;
  mtbfCalendarioDias: number | null;
  mtbfProduzindoH: number | null;
}

export function tendenciaDaMaquina(
  maquina: string,
  linhas: readonly LinhaDaFalha[],
  dias: readonly DiaDoMes[],
  janela: Janela
): PontoDaTendencia[] {
  const daMaquina = linhas.filter((l) => l.maquina === maquina);
  return mesesDaJanela(janela).map(({ mes, janela: jm, parcial }) => {
    const [ind] = indicadoresPorMaquina(daMaquina, dias, jm);
    return {
      mes,
      parcial,
      falhas: ind?.falhas ?? 0,
      mttrH: ind?.mttrH ?? null,
      mtbfCalendarioDias: ind?.mtbfCalendarioDias ?? null,
      mtbfProduzindoH: ind?.mtbfProduzindoH ?? null,
    };
  });
}

export interface ItemDoPareto {
  maquina: string;
  falhas: number;
  chamados: number;

  fatia: number;

  acumulado: number;

  dosOitenta: boolean;
}

export const CORTE_DO_PARETO = 80;

export function paretoDasFalhas(indicadores: readonly IndicadorDaMaquina[]): ItemDoPareto[] {
  const total = indicadores.reduce((s, i) => s + i.falhas, 0);
  let acc = 0;
  return [...indicadores]
    .sort((a, b) => b.falhas - a.falhas || b.chamados - a.chamados || a.maquina.localeCompare(b.maquina, "pt-BR"))
    .map((i) => {
      const antes = acc;
      acc += i.falhas;
      return {
        maquina: i.maquina,
        falhas: i.falhas,
        chamados: i.chamados,
        fatia: total ? (i.falhas / total) * 100 : 0,
        acumulado: total ? (acc / total) * 100 : 0,

        dosOitenta: total > 0 && (antes / total) * 100 < CORTE_DO_PARETO,
      };
    });
}

export type Criticidade = "A" | "B" | "C";

export const MAQUINAS_DA_PROGRAMACAO: readonly string[] = [
  "Linha Alfa",
  "Linha Beta",
  "Pintura 02",
  "Prensa 01",
  "Centro de Usinagem 01",
];

export const FALHAS_PARA_B = 2;

export function criticidadeSugerida(maquina: string, falhas: number): Criticidade {
  const chave = chaveEquipamento(maquina);
  if (MAQUINAS_DA_PROGRAMACAO.some((m) => chaveEquipamento(m) === chave)) return "A";
  return falhas >= FALHAS_PARA_B ? "B" : "C";
}

export function criticidadeDaMaquina(
  maquina: string,
  falhas: number,
  cadastradas: ReadonlyMap<string, Criticidade>
): { valor: Criticidade; sugerida: boolean } {
  const doCadastro = cadastradas.get(chaveEquipamento(maquina));
  if (doCadastro) return { valor: doCadastro, sugerida: false };
  return { valor: criticidadeSugerida(maquina, falhas), sugerida: true };
}

export function lerCriticidade(v: unknown): Criticidade | null {
  const t = String(v ?? "").trim().toUpperCase();
  return t === "A" || t === "B" || t === "C" ? t : null;
}

export function comecoDosChamados(chamados: readonly Pick<ChamadoDaConfiabilidade, "abertoEm">[]): Date | null {
  let dia: string | null = null;
  for (const c of chamados) {
    if (!c.abertoEm || Number.isNaN(c.abertoEm.getTime())) continue;
    const d = diaDaAbertura(c.abertoEm);
    if (dia === null || d < dia) dia = d;
  }
  if (dia === null) return null;
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d, HORAS_ATRAS_DO_UTC));
}

export interface ResumoDaLigacao {

  chamados: number;
  emMaquinaComMes: number;
  ligaveis: number;
  ligados: number;
  porComo: Record<ComoLigou, number>;
  semLigacao: Record<PorQueSemLigacao, number>;
  compartilhadas: number;
}

export function resumoDaLigacao(linhas: readonly LinhaDaFalha[]): ResumoDaLigacao {
  const porComo: Record<ComoLigou, number> = { contem: 0, antes: 0, depois: 0 };
  const semLigacao: Record<PorQueSemLigacao, number> = {
    "máquina sem MES": 0,
    "abertura sem hora": 0,
    "fora do período lido do MES": 0,
    "nenhuma parada MANUTENÇÃO na janela": 0,
  };
  let ligados = 0;
  let compartilhadas = 0;
  for (const l of linhas) {
    if (l.ligacao) {
      ligados++;
      porComo[l.ligacao.como]++;
      if (l.compartilhada) compartilhadas++;
    } else if (l.semLigacao) semLigacao[l.semLigacao]++;
  }
  const emMaquinaComMes = linhas.filter((l) => l.recurso).length;
  return {
    chamados: linhas.length,
    emMaquinaComMes,
    ligaveis: ligados + semLigacao["nenhuma parada MANUTENÇÃO na janela"],
    ligados,
    porComo,
    semLigacao,
    compartilhadas,
  };
}

export interface EquipamentoDoCadastro {
  nome: string;
  ativo: boolean;

  criticidade: string | null;
}

export interface MesDaConfiabilidade {

  de: string;

  ate: string;
  dias: DiaDoMes[];
  paradas: ParadaDeManutencao[];
  eventos: number;
  truncado: boolean;

  lidoEm: string;

  ultimaColeta: string | null;
}

export type RespostaDaConfiabilidade =
  | {
      ok: true;
      chamados: ChamadoNoBanco[];
      equipamentos: EquipamentoDoCadastro[];

      criticidadeNoCadastro: boolean;
      mes: MesDaConfiabilidade | null;

      mesErro: string | null;
    }
  | { ok: false; mensagem: string; oQueFazer?: string };

export type PeriodoDaConfiabilidade = "tudo" | "6" | "3";

export function painelDaConfiabilidade(
  dados: Extract<RespostaDaConfiabilidade, { ok: true }>,
  periodo: PeriodoDaConfiabilidade,
  agora: Date
) {
  const chamados = dados.chamados.map(chamadoDoBanco);
  const cadastro = dados.equipamentos.map((e) => e.nome);
  const comeco = comecoDosChamados(chamados);
  if (!comeco) return null;
  const mes = dados.mes;
  const periodoMes = mes ? { inicio: new Date(mes.de), fim: new Date(mes.ate) } : null;
  const linhas = linhasDasFalhas(chamados, mes?.paradas ?? [], periodoMes, cadastro);

  const meses = periodo === "tudo" ? null : Number(periodo);
  const desde = meses ? new Date(agora.getTime() - meses * 30 * DIA_MS) : comeco;
  const janela: Janela = { inicio: desde.getTime() < comeco.getTime() ? comeco : desde, fim: agora };
  const dias = mes?.dias ?? [];
  const indicadores = indicadoresPorMaquina(linhas, dias, janela);
  const deDia = hojeNaFabricaISO(janela.inicio);
  const naJanela = linhas.filter((l) => l.dia >= deDia);

  const usadas = new Set(naJanela.filter((l) => l.ligacao).map((l) => `${l.ligacao!.parada.recurso}|${l.ligacao!.parada.inicio}`));
  const paradasSemChamado = (mes?.paradas ?? []).filter(
    (p) => Date.parse(p.inicio) >= janela.inicio.getTime() && !usadas.has(`${p.recurso}|${p.inicio}`)
  );

  const criticidades = new Map<string, Criticidade>();
  for (const e of dados.equipamentos) {
    const c = lerCriticidade(e.criticidade);
    if (c) criticidades.set(chaveEquipamento(e.nome), c);
  }
  const noCadastro = new Set(cadastro.map(chaveEquipamento));
  const tendencias = new Map(indicadores.map((i) => [i.maquina, tendenciaDaMaquina(i.maquina, linhas, dias, janela)]));

  return {
    janela,
    linhas: naJanela,
    indicadores,
    pareto: paretoDasFalhas(indicadores),
    resumo: resumoDaLigacao(naJanela),
    perda: perdaPorManutencaoNoMes(dias, janela),
    paradasSemChamado,
    criticidades,
    noCadastro,
    tendencias,
    totalFalhas: indicadores.reduce((s, i) => s + i.falhas, 0),
  };
}

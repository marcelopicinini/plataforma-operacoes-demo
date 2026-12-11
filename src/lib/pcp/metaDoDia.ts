import type { RoteiroOp, OperacaoRoteiro } from "./roteiro";
import type { ItemEstimado } from "./estimativa";
import type { MaquinaProgramacao } from "./parse";
import { JORNADA_PADRAO as JORNADA_DA_CASA, horaParaMinutos } from "./jornada";

export function operacoesDoPlano(
  maquina: MaquinaProgramacao,
  estimativas: ItemEstimado[]
): OperacaoRoteiro[] {
  return maquina.itens.map((it, i) => {
    const est = estimativas[i];
    return {
      op: it.op,
      seq: Number(String(it.seq).replace(/\D/g, "")) || 0,
      centro: maquina.centro,
      maquina: maquina.descricao,
      item: it.item ?? "",
      cliente: (it.cliente ?? "").trim(),
      ferramenta: (it.ferramenta ?? "").trim(),

      qtd: Math.max(0, (it.qtdPrev ?? 0) - (est?.pecasParaAmanha ?? 0)),
      dtTermino: it.dtTermino,
      posicao: i,
      duracaoMin: est?.duracaoMin ?? 0,
      ajusteMin: est?.ajusteMin ?? 0,
      trocouFerramenta: est?.trocouFerramenta ?? false,
      erpInicio: it.erpInicio ?? "",
      erpFim: it.erpFim ?? "",
      inicio: est?.inicioEm ?? null,
      fim: est?.fimEm ?? null,
      furouFila: false,
    };
  });
}

export interface PontoDaMeta {

  hora: number;

  pecasAcumulados: number;

  pecasNaHora: number;

  passou: boolean;
}

export interface Jornada {

  inicioMin: number;

  duracaoMin: number;
}

export const JORNADA_PADRAO: Jornada = {
  inicioMin: horaParaMinutos(JORNADA_DA_CASA.horaInicio),
  duracaoMin: Math.round(JORNADA_DA_CASA.jornadaHoras * 60),
};

export type SituacaoTurno = "antes" | "dentro" | "depois";

export interface MetaDaMaquina {
  maquina: string;

  curva: PontoDaMeta[];

  metaDoDia: number;

  esperadoAgora: number;

  opAtual: OperacaoRoteiro | null;

  proximaOp: OperacaoRoteiro | null;

  ultimaOp: OperacaoRoteiro | null;

  fila: OperacaoRoteiro[];

  opsDoDia: number;

  opsAteAgora: number;

  trocaEm: Date | null;
  turno: SituacaoTurno;
  inicioTurno: Date;
  fimTurno: Date;
}

export function pecasNaJanela(
  o: OperacaoRoteiro,
  de: Date,
  ate: Date,
  jornada: Jornada = JORNADA_PADRAO
): number {
  if (!o.inicio || !o.fim) return 0;
  const ini = o.inicio.getTime();
  const fim = o.fim.getTime();
  if (fim <= ini) return 0;

  const inicioSobreposto = Math.max(ini, de.getTime());
  const fimSobreposto = Math.min(fim, ate.getTime());
  if (fimSobreposto <= inicioSobreposto) return 0;

  const minutosNaJanela = minutosUteis(inicioSobreposto, fimSobreposto, jornada);

  const minutosDeTrabalho = o.duracaoMin > 0 ? o.duracaoMin : (fim - ini) / 60_000;

  const fracao = Math.min(1, minutosNaJanela / minutosDeTrabalho);
  return o.qtd * fracao;
}

export function minutosUteis(de: number, ate: number, jornada: Jornada): number {
  if (ate <= de) return 0;

  let total = 0;
  const cursor = new Date(de);
  cursor.setHours(0, 0, 0, 0);

  cursor.setDate(cursor.getDate() - 1);

  for (let i = 0; i < 400 && cursor.getTime() < ate; i++) {
    const abre = new Date(cursor);
    abre.setMinutes(jornada.inicioMin);
    const fecha = new Date(cursor);
    fecha.setMinutes(jornada.inicioMin + jornada.duracaoMin);

    const iniUtil = Math.max(de, abre.getTime());
    const fimUtil = Math.min(ate, fecha.getTime());
    if (fimUtil > iniUtil) total += (fimUtil - iniUtil) / 60_000;

    cursor.setDate(cursor.getDate() + 1);
  }
  return total;
}

export function metaDaMaquina(

  roteiros: (RoteiroOp | OperacaoRoteiro)[],
  maquina: string,
  agora: Date,
  jornada: Jornada = JORNADA_PADRAO
): MetaDaMaquina {
  const emDia = (h: number, m = 0) => {
    const d = new Date(agora);
    d.setHours(h, m, 0, 0);
    return d;
  };

  const inicioTurno = emDia(0, jornada.inicioMin);
  const fimTurno = emDia(0, jornada.inicioMin + jornada.duracaoMin);

  const operacoes = roteiros
    .flatMap((r) => ("operacoes" in r ? r.operacoes : [r]))
    .filter((o) => o.maquina === maquina && o.inicio && o.fim)
    .filter(
      (o) =>
        o.fim!.getTime() > inicioTurno.getTime() &&
        o.inicio!.getTime() < fimTurno.getTime()
    )
    .sort((a, b) => a.inicio!.getTime() - b.inicio!.getTime());

  const horaInicio = Math.floor(jornada.inicioMin / 60);
  const horaFim = Math.ceil((jornada.inicioMin + jornada.duracaoMin) / 60);

  const curva: PontoDaMeta[] = [];
  let acumulado = 0;
  for (let h = horaInicio; h < horaFim; h++) {
    const fimDaHora = emDia(h + 1);
    const naHora = operacoes.reduce(
      (s, o) => s + pecasNaJanela(o, emDia(h), fimDaHora, jornada),
      0
    );
    acumulado += naHora;
    curva.push({

      hora: h % 24,
      pecasNaHora: Math.round(naHora),
      pecasAcumulados: Math.round(acumulado),
      passou: fimDaHora.getTime() <= agora.getTime(),
    });
  }

  const esperadoAgora = operacoes.reduce(
    (s, o) => s + pecasNaJanela(o, inicioTurno, agora, jornada),
    0
  );

  const t = agora.getTime();
  const opAtual =
    operacoes.find((o) => o.inicio!.getTime() <= t && o.fim!.getTime() > t) ?? null;
  const proximaOp = operacoes.find((o) => o.inicio!.getTime() > t) ?? null;

  const turno: SituacaoTurno =
    t < inicioTurno.getTime() ? "antes" : t >= fimTurno.getTime() ? "depois" : "dentro";

  return {
    maquina,
    curva,
    metaDoDia: Math.round(acumulado),
    esperadoAgora: Math.round(esperadoAgora),
    opAtual,
    proximaOp,
    ultimaOp: operacoes[operacoes.length - 1] ?? null,
    fila: operacoes,
    opsDoDia: new Set(operacoes.map((o) => o.op)).size,
    opsAteAgora: opsFechadas(operacoes, t),

    trocaEm: opAtual?.fim ?? proximaOp?.inicio ?? null,
    turno,
    inicioTurno,
    fimTurno,
  };
}

function opsFechadas(operacoes: OperacaoRoteiro[], t: number): number {
  const pendentes = new Set<string>();
  const vistas = new Set<string>();
  for (const o of operacoes) {
    vistas.add(o.op);
    if (o.fim!.getTime() > t) pendentes.add(o.op);
  }
  return [...vistas].filter((op) => !pendentes.has(op)).length;
}

export type Situacao = "adiantado" | "no_ritmo" | "atrasado" | "sem_referencia";

export interface Comparacao {
  situacao: Situacao;

  diferenca: number;

  rotulo: string;
}

export function compararComMeta(
  esperado: number,
  realizado: number | null,
  toleranciaPercentual = 5
): Comparacao {
  if (realizado === null)
    return {
      situacao: "sem_referencia",
      diferenca: 0,
      rotulo: "sem apontamento hoje: nem o MES nem a tela da máquina (/apontar) registraram peças",
    };

  const diferenca = Math.round(realizado - esperado);
  const tolerancia = Math.max(1, (esperado * toleranciaPercentual) / 100);

  if (Math.abs(diferenca) <= tolerancia)
    return { situacao: "no_ritmo", diferenca, rotulo: "no ritmo" };
  if (diferenca > 0)
    return { situacao: "adiantado", diferenca, rotulo: `${diferenca} pç à frente` };
  return { situacao: "atrasado", diferenca, rotulo: `${Math.abs(diferenca)} pç atrás` };
}

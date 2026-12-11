import { diaIso } from "./calendario";
import { identidadeDaOp } from "./identidade";
import { ehRevisaoFinal, formatarData, formatarDia, parseEntrega } from "./roteiro";

export interface OperacaoParaEntrega {
  op: string;
  seq: number;
  centro: string;
  maquina: string;
  item: string;
  cliente: string;

  dtTermino: string;

  inicio: Date | null;
  fim: Date | null;
}

export interface EtapaDaSugestao {
  seq: number;
  centro: string;
  maquina: string;
  inicio: Date | null;
  fim: Date | null;
}

export type TipoDeAlerta = "ultima-antes" | "comeca-antes" | "sem-horario" | "etapa-faltando";

export interface AlertaDeEntrega {
  tipo: TipoDeAlerta;
  texto: string;
}

export interface SugestaoDeEntrega {
  op: string;
  item: string;
  cliente: string;

  etapas: EtapaDaSugestao[];

  ultimaPelaData: EtapaDaSugestao | null;

  data: Date | null;
  porque: string;
  alertas: AlertaDeEntrega[];
}

export interface OpcoesDaSugestao {

  base: Date;

  paradaDoDia?: (iso: string) => string | null;

  paradaParcialDoDia?: (iso: string) => string | null;
}

const NOMES_DO_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

const meiaNoite = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const somarDias = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function temDataValida(ops: readonly Pick<OperacaoParaEntrega, "dtTermino">[], base: Date): boolean {
  return ops.some((o) => parseEntrega(o.dtTermino, base) !== null);
}

export function proximoDiaUtil(
  d: Date,
  paradaDoDia?: (iso: string) => string | null
): { data: Date; pulos: string[] } {
  let atual = meiaNoite(d);
  const pulos: string[] = [];
  for (let i = 0; i < 60; i++) {
    const dow = atual.getDay();
    const parada = paradaDoDia?.(diaIso(atual)) ?? null;
    if (dow === 0 || dow === 6) pulos.push(`${formatarDia(atual)} é ${NOMES_DO_DIA[dow]}`);
    else if (parada !== null) pulos.push(`${formatarDia(atual)} tem parada de fábrica${parada ? ` (${parada})` : ""}`);
    else break;
    atual = somarDias(atual, 1);
  }
  return { data: atual, pulos };
}

const nome = (e: EtapaDaSugestao) => `${e.maquina} (seq ${e.seq})`;

export function sugerirParaOp(ops: readonly OperacaoParaEntrega[], opcoes: OpcoesDaSugestao): SugestaoDeEntrega {
  const etapas: EtapaDaSugestao[] = [...ops]
    .sort((a, b) => a.seq - b.seq)
    .map((o) => ({ seq: o.seq, centro: o.centro, maquina: o.maquina, inicio: o.inicio, fim: o.fim }));
  const primeira = ops[0];
  const alertas: AlertaDeEntrega[] = [];

  const comHorario = etapas.filter((e) => e.fim !== null);
  let ultimaPelaData: EtapaDaSugestao | null = null;
  for (const e of comHorario) {
    if (!ultimaPelaData || e.fim!.getTime() > ultimaPelaData.fim!.getTime()) ultimaPelaData = e;
  }

  const ultimaDoRoteiro = etapas[etapas.length - 1];
  if (ultimaDoRoteiro?.fim && ultimaPelaData && ultimaPelaData !== ultimaDoRoteiro) {
    const anteriores = comHorario.filter((e) => e.seq < ultimaDoRoteiro.seq);
    let pior: EtapaDaSugestao | null = null;
    for (const e of anteriores) if (!pior || e.fim!.getTime() > pior.fim!.getTime()) pior = e;
    if (pior && pior.fim!.getTime() > ultimaDoRoteiro.fim.getTime()) {
      alertas.push({
        tipo: "ultima-antes",
        texto:
          `A última operação, ${ultimaDoRoteiro.maquina}, está planejada para ${formatarData(ultimaDoRoteiro.fim)}, ` +
          `mas a ${pior.maquina}, antes dela no roteiro, só termina ${formatarData(pior.fim)}: ` +
          `a data da última operação está errada; a sugestão usa ${formatarDia(ultimaPelaData.fim)} + 1.`,
      });
    }
  }

  const naFila = etapas.filter((e) => !ehRevisaoFinal(e.centro) && !ehRevisaoFinal(e.maquina));
  for (let k = 1; k < naFila.length; k++) {
    const ant = naFila[k - 1];
    const cur = naFila[k];
    if (ant.fim && cur.inicio && cur.seq > ant.seq && cur.inicio.getTime() < ant.fim.getTime()) {
      alertas.push({
        tipo: "comeca-antes",
        texto: `A ${cur.maquina} começa ${formatarData(cur.inicio)}, antes de a ${ant.maquina} (etapa anterior) terminar ${formatarData(ant.fim)}: furo no roteiro.`,
      });
    }
  }

  for (const e of etapas) {
    if (e.fim === null) {
      alertas.push({
        tipo: "sem-horario",
        texto: `A ${nome(e)} não tem horário no plano (máquina sem parâmetro cadastrado): a sugestão pode estar otimista.`,
      });
    }
  }

  const seqs = [...new Set(etapas.map((e) => e.seq).filter((s) => s > 0))].sort((a, b) => a - b);
  if (seqs.length >= 2) {
    const mdc = (a: number, b: number): number => (b === 0 ? a : mdc(b, a % b));
    const passo = seqs.reduce((g, s) => mdc(g, s));
    if (passo > 0) {
      const faltam: number[] = [];
      for (let k = 1; k < seqs.length && faltam.length <= 20; k++) {
        for (let s = seqs[k - 1] + passo; s < seqs[k]; s += passo) faltam.push(s);
      }
      if (faltam.length > 0) {
        alertas.push({
          tipo: "etapa-faltando",
          texto: `${faltam.length === 1 ? "A etapa" : "As etapas"} seq ${faltam.join(", ")} do roteiro não ${faltam.length === 1 ? "está" : "estão"} em nenhuma fila da programação: a sugestão pode estar otimista.`,
        });
      }
    }
  }

  let data: Date | null = null;
  let porque: string;
  if (!ultimaPelaData) {
    porque = "Nenhuma operação desta OP tem horário no plano: não há de onde sugerir a data.";
  } else {
    const mais1 = somarDias(ultimaPelaData.fim!, 1);
    const { data: util, pulos } = proximoDiaUtil(mais1, opcoes.paradaDoDia);
    data = util;
    porque =
      `Última máquina pelo plano: ${ultimaPelaData.maquina} termina ${formatarData(ultimaPelaData.fim)}; ` +
      `+1 dia = ${formatarDia(mais1)}`;
    if (pulos.length > 0) porque += ` (${pulos.join(", ")}), passa para ${NOMES_DO_DIA[util.getDay()]} ${formatarDia(util)}`;
    porque += ".";
    const parcial = opcoes.paradaParcialDoDia?.(diaIso(util)) ?? null;
    if (parcial) porque += ` Em ${formatarDia(util)} há parada só de algumas máquinas (${parcial}); a data foi mantida.`;
  }

  return {
    op: primeira?.op ?? "",
    item: primeira?.item ?? "",
    cliente: ops.find((o) => o.cliente)?.cliente ?? "",
    etapas,
    ultimaPelaData,
    data,
    porque,
    alertas,
  };
}

export function sugerirEntregas(
  operacoes: readonly OperacaoParaEntrega[],
  opcoes: OpcoesDaSugestao
): SugestaoDeEntrega[] {
  const porOp = new Map<string, OperacaoParaEntrega[]>();
  for (const o of operacoes) {
    const k = identidadeDaOp(o.op);
    const lista = porOp.get(k) ?? [];
    lista.push(o);
    porOp.set(k, lista);
  }
  const fora: SugestaoDeEntrega[] = [];
  for (const lista of porOp.values()) {
    if (temDataValida(lista, opcoes.base)) continue;
    fora.push(sugerirParaOp(lista, opcoes));
  }
  return fora.sort((a, b) => {
    const pa = a.alertas.length > 0 ? 0 : 1;
    const pb = b.alertas.length > 0 ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return (a.data?.getTime() ?? Infinity) - (b.data?.getTime() ?? Infinity) || a.op.localeCompare(b.op);
  });
}

export function contarSemData(
  operacoes: readonly Pick<OperacaoParaEntrega, "op" | "dtTermino">[],
  base: Date
): number {
  const porOp = new Map<string, Pick<OperacaoParaEntrega, "dtTermino">[]>();
  for (const o of operacoes) {
    const k = identidadeDaOp(o.op);
    const lista = porOp.get(k) ?? [];
    lista.push(o);
    porOp.set(k, lista);
  }
  let n = 0;
  for (const lista of porOp.values()) if (!temDataValida(lista, base)) n++;
  return n;
}

export function rotuloDoAlerta(s: SugestaoDeEntrega): string {
  if (s.alertas.length === 0) return "";
  const tipos = new Set(s.alertas.map((a) => a.tipo));
  if (tipos.has("ultima-antes")) return "última operação com data errada";
  if (tipos.has("comeca-antes")) return "furo no roteiro";
  return "falta horário";
}

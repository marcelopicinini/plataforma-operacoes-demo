import {
  MINIMO_PADRAO_M_MIN,
  MINIMO_PARA_CONTAR_MIN,
  opMedeVelocidade,
  resumirPeriodo,
  type DiaMaquina,
  type OpDaMaquina,
} from "../mes/eficiencia";
import { chaveDaOp } from "../mes/familiaDoDw";
import { SomaDePerda, type LinhaDeProducao } from "../producao/perda";
import { mediana } from "../estatistica";

export const MINIMO_OPS_DESEMPENHO = 3;

export const COBERTURA_MINIMA_DA_QUALIDADE = 0.5;

export interface Disponibilidade {

  valor: number | null;
  minutosProduzindo: number;

  minutosParados: number;

  minutosLigado: number;
}

export function disponibilidadeDosDias(dias: readonly DiaMaquina[]): Disponibilidade {
  const r = resumirPeriodo([...dias]);
  const ligado = r.minutosProduzindo + r.minutosParadaProducao;
  return {
    valor: ligado > 0 ? r.ocupacao : null,
    minutosProduzindo: r.minutosProduzindo,
    minutosParados: r.minutosParadaProducao,
    minutosLigado: ligado,
  };
}

export type OrigemDoPadrao = "cadastro" | "familia" | "maquina";

export interface ReguaDoPadrao {

  porFamilia: ReadonlyMap<string, number>;

  daMaquina: number | null;

  familiaDe: (o: Pick<OpDaMaquina, "ordem" | "item">) => string;
}

export function padroesDasFamilias(
  ops: readonly OpDaMaquina[],
  familiaDe: ReguaDoPadrao["familiaDe"]
): Map<string, number> {
  const porFamilia = new Map<string, number[]>();
  for (const o of ops) {
    if (!(o.padrao >= MINIMO_PADRAO_M_MIN)) continue;
    const f = familiaDe(o);
    if (!f) continue;
    const lista = porFamilia.get(f) ?? [];
    lista.push(o.padrao);
    porFamilia.set(f, lista);
  }
  const saida = new Map<string, number>();
  for (const [f, lista] of porFamilia) {
    const m = mediana(lista);
    if (m !== null) saida.set(f, m);
  }
  return saida;
}

export function padraoDaOp(
  o: Pick<OpDaMaquina, "ordem" | "item" | "padrao">,
  regua: ReguaDoPadrao
): { vel: number; origem: OrigemDoPadrao } | null {
  if (o.padrao >= MINIMO_PADRAO_M_MIN) return { vel: o.padrao, origem: "cadastro" };
  const daFamilia = regua.porFamilia.get(regua.familiaDe(o));
  if (daFamilia !== undefined && daFamilia >= MINIMO_PADRAO_M_MIN) return { vel: daFamilia, origem: "familia" };
  if (regua.daMaquina !== null && regua.daMaquina >= MINIMO_PADRAO_M_MIN) return { vel: regua.daMaquina, origem: "maquina" };
  return null;
}

export interface Desempenho {

  valor: number | null;

  ops: number;

  foraDaRegua: number;

  semPadrao: number;

  minutos: number;

  minutosIdeais: number;

  porOrigem: Record<OrigemDoPadrao, number>;
}

export function desempenhoDasOps(ops: readonly OpDaMaquina[], regua: ReguaDoPadrao): Desempenho {
  const porOrigem: Record<OrigemDoPadrao, number> = { cadastro: 0, familia: 0, maquina: 0 };
  let n = 0;
  let foraDaRegua = 0;
  let semPadrao = 0;
  let minutos = 0;
  let minutosIdeais = 0;
  for (const o of ops) {
    if (!opMedeVelocidade(o)) {
      foraDaRegua++;
      continue;
    }
    const p = padraoDaOp(o, regua);
    if (!p) {
      semPadrao++;
      continue;
    }
    n++;
    porOrigem[p.origem]++;
    minutos += o.minutosProduzindo;
    minutosIdeais += o.pecas / p.vel;
  }
  return {
    valor: n >= MINIMO_OPS_DESEMPENHO && minutos > 0 ? minutosIdeais / minutos : null,
    ops: n,
    foraDaRegua,
    semPadrao,
    minutos,
    minutosIdeais,
    porOrigem,
  };
}

export function linhasPorOp<T extends LinhaDeProducao>(linhas: readonly T[]): Map<string, T[]> {
  const mapa = new Map<string, T[]>();
  for (const l of linhas) {
    const k = chaveDaOp(l.op);
    if (!k) continue;
    const lista = mapa.get(k) ?? [];
    lista.push(l);
    mapa.set(k, lista);
  }
  return mapa;
}

export interface Qualidade {

  valor: number | null;

  valorParcial: number | null;
  bom: number;
  refugo: number;
  fora: number;

  opsComDado: number;
  opsNoRecorte: number;

  cobertura: number;
}

export function qualidadeDasOps(
  ordens: readonly string[],
  porOp: ReadonlyMap<string, readonly LinhaDeProducao[]>
): Qualidade {
  const unicas = [...new Set(ordens.map(chaveDaOp).filter(Boolean))];
  const soma = new SomaDePerda();
  let comDado = 0;
  for (const op of unicas) {
    const linhas = porOp.get(op);
    if (!linhas || linhas.length === 0) continue;
    comDado++;
    for (const l of linhas) soma.somar(l);
  }
  const t = soma.totais;
  const cobertura = unicas.length > 0 ? comDado / unicas.length : 0;

  const valorParcial = t.perda === null ? null : 1 - t.perda;
  return {
    valor: valorParcial !== null && comDado > 0 && cobertura >= COBERTURA_MINIMA_DA_QUALIDADE ? valorParcial : null,
    valorParcial,
    bom: t.bom,
    refugo: t.refugo,
    fora: t.fora,
    opsComDado: comDado,
    opsNoRecorte: unicas.length,
    cobertura,
  };
}

export interface Oee {
  disponibilidade: Disponibilidade;
  desempenho: Desempenho;
  qualidade: Qualidade;

  valor: number | null;

  falta: string[];
}

export function oeeDoRecorte(
  dias: readonly DiaMaquina[],
  ops: readonly OpDaMaquina[],
  porOp: ReadonlyMap<string, readonly LinhaDeProducao[]>,
  regua: ReguaDoPadrao
): Oee {
  const disponibilidade = disponibilidadeDosDias(dias);
  const desempenho = desempenhoDasOps(ops, regua);
  const qualidade = qualidadeDasOps(
    ops.map((o) => o.ordem),
    porOp
  );
  const falta: string[] = [];
  if (disponibilidade.valor === null) falta.push("disponibilidade: a máquina não ficou ligada no período");
  if (desempenho.valor === null) {
    falta.push(`desempenho: ${desempenho.ops} OP${desempenho.ops === 1 ? "" : "s"} com velocidade e padrão (o mínimo é ${MINIMO_OPS_DESEMPENHO})`);
  }
  if (qualidade.valor === null) {
    falta.push(
      qualidade.opsNoRecorte === 0
        ? "qualidade: nenhuma OP no período"
        : `qualidade: só ${qualidade.opsComDado} de ${qualidade.opsNoRecorte} OPs já entraram no estoque do ERP`
    );
  }
  const valor =
    disponibilidade.valor !== null && desempenho.valor !== null && qualidade.valor !== null
      ? disponibilidade.valor * desempenho.valor * qualidade.valor
      : null;
  return { disponibilidade, desempenho, qualidade, valor, falta };
}

export type BaldeDoOee = "dia" | "semana" | "mes";

function segundaDe(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function chaveDoBalde(dia: string, balde: BaldeDoOee): string {
  if (balde === "dia") return dia;
  if (balde === "semana") return segundaDe(dia);
  return dia.slice(0, 7);
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function rotuloDoBalde(chave: string, balde: BaldeDoOee): string {
  if (balde === "mes") return `${MESES[Number(chave.slice(5, 7)) - 1]}/${chave.slice(2, 4)}`;
  const curto = `${chave.slice(8, 10)}/${chave.slice(5, 7)}`;
  return balde === "semana" ? `sem. ${curto}` : curto;
}

export interface PontoDoOee extends Oee {
  chave: string;
  rotulo: string;
}

export function serieDoOee(
  dias: readonly DiaMaquina[],
  ops: readonly OpDaMaquina[],
  porOp: ReadonlyMap<string, readonly LinhaDeProducao[]>,
  regua: ReguaDoPadrao,
  balde: BaldeDoOee
): PontoDoOee[] {
  const grupos = new Map<string, { dias: DiaMaquina[]; ops: OpDaMaquina[] }>();
  const grupo = (k: string) => {
    let g = grupos.get(k);
    if (!g) {
      g = { dias: [], ops: [] };
      grupos.set(k, g);
    }
    return g;
  };
  for (const d of dias) grupo(chaveDoBalde(d.dia, balde)).dias.push(d);
  for (const o of ops) grupo(chaveDoBalde(o.dia, balde)).ops.push(o);
  return [...grupos.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([chave, g]) => ({ chave, rotulo: rotuloDoBalde(chave, balde), ...oeeDoRecorte(g.dias, g.ops, porOp, regua) }));
}

export type IdDaPerdaDoOee = "falhas" | "setup" | "pequenas" | "velocidade" | "qualidade" | "partida" | "turno";

export const PERDAS_DO_OEE: { id: IdDaPerdaDoOee; nome: string; fator: "disponibilidade" | "desempenho" | "qualidade"; explica: string; dasSeis: boolean }[] = [
  { id: "falhas", nome: "Falhas e quebras", fator: "disponibilidade", dasSeis: true, explica: "manutenção, falha de alimentação e falta de matéria-prima" },
  { id: "setup", nome: "Setup e ajustes", fator: "disponibilidade", dasSeis: true, explica: "setup operacional de 2 min ou mais, limpeza, troca de ferramenta, ajuste de prensa e lubrificação inicial" },
  {
    id: "pequenas",
    nome: "Pequenas paradas",
    fator: "disponibilidade",
    dasSeis: true,
    explica: "eventos de setup com menos de 2 min: o clique no terminal e a micro parada. No OEE clássico ficam no desempenho; aqui o sensor as mede como parada",
  },
  { id: "velocidade", nome: "Velocidade reduzida", fator: "desempenho", dasSeis: true, explica: "o tempo produzindo abaixo do padrão: produzindo × (1 − desempenho)" },
  { id: "qualidade", nome: "Refugo e fora de especificação", fator: "qualidade", dasSeis: true, explica: "o tempo que fez material perdido: produzindo × desempenho × (1 − qualidade)" },
  { id: "partida", nome: "Perda na partida", fator: "qualidade", dasSeis: true, explica: "sem dado: o ERP aponta o refugo da OP inteira, sem separar o que se perdeu na partida. Está dentro do refugo acima" },
  {
    id: "turno",
    nome: "Turno e outras paradas",
    fator: "disponibilidade",
    dasSeis: false,
    explica: "fim de turno, intervalo, reunião, engenharia e motivo desconhecido. Não é uma das seis grandes perdas, mas está no tempo ligado",
  },
];

export function grupoDaParada(motivo: string, tipo: string): "falhas" | "setup" | "turno" {
  const m = motivo.toUpperCase();
  const t = tipo.toLowerCase();
  if (
    t.includes("setup") ||
    m.includes("SETUP") ||
    m.includes("TROCA DE FERRAMENTA") ||
    m.includes("AJUSTE DE PRENSA") ||
    m.includes("LUBRIFICA") ||
    m.includes("LIMPEZA")
  ) {
    return "setup";
  }
  if (m.includes("MANUTEN") || m.includes("ROMPIMENTO") || m.includes("FALTA DE MAT") || m.includes("QUEBRA") || m.includes("FALHA")) {
    return "falhas";
  }
  return "turno";
}

export interface PerdaDoOee {
  id: IdDaPerdaDoOee;
  nome: string;
  explica: string;
  fator: "disponibilidade" | "desempenho" | "qualidade";
  dasSeis: boolean;

  minutos: number | null;

  fatia: number | null;

  motivos: { motivo: string; minutos: number }[];
}

export interface GrandesPerdas {
  perdas: PerdaDoOee[];

  maior: PerdaDoOee | null;
  minutosLigado: number;

  minutosEfetivos: number | null;
}

export function grandesPerdas(dias: readonly DiaMaquina[], oee: Oee): GrandesPerdas {
  const motivos: Record<"falhas" | "setup" | "turno", Map<string, number>> = {
    falhas: new Map(),
    setup: new Map(),
    turno: new Map(),
  };
  let pequenas = 0;
  for (const d of dias) {
    for (const p of d.paradas) {
      if (p.balde !== "producao") continue;
      const g = grupoDaParada(p.motivo, p.tipo);
      motivos[g].set(p.motivo, (motivos[g].get(p.motivo) ?? 0) + p.minutos);
    }
    for (const s of d.setupsMin) if (s < MINIMO_PARA_CONTAR_MIN) pequenas += s;
  }
  const soma = (m: Map<string, number>) => [...m.values()].reduce((s, v) => s + v, 0);
  const lista = (m: Map<string, number>) =>
    [...m.entries()].map(([motivo, minutos]) => ({ motivo, minutos })).sort((a, b) => b.minutos - a.minutos);

  const ligado = oee.disponibilidade.minutosLigado;
  const produzindo = oee.disponibilidade.minutosProduzindo;
  const d = oee.desempenho.valor;
  const q = oee.qualidade.valor;
  const minutos: Record<IdDaPerdaDoOee, number | null> = {
    falhas: soma(motivos.falhas),

    setup: Math.max(0, soma(motivos.setup) - pequenas),
    pequenas,

    velocidade: d === null ? null : produzindo * Math.max(0, 1 - d),
    qualidade: d === null || q === null ? null : produzindo * d * (1 - q),
    partida: null,
    turno: soma(motivos.turno),
  };
  const motivosDe: Record<IdDaPerdaDoOee, { motivo: string; minutos: number }[]> = {
    falhas: lista(motivos.falhas),
    setup: lista(motivos.setup),
    pequenas: [],
    velocidade: [],
    qualidade: [],
    partida: [],
    turno: lista(motivos.turno),
  };
  const perdas: PerdaDoOee[] = PERDAS_DO_OEE.map((p) => {
    const m = minutos[p.id];
    return { ...p, minutos: m, fatia: m === null || ligado <= 0 ? null : m / ligado, motivos: motivosDe[p.id] };
  });
  const candidatas = perdas.filter((p) => p.dasSeis && p.minutos !== null && p.minutos > 0);
  const maior = candidatas.reduce<PerdaDoOee | null>((mx, p) => (mx === null || (p.minutos ?? 0) > (mx.minutos ?? 0) ? p : mx), null);
  return {
    perdas,
    maior,
    minutosLigado: ligado,
    minutosEfetivos: oee.valor === null ? null : ligado * oee.valor,
  };
}

export const COBERTURA_DO_OEE: { maquina: string; recurso: string | null; disponibilidade: boolean; desempenho: boolean; qualidade: boolean; porque: string }[] = [
  { maquina: "Linha Alfa", recurso: "LA-01", disponibilidade: true, desempenho: true, qualidade: true, porque: "sensor do MES, peças por OP e a perda única das OPs" },
  { maquina: "Linha Beta", recurso: "LB-01", disponibilidade: true, desempenho: true, qualidade: true, porque: "sensor do MES, peças por OP e a perda única das OPs" },
  {
    maquina: "Pintura 2",
    recurso: "PT-03",
    disponibilidade: false,
    desempenho: false,
    qualidade: true,
    porque: "tem recurso no MES, mas a coleta é falha (zerada na maioria dos meses); sem tempo confiável não há disponibilidade nem desempenho",
  },
  { maquina: "Prensa 3", recurso: null, disponibilidade: false, desempenho: false, qualidade: true, porque: "sem apontamento automático de tempo nem de peças" },
  { maquina: "Prensa 1", recurso: null, disponibilidade: false, desempenho: false, qualidade: true, porque: "sem apontamento automático de tempo nem de peças" },
  { maquina: "Centro de Usinagem", recurso: null, disponibilidade: false, desempenho: false, qualidade: true, porque: "sem apontamento automático; o sensor da plataforma, quando entrar, mede o tempo mas não conta peças" },
  { maquina: "Embalagem", recurso: null, disponibilidade: false, desempenho: false, qualidade: true, porque: "sem apontamento automático de tempo nem de peças" },
];

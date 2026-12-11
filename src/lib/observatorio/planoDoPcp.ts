import type { ConfigMaquina } from "@/lib/pcp/useParametros";
import type { CorteDoDia } from "@/lib/pcp/estimativa";
import type { MaquinaProgramacao } from "@/lib/pcp/parse";
import { chaveDoPlano, planoDaFabrica } from "@/lib/pcp/plano";
import { prazoPeloPlano } from "@/lib/pcp/prazoDoPlano";
import { situacaoDoPrazo, type SituacaoPrazo } from "@/lib/pcp/prazo";
import { ehRevisaoFinal, jornadaUtilMin } from "@/lib/pcp/roteiro";
import { identidadeDaOp, identidadeDaSeq, identidadeDoCentro } from "@/lib/pcp/identidade";
import { marcaValeNoDia, ultimoDiaDaMarca } from "@/lib/pcp/marcaDoDia";
import { contarSaidasNaOrdem } from "@/lib/pcp/calibracao";
import { chaveDoApontamento, type ApontadoPorEtapa } from "@/lib/dw/apontamentoDasEtapas";

export interface EtapaPrevista {

  op: string;

  seq: string;
  item: string;
  cliente: string;

  posicao: number;
  qtd: number;

  dtTermino: string;

  inicioEm: string;
  fimEm: string;

  esperaDias: number;

  folgaDias: number | null;
  situacao: SituacaoPrazo;

  cortadaManualmente: boolean;
}

export interface OpPrevista {
  op: string;
  item: string;
  cliente: string;
  dtTermino: string;

  fimEm: string | null;

  entregaEm: string | null;
  folgaDias: number | null;
  situacao: SituacaoPrazo;

  seguraEm: string | null;
  seguraSeq: string | null;
}

export interface ParametrosDaMaquina {
  descricao: string;
  vel: number;
  setupMin: number;
  paradaMin: number;
  horaInicio: string;
  jornadaHoras: number;
  jornadaUtilMin: number;

  sabado: string | null;
  domingo: string | null;

  paradas: number;
}

export interface PrevisaoDoCentro {
  descricao: string;
  itens: EtapaPrevista[];
  parametros: ParametrosDaMaquina | null;
}

export interface PrevisaoDoDia {

  referencia: string;
  porCentro: Map<string, PrevisaoDoCentro>;
  ops: OpPrevista[];
}

const p2 = (n: number) => String(n).padStart(2, "0");

export function diaLocal(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export function carimboLocal(d: Date): string {
  return `${diaLocal(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

export function parametrosDe(descricao: string, cfg: ConfigMaquina | null): ParametrosDaMaquina | null {
  if (!cfg) return null;
  const faixa = (d: { inicio: string; fim: string } | null | undefined) => (d ? `${d.inicio}-${d.fim}` : null);
  return {
    descricao,
    vel: cfg.vel,
    setupMin: cfg.setupMin,
    paradaMin: cfg.paradaMin,
    horaInicio: cfg.horaInicio,
    jornadaHoras: cfg.jornadaHoras,
    jornadaUtilMin: Math.round(jornadaUtilMin(cfg)),
    sabado: faixa(cfg.calendario?.sabado),
    domingo: faixa(cfg.calendario?.domingo),
    paradas: cfg.calendario?.paradas?.size ?? 0,
  };
}

export function montarPrevisao(e: {
  maquinas: MaquinaProgramacao[];
  configDe: (centro: string, descricao: string) => ConfigMaquina | null;
  base: Date;
  cortes?: ReadonlyMap<string, ReadonlyMap<string, CorteDoDia>>;
}): PrevisaoDoDia {
  const plano = planoDaFabrica(e.maquinas, e.configDe, {
    base: e.base,
    ...(e.cortes && e.cortes.size ? { cortesPorCentro: e.cortes } : {}),
  });
  const porCentro = new Map<string, PrevisaoDoCentro>();
  for (const m of e.maquinas) {
    if (ehRevisaoFinal(m.centro) || ehRevisaoFinal(m.descricao)) continue;
    const cfg = e.configDe(m.centro, m.descricao);
    if (!cfg) continue;
    porCentro.set(m.centro, { descricao: m.descricao, itens: [], parametros: parametrosDe(m.descricao, cfg) });
  }

  const clienteDe = new Map<string, string>();
  for (const m of e.maquinas) for (const it of m.itens) if (it.cliente && !clienteDe.has(identidadeDaOp(it.op))) clienteDe.set(identidadeDaOp(it.op), it.cliente);

  const ops: OpPrevista[] = [];
  const vistas = new Set<string>();
  for (const o of plano.operacoes) {
    const op = identidadeDaOp(o.op);
    if (vistas.has(op)) continue;
    vistas.add(op);
    const p = prazoPeloPlano(plano, o.op, e.configDe, e.base);
    if (!p) continue;
    const roteiro = plano.roteiroDe(o.op);
    const item = roteiro[0]?.item ?? o.item;
    const dtTermino = roteiro[0]?.dtTermino ?? o.dtTermino;
    const cliente = clienteDe.get(op) ?? "";
    const situacao = situacaoDoPrazo(p.folgaDias);
    ops.push({
      op: o.op,
      item,
      cliente,
      dtTermino,
      fimEm: p.fimComRevisao ? carimboLocal(p.fimComRevisao) : null,
      entregaEm: p.entrega ? diaLocal(p.entrega) : null,
      folgaDias: p.folgaDias,
      situacao,
      seguraEm: p.quemSegura?.centro ?? null,
      seguraSeq: p.quemSegura ? identidadeDaSeq(p.quemSegura.seq) : null,
    });
    for (const et of p.etapas) {
      const centro = porCentro.get(et.centro);
      if (!centro) continue;
      const linha = roteiro.find((r) => r.centro === et.centro && r.seq === et.seq);
      centro.itens.push({
        op: o.op,
        seq: identidadeDaSeq(et.seq),
        item: linha?.item ?? item,
        cliente,
        posicao: et.posicao,
        qtd: et.qtd,
        dtTermino,
        inicioEm: carimboLocal(et.naFila.inicio),
        fimEm: carimboLocal(et.naFila.fim),
        esperaDias: et.esperaDias,
        folgaDias: p.folgaDias,
        situacao,
        cortadaManualmente: !!linha?.fechaODia,
      });
    }
  }
  for (const c of porCentro.values()) c.itens.sort((a, b) => a.posicao - b.posicao);
  return { referencia: diaLocal(e.base), porCentro, ops };
}

export type MotivoProvavel = "material" | "em-andamento" | "op-grande" | "na-maquina" | "esperava-anterior" | "fechava-o-dia" | "atras-de-outras";

export const TEXTO_DO_MOTIVO: Record<MotivoProvavel, string> = {
  material: "esperando material (matéria-prima ou insumo em falta)",
  "em-andamento": "em produção: tem peças apontadas no ERP desde ontem",
  "op-grande": "é a primeira da fila hoje e a OP leva mais de um dia nesta máquina: deve estar em andamento",
  "na-maquina": "é a primeira da fila hoje: deve estar na máquina",
  "esperava-anterior": "esperava a etapa anterior da OP, que estava em outra máquina",
  "fechava-o-dia": "era a última do dia pela marca de fecha o dia: o dia fechou nela",
  "atras-de-outras": "ainda na fila",
};

export interface EtapaNaoSaiu {
  centro: string;
  op: string;
  seq: string;
  item: string;
  posicaoOntem: number;

  posicaoHoje: number;
  motivo: MotivoProvavel;

  texto: string;

  apontados?: number;

  diasNaMaquina?: number | null;

  naoConta?: boolean;
}

export const CENTROS_FORA_DO_PLANO_CUMPRIDO: ReadonlySet<string> = new Set(["CTRV3"]);

export interface CumprimentoDoCentro {
  centro: string;
  descricao: string;

  n: number;

  sairam: number;

  pct: number | null;

  semFila: boolean;
  naoSairam: EtapaNaoSaiu[];
}

export interface PlanoCumprido {

  referencia: string;
  n: number;
  sairam: number;
  pct: number | null;
  porCentro: CumprimentoDoCentro[];
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export function filaPorCentro(maquinas: readonly MaquinaProgramacao[]): Map<string, Map<string, number>> {
  const fora = new Map<string, Map<string, number>>();
  for (const m of maquinas) {
    const c = identidadeDoCentro(m.centro);
    const fila = fora.get(c) ?? new Map<string, number>();
    m.itens.forEach((it, i) => fila.set(chaveDoPlano(m.centro, it.op, it.seq), i + 1));
    fora.set(c, fila);
  }
  return fora;
}

export function planoCumprido(e: {
  previsao: Pick<PrevisaoDoDia, "referencia" | "porCentro">;
  filaDeHoje: readonly MaquinaProgramacao[];

  produzidas?: ReadonlySet<string>;

  semMaterial?: ReadonlySet<string>;

  apontadas?: ApontadoPorEtapa;
}): PlanoCumprido {
  const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
  const fila = filaPorCentro(e.filaDeHoje);

  const seqsNaFila = new Map<string, number[]>();
  for (const m of e.filaDeHoje) {
    for (const it of m.itens) {
      const op = identidadeDaOp(it.op);
      const lista = seqsNaFila.get(op) ?? [];
      lista.push(Number(identidadeDaSeq(it.seq)) || 0);
      seqsNaFila.set(op, lista);
    }
  }
  const anteriorAindaNaFila = (op: string, seq: string) => {
    const minha = Number(identidadeDaSeq(seq)) || 0;
    return (seqsNaFila.get(identidadeDaOp(op)) ?? []).some((s) => s < minha);
  };
  const porCentro: CumprimentoDoCentro[] = [];
  let n = 0;
  let sairam = 0;
  for (const [centro, prev] of e.previsao.porCentro) {
    const c = identidadeDoCentro(centro);
    if (CENTROS_FORA_DO_PLANO_CUMPRIDO.has(c)) continue;
    const doDia = prev.itens.filter((it) => it.fimEm.slice(0, 10) === e.previsao.referencia);
    const filaDoCentro = fila.get(c);
    const linha: CumprimentoDoCentro = { centro, descricao: prev.descricao, n: 0, sairam: 0, pct: null, semFila: !filaDoCentro, naoSairam: [] };
    if (filaDoCentro && doDia.length) {
      for (const it of doDia) {
        const k = chaveDoPlano(centro, it.op, it.seq);
        const posicaoHoje = filaDoCentro.get(k);
        if (posicaoHoje === undefined || e.produzidas?.has(k)) {
          linha.n++;
          linha.sairam++;
          continue;
        }
        if (anteriorAindaNaFila(it.op, it.seq)) {
          linha.naoSairam.push({
            centro, op: it.op, seq: it.seq, item: it.item, posicaoOntem: it.posicao, posicaoHoje,
            motivo: "esperava-anterior",
            texto: "a etapa anterior da OP ainda está na fila de outra máquina: o material não chegou, não conta no plano",
            naoConta: true,
          });
          continue;
        }
        linha.n++;
        const apontado = e.apontadas?.get(chaveDoApontamento(centro, it.op));
        const pecasPorDia = prev.parametros && prev.parametros.vel > 0 ? prev.parametros.vel * prev.parametros.jornadaUtilMin : null;
        const diasNaMaquina = pecasPorDia && it.qtd > 0 ? Math.round((it.qtd / pecasPorDia) * 10) / 10 : null;
        const motivo: MotivoProvavel = e.semMaterial?.has(identidadeDaOp(it.op))
          ? "material"
          : apontado && apontado.pecas > 0
            ? "em-andamento"
            : posicaoHoje === 1
              ? diasNaMaquina !== null && diasNaMaquina > 1
                ? "op-grande"
                : "na-maquina"
              : it.esperaDias > 0
                ? "esperava-anterior"
                : it.cortadaManualmente
                  ? "fechava-o-dia"
                  : "atras-de-outras";
        const texto =
          motivo === "atras-de-outras"
            ? `ainda na fila, atrás de ${posicaoHoje - 1}`
            : motivo === "em-andamento"
              ? `em produção: ${fmt(apontado!.pecas)} de ${fmt(it.qtd)} pç apontados no ERP desde ontem${posicaoHoje > 1 ? `, ainda na fila (${posicaoHoje}ª)` : ""}`
              : motivo === "op-grande"
                ? `é a primeira da fila hoje e a OP leva ~${diasNaMaquina!.toLocaleString("pt-BR")} dias nesta máquina (${fmt(it.qtd)} pç): deve estar em andamento, sem apontamento parcial`
                : TEXTO_DO_MOTIVO[motivo];
        linha.naoSairam.push({ centro, op: it.op, seq: it.seq, item: it.item, posicaoOntem: it.posicao, posicaoHoje, motivo, texto, apontados: apontado?.pecas, diasNaMaquina });
      }
      linha.pct = pct(linha.sairam, linha.n);
      n += linha.n;
      sairam += linha.sairam;
    }
    porCentro.push(linha);
  }
  return { referencia: e.previsao.referencia, n, sairam, pct: pct(sairam, n), porCentro };
}

export interface FilaSeguidaDoCentro {
  centro: string;
  descricao: string;

  saidas: number;

  naOrdem: number;
  pct: number | null;

  foraDaOrdem: { op: string; seq: string; posicao: number }[];
}

export function filaSeguida(e: {
  previsao: Pick<PrevisaoDoDia, "porCentro">;
  filaDeHoje: readonly MaquinaProgramacao[];
  produzidas?: ReadonlySet<string>;
}): FilaSeguidaDoCentro[] {
  const fila = filaPorCentro(e.filaDeHoje);
  const fora: FilaSeguidaDoCentro[] = [];
  for (const [centro, prev] of e.previsao.porCentro) {
    const filaDoCentro = fila.get(identidadeDoCentro(centro));
    if (!filaDoCentro || prev.itens.length === 0) continue;
    const anterior = new Map(prev.itens.map((it) => [chaveDoPlano(centro, it.op, it.seq), { pos: it.posicao, it }]));
    const atual = new Set([...filaDoCentro.keys()].filter((k) => !e.produzidas?.has(k)));
    const { saidas, naOrdem } = contarSaidasNaOrdem(anterior, atual);
    const foraDaOrdem = saidas
      .map((k) => anterior.get(k)!)
      .filter((x) => x.pos > saidas.length + 2)
      .map((x) => ({ op: x.it.op, seq: x.it.seq, posicao: x.pos }));
    fora.push({ centro, descricao: prev.descricao, saidas: saidas.length, naOrdem, pct: pct(naOrdem, saidas.length), foraDaOrdem });
  }
  return fora;
}

export interface MarcasVencidas {
  total: number;
  vencidas: number;
  porCentro: Record<string, { total: number; vencidas: number }>;

  lista: { centro: string; op: string; seq: string; ultimoDia: string | null }[];
}

export function marcasVencidas(cortes: ReadonlyMap<string, ReadonlyMap<string, CorteDoDia>>, base: Date): MarcasVencidas {
  const porCentro: Record<string, { total: number; vencidas: number }> = {};
  const lista: MarcasVencidas["lista"] = [];
  let total = 0;
  let vencidas = 0;
  for (const [centro, marcas] of cortes) {
    const c = (porCentro[centro] ??= { total: 0, vencidas: 0 });
    for (const m of marcas.values()) {
      total++;
      c.total++;
      if (marcaValeNoDia(m, base)) continue;
      vencidas++;
      c.vencidas++;
      lista.push({ centro, op: m.op, seq: m.seq ?? "", ultimoDia: ultimoDiaDaMarca(m) });
    }
  }
  return { total, vencidas, porCentro, lista };
}

export interface LinhaDeIndicador {
  dia: string;
  nome: string;
  valor: number | null;
  detalhe: Record<string, unknown> | null;
}

export interface AcertoDaMaquina {
  centro: string;

  dias: number;
  n: number;
  sairam: number;

  pct: number | null;

  ultimo: { dia: string; n: number; sairam: number; pct: number | null } | null;
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function acertoPorMaquina(linhas: readonly LinhaDeIndicador[]): Map<string, AcertoDaMaquina> {
  const fora = new Map<string, AcertoDaMaquina>();
  const ordem = [...linhas].filter((l) => l.nome.startsWith("plano_cumprido_pct.")).sort((a, b) => a.dia.localeCompare(b.dia));
  for (const l of ordem) {
    const centro = l.nome.slice("plano_cumprido_pct.".length);
    const n = num(l.detalhe?.n);
    if (n === 0) continue;
    const sairam = num(l.detalhe?.sairam);
    const a = fora.get(centro) ?? { centro, dias: 0, n: 0, sairam: 0, pct: null, ultimo: null };
    a.dias++;
    a.n += n;
    a.sairam += sairam;
    a.pct = pct(a.sairam, a.n);
    a.ultimo = { dia: l.dia, n, sairam, pct: pct(sairam, n) };
    fora.set(centro, a);
  }
  return fora;
}

export interface MaquinaNoPlanoDeOntem {
  centro: string;
  descricao: string;
  n: number;
  sairam: number;
  pct: number | null;

  media7: number | null;
  dias7: number;
  naoSairam: EtapaNaoSaiu[];
}

export interface ResumoDoPlanoDeOntem {

  dia: string;

  medidoEm: string;
  n: number;
  sairam: number;
  pct: number | null;
  maquinas: MaquinaNoPlanoDeOntem[];
}

export function planoDeOntem(linhas: readonly LinhaDeIndicador[]): ResumoDoPlanoDeOntem | null {
  const gerais = linhas.filter((l) => l.nome === "plano_cumprido_pct" && num(l.detalhe?.n) > 0).sort((a, b) => b.dia.localeCompare(a.dia));
  const geral = gerais[0];
  if (!geral) return null;
  const referencia = geral.detalhe?.referencia;
  const dia = typeof referencia === "string" ? referencia : geral.dia;
  const porMaquina = linhas.filter((l) => l.nome.startsWith("plano_cumprido_pct.") && l.dia <= geral.dia).sort((a, b) => b.dia.localeCompare(a.dia));
  const maquinas: MaquinaNoPlanoDeOntem[] = [];
  const vistos = new Set<string>();
  for (const l of porMaquina) {
    if (l.dia !== geral.dia) continue;
    const centro = l.nome.slice("plano_cumprido_pct.".length);
    if (vistos.has(centro)) continue;
    vistos.add(centro);
    const serie = porMaquina.filter((x) => x.nome === l.nome && num(x.detalhe?.n) > 0).slice(0, 7);
    const n7 = serie.reduce((s, x) => s + num(x.detalhe?.n), 0);
    const s7 = serie.reduce((s, x) => s + num(x.detalhe?.sairam), 0);
    const naoSairam = Array.isArray(l.detalhe?.naoSairam) ? (l.detalhe.naoSairam as EtapaNaoSaiu[]) : [];
    maquinas.push({
      centro,
      descricao: typeof l.detalhe?.descricao === "string" ? l.detalhe.descricao : centro,
      n: num(l.detalhe?.n),
      sairam: num(l.detalhe?.sairam),
      pct: l.valor,
      media7: pct(s7, n7),
      dias7: serie.length,
      naoSairam,
    });
  }
  maquinas.sort((a, b) => b.n - a.n || a.descricao.localeCompare(b.descricao));
  return { dia, medidoEm: geral.dia, n: num(geral.detalhe?.n), sairam: num(geral.detalhe?.sairam), pct: geral.valor, maquinas };
}

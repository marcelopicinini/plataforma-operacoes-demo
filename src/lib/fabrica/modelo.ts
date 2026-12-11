// Fábrica fictícia da demonstração: uma única simulação alimenta o MES simulado (eventos das
// linhas), o ERP simulado (OPs, apontamentos, estoque) e conversa com a Manutenção (um chamado
// com a máquina parada vira parada de manutenção na linha, e o atraso aparece no ERP).
import { FERIADOS_SEMENTE } from "@/lib/datas/feriados";

export const HORAS_ATRAS_DO_UTC = 3;
const H = 3_600_000;
const MIN = 60_000;
const DIA = 86_400_000;

export const INICIO_DA_SIMULACAO = "2025-01-02";

export type Familia = { nome: string; segmento: "seriados" | "tecnico" | "chapa"; prefixo: string; matrizes: number[]; padrao: number; refugo: number; geometria: boolean };

export const FAMILIAS: Familia[] = [
  { nome: "EIXO", segmento: "seriados", prefixo: "EIXO EX", matrizes: [110, 120, 135], padrao: 24, refugo: 0.025, geometria: true },
  { nome: "FLANGE", segmento: "seriados", prefixo: "FLANGE FL", matrizes: [210, 225], padrao: 23, refugo: 0.03, geometria: true },
  { nome: "SUPORTE", segmento: "seriados", prefixo: "SUPORTE SP", matrizes: [310, 320], padrao: 25, refugo: 0.02, geometria: false },
  { nome: "BUCHA", segmento: "tecnico", prefixo: "BUCHA BU", matrizes: [410, 430], padrao: 18, refugo: 0.035, geometria: true },
  { nome: "ENGRENAGEM", segmento: "tecnico", prefixo: "ENGRENAGEM EG", matrizes: [510], padrao: 16, refugo: 0.04, geometria: false },
  { nome: "CHAPA ESTAMPADA", segmento: "chapa", prefixo: "CHAPA CE", matrizes: [610, 620], padrao: 20, refugo: 0.03, geometria: false },
];


export const ACABAMENTOS = ["ZINCADO", "BRUTO", "FOSFATIZADO", "PINTADO PRETO", "CROMADO", "NIQUELADO", "OXIDADO", "GALVANIZADO", "ANODIZADO", "DECAPADO"];

export const CLIENTES = [
  "IMPLEMENTOS VALE VERDE", "TRATORES SERRA ALTA", "AUTOMOTIVA SUL PECAS", "ELETRO CASA BRASIL", "MAQUINAS LITORAL",
  "COMPRESSORES CENTRAL", "BOMBAS CALDERA", "EQUIPAMENTOS MIRANTE", "MOTORES PLANALTO", "ESTRUTURAS LINHA VIVA",
];

export type Item = { codigo: string; descricao: string; familia: Familia; matriz: number; cor: string };

export const ITENS: Item[] = FAMILIAS.flatMap((f, fi) =>
  f.matrizes.flatMap((cil) =>
    ACABAMENTOS.filter((_, ci) => (ci + fi + cil) % 3 !== 0).map((cor) => ({
      codigo: `7${String(fi + 1)}${String(cil).slice(1)}${String(ACABAMENTOS.indexOf(cor)).padStart(2, "0")}`,
      descricao: `${f.prefixo}-${cil} ${cor}`,
      familia: f,
      matriz: cil,
      cor,
    }))
  )
);

export type Linha = { recurso: string; nome: string; centro: string; inicioOp: number; fator: number };

export const LINHAS: Linha[] = [
  { recurso: "LA-01", nome: "LINHA ALFA", centro: "CTLA", inicioOp: 610000, fator: 1.0 },
  { recurso: "LB-01", nome: "LINHA BETA", centro: "CTLB", inicioOp: 810000, fator: 0.9 },
];

export const EQUIPAMENTO_DA_LINHA: Record<string, string> = { "LA-01": "Linha Alfa", "LB-01": "Linha Beta" };

export const MOTIVOS_DE_REFUGO = ["REBARBA", "DIMENSIONAL FORA", "TRINCA", "RISCO NA SUPERFICIE", "OXIDACAO", "FURO DESALINHADO", "AMASSADO"];

// ---------- números aleatórios determinísticos ----------
export function semente(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function gerador(seed: number) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return {
    r,
    entre: (a0: number, b0: number) => a0 + (b0 - a0) * r(),
    inteiro: (a0: number, b0: number) => Math.floor(a0 + (b0 - a0 + 1) * r()),
    um: <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)],
  };
}

// ---------- calendário (horário local da fábrica, guardado como "UTC de parede") ----------
const FERIADOS = new Set(FERIADOS_SEMENTE.map((f) => f.dia));
export const isoDe = (msLocal: number) => new Date(msLocal).toISOString().slice(0, 10);
export const msDoDia = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export function agoraLocal(agora = Date.now()): number { return agora - HORAS_ATRAS_DO_UTC * H; }
export function hojeLocal(agora = Date.now()): string { return isoDe(agoraLocal(agora)); }
export function ehDiaDeTrabalho(iso: string): boolean {
  const d = new Date(msDoDia(iso)).getUTCDay();
  return d !== 0 && d !== 6 && !FERIADOS.has(iso);
}
export function proximoDiaUtil(iso: string, n = 1): string {
  let ms = msDoDia(iso);
  let k = 0;
  while (k < n) { ms += DIA; if (ehDiaDeTrabalho(isoDe(ms))) k++; }
  return isoDe(ms);
}
export const TURNO = { inicio: 5 * H, troca: 13 * H + 50 * MIN, fim: 22 * H + 30 * MIN };

// ---------- paradas de manutenção vindas dos chamados ----------
export type ParadaDeManutencao = { recurso: string; inicio: number; fim: number; descricao: string };

// ---------- eventos do MES ----------
export type EventoSimulado = {
  codigo_evento: number;
  recurso: string;
  estado: "PRODUCAO" | "PARADA";
  inicio: string;
  duracao_min: number;
  parada_nome: string | null;
  parada_tipo: string | null;
  ordem: string | null;
  item: string | null;
  performance_padrao: number | null;
  qtde_boas: number | null;
};

export type OpSimulada = {
  op: number;
  item: Item;
  cliente: string;
  linha: Linha;
  liberada: string;
  prazo: string;
  qtdOrdem: number;
  pecasLinha: number;
  produzidoLinha: number;
  inicioLinha: number | null;
  fimLinha: number | null;
  rota: { centro: string; dia: string; aprovado: number; refugado: number }[];
  entradaEstoque: string | null;
  aprov: number;
  refug: number;
  fora: number;
  motivos: { motivo: string; pecas: number }[];
};

export type Simulacao = {
  geradaEm: number;
  eventos: EventoSimulado[];
  ops: OpSimulada[];
};

const TIPO: Record<string, string> = {
  "LUBRIFICAÇÃO INICIAL": "Setup",
  "SETUP OPERACIONAL": "Setup",
  "TROCA DE FERRAMENTA": "Setup",
  "AJUSTE DE PRENSA": "Setup",
  "FALHA NO ALIMENTADOR": "Falha de equipamento",
  "QUEBRA DE FERRAMENTA": "Falha de equipamento",
  "FALTA DE MATERIAL": "Falta de material",
  "FIM DE TURNO": "Relativa ao recurso",
  "REUNIÃO/TREINAMENTO": "Reunião/Treinamento",
  "LIMPEZA E 5S": "Setup",
  "MANUTENÇÃO": "Manutenção",
};

function simularLinha(linha: Linha, ate: number, paradas: ParadaDeManutencao[], codigoBase: number): { eventos: EventoSimulado[]; ops: OpSimulada[] } {
  const g = gerador(semente(`linha|${linha.recurso}`));
  const eventos: EventoSimulado[] = [];
  const ops: OpSimulada[] = [];
  const fila: OpSimulada[] = [];
  let proximaOp = linha.inicioOp;
  let codigo = codigoBase;
  const minhasParadas = paradas.filter((p) => p.recurso === linha.recurso).sort((a, b) => a.inicio - b.inicio);
  let matrizAnterior: number | null = null;

  const emitir = (estado: "PRODUCAO" | "PARADA", ini: number, fim: number, nome: string | null, op: OpSimulada | null, pecas: number | null) => {
    const ateAgora = Math.min(fim, ate);
    if (ateAgora <= ini) return;
    eventos.push({
      codigo_evento: codigo++,
      recurso: linha.recurso,
      estado,
      inicio: new Date(ini).toISOString(),
      duracao_min: Math.round(((ateAgora - ini) / MIN) * 10) / 10,
      parada_nome: nome,
      parada_tipo: nome ? TIPO[nome] ?? "Outros" : null,
      ordem: op ? String(op.op) : null,
      item: op ? op.item.descricao : null,
      performance_padrao: op ? op.item.familia.padrao : null,
      qtde_boas: pecas !== null ? Math.round(pecas * (fim > ate ? (ateAgora - ini) / (fim - ini) : 1)) : null,
    });
  };

  const liberar = (dia: string, n: number) => {
    for (let k = 0; k < n; k++) {
      const item = g.um(ITENS);
      const qtd = Math.round(g.entre(900, 3400) / 50) * 50;
      const op: OpSimulada = {
        op: proximaOp++, item, cliente: g.um(CLIENTES), linha, liberada: dia, prazo: proximoDiaUtil(dia, g.inteiro(8, 15)),
        qtdOrdem: qtd, pecasLinha: Math.round(qtd * g.entre(1.0, 1.05)), produzidoLinha: 0, inicioLinha: null, fimLinha: null, rota: [],
        entradaEstoque: null, aprov: 0, refug: 0, fora: 0, motivos: [],
      };
      fila.push(op);
      ops.push(op);
    }
  };

  // carteira inicial
  liberar(INICIO_DA_SIMULACAO, 6);
  let dia = INICIO_DA_SIMULACAO;
  while (msDoDia(dia) < ate) {
    if (!ehDiaDeTrabalho(dia)) { dia = isoDe(msDoDia(dia) + DIA); continue; }
    const base = msDoDia(dia);
    const alvo = 21000 * linha.fator * g.entre(0.85, 1.15);
    let n = 0;
    while (fila.reduce((s0, o) => s0 + o.pecasLinha - o.produzidoLinha, 0) < alvo && n < 12) { liberar(dia, 1); n++; }
    let t = base + TURNO.inicio;
    const fimDoDia = base + TURNO.fim;
    let fezTroca = false;
    const parar = (nome: string, minutos: number, op: OpSimulada | null) => { const fim = Math.min(t + minutos * MIN, fimDoDia); emitir("PARADA", t, fim, nome, op, null); t = fim; };
    // manutenção que começa (ou segue) dentro do turno
    const manutencao = () => {
      for (const p of minhasParadas) {
        if (p.fim <= t || p.inicio >= fimDoDia) continue;
        if (p.inicio <= t) { const fim = Math.min(p.fim, fimDoDia); emitir("PARADA", t, fim, "MANUTENÇÃO", null, null); t = fim; return true; }
      }
      return false;
    };
    const proximaManutencao = () => minhasParadas.find((p) => p.inicio > t && p.inicio < fimDoDia)?.inicio ?? Infinity;

    manutencao();
    if (t < fimDoDia) parar("LUBRIFICAÇÃO INICIAL", g.entre(12, 25), null);
    while (t < fimDoDia - 20 * MIN && t < ate) {
      if (manutencao()) continue;
      if (!fezTroca && t >= base + TURNO.troca) { parar("FIM DE TURNO", g.entre(8, 18), null); fezTroca = true; continue; }
      const op = fila[0];
      if (!op) { parar("FALTA DE MATERIAL", 30, null); continue; }
      if (op.inicioLinha === null) {
        op.inicioLinha = t;
        const troca = matrizAnterior !== op.item.matriz;
        parar(troca ? "TROCA DE FERRAMENTA" : "SETUP OPERACIONAL", troca ? g.entre(22, 48) : g.entre(7, 18), op);
        if (g.r() < 0.35) parar("AJUSTE DE PRENSA", g.entre(4, 16), op);
        matrizAnterior = op.item.matriz;
        continue;
      }
      const falta = op.pecasLinha - op.produzidoLinha;
      if (falta <= 5) {
        op.fimLinha = t;
        fila.shift();
        continue;
      }
      const velocidade = op.item.familia.padrao * linha.fator * g.entre(0.8, 0.97);
      let minutos = Math.min(falta / velocidade, g.entre(25, 70));
      const limite = Math.min(fimDoDia, proximaManutencao(), !fezTroca ? base + TURNO.troca : Infinity);
      minutos = Math.max(1, Math.min(minutos, (limite - t) / MIN));
      const pecas = Math.min(falta, minutos * velocidade);
      emitir("PRODUCAO", t, t + minutos * MIN, null, op, pecas);
      op.produzidoLinha += pecas;
      t += minutos * MIN;
      const sorteio = g.r();
      if (sorteio < 0.06) parar("FALHA NO ALIMENTADOR", g.entre(6, 22), op);
      else if (sorteio < 0.08) parar("FALTA DE MATERIAL", g.entre(15, 50), op);
      else if (sorteio < 0.09) parar("REUNIÃO/TREINAMENTO", g.entre(20, 40), op);
      else if (sorteio < 0.095) parar("QUEBRA DE FERRAMENTA", g.entre(45, 110), op);
    }
    if (t < fimDoDia && t < ate) parar("LIMPEZA E 5S", (fimDoDia - t) / MIN, null);
    dia = isoDe(base + DIA);
  }
  return { eventos, ops };
}

function completarNoErp(op: OpSimulada, hoje: string) {
  if (op.fimLinha === null) return;
  const g = gerador(semente(`op|${op.op}`));
  const diaLinha = isoDe(op.fimLinha);
  const pecas = op.pecasLinha;
  op.rota.push({ centro: op.linha.recurso, dia: diaLinha, aprovado: pecas, refugado: 0 });
  let dia = proximoDiaUtil(diaLinha);
  const rv = g.um(["PT-01", "PT-02", "PT-03"]);
  if (dia <= hoje) op.rota.push({ centro: rv, dia, aprovado: pecas, refugado: 0 }); else return;
  if (op.item.familia.geometria) {
    dia = proximoDiaUtil(dia);
    if (dia <= hoje) op.rota.push({ centro: g.um(["PR-01", "PR-02", "PR-03"]), dia, aprovado: pecas, refugado: 0 }); else return;
  }
  dia = proximoDiaUtil(dia, g.r() < 0.25 ? 2 : 1);
  if (dia > hoje) return;
  const taxa = op.item.familia.refugo * g.entre(0.5, 1.7);
  const refug = Math.round(pecas * taxa);
  const fora = g.r() < 0.15 ? Math.round(pecas * g.entre(0.005, 0.03)) : 0;
  const aprov = pecas - refug - fora;
  op.rota.push({ centro: g.um(["IN-01", "IN-02", "IN-03", "IN-04"]), dia, aprovado: aprov, refugado: refug });
  op.entradaEstoque = dia;
  op.aprov = aprov;
  op.refug = refug;
  op.fora = fora;
  let resto = refug;
  const n = g.inteiro(1, 3);
  for (let k = 0; k < n && resto > 0; k++) {
    const m = k === n - 1 ? resto : Math.round(resto * g.entre(0.3, 0.7));
    op.motivos.push({ motivo: g.um(MOTIVOS_DE_REFUGO), pecas: m });
    resto -= m;
  }
}

let guardada: { chave: string; sim: Simulacao } | null = null;

export function simular(paradas: ParadaDeManutencao[], agora = Date.now()): Simulacao {
  const ate = agoraLocal(agora);
  const minuto = Math.floor(ate / MIN);
  const chave = `${minuto}|${paradas.map((p) => `${p.recurso}:${p.inicio}:${p.fim}`).join(",")}`;
  if (guardada && guardada.chave === chave) return guardada.sim;
  const eventos: EventoSimulado[] = [];
  const ops: OpSimulada[] = [];
  LINHAS.forEach((l, i) => {
    const r = simularLinha(l, ate, paradas, (i + 1) * 10_000_000);
    eventos.push(...r.eventos);
    ops.push(...r.ops);
  });
  const hoje = isoDe(ate);
  for (const op of ops) completarNoErp(op, hoje);
  eventos.sort((a, b) => a.codigo_evento - b.codigo_evento);
  const sim = { geradaEm: agora, eventos, ops };
  guardada = { chave, sim };
  return sim;
}

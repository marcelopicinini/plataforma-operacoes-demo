import type { Pendencia, StatusPendencia } from "./tipos";

export type TipoDeEtapa = "fisica" | "eletrica";

export interface EtapaDaPendencia {
  id: string;
  pendenciaId: string;
  tipo: TipoDeEtapa;

  oQue: string;
  status: StatusPendencia;
  responsavel: string | null;
  prazo: string | null;

  horas: number | null;

  material: number | null;

  valor: number | null;
  concluidaEm: string | null;
  observacao: string | null;
  atualizadoEm: string | null;
}

export const MAO_DE_OBRA_INTERNA = "mão de obra interna, sem custo novo";

export interface MedidaFisica {
  id: string;
  rotulo: string;
  re: RegExp;

  horas: number;

  material: number;

  barreira: boolean;
}

export const MEDIDAS_FISICAS: MedidaFisica[] = [
  { id: "anti_dedos", rotulo: "Barra anti-dedos entre ferramentas", re: /anti-?dedos|entrada de dedos|reduzir o v[ãa]o/i, horas: 6, material: 250, barreira: true },
  { id: "grade", rotulo: "Grade física no entorno (sem o monitoramento da porta)", re: /grade|prote[çc][ãa]o f[íi]sica no entorno/i, horas: 16, material: 1200, barreira: true },
  { id: "protecao_fixa", rotulo: "Proteção fixa (transmissões, laterais, entre máquina e estrutura)", re: /prote[çc](?:[ãa]o|[õo]es) (?:f[íi]sicas? )?fixas?|prote[çc][ãa]o das transmiss|prote[çc][õo]es fixas|prote[çc][ãa]o f[íi]sica (?:sobre|fixa|nas|entre)|prote[çc][ãa]o f[íi]sica com parafusos/i, horas: 10, material: 500, barreira: true },
  { id: "tornar_fixa", rotulo: "Tornar fixa a proteção móvel (parafusos)", re: /parafuso|torn[áa]-?las? fixas?|fix[áa]-?la|fixar (?:as |com )?prote/i, horas: 1, material: 30, barreira: true },
  { id: "protecao_disco", rotulo: "Proteção basculante do disco (policorte)", re: /bascule|sobre o disco/i, horas: 4, material: 250, barreira: true },
  { id: "retencao", rotulo: "Válvula de retenção pilotada contra a descida", re: /reten[çc][ãa]o/i, horas: 2, material: 450, barreira: true },
  { id: "acesso", rotulo: "Guarda-corpo, corrimão, escada", re: /guarda-?corpo|corrim[ãa]o|corrim[õo]es|escadas?|meios de acesso/i, horas: 16, material: 1000, barreira: true },
  { id: "plataforma_acesso", rotulo: "Plataforma de acesso", re: /plataforma de acesso/i, horas: 40, material: 3500, barreira: true },
  { id: "sinalizacao", rotulo: "Placas de sinalização", re: /sinaliza(?!.*torre)|sinalizar/i, horas: 0.5, material: 60, barreira: false },

  { id: "laudo_aterramento", rotulo: "Laudo de aterramento (contrato único da planta)", re: /laudo de aterramento/i, horas: 0, material: 0, barreira: false },
];

const ELETRICA = /emerg[êe]ncia|chaves? (?:de )?corda|interface|rel[ée]|monitorad|monitorar|painel|pain[ée]is|quadro|instala[çc][õo]es el[ée]tricas|NR-?10|contator|24 ?V|inversor|bi-?manual|sensor|v[áa]lvula (?:pneum[áa]tica )?de seguran[çc]a|pedal|bot[ãa]o de giro|liga\/desliga|acionamento|torre|padr[ãa]o .?Ex|barra de seguran[çc]a|plataforma de seguran[çc]a|aterramento el[ée]trico\.?$/i;

export function partesDaAcao(acao: string): string[] {
  const limpo = acao.replace(/\|\s*HRN proposto:.*$/i, "").replace(/^\s*\d\.\d:\s*/, "");
  return limpo
    .split(/\s\+\s|;\s*|\s(?=\d\)\s)|\s(?=\d\s-\s)|^\d\)\s|^\d\s-\s|\.\s(?=\d)/)
    .map((s) => s.replace(/^\s*(?:\d+\)|\d+\s-)\s*/, "").trim())
    .filter((s) => s.length > 3);
}

export interface AcaoClassificada {
  fisicas: string[];
  medidas: MedidaFisica[];
  eletricas: string[];
  natureza: "fisica" | "mista" | "eletrica";
  horas: number;
  material: number;
  barreira: boolean;
}

export function classificarAcao(acao: string | null | undefined): AcaoClassificada {
  const fisicas: string[] = [];
  const eletricas: string[] = [];
  const medidas = new Map<string, MedidaFisica>();
  for (const parte of partesDaAcao(acao ?? "")) {
    const achadas = MEDIDAS_FISICAS.filter((m) => m.re.test(parte));
    const ehEletrica = ELETRICA.test(parte);
    if (achadas.length) {
      fisicas.push(parte);
      for (const m of achadas) medidas.set(m.id, m);
    }
    const soLaudo = achadas.length > 0 && achadas.every((a) => a.id === "laudo_aterramento") && !/adequar|instala|painel|quadro/i.test(parte);
    if ((ehEletrica && !soLaudo) || (!achadas.length && !ehEletrica)) eletricas.push(parte);
  }
  const lista = [...medidas.values()];
  return {
    fisicas,
    medidas: lista,
    eletricas,
    natureza: fisicas.length === 0 ? "eletrica" : eletricas.length === 0 ? "fisica" : "mista",
    horas: lista.reduce((s, m) => s + m.horas, 0),
    material: lista.reduce((s, m) => s + m.material, 0),
    barreira: lista.some((m) => m.barreira),
  };
}

export function valorDaEtapa(e: Pick<EtapaDaPendencia, "valor" | "horas" | "material">): number | null {
  if (e.valor !== null && e.valor !== undefined) return e.valor;
  if (e.material === null || e.material === undefined) return null;
  return e.material;
}

export const etapaAberta = (e: Pick<EtapaDaPendencia, "status">) => e.status !== "concluido" && e.status !== "nao_aplica";

export function juntarEtapas(
  fica: Pick<EtapaDaPendencia, "oQue" | "horas" | "material" | "valor" | "observacao">,
  sai: Pick<EtapaDaPendencia, "oQue" | "horas" | "material" | "valor" | "observacao">
): Partial<Pick<EtapaDaPendencia, "oQue" | "horas" | "material" | "valor" | "observacao">> {
  const partes = [...fica.oQue.split(" + "), ...sai.oQue.split(" + ")].map((x) => x.trim()).filter(Boolean);
  const unicas = partes.filter((x, i) => partes.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i);
  const soma = (a: number | null, b: number | null) => (a === null && b === null ? null : (a ?? 0) + (b ?? 0));
  const out: Partial<Pick<EtapaDaPendencia, "oQue" | "horas" | "material" | "valor" | "observacao">> = {};
  const oQue = unicas.join(" + ");
  if (oQue !== fica.oQue) out.oQue = oQue;
  if (sai.horas !== null) out.horas = soma(fica.horas, sai.horas);
  if (sai.material !== null) out.material = soma(fica.material, sai.material);
  if (sai.valor !== null) out.valor = soma(fica.valor, sai.valor);
  if (sai.observacao && sai.observacao !== fica.observacao) out.observacao = [fica.observacao, sai.observacao].filter(Boolean).join(" · ");
  return out;
}

export function etapasPorPendencia(etapas: readonly EtapaDaPendencia[]): Map<string, { fisica?: EtapaDaPendencia; eletrica?: EtapaDaPendencia }> {
  const m = new Map<string, { fisica?: EtapaDaPendencia; eletrica?: EtapaDaPendencia }>();
  for (const e of etapas) m.set(e.pendenciaId, { ...(m.get(e.pendenciaId) ?? {}), [e.tipo]: e });
  return m;
}

export function impedimentoDasEtapas(p: Pick<Pendencia, "id" | "status">, etapas: readonly EtapaDaPendencia[]): string | null {
  if (p.status !== "concluido") return null;
  const abertas = etapas.filter((e) => e.pendenciaId === p.id && etapaAberta(e));
  if (!abertas.length) return null;
  const nomes = abertas.map((e) => (e.tipo === "fisica" ? "a física" : "a elétrica")).join(" e ");
  return `Ainda falta ${nomes}: a pendência só fecha quando as duas etapas estiverem concluídas (ou não se aplicarem).`;
}

export function pendenciasProntasParaFechar(pendencias: readonly Pendencia[], etapas: readonly EtapaDaPendencia[]): Pendencia[] {
  const por = etapasPorPendencia(etapas);
  return pendencias.filter((p) => {
    if (p.status === "concluido" || p.status === "nao_aplica") return false;
    const e = por.get(p.id);
    if (!e || (!e.fisica && !e.eletrica)) return false;
    return [e.fisica, e.eletrica].every((x) => !x || !etapaAberta(x));
  });
}

export interface LinhaFisica {
  pendencia: Pendencia;
  etapa: EtapaDaPendencia;
  maquina: string;
  valor: number | null;

  eletricaAberta: boolean;
}

export interface MaquinaEletrica {
  maquina: string;
  equipamentoId: string | null;
  pendencias: { pendencia: Pendencia; etapa: EtapaDaPendencia }[];
  maiorHrn: number | null;
}

export interface PlanoDeAcao {

  fisicas: LinhaFisica[];
  fisicasConcluidas: number;

  eletricas: MaquinaEletrica[];

  prontasParaFechar: Pendencia[];

  semEtapa: Pendencia[];
}

const ordemDoHrn = (p: Pendencia) => p.hrn ?? -1;

export function planoDeAcao(
  pendencias: readonly Pendencia[],
  etapas: readonly EtapaDaPendencia[],
  nomeDaMaquina: (equipamentoId: string | null) => string
): PlanoDeAcao {
  const por = etapasPorPendencia(etapas);
  const abertas = pendencias.filter((p) => p.status !== "concluido" && p.status !== "nao_aplica");
  const fisicas: LinhaFisica[] = [];
  let fisicasConcluidas = 0;
  const eletricas = new Map<string, MaquinaEletrica>();
  for (const p of abertas) {
    const e = por.get(p.id);
    if (e?.fisica) {
      if (etapaAberta(e.fisica)) {
        fisicas.push({ pendencia: p, etapa: e.fisica, maquina: nomeDaMaquina(p.equipamentoId), valor: valorDaEtapa(e.fisica), eletricaAberta: !!e.eletrica && etapaAberta(e.eletrica) });
      } else fisicasConcluidas++;
    }
    if (e?.eletrica && etapaAberta(e.eletrica)) {
      const chave = p.equipamentoId ?? "(sem máquina)";
      const g = eletricas.get(chave) ?? { maquina: nomeDaMaquina(p.equipamentoId), equipamentoId: p.equipamentoId, pendencias: [], maiorHrn: null };
      g.pendencias.push({ pendencia: p, etapa: e.eletrica });
      g.maiorHrn = Math.max(g.maiorHrn ?? -1, p.hrn ?? -1) < 0 ? null : Math.max(g.maiorHrn ?? -1, p.hrn ?? -1);
      eletricas.set(chave, g);
    }
  }
  const barreiraDe = (l: LinhaFisica) => (classificarAcao(l.etapa.oQue).barreira ? 1 : 0);
  fisicas.sort((a, b) => ordemDoHrn(b.pendencia) - ordemDoHrn(a.pendencia) || barreiraDe(b) - barreiraDe(a) || a.maquina.localeCompare(b.maquina) || a.pendencia.codigo.localeCompare(b.pendencia.codigo));
  for (const g of eletricas.values()) g.pendencias.sort((a, b) => ordemDoHrn(b.pendencia) - ordemDoHrn(a.pendencia));
  return {
    fisicas,
    fisicasConcluidas,
    eletricas: [...eletricas.values()].sort((a, b) => (b.maiorHrn ?? -1) - (a.maiorHrn ?? -1) || b.pendencias.length - a.pendencias.length),
    prontasParaFechar: pendenciasProntasParaFechar(pendencias, etapas),
    semEtapa: abertas.filter((p) => p.categoria === "risco_maquina" && !por.get(p.id)),
  };
}

export function fraseDasEtapas(pendencias: readonly Pendencia[], etapas: readonly EtapaDaPendencia[]): string | null {
  if (!etapas.length) return null;
  const p = planoDeAcao(pendencias, etapas, (id) => id ?? "");
  const valor = p.fisicas.reduce((s, l) => s + (l.valor ?? 0), 0);
  const horas = p.fisicas.reduce((s, l) => s + (l.etapa.horas ?? 0), 0);
  const altos = p.fisicas.filter((l) => (l.pendencia.hrn ?? 0) >= 112.5).length;
  const reais = valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  return `DUAS ETAPAS: ${p.fisicas.length} partes físicas a fazer (${altos} de risco ALTO), ${horas.toLocaleString("pt-BR")} h da equipe interna (sem custo) e ${reais} de material · ${p.fisicasConcluidas} físicas concluídas · parte elétrica aguardando a adequação em ${p.eletricas.length} máquinas (${p.eletricas.reduce((s, g) => s + g.pendencias.length, 0)} cenários)`;
}

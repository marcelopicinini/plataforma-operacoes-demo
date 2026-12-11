export type EstadoSensor = "produzindo" | "setup" | "desligada" | "sem_sinal";

export type Leitura =
  | { t: number; ok: true; ligada: boolean; produzindo: boolean }
  | { t: number; ok: false };

export type ConfigEstado = {

  debounceMs: number;

  semSinalMs: number;
};

export const CONFIG_PADRAO: ConfigEstado = { debounceMs: 3_000, semSinalMs: 60_000 };

export type Intervalo = { estado: EstadoSensor; inicio: number; fim: number | null };

export type Mudanca =
  | { tipo: "abrir"; intervalo: Intervalo }
  | { tipo: "fechar"; intervalo: Intervalo };

export type MemoriaSensor = {

  atual: Intervalo | null;

  candidato: { estado: EstadoSensor; desdeRel: number; saiu: number } | null;

  ultimoBom: number | null;

  ultimoBomRel: number | null;

  ultimoT: number | null;

  ultimoCru: number | null;

  relogio: number | null;

  desde: number | null;
  desdeRel: number | null;
};

export function memoriaVazia(): MemoriaSensor {
  return {
    atual: null,
    candidato: null,
    ultimoBom: null,
    ultimoBomRel: null,
    ultimoT: null,
    ultimoCru: null,
    relogio: null,
    desde: null,
    desdeRel: null,
  };
}

export function retomar(aberto: Intervalo, ultimoBom: number): MemoriaSensor {
  const bom = Math.max(ultimoBom, aberto.inicio);
  return {
    atual: { ...aberto, fim: null },
    candidato: null,
    ultimoBom: bom,
    ultimoBomRel: bom,
    ultimoT: bom,
    ultimoCru: bom,
    relogio: bom,
    desde: aberto.inicio,
    desdeRel: aberto.inicio,
  };
}

export function estadoDaLeitura(ligada: boolean, produzindo: boolean): Exclude<EstadoSensor, "sem_sinal"> {
  if (produzindo) return "produzindo";
  return ligada ? "setup" : "desligada";
}

function trocar(m: MemoriaSensor, estado: EstadoSensor, instante: number, saida: Mudanca[]): void {
  if (m.atual && m.atual.estado === estado) return;
  if (m.atual) {

    const fim = Math.max(instante, m.atual.inicio);
    saida.push({ tipo: "fechar", intervalo: { ...m.atual, fim } });
    instante = fim === m.atual.inicio ? fim + 1 : fim;
  }
  m.atual = { estado, inicio: instante, fim: null };
  if (m.ultimoT === null || instante > m.ultimoT) m.ultimoT = instante;
  saida.push({ tipo: "abrir", intervalo: { ...m.atual } });
}

export function passo(
  anterior: MemoriaSensor,
  leitura: Leitura,
  cfg: ConfigEstado = CONFIG_PADRAO
): { memoria: MemoriaSensor; mudancas: Mudanca[] } {
  const m: MemoriaSensor = {
    ...anterior,
    atual: anterior.atual ? { ...anterior.atual } : null,
    candidato: anterior.candidato ? { ...anterior.candidato } : null,
  };
  const saida: Mudanca[] = [];

  const passoCru = m.ultimoCru === null ? 0 : leitura.t - m.ultimoCru;
  m.ultimoCru = leitura.t;
  m.relogio = m.relogio === null ? leitura.t : m.relogio + Math.max(0, passoCru);
  const t = m.ultimoT === null || leitura.t > m.ultimoT ? leitura.t : m.ultimoT + 1;
  m.ultimoT = t;
  if (m.desde === null || m.desdeRel === null) {
    m.desde = t;
    m.desdeRel = m.relogio;
  }

  const refRel = m.ultimoBomRel ?? m.desdeRel;
  const refT = m.ultimoBom ?? m.desde;
  if (m.atual?.estado !== "sem_sinal" && m.relogio - refRel >= cfg.semSinalMs) {
    trocar(m, "sem_sinal", refT, saida);
    m.candidato = null;
  }

  if (!leitura.ok) return { memoria: m, mudancas: saida };

  m.ultimoBom = t;
  m.ultimoBomRel = m.relogio;
  const cru = estadoDaLeitura(leitura.ligada, leitura.produzindo);

  if (m.atual && m.atual.estado === cru) {
    m.candidato = null;
    return { memoria: m, mudancas: saida };
  }
  if (!m.candidato) {
    m.candidato = { estado: cru, desdeRel: m.relogio, saiu: t };
  } else if (m.candidato.estado !== cru) {

    m.candidato = { estado: cru, desdeRel: m.relogio, saiu: m.candidato.saiu };
  }
  if (m.relogio - m.candidato.desdeRel >= cfg.debounceMs) {
    trocar(m, cru, m.candidato.saiu, saida);
    m.candidato = null;
  }
  return { memoria: m, mudancas: saida };
}

export function encerrar(m: MemoriaSensor): { memoria: MemoriaSensor; mudancas: Mudanca[] } {
  if (!m.atual) return { memoria: m, mudancas: [] };
  const fim = Math.max(m.ultimoBom ?? m.atual.inicio, m.atual.inicio);
  return {
    memoria: { ...m, atual: null, candidato: null },
    mudancas: [{ tipo: "fechar", intervalo: { ...m.atual, fim } }],
  };
}

export function rodar(
  leituras: Leitura[],
  cfg: ConfigEstado = CONFIG_PADRAO,
  inicial: MemoriaSensor = memoriaVazia()
): { memoria: MemoriaSensor; mudancas: Mudanca[] } {
  let memoria = inicial;
  const mudancas: Mudanca[] = [];
  for (const l of leituras) {
    const r = passo(memoria, l, cfg);
    memoria = r.memoria;
    mudancas.push(...r.mudancas);
  }
  return { memoria, mudancas };
}

export function intervalosDe(mudancas: Mudanca[]): Intervalo[] {
  const porInicio = new Map<number, Intervalo>();
  for (const m of mudancas) porInicio.set(m.intervalo.inicio, { ...m.intervalo });
  return [...porInicio.values()].sort((a, b) => a.inicio - b.inicio);
}

const FABRICA_MENOS_UTC_MS = -3 * 3_600_000;

export function fatiarNaMeiaNoite(inicio: number, fim: number): { inicio: number; fim: number }[] {
  if (!(fim > inicio)) return [{ inicio, fim: Math.max(inicio, fim) }];
  const DIA = 86_400_000;
  const pedacos: { inicio: number; fim: number }[] = [];
  let a = inicio;
  while (a < fim) {
    const local = a + FABRICA_MENOS_UTC_MS;
    const proximaMeiaNoite = Math.floor(local / DIA) * DIA + DIA - FABRICA_MENOS_UTC_MS;
    const b = Math.min(fim, proximaMeiaNoite);
    pedacos.push({ inicio: a, fim: b });
    a = b;
  }
  return pedacos;
}

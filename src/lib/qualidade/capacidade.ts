import { avaliarValor, limitesDaMedicao, specDoSlot, type LimitesNumericos } from "./avaliar";
import { dataDoEnsaioISO } from "./datas";
import { normalizarNomeTeste, paraNumeroSerie } from "./graficos";
import type { EscalaEnsaio } from "./escala";
import type { ResultadoTeste } from "./types";

export const CEP = {

  janela: 50,

  amostraMinima: 25,

  pisoParaCalcular: 10,

  d2: 1.128,

  capaz: 1.33,
  noLimite: 1.0,

  sequencia: 9,

  tendencia: 6,

  recentes: 5,

  ativoNosUltimos: 3,

  diasParado: 180,
} as const;

export type Leitura = "capaz" | "no-limite" | "incapaz";

export interface Indices {
  n: number;
  media: number;

  sigmaCurto: number;

  sigmaGlobal: number;

  cp: number | null;
  cpk: number | null;
  pp: number | null;
  ppk: number | null;

  unilateral: "inferior" | "superior" | null;
  amostraCurta: boolean;

  leitura: Leitura | null;

  semIndice: string | null;
}

function media(v: readonly number[]): number {
  return v.reduce((a, b) => a + b, 0) / v.length;
}

export function amplitudeMovelMedia(v: readonly number[]): number {
  if (v.length < 2) return 0;
  let soma = 0;
  for (let i = 1; i < v.length; i++) soma += Math.abs(v[i] - v[i - 1]);
  return soma / (v.length - 1);
}

export function desvioPadrao(v: readonly number[]): number {
  if (v.length < 2) return 0;
  const m = media(v);
  return Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1));
}

export function leituraDoIndice(indice: number | null): Leitura | null {
  if (indice === null) return null;
  const i = Math.round(indice * 100) / 100;
  if (i >= CEP.capaz) return "capaz";
  if (i >= CEP.noLimite) return "no-limite";
  return "incapaz";
}

export function calcularIndices(valores: readonly number[], limites: LimitesNumericos): Indices {
  const n = valores.length;
  const { lie, lse } = limites;
  const unilateral = lie !== null && lse === null ? "inferior" : lse !== null && lie === null ? "superior" : null;
  const base = {
    n,
    media: n ? media(valores) : 0,
    sigmaCurto: amplitudeMovelMedia(valores) / CEP.d2,
    sigmaGlobal: desvioPadrao(valores),
    unilateral,
    amostraCurta: n < CEP.amostraMinima,
  } as const;
  const vazio = (motivo: string): Indices => ({ ...base, cp: null, cpk: null, pp: null, ppk: null, leitura: null, semIndice: motivo });

  if (lie === null && lse === null) return vazio("a especificação não tem limite numérico");
  if (n < CEP.pisoParaCalcular) return vazio(`só ${n} medições; o índice precisa de pelo menos ${CEP.pisoParaCalcular}`);
  if (base.sigmaCurto === 0 || base.sigmaGlobal === 0) return vazio("todas as medições deram o mesmo valor; sem variação não há índice");

  const k = (s: number) => {
    const lados: number[] = [];
    if (lse !== null) lados.push((lse - base.media) / (3 * s));
    if (lie !== null) lados.push((base.media - lie) / (3 * s));
    return Math.min(...lados);
  };
  const largura = lie !== null && lse !== null ? lse - lie : null;
  const cpk = k(base.sigmaCurto);
  return {
    ...base,
    cp: largura === null ? null : largura / (6 * base.sigmaCurto),
    cpk,
    pp: largura === null ? null : largura / (6 * base.sigmaGlobal),
    ppk: k(base.sigmaGlobal),
    leitura: leituraDoIndice(cpk),
    semIndice: null,
  };
}

export function normalAcumulada(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

export function chanceDeReprovar(mediaAtual: number, sigma: number, limites: LimitesNumericos): number | null {
  if (!(sigma > 0)) return null;
  let p = 0;
  if (limites.lie !== null) p += normalAcumulada((limites.lie - mediaAtual) / sigma);
  if (limites.lse !== null) p += 1 - normalAcumulada((limites.lse - mediaAtual) / sigma);
  return Math.min(1, p);
}

export type RegraAlarme = "alem-3s" | "2-de-3" | "sequencia" | "tendencia" | "media-andando";

export const REGRAS: Record<RegraAlarme, { nome: string; frase: string }> = {
  "alem-3s": {
    nome: "ponto fora de 3σ",
    frase: "Um laudo caiu além de 3σ da média: num processo estável isso acontece 3 vezes em 1.000.",
  },
  "2-de-3": {
    nome: "2 de 3 além de 2σ",
    frase: "Dois de três laudos seguidos caíram além de 2σ do mesmo lado: a média provavelmente mudou.",
  },
  sequencia: {
    nome: `${CEP.sequencia} do mesmo lado`,
    frase: `${CEP.sequencia} laudos seguidos do mesmo lado da média: o processo trocou de patamar, mesmo que nenhum tenha reprovado.`,
  },
  tendencia: {
    nome: `${CEP.tendencia} subindo ou descendo`,
    frase: `${CEP.tendencia} laudos seguidos sempre subindo (ou sempre descendo): algo está mudando aos poucos (desgaste, matéria-prima, ajuste).`,
  },
  "media-andando": {
    nome: "média andando para o limite",
    frase: `A média dos últimos ${CEP.recentes} laudos chegou a menos de 3σ do limite e se aproximou dele pelo menos 1σ em relação à média do período.`,
  },
};

export interface Alarme {
  regra: RegraAlarme;

  lado: "acima" | "abaixo";

  pontos: number[];

  ativo: boolean;

  rumoAoLimite: boolean;
}

export function alarmesDaSerie(
  valores: readonly number[],
  linhaCentral: number,
  sigma: number,
  limites: LimitesNumericos
): Alarme[] {
  const n = valores.length;
  if (n < CEP.pisoParaCalcular || !(sigma > 0)) return [];
  const z = valores.map((v) => (v - linhaCentral) / sigma);
  const ultimo = new Map<string, { regra: RegraAlarme; lado: "acima" | "abaixo"; pontos: number[] }>();
  const marcar = (regra: RegraAlarme, lado: "acima" | "abaixo", pontos: number[]) => ultimo.set(`${regra}|${lado}`, { regra, lado, pontos });

  for (let i = 0; i < n; i++) {
    if (Math.abs(z[i]) > 3) marcar("alem-3s", z[i] > 0 ? "acima" : "abaixo", [i]);

    if (i >= 2) {
      for (const lado of ["acima", "abaixo"] as const) {
        const alem = (j: number) => (lado === "acima" ? z[j] > 2 : z[j] < -2);
        const trio = [i - 2, i - 1, i].filter(alem);
        if (trio.length >= 2 && alem(i)) marcar("2-de-3", lado, trio);
      }
    }

    if (i >= CEP.sequencia - 1) {
      const janela = Array.from({ length: CEP.sequencia }, (_, k) => i - CEP.sequencia + 1 + k);
      if (janela.every((j) => z[j] > 0)) marcar("sequencia", "acima", janela);
      else if (janela.every((j) => z[j] < 0)) marcar("sequencia", "abaixo", janela);
    }

    if (i >= CEP.tendencia - 1) {
      const janela = Array.from({ length: CEP.tendencia }, (_, k) => i - CEP.tendencia + 1 + k);
      const passos = janela.slice(1).map((j) => valores[j] - valores[j - 1]);
      if (passos.every((d) => d > 0)) marcar("tendencia", "acima", janela);
      else if (passos.every((d) => d < 0)) marcar("tendencia", "abaixo", janela);
    }
  }

  const rumo = (lado: "acima" | "abaixo") => (lado === "acima" ? limites.lse !== null : limites.lie !== null);
  const alarmes: Alarme[] = [...ultimo.values()].map((a) => ({
    ...a,
    ativo: Math.max(...a.pontos) >= n - CEP.ativoNosUltimos,
    rumoAoLimite: rumo(a.lado),
  }));

  if (n >= 2 * CEP.recentes) {
    const recentes = valores.slice(-CEP.recentes);
    const mediaAgora = media(recentes);
    const pontos = Array.from({ length: CEP.recentes }, (_, k) => n - CEP.recentes + k);
    const lados: ["acima" | "abaixo", number | null][] = [["abaixo", limites.lie], ["acima", limites.lse]];
    for (const [lado, limite] of lados) {
      if (limite === null) continue;
      const folga = (m: number) => (lado === "abaixo" ? m - limite : limite - m);
      const agora = folga(mediaAgora);
      if (agora < 3 * sigma && folga(linhaCentral) - agora >= sigma) {
        alarmes.push({ regra: "media-andando", lado, pontos, ativo: true, rumoAoLimite: true });
      }
    }
  }

  const ordem: RegraAlarme[] = ["alem-3s", "2-de-3", "media-andando", "tendencia", "sequencia"];
  return alarmes.sort((a, b) => Number(b.ativo) - Number(a.ativo) || ordem.indexOf(a.regra) - ordem.indexOf(b.regra));
}

export interface EnsaioParaCep {
  id?: string | null;
  numero?: string;
  familia: string | null;
  produto?: string | null;
  op?: string | null;
  data?: string | null;
  testado?: boolean;
  testes: ResultadoTeste[];
}

export interface MedicaoCep {
  valor: number;

  dia: string;
  numero: string;
  ensaioId: string | null;
  produto: string | null;
  op: string | null;

  reprovada: boolean;
}

export interface Caracteristica {
  chave: string;
  familia: string;

  teste: string;
  testeChave: string;

  slot: string | null;

  especificacao: string;
  limites: LimitesNumericos;

  total: number;

  medicoes: MedicaoCep[];
  indices: Indices;
  alarmes: Alarme[];

  mediaAgora: number | null;
  chanceDeReprovar: number | null;

  reprovadasNaJanela: number;

  ultimaMedicao: string;

  parado: boolean;

  derivando: boolean;
}

export const temAlarmeAtivo = (c: Pick<Caracteristica, "alarmes">) => c.alarmes.some((a) => a.ativo && a.rumoAoLimite);

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);

export function chaveDaCaracteristica(familia: string, teste: string, slot: string | null, limites: LimitesNumericos): string {
  return `${familia}|${normalizarNomeTeste(teste)}|${(slot ?? "").toLowerCase()}|${limites.lie ?? ""}|${limites.lse ?? ""}`;
}

export function valorNumericoPuro(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || !/^\s*-?\d[\d.,]*\s*$/.test(v)) return null;
  return paraNumeroSerie(v);
}

export function caracteristicasCep(
  ensaios: readonly EnsaioParaCep[],
  escalaDe?: (nomeTeste: string) => EscalaEnsaio | null | undefined,
  hojeIso: string = new Date().toISOString().slice(0, 10)
): { caracteristicas: Caracteristica[]; descartadas: number } {
  type Acc = {
    familia: string;
    testes: Map<string, number>;
    testeChave: string;
    slot: string | null;
    specs: Map<string, number>;
    limites: LimitesNumericos;
    medicoes: (MedicaoCep & { ordem: number })[];
    diverge: boolean;
  };
  const grupos = new Map<string, Acc>();

  ensaios.forEach((e, ordem) => {
    if (e.testado === false || !e.familia) return;
    const dia = dataDoEnsaioISO(e.data);
    if (!dia || dia > hojeIso) return;
    for (const t of e.testes ?? []) {
      if (!t.nome) continue;
      const escala = escalaDe?.(t.nome) ?? null;
      if (escala?.tipoMedida === "ordinal" || escala?.tipoMedida === "binario") continue;
      const pares: [string | null, unknown][] = t.subResultados ? Object.entries(t.subResultados) : [[null, t.resultado]];
      for (const [slotBruto, bruto] of pares) {
        const valor = valorNumericoPuro(bruto);
        if (valor === null) continue;
        const spec = (slotBruto ? specDoSlot(t, slotBruto) : t.especificacao) ?? "";
        const limites = limitesDaMedicao(spec, slotBruto ?? undefined, escala?.sentidoMelhor);
        if (!limites) continue;
        const slot = slotBruto && slotBruto !== "_" ? slotBruto : null;
        const chave = chaveDaCaracteristica(e.familia, t.nome, slot, limites);
        let g = grupos.get(chave);
        if (!g) {
          g = { familia: e.familia, testes: new Map(), testeChave: normalizarNomeTeste(t.nome), slot, specs: new Map(), limites, medicoes: [], diverge: false };
          grupos.set(chave, g);
        }
        g.testes.set(t.nome, (g.testes.get(t.nome) ?? 0) + 1);
        g.specs.set(spec.trim(), (g.specs.get(spec.trim()) ?? 0) + 1);
        const reprovada = avaliarValor(spec, bruto as string | number, slotBruto ?? undefined, escala, t.nome) === "reprovado";
        const fora = (limites.lie !== null && valor < limites.lie) || (limites.lse !== null && valor > limites.lse);
        if (reprovada !== fora) g.diverge = true;
        g.medicoes.push({ valor, dia, numero: e.numero ?? "", ensaioId: e.id ?? null, produto: e.produto ?? null, op: e.op ?? null, reprovada, ordem });
      }
    }
  });

  const maisFrequente = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  let descartadas = 0;
  const caracteristicas: Caracteristica[] = [];
  for (const [chave, g] of grupos) {
    if (g.diverge) {
      descartadas++;
      continue;
    }

    const todas = [...g.medicoes].sort(
      (a, b) => a.dia.localeCompare(b.dia) || a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }) || a.ordem - b.ordem
    );
    const medicoes: MedicaoCep[] = todas.slice(-CEP.janela).map((m) => ({
      valor: m.valor,
      dia: m.dia,
      numero: m.numero,
      ensaioId: m.ensaioId,
      produto: m.produto,
      op: m.op,
      reprovada: m.reprovada,
    }));
    const valores = medicoes.map((m) => m.valor);
    const indices = calcularIndices(valores, g.limites);
    const alarmes = indices.semIndice === null ? alarmesDaSerie(valores, indices.media, indices.sigmaCurto, g.limites) : [];
    const mediaAgora = valores.length >= CEP.recentes ? media(valores.slice(-CEP.recentes)) : null;
    const chance = indices.semIndice === null && mediaAgora !== null ? chanceDeReprovar(mediaAgora, indices.sigmaCurto, g.limites) : null;
    const ultimaMedicao = medicoes[medicoes.length - 1].dia;
    const parado = diasEntre(ultimaMedicao, hojeIso) > CEP.diasParado;
    const derivando =
      indices.semIndice === null &&
      !parado &&
      (alarmes.some((a) => a.ativo && a.rumoAoLimite) || (indices.cpk !== null && indices.cpk < CEP.noLimite));
    caracteristicas.push({
      chave,
      familia: g.familia,
      teste: maisFrequente(g.testes),
      testeChave: g.testeChave,
      slot: g.slot,
      especificacao: maisFrequente(g.specs),
      limites: g.limites,
      total: todas.length,
      medicoes,
      indices,
      alarmes,
      mediaAgora,
      chanceDeReprovar: chance,
      reprovadasNaJanela: medicoes.filter((m) => m.reprovada).length,
      ultimaMedicao,
      parado,
      derivando,
    });
  }
  caracteristicas.sort((a, b) => a.familia.localeCompare(b.familia, "pt-BR") || a.teste.localeCompare(b.teste, "pt-BR") || (a.slot ?? "").localeCompare(b.slot ?? ""));
  return { caracteristicas, descartadas };
}

export function oQueEstaDerivando(caracteristicas: readonly Caracteristica[]): Caracteristica[] {
  const ativos = (c: Caracteristica) => c.alarmes.filter((a) => a.ativo && a.rumoAoLimite).length;
  return caracteristicas
    .filter((c) => c.derivando)
    .sort(
      (a, b) =>
        (b.chanceDeReprovar ?? 0) - (a.chanceDeReprovar ?? 0) ||
        ativos(b) - ativos(a) ||
        (a.indices.cpk ?? Infinity) - (b.indices.cpk ?? Infinity)
    );
}

export function formatarIndice(i: number | null): string {
  if (i === null || !Number.isFinite(i)) return "—";
  return i.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatarChance(p: number | null): string {
  if (p === null) return "—";
  if (p < 0.001) return "< 0,1%";
  if (p < 0.1) return `${(p * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  return `${Math.round(p * 100)}%`;
}

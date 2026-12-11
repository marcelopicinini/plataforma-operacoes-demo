import { diasUteisEntre, NA_PROGRAMACAO } from "./fila";
import { ehDemandaInterna, type Estado } from "./tipos";

export type PeriodoDeGestao = "semana_atual" | "semana_anterior" | "mes_atual" | "mes_anterior" | "livre";

export const PERIODOS_DE_GESTAO: { id: PeriodoDeGestao; rotulo: string }[] = [
  { id: "semana_atual", rotulo: "Semana atual" },
  { id: "semana_anterior", rotulo: "Semana anterior" },
  { id: "mes_atual", rotulo: "Mês atual" },
  { id: "mes_anterior", rotulo: "Mês anterior" },
  { id: "livre", rotulo: "Escolher datas" },
];

export interface Intervalo {
  de: string;
  ate: string;
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const data = (s: string) => new Date(`${s}T12:00:00`);
const somarDias = (s: string, n: number) => {
  const d = data(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export function segundaDa(s: string): string {
  const d = data(s);
  return somarDias(s, -((d.getDay() + 6) % 7));
}

export function intervaloDoPeriodo(
  periodo: PeriodoDeGestao,
  hoje: string,
  livre: Partial<Intervalo> = {}
): Intervalo | null {
  const segunda = segundaDa(hoje);
  const primeiroDoMes = `${hoje.slice(0, 7)}-01`;
  switch (periodo) {
    case "semana_atual":
      return { de: segunda, ate: hoje };
    case "semana_anterior":
      return { de: somarDias(segunda, -7), ate: somarDias(segunda, -1) };
    case "mes_atual":
      return { de: primeiroDoMes, ate: hoje };
    case "mes_anterior": {
      const ultimo = somarDias(primeiroDoMes, -1);
      return { de: `${ultimo.slice(0, 7)}-01`, ate: ultimo };
    }
    case "livre": {
      const de = livre.de ?? "";
      const ate = livre.ate || hoje;
      if (!DATA.test(de) || !DATA.test(ate) || de > ate) return null;
      return { de, ate };
    }
  }
}

export interface FichaDoIndicador {
  id: string;
  ficha: number;
  versao: number;
  seq: number;
  estado: Estado;
  cliente: string | null;
  entrada_em: string;
  eng_fim: string | null;
  eng_veredito: string | null;
  enviada_em: string | null;
  eng_responsavel: string | null;
}

export interface RepeticaoDoIndicador {
  id: string;
  ficha: number;
  versao: number;
  seq: number;
  numero: number;
  estado: string;
  entrada_em: string;
  entregue_em: string | null;
  eng_fim?: string | null;
  eng_responsavel?: string | null;

  cliente?: string | null;
}

export type FonteDaEntrega = "variante_finalizada" | "envio" | "saida_da_amostra";

export const ROTULO_DA_FONTE: Record<FonteDaEntrega, string> = {
  variante_finalizada: "pelo clique em Variante finalizada",
  envio: "pela data de envio (antes de a Variante finalizada ser registrada)",
  saida_da_amostra: "repetição, pelo dia em que a peça piloto saiu",
};

export interface VarianteEntregue {
  chave: string;
  tipo: "ficha" | "repeticao";
  cliente: string;
  projetista: string | null;
  entrada: string;

  entregue: string;
  fonte: FonteDaEntrega;

  leadTime: number | null;
}

export function diaNoEngenharia(carimbo: string): string {
  const d = new Date(carimbo);
  if (Number.isNaN(d.getTime())) return carimbo.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

const limpo = (s: string | null | undefined): string | null => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t === "" ? null : t;
};

const SEM_CLIENTE = "(sem cliente)";

function leadTimeDe(entrada: string, entregue: string, feriados: Set<string>): number | null {
  if (!DATA.test(entrada) || entregue < entrada) return null;
  return diasUteisEntre(entrada, entregue, feriados);
}

export function projetosEntregues(
  fichas: readonly FichaDoIndicador[],
  repeticoes: readonly RepeticaoDoIndicador[],
  clienteDaMae: (r: RepeticaoDoIndicador) => string | null,
  feriados: Set<string> = new Set()
): VarianteEntregue[] {
  const saida: VarianteEntregue[] = [];
  for (const f of fichas) {
    if (ehDemandaInterna(f)) continue;
    let entregue: string;
    let fonte: FonteDaEntrega;
    if (f.eng_fim) {
      if (f.eng_veredito === "reprovada" || f.eng_veredito === "cancelada") continue;
      entregue = diaNoEngenharia(f.eng_fim);
      fonte = "variante_finalizada";
    } else if (f.enviada_em) {
      entregue = f.enviada_em.slice(0, 10);
      fonte = "envio";
    } else continue;
    saida.push({
      chave: `f:${f.id}`,
      tipo: "ficha",
      cliente: limpo(f.cliente) ?? SEM_CLIENTE,
      projetista: limpo(f.eng_responsavel),
      entrada: f.entrada_em,
      entregue,
      fonte,
      leadTime: leadTimeDe(f.entrada_em, entregue, feriados),
    });
  }
  for (const r of repeticoes) {
    if (r.estado === "cancelado") continue;
    let entregue: string;
    let fonte: FonteDaEntrega;
    if (r.eng_fim) {
      entregue = diaNoEngenharia(r.eng_fim);
      fonte = "variante_finalizada";
    } else if (r.entregue_em) {
      entregue = r.entregue_em.slice(0, 10);
      fonte = "saida_da_amostra";
    } else continue;
    saida.push({
      chave: `r:${r.id}`,
      tipo: "repeticao",
      cliente: limpo(clienteDaMae(r)) ?? SEM_CLIENTE,
      projetista: limpo(r.eng_responsavel),
      entrada: r.entrada_em,
      entregue,
      fonte,
      leadTime: leadTimeDe(r.entrada_em, entregue, feriados),
    });
  }
  return saida;
}

export const noIntervalo = (projetos: readonly VarianteEntregue[], i: Intervalo): VarianteEntregue[] =>
  projetos.filter((c) => c.entregue >= i.de && c.entregue <= i.ate);

export function filtroDasEntregues(i: Intervalo): string {
  const de = `${i.de}T00:00:00-03:00`;
  const ate = `${i.ate}T23:59:59.999-03:00`;
  return `and(eng_fim.gte.${de},eng_fim.lte.${ate}),and(enviada_em.gte.${i.de},enviada_em.lte.${i.ate})`;
}

const ehUtil = (s: string, feriados: Set<string>) => diasUteisEntre(somarDias(s, -1), s, feriados) === 1;

export function diasTrabalhados(
  i: Intervalo,
  hoje: string,
  feriados: Set<string>,
  projetos: readonly VarianteEntregue[] = []
): number {
  const fim = i.ate < hoje ? i.ate : hoje;
  if (fim < i.de) return 0;
  const uteis = diasUteisEntre(somarDias(i.de, -1), fim, feriados);
  const extras = new Set(
    projetos.filter((c) => c.entregue >= i.de && c.entregue <= fim && !ehUtil(c.entregue, feriados)).map((c) => c.entregue)
  );
  return uteis + extras.size;
}

export interface ContagemPorNome {
  nome: string;
  projetos: number;
}

function contarPorNome(nomes: readonly string[]): ContagemPorNome[] {
  const grupos = new Map<string, Map<string, number>>();
  for (const n of nomes) {
    const k = n.toUpperCase();
    if (!grupos.has(k)) grupos.set(k, new Map());
    const g = grupos.get(k)!;
    g.set(n, (g.get(n) ?? 0) + 1);
  }
  return [...grupos.values()]
    .map((g) => {
      const grafias = [...g.entries()].sort((a, b) => b[1] - a[1]);
      return { nome: grafias[0][0], projetos: grafias.reduce((s, [, c]) => s + c, 0) };
    })
    .sort((a, b) => b.projetos - a.projetos || a.nome.localeCompare(b.nome, "pt-BR"));
}

export interface ResumoDoPeriodo {
  total: number;
  fichas: number;
  repeticoes: number;
  diasTrabalhados: number;

  porDia: number | null;
  projetistas: ContagemPorNome[];

  porProjetista: number | null;
  semProjetista: number;

  leadTimeMedio: number | null;
  fontes: Record<FonteDaEntrega, number>;
}

const media = (v: readonly number[]): number | null =>
  v.length === 0 ? null : v.reduce((s, x) => s + x, 0) / v.length;

export function resumoDoPeriodo(
  projetos: readonly VarianteEntregue[],
  i: Intervalo,
  hoje: string,
  feriados: Set<string>
): ResumoDoPeriodo {
  const aqui = noIntervalo(projetos, i);
  const dias = diasTrabalhados(i, hoje, feriados, aqui);
  const comProjetista = aqui.filter((c) => c.projetista !== null);
  const projetistas = contarPorNome(comProjetista.map((c) => c.projetista!));
  const fontes: Record<FonteDaEntrega, number> = { variante_finalizada: 0, envio: 0, saida_da_amostra: 0 };
  for (const c of aqui) fontes[c.fonte]++;
  return {
    total: aqui.length,
    fichas: aqui.filter((c) => c.tipo === "ficha").length,
    repeticoes: aqui.filter((c) => c.tipo === "repeticao").length,
    diasTrabalhados: dias,
    porDia: dias > 0 ? aqui.length / dias : null,
    projetistas,
    porProjetista: projetistas.length > 0 ? comProjetista.length / projetistas.length : null,
    semProjetista: aqui.length - comProjetista.length,
    leadTimeMedio: media(aqui.map((c) => c.leadTime).filter((v): v is number => v !== null)),
    fontes,
  };
}

export type Granularidade = "dia" | "semana" | "mes";

export function granularidadeDo(i: Intervalo): Granularidade {
  const dias = Math.round((data(i.ate).getTime() - data(i.de).getTime()) / 86_400_000) + 1;
  if (dias <= 14) return "dia";
  if (dias <= 93) return "semana";
  return "mes";
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const diaMes = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;

export interface Balde {
  chave: string;
  rotulo: string;
}

export function chaveDoBalde(dia: string, g: Granularidade): string {
  if (g === "dia") return dia;
  if (g === "semana") return segundaDa(dia);
  return dia.slice(0, 7);
}

export function baldes(
  i: Intervalo,
  g: Granularidade,
  feriados: Set<string> = new Set(),
  diasComEntrega: ReadonlySet<string> = new Set()
): Balde[] {
  const saida: Balde[] = [];
  if (g === "dia") {
    for (let d = i.de; d <= i.ate; d = somarDias(d, 1)) {
      if (ehUtil(d, feriados) || diasComEntrega.has(d)) saida.push({ chave: d, rotulo: diaMes(d) });
    }
  } else if (g === "semana") {
    for (let d = segundaDa(i.de); d <= i.ate; d = somarDias(d, 7)) {
      saida.push({ chave: d, rotulo: `sem ${diaMes(d < i.de ? i.de : d)}` });
    }
  } else {
    for (let m = i.de.slice(0, 7); m <= i.ate.slice(0, 7); ) {
      saida.push({ chave: m, rotulo: `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}` });
      const [a, mm] = m.split("-").map(Number);
      m = mm === 12 ? `${a + 1}-01` : `${a}-${String(mm + 1).padStart(2, "0")}`;
    }
  }
  return saida;
}

export type PontoPorProjetista = { rotulo: string } & Record<string, number | string>;

export function projetosPorProjetistaNoTempo(
  projetos: readonly VarianteEntregue[],
  i: Intervalo,
  feriados: Set<string> = new Set()
): { pontos: PontoPorProjetista[]; series: string[]; granularidade: Granularidade } {
  const aqui = noIntervalo(projetos, i).filter((c) => c.projetista !== null);
  const series = contarPorNome(aqui.map((c) => c.projetista!)).map((c) => c.nome);
  const nomeDe = new Map(series.map((s) => [s.toUpperCase(), s]));
  const g = granularidadeDo(i);
  const bs = baldes(i, g, feriados, new Set(aqui.map((c) => c.entregue)));
  const pontos: PontoPorProjetista[] = bs.map((b) => {
    const p: PontoPorProjetista = { rotulo: b.rotulo };
    for (const s of series) p[s] = 0;
    return p;
  });
  const indice = new Map(bs.map((b, n) => [b.chave, n]));
  for (const c of aqui) {
    const n = indice.get(chaveDoBalde(c.entregue, g));
    if (n === undefined) continue;
    const s = nomeDe.get(c.projetista!.toUpperCase())!;
    pontos[n][s] = (pontos[n][s] as number) + 1;
  }
  return { pontos, series, granularidade: g };
}

export interface PontoDoLeadTime {
  rotulo: string;

  media: number | null;
  projetos: number;
}

export function leadTimeNoTempo(
  projetos: readonly VarianteEntregue[],
  i: Intervalo,
  feriados: Set<string> = new Set()
): { pontos: PontoDoLeadTime[]; granularidade: Granularidade } {
  const aqui = noIntervalo(projetos, i).filter((c) => c.leadTime !== null);
  const g = granularidadeDo(i);
  const bs = baldes(i, g, feriados, new Set(aqui.map((c) => c.entregue)));
  const porBalde = new Map<string, number[]>();
  for (const c of aqui) {
    const k = chaveDoBalde(c.entregue, g);
    if (!porBalde.has(k)) porBalde.set(k, []);
    porBalde.get(k)!.push(c.leadTime!);
  }
  return {
    granularidade: g,
    pontos: bs.map((b) => {
      const v = porBalde.get(b.chave) ?? [];
      const m = media(v);
      return { rotulo: b.rotulo, media: m === null ? null : Math.round(m * 10) / 10, projetos: v.length };
    }),
  };
}

export interface ClienteNoTopo extends ContagemPorNome {

  fatia: number;
}

function topo(nomes: readonly string[], n: number): ClienteNoTopo[] {
  const total = nomes.length;
  return contarPorNome(nomes)
    .slice(0, n)
    .map((c) => ({ ...c, fatia: total > 0 ? c.projetos / total : 0 }));
}

export function topClientesDoPeriodo(projetos: readonly VarianteEntregue[], i: Intervalo, n = 5): ClienteNoTopo[] {
  return topo(noIntervalo(projetos, i).map((c) => c.cliente), n);
}

export function topClientesDaCarteira(
  fichas: readonly Pick<FichaDoIndicador, "ficha" | "estado" | "cliente">[],
  repeticoes: readonly RepeticaoDoIndicador[],
  clienteDaMae: (r: RepeticaoDoIndicador) => string | null,
  n = 5
): { top: ClienteNoTopo[]; total: number } {
  const nomes = [
    ...fichas
      .filter((f) => !ehDemandaInterna(f) && NA_PROGRAMACAO.includes(f.estado))
      .map((f) => limpo(f.cliente) ?? SEM_CLIENTE),
    ...repeticoes
      .filter((r) => r.estado === "aguardando" || r.estado === "desenvolvendo")
      .map((r) => limpo(clienteDaMae(r)) ?? SEM_CLIENTE),
  ];
  return { top: topo(nomes, n), total: nomes.length };
}

export const chaveDaMae = (x: { ficha: number; versao: number; seq: number }) => `${x.ficha}/${x.versao}/${x.seq}`;

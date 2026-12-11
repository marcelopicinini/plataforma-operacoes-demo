import { EnsaioRealizado } from "./types";
import { dataDoEnsaioISO } from "./datas";

export type EnsaioGrafico = Pick<
  EnsaioRealizado,
  "familia" | "data" | "testado" | "testes"
>;

const MESES_CURTOS = [
  "jan", "fev", "mar", "abr", "mai", "jun",
  "jul", "ago", "set", "out", "nov", "dez",
];

export function mesDeDataTexto(texto: string | null | undefined): string | null {
  return dataDoEnsaioISO(texto)?.slice(0, 7) ?? null;
}

export function rotuloMes(chave: string): string {
  const [ano, mes] = chave.split("-");
  const idx = Number(mes) - 1;
  return `${MESES_CURTOS[idx] ?? mes}/${ano.slice(2)}`;
}

export function ehGrau(v: string): boolean {
  return /^\s*G\s*\d+(\s*\/\s*\d+)?\s*(?:[-–—:].*)?$/i.test(v);
}

export function paraNumeroSerie(
  v: string | number | null | undefined
): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;

  if (ehGrau(v)) return null;
  const antesDaBarra = v.split("/")[0].trim();
  const limpo = antesDaBarra.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".");
  const m = limpo.match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

export function normalizarNomeTeste(nome: string): string {
  return nome
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface TesteDisponivel {
  chave: string;
  rotulo: string;
  n: number;
}

export function testesDisponiveis(ensaios: EnsaioGrafico[]): TesteDisponivel[] {
  const mapa = new Map<string, { rotulos: Map<string, number>; n: number }>();
  for (const e of ensaios) {
    for (const t of e.testes ?? []) {
      if (!t.nome) continue;
      const chave = normalizarNomeTeste(t.nome);
      if (!mapa.has(chave)) mapa.set(chave, { rotulos: new Map(), n: 0 });
      const reg = mapa.get(chave)!;
      reg.n += 1;
      reg.rotulos.set(t.nome, (reg.rotulos.get(t.nome) ?? 0) + 1);
    }
  }
  return [...mapa.entries()]
    .map(([chave, reg]) => {
      const rotulo = [...reg.rotulos.entries()].sort((a, b) => b[1] - a[1])[0][0];
      return { chave, rotulo, n: reg.n };
    })
    .sort((a, b) => b.n - a.n);
}

export function submedidasDisponiveis(
  ensaios: EnsaioGrafico[],
  testeChave: string
): string[] {
  const set = new Set<string>();
  for (const e of ensaios) {
    for (const t of e.testes ?? []) {
      if (normalizarNomeTeste(t.nome) !== testeChave) continue;
      if (t.subResultados) Object.keys(t.subResultados).forEach((k) => set.add(k));
      else set.add("_");
    }
  }

  const ordem = ["L", "T", "Li", "Ti", "Lf", "Tf", "Seco", "Úmido", "_"];
  return [...set].sort(
    (a, b) => (ordem.indexOf(a) + 1 || 99) - (ordem.indexOf(b) + 1 || 99)
  );
}

export interface CoberturaMes {
  rotulo: string;
  testados: number;
  guardados: number;
  percTestado: number;
}

export function coberturaMensal(ensaios: EnsaioGrafico[]): CoberturaMes[] {
  const mapa = new Map<string, { testados: number; guardados: number }>();
  for (const e of ensaios) {
    const mes = mesDeDataTexto(e.data);
    if (!mes) continue;
    if (!mapa.has(mes)) mapa.set(mes, { testados: 0, guardados: 0 });
    const reg = mapa.get(mes)!;
    if (e.testado === false) reg.guardados += 1;
    else reg.testados += 1;
  }
  return [...mapa.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([mes, r]) => {
      const total = r.testados + r.guardados;
      return {
        rotulo: rotuloMes(mes),
        testados: r.testados,
        guardados: r.guardados,
        percTestado: total > 0 ? Math.round((r.testados / total) * 100) : 0,
      };
    });
}

export function totaisCobertura(ensaios: EnsaioGrafico[]) {
  const testados = ensaios.filter((e) => e.testado !== false).length;
  const guardados = ensaios.length - testados;
  const total = ensaios.length;
  return {
    total,
    testados,
    guardados,
    percTestado: total > 0 ? Math.round((testados / total) * 100) : 0,
  };
}

export interface PontoSerie {
  rotulo: string;
  [familia: string]: number | string | null;
}

export interface SerieResultado {
  pontos: PontoSerie[];
  familias: string[];
  totalAmostras: number;
}

export function testeEhDeGrau(ensaios: EnsaioGrafico[], testeChave: string): boolean {
  let graus = 0;
  let numeros = 0;
  for (const e of ensaios) {
    for (const t of e.testes ?? []) {
      if (normalizarNomeTeste(t.nome) !== testeChave) continue;
      const valores = t.subResultados ? Object.values(t.subResultados) : [t.resultado];
      for (const v of valores) {
        if (typeof v === "number") { numeros++; continue; }
        if (typeof v !== "string") continue;
        if (ehGrau(v)) graus++;
        else if (paraNumeroSerie(v) !== null) numeros++;
      }
    }
  }

  return graus > 0 && graus > numeros;
}

export function serieResultado(
  ensaios: EnsaioGrafico[],
  familiasSel: string[],
  testeChave: string,
  submedida: string
): SerieResultado {

  const acc = new Map<string, Map<string, { soma: number; n: number }>>();
  const setFam = new Set(familiasSel);
  let totalAmostras = 0;

  for (const e of ensaios) {
    if (e.testado === false) continue;
    if (!e.familia || !setFam.has(e.familia)) continue;
    const mes = mesDeDataTexto(e.data);
    if (!mes) continue;

    for (const t of e.testes ?? []) {
      if (normalizarNomeTeste(t.nome) !== testeChave) continue;

      const valores: (string | number | null | undefined)[] = [];
      if (t.subResultados) {
        if (submedida === "média" || submedida === "_") {
          valores.push(...Object.values(t.subResultados));
        } else if (submedida in t.subResultados) {
          valores.push(t.subResultados[submedida]);
        }
      } else if (submedida === "_" || submedida === "média") {
        valores.push(t.resultado);
      }

      for (const v of valores) {
        const num = paraNumeroSerie(v);
        if (num === null) continue;
        if (!acc.has(e.familia)) acc.set(e.familia, new Map());
        const porMes = acc.get(e.familia)!;
        if (!porMes.has(mes)) porMes.set(mes, { soma: 0, n: 0 });
        const reg = porMes.get(mes)!;
        reg.soma += num;
        reg.n += 1;
        totalAmostras += 1;
      }
    }
  }

  const meses = new Set<string>();
  for (const porMes of acc.values()) for (const m of porMes.keys()) meses.add(m);
  const mesesOrd = [...meses].sort((a, b) => a.localeCompare(b));
  const familias = [...acc.keys()].sort();

  const pontos: PontoSerie[] = mesesOrd.map((mes) => {
    const p: PontoSerie = { rotulo: rotuloMes(mes) };
    for (const fam of familias) {
      const reg = acc.get(fam)!.get(mes);
      p[fam] = reg && reg.n > 0 ? Number((reg.soma / reg.n).toFixed(2)) : null;
    }
    return p;
  });

  return { pontos, familias, totalAmostras };
}

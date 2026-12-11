import {
  EnsaioGrafico,
  mesDeDataTexto,
  normalizarNomeTeste,
  paraNumeroSerie,
} from "./graficos";
import { Situacao, avaliarValor, specDoSlot } from "./avaliar";
import type { EscalaEnsaio } from "./escala";
import type { EscalaDe } from "./reprovacoes";

export type EnsaioComparacao = EnsaioGrafico & {
  numero?: string;
  produto?: string | null;
  op?: string | null;
};

export function rotuloSlot(slot: string): string {
  return slot === "_" ? "" : ` (${slot})`;
}

export function chaveSlot(slot: string): string {
  return slot
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s*=\s*/g, "=")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ResumoTexto {
  valor: string;
  n: number;
}

export interface ResumoMedida {

  chave: string;
  rotulo: string;

  nome: string;

  slot: string;
  especificacao: string | null;
  media: number | null;
  min: number | null;
  max: number | null;

  n: number;

  textos: ResumoTexto[];

  situacao: Situacao;
}

function situacaoDosTextos(
  especificacao: string | null,
  textos: ResumoTexto[],
  slot: string,
  escala?: EscalaEnsaio | null,

  nomeDoTeste?: string
): Situacao {
  let algumOk = false;
  for (const t of textos) {

    const s = avaliarValor(especificacao, t.valor, slot, escala, nomeDoTeste);
    if (s === "reprovado") return "reprovado";
    if (s === "ok") algumOk = true;
  }
  return algumOk ? "ok" : null;
}

export function resumoTextos(textos: ResumoTexto[], maximo = 2): string {
  if (textos.length === 0) return "—";
  const mostrados = textos.slice(0, maximo).map((t) => `${t.valor} (${t.n})`);
  const resto = textos.length - maximo;
  return mostrados.join(" · ") + (resto > 0 ? ` · +${resto}` : "");
}

export function resumirMedidas(
  ensaios: EnsaioComparacao[],
  escalaDe?: EscalaDe
): ResumoMedida[] {
  const mapa = new Map<
    string,
    {
      rotulo: string;
      nome: string;
      slot: string;
      especificacao: string | null;
      valores: number[];
      textos: Map<string, number>;
      ordem: number;
    }
  >();
  let ordem = 0;

  for (const e of ensaios) {
    for (const t of e.testes ?? []) {
      if (!t.nome) continue;
      const base = normalizarNomeTeste(t.nome);
      const pares: [string, string | number | null | undefined][] = t.subResultados
        ? Object.entries(t.subResultados)
        : [["_", t.resultado]];

      for (const [slot, valor] of pares) {

        const chave = `${base}|${chaveSlot(slot)}`;
        if (!mapa.has(chave)) {
          mapa.set(chave, {
            rotulo: `${t.nome}${rotuloSlot(slot)}`,
            nome: t.nome,
            slot,

            especificacao: specDoSlot(t, slot),
            valores: [],
            textos: new Map(),
            ordem: ordem++,
          });
        }
        const reg = mapa.get(chave)!;

        if (!reg.especificacao) reg.especificacao = specDoSlot(t, slot);
        const num = paraNumeroSerie(valor);
        if (num !== null) {
          reg.valores.push(num);
        } else {

          const texto = valor === null || valor === undefined ? "" : String(valor).trim();
          if (texto) reg.textos.set(texto, (reg.textos.get(texto) ?? 0) + 1);
        }
      }
    }
  }

  return [...mapa.entries()]
    .sort((a, b) => a[1].ordem - b[1].ordem)
    .map(([chave, reg]) => {
      const n = reg.valores.length;
      const media = n > 0 ? reg.valores.reduce((s, v) => s + v, 0) / n : null;
      const slot = reg.slot;
      const textos = [...reg.textos.entries()]
        .map(([valor, qtd]) => ({ valor, n: qtd }))
        .sort((a, b) => b.n - a.n || a.valor.localeCompare(b.valor));
      return {
        chave,
        rotulo: reg.rotulo,
        nome: reg.nome,
        slot,
        especificacao: reg.especificacao,
        media,
        min: n > 0 ? Math.min(...reg.valores) : null,
        max: n > 0 ? Math.max(...reg.valores) : null,
        n,
        textos,

        situacao:
          media !== null
            ? avaliarValor(reg.especificacao, media, slot, escalaDe?.(reg.nome))
            : situacaoDosTextos(
                reg.especificacao,
                textos,
                slot,
                escalaDe?.(reg.nome),
                reg.nome
              ),
      };
    });
}

export const MAX_GRUPOS = 6;

export interface GrupoComparado {
  nome: string;
  ensaios: EnsaioComparacao[];
}

export interface LinhaComparacao {
  chave: string;
  rotulo: string;
  especificacao: string | null;

  valores: (ResumoMedida | null)[];

  diferencas: (number | null)[];

  variacoes: (number | null)[];

  parcial: boolean;

  semRegistro: boolean;

  mediaDosLados: MediaDosLados;
}

export interface MediaDosLados {

  media: number | null;

  lados: number;

  textos: ResumoTexto[];
  situacao: Situacao;
}

export function mediaDosLados(valores: (ResumoMedida | null)[], escalaDe?: EscalaDe): MediaDosLados {
  const presentes = valores.filter((v): v is ResumoMedida => v !== null);
  const comNumero = presentes.filter((v) => v.n > 0 && v.media !== null);
  const media = comNumero.length ? comNumero.reduce((s, v) => s + v.media!, 0) / comNumero.length : null;
  const juntos = new Map<string, number>();
  for (const v of presentes) for (const t of v.textos) juntos.set(t.valor, (juntos.get(t.valor) ?? 0) + t.n);
  const textos = [...juntos.entries()]
    .map(([valor, n]) => ({ valor, n }))
    .sort((a, b) => b.n - a.n || a.valor.localeCompare(b.valor));
  const ref = presentes[0];
  const especificacao = presentes.find((v) => v.especificacao)?.especificacao ?? null;
  const situacao: Situacao = !ref
    ? null
    : media !== null
      ? avaliarValor(especificacao, media, ref.slot, escalaDe?.(ref.nome))
      : situacaoDosTextos(especificacao, textos, ref.slot, escalaDe?.(ref.nome), ref.nome);
  return { media, lados: comNumero.length, textos, situacao };
}

export function compararGrupos(
  grupos: GrupoComparado[],
  escalaDe?: EscalaDe
): LinhaComparacao[] {
  const resumos = grupos.map((g) => resumirMedidas(g.ensaios, escalaDe));
  const mapas = resumos.map((r) => new Map(r.map((m) => [m.chave, m])));

  const chaves: string[] = [];
  const vistas = new Set<string>();
  for (const resumo of resumos) {
    for (const m of resumo) {
      if (!vistas.has(m.chave)) {
        vistas.add(m.chave);
        chaves.push(m.chave);
      }
    }
  }

  return chaves.map((chave) => {
    const valores = mapas.map((m) => m.get(chave) ?? null);
    const referencia = valores[0]?.media ?? null;

    const diferencas = valores.map((v, i) => {
      if (i === 0 || referencia === null || v?.media == null) return null;
      return v.media - referencia;
    });
    const variacoes = valores.map((v, i) => {
      if (i === 0 || referencia === null || referencia === 0 || v?.media == null) return null;
      return ((v.media - referencia) / Math.abs(referencia)) * 100;
    });

    const primeiroPresente = valores.find((v) => v !== null) ?? null;
    const semRegistro = valores.every((v) => (v?.n ?? 0) === 0 && (v?.textos.length ?? 0) === 0);
    return {
      chave,
      rotulo: primeiroPresente?.rotulo ?? chave,
      especificacao: valores.find((v) => v?.especificacao)?.especificacao ?? null,
      valores,
      diferencas,
      variacoes,
      parcial: valores.some((v) => v === null),
      semRegistro,
      mediaDosLados: mediaDosLados(valores, escalaDe),
    };
  });
}

export interface RecorteLinhas {

  comRegistro: LinhaComparacao[];

  escondidas: string[];
}

export function separarLinhasVazias(linhas: LinhaComparacao[]): RecorteLinhas {
  return {
    comRegistro: linhas.filter((l) => !l.semRegistro),
    escondidas: linhas.filter((l) => l.semRegistro).map((l) => l.rotulo),
  };
}

export function compararMedidas(
  ensaiosA: EnsaioComparacao[],
  ensaiosB: EnsaioComparacao[]
): LinhaComparacao[] {
  return compararGrupos([
    { nome: "A", ensaios: ensaiosA },
    { nome: "B", ensaios: ensaiosB },
  ]);
}

export type DimensaoComparacao = "produto" | "familia" | "laudo";

export interface OpcaoGrupo {
  valor: string;
  label: string;

  n: number;
}

function valorDaDimensao(e: EnsaioComparacao, dimensao: DimensaoComparacao): string {
  if (dimensao === "laudo") return (e.numero ?? "").trim();
  return ((dimensao === "produto" ? e.produto : e.familia) ?? "").trim();
}

function rotuloDoLaudo(e: EnsaioComparacao): string {
  const partes = [e.numero ?? "?"];
  const produto = (e.produto ?? e.familia ?? "").trim();
  if (produto) partes.push(produto);
  if (e.data) partes.push(e.data);
  return partes.join(" · ");
}

export function gruposDisponiveis(
  ensaios: EnsaioComparacao[],
  dimensao: DimensaoComparacao
): OpcaoGrupo[] {

  if (dimensao === "laudo") {
    const vistos = new Map<string, EnsaioComparacao>();
    for (const e of ensaios) {
      const v = valorDaDimensao(e, dimensao);
      if (!v || vistos.has(v)) continue;
      vistos.set(v, e);
    }
    return [...vistos.entries()]
      .map(([valor, e]) => ({ valor, label: rotuloDoLaudo(e), n: 1 }))
      .sort((x, y) => y.valor.localeCompare(x.valor, "pt-BR", { numeric: true }));
  }

  const mapa = new Map<string, number>();
  for (const e of ensaios) {
    const v = valorDaDimensao(e, dimensao);
    if (!v) continue;
    mapa.set(v, (mapa.get(v) ?? 0) + 1);
  }
  return [...mapa.entries()]
    .map(([valor, n]) => ({ valor, label: `${valor} (${n})`, n }))
    .sort((x, y) => y.n - x.n || x.valor.localeCompare(y.valor));
}

export function ensaiosDoGrupo(
  ensaios: EnsaioComparacao[],
  dimensao: DimensaoComparacao,
  valor: string
): EnsaioComparacao[] {
  if (!valor) return [];
  return ensaios.filter((e) => valorDaDimensao(e, dimensao) === valor);
}

export function mesesDisponiveis(ensaios: EnsaioComparacao[]): string[] {
  const set = new Set<string>();
  for (const e of ensaios) {
    const m = mesDeDataTexto(e.data);
    if (m) set.add(m);
  }
  return [...set].sort();
}

export interface RecortePeriodo {
  dentro: EnsaioComparacao[];

  semData: number;
}

export function filtrarPorPeriodo(
  ensaios: EnsaioComparacao[],
  de: string,
  ate: string
): RecortePeriodo {
  if (!de && !ate) return { dentro: ensaios, semData: 0 };
  const inicio = de || "0000-00";
  const fim = ate || "9999-99";
  let semData = 0;
  const dentro: EnsaioComparacao[] = [];
  for (const e of ensaios) {
    const m = mesDeDataTexto(e.data);
    if (!m) {
      semData++;
      continue;
    }
    if (m >= inicio && m <= fim) dentro.push(e);
  }
  return { dentro, semData };
}

export function formatarNumero(v: number | null): string {
  if (v === null) return "—";
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

import type { EscalaDe } from "./reprovacoes";
import type { ResultadoTeste } from "./types";
import { avaliarValor, specDoSlot } from "./avaliar";
import { dataDoEnsaioISO } from "./datas";
import { normalizarNomeTeste, paraNumeroSerie } from "./graficos";
import { mediana } from "@/lib/estatistica";

export interface EnsaioParaEstatistica {
  id?: string | null;
  numero?: string;
  familia: string | null;
  produto?: string | null;
  op?: string | null;
  data?: string | null;
  testado?: boolean;
  testes: ResultadoTeste[];
}

export interface MedicaoReprovada {
  ensaioId: string | null;
  numero: string;

  dia: string | null;
  produto: string | null;
  op: string | null;
  valor: string | number;
}

export interface DistribuicaoNumerica {
  n: number;
  minimo: number;
  mediana: number;
  maximo: number;
}

export interface LinhaDaEspecificacao {
  chave: string;
  teste: string;

  slot: string | null;
  especificacao: string;

  laudos: number;
  medicoes: number;
  reprovadas: number;

  taxa: number;

  desde: string | null;
  ultima: string | null;
  primeiraReprova: string | null;
  ultimaReprova: string | null;

  valores: DistribuicaoNumerica | null;

  valoresReprovados: DistribuicaoNumerica | null;

  reprovas: MedicaoReprovada[];

  produtos: number;

  candidata: boolean;
}

export const CRITERIO_DE_REVISAO = { taxaMinima: 0.3, medicoesMinimas: 10, diasMinimos: 90 } as const;

function distribuicao(valores: number[]): DistribuicaoNumerica | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  return { n: ordenados.length, minimo: ordenados[0], mediana: mediana(ordenados) ?? ordenados[0], maximo: ordenados[ordenados.length - 1] };
}

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);

export function familiasComLaudo(ensaios: readonly EnsaioParaEstatistica[]): string[] {
  const s = new Set<string>();
  for (const e of ensaios) if (e.familia && e.testado !== false) s.add(e.familia);
  return [...s].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function estatisticaDaFamilia(
  ensaios: readonly EnsaioParaEstatistica[],
  familia: string,
  escalaDe?: EscalaDe,
  hojeIso: string = new Date().toISOString().slice(0, 10)
): { linhas: LinhaDaEspecificacao[]; laudos: number; desde: string | null; ultima: string | null } {
  type Acumulado = {
    teste: string;
    slot: string | null;
    especificacao: string;
    laudos: Set<string>;
    produtos: Set<string>;
    medicoes: number;
    reprovadas: number;
    dias: string[];
    diasReprova: string[];
    numeros: number[];
    numerosReprovados: number[];
    reprovas: MedicaoReprovada[];
  };
  const grupos = new Map<string, Acumulado>();
  const daFamilia = ensaios.filter((e) => e.familia === familia && e.testado !== false);
  const diasDaFamilia: string[] = [];

  daFamilia.forEach((e, indice) => {
    const dia = dataDoEnsaioISO(e.data);
    if (dia) diasDaFamilia.push(dia);
    const idDoLaudo = e.id ?? `${e.numero ?? ""}#${indice}`;
    for (const t of e.testes ?? []) {
      if (!t.nome) continue;
      const escala = escalaDe?.(t.nome) ?? null;
      const medidas: [string | null, string | number | null | undefined][] = t.subResultados
        ? Object.entries(t.subResultados)
        : [[null, t.resultado]];
      for (const [slot, valor] of medidas) {
        if (valor === null || valor === undefined || valor === "") continue;
        const spec = (slot ? specDoSlot(t, slot) : t.especificacao) ?? "";
        const slotVisivel = slot && slot !== "_" ? slot : null;
        const chave = `${normalizarNomeTeste(t.nome)}|${(slotVisivel ?? "").toLowerCase()}|${spec.trim().toLowerCase()}`;
        let g = grupos.get(chave);
        if (!g) {
          g = { teste: t.nome, slot: slotVisivel, especificacao: spec.trim(), laudos: new Set(), produtos: new Set(), medicoes: 0, reprovadas: 0, dias: [], diasReprova: [], numeros: [], numerosReprovados: [], reprovas: [] };
          grupos.set(chave, g);
        }
        g.laudos.add(idDoLaudo);
        if (e.produto) g.produtos.add(e.produto);
        g.medicoes++;
        if (dia) g.dias.push(dia);

        const deNota =
          escala?.tipoMedida === "ordinal" ||
          escala?.tipoMedida === "binario" ||

          (typeof valor === "string" && /[a-z]/i.test(valor));
        const n = deNota ? null : paraNumeroSerie(valor);
        if (n !== null) g.numeros.push(n);
        const reprovou = avaliarValor(spec || null, valor, slot ?? undefined, escala, t.nome) === "reprovado";
        if (reprovou) {
          g.reprovadas++;
          if (dia) g.diasReprova.push(dia);
          if (n !== null) g.numerosReprovados.push(n);
          g.reprovas.push({ ensaioId: e.id ?? null, numero: e.numero ?? "", dia, produto: e.produto ?? null, op: e.op ?? null, valor });
        }
      }
    }
  });

  const minimo = (d: string[]) => (d.length ? d.reduce((a, b) => (b < a ? b : a)) : null);
  const maximo = (d: string[]) => (d.length ? d.reduce((a, b) => (b > a ? b : a)) : null);

  const linhas: LinhaDaEspecificacao[] = [...grupos.entries()].map(([chave, g]) => {
    const taxa = g.medicoes ? g.reprovadas / g.medicoes : 0;
    const primeiraReprova = minimo(g.diasReprova);
    const candidata =
      g.medicoes >= CRITERIO_DE_REVISAO.medicoesMinimas &&
      taxa >= CRITERIO_DE_REVISAO.taxaMinima &&
      !!primeiraReprova &&
      diasEntre(primeiraReprova, hojeIso) >= CRITERIO_DE_REVISAO.diasMinimos;
    return {
      chave,
      teste: g.teste,
      slot: g.slot,
      especificacao: g.especificacao,
      laudos: g.laudos.size,
      medicoes: g.medicoes,
      reprovadas: g.reprovadas,
      taxa,
      desde: minimo(g.dias),
      ultima: maximo(g.dias),
      primeiraReprova,
      ultimaReprova: maximo(g.diasReprova),
      valores: distribuicao(g.numeros),
      valoresReprovados: distribuicao(g.numerosReprovados),
      reprovas: [...g.reprovas].sort((a, b) => (b.dia ?? "").localeCompare(a.dia ?? "") || b.numero.localeCompare(a.numero)),
      produtos: g.produtos.size,
      candidata,
    };
  });

  linhas.sort(
    (a, b) =>
      Number(b.candidata) - Number(a.candidata) ||
      b.reprovadas - a.reprovadas ||
      a.teste.localeCompare(b.teste, "pt-BR") ||
      (a.slot ?? "").localeCompare(b.slot ?? "")
  );

  return { linhas, laudos: daFamilia.length, desde: minimo(diasDaFamilia), ultima: maximo(diasDaFamilia) };
}

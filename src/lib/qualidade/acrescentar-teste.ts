import { ResultadoTeste, TesteModelo } from "./types";
import { TIPOS_TESTE_PADRAO } from "./tipos-teste";
import { normalizarNomeTeste } from "./graficos";

export type OrigemCandidato = "modelo" | "catalogo";

export interface CandidatoTeste {
  nome: string;

  especificacao: string;
  subMedidas: string[];
  origem: OrigemCandidato;

  jaNoLaudo: boolean;

  repetido: boolean;
}

export interface EnsaioDoCatalogo {
  nome: string;
  subMedidas: string[];
  especificacaoPadrao: string;
}

function jaNoLaudo(testes: ResultadoTeste[]): Set<string> {
  return new Set(testes.map((t) => normalizarNomeTeste(t.nome)));
}

export function candidatosParaAcrescentar(
  testesAtuais: ResultadoTeste[],
  testesDoModelo: TesteModelo[],
  catalogo: EnsaioDoCatalogo[] = []
): CandidatoTeste[] {
  const presentes = jaNoLaudo(testesAtuais);

  const vistos = new Map<string, string[]>();
  const saida: CandidatoTeste[] = [];

  const acrescentar = (
    nome: string,
    especificacao: string,
    subMedidas: string[],
    origem: OrigemCandidato
  ) => {
    const chave = normalizarNomeTeste(nome);
    const spec = especificacao.trim();
    const medidas = [...subMedidas].sort().join(",");
    const assinatura = `${spec}|${medidas}`;
    const jaOferecidas = vistos.get(chave);
    if (jaOferecidas) {
      if (jaOferecidas.includes(assinatura)) return;

      const soMudaSpec = medidas === jaOferecidas[0].split("|")[1];
      if (!spec && soMudaSpec) return;
    }
    vistos.set(chave, [...(jaOferecidas ?? []), assinatura]);
    saida.push({
      nome,
      especificacao,
      subMedidas,
      origem,
      jaNoLaudo: presentes.has(chave),

      repetido: jaOferecidas !== undefined,
    });
  };

  for (const t of testesDoModelo) {
    acrescentar(t.nome, t.especificacao ?? "", t.subMedidas ?? [], "modelo");
  }

  const fonte: EnsaioDoCatalogo[] =
    catalogo.length > 0
      ? catalogo
      : TIPOS_TESTE_PADRAO.map((t) => ({
          nome: t.nome,
          subMedidas: t.subMedidas,
          especificacaoPadrao: "",
        }));
  for (const t of fonte) {
    acrescentar(t.nome, t.especificacaoPadrao ?? "", t.subMedidas ?? [], "catalogo");
  }

  return [...saida.filter((c) => !c.jaNoLaudo), ...saida.filter((c) => c.jaNoLaudo)];
}

export function novoTesteVazio(
  nome: string,
  especificacao: string,
  subMedidas: string[]
): ResultadoTeste {
  const limpo = nome.trim();
  const spec = especificacao.trim();
  if (subMedidas.length > 0) {
    return {
      nome: limpo,
      especificacao: spec || null,
      subResultados: Object.fromEntries(subMedidas.map((s) => [s, null])),
    };
  }
  return { nome: limpo, especificacao: spec || null, resultado: null };
}

export function testeVazio(t: ResultadoTeste): boolean {
  if (t.subResultados) {
    return Object.values(t.subResultados).every(
      (v) => v === null || v === undefined || String(v).trim() === ""
    );
  }
  return (
    t.resultado === null ||
    t.resultado === undefined ||
    String(t.resultado).trim() === ""
  );
}

export function nomeJaExiste(
  testes: ResultadoTeste[],
  nome: string
): boolean {
  return jaNoLaudo(testes).has(normalizarNomeTeste(nome));
}

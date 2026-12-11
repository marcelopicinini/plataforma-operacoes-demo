export type TipoLancamento = "novo" | "versao" | "sequencia" | "repeticao" | "interna";

export const TIPOS_DE_LANCAMENTO: {
  id: TipoLancamento;
  rotulo: string;
  explica: string;
}[] = [

  { id: "novo", rotulo: "Novo", explica: "desenvolvimento novo: a plataforma numera a ficha, versão 1" },
  {
    id: "versao",
    rotulo: "Nova versão",
    explica: "a mesma ficha volta para redesenvolvimento: a versão sobe, a família fica",
  },

  {
    id: "sequencia",
    rotulo: "Nova Sequência (família)",
    explica: "a mesma variante em outra família de material, na mesma ficha. Para a engenharia, sequência = família.",
  },
  {
    id: "repeticao",
    rotulo: "Repetição",
    explica: "refazer na engenharia uma ficha já desenvolvida, sem mudar a identidade",
  },

  {
    id: "interna",
    rotulo: "Demanda interna",
    explica: "sem ficha de perfil: teste de formulação ou ajuste da engenharia. A plataforma numera na série ENGENHARIA.",
  },
];

export interface IdentidadeExistente {
  versao: number;
  seq: number;
}

export function novaVersaoDe(
  existentes: IdentidadeExistente[],
  base: IdentidadeExistente
): { versao: number; seq: number } {
  const doSeq = existentes.filter((e) => e.seq === base.seq);
  const maior = Math.max(base.versao, ...doSeq.map((e) => e.versao));
  return { versao: maior + 1, seq: base.seq };
}

export function novaSequenciaDe(
  existentes: IdentidadeExistente[],
  base: IdentidadeExistente
): { versao: number; seq: number } {
  const maior = Math.max(base.seq, ...existentes.map((e) => e.seq));
  const proxima = Math.floor(maior / 10) * 10 + 10;
  return { versao: 1, seq: proxima };
}

export function proximaRepeticao(numeros: number[]): number {
  return numeros.length === 0 ? 1 : Math.max(...numeros) + 1;
}

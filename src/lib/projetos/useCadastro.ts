"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import { lerPaginado } from "@/lib/supabase/paginar";

const INDISPONIVEL = ["42P01", "PGRST205", "42501", "42703"];

export type TipoDeCadastro =
  | "familia"
  | "base"

  | "variante_base"
  | "geometria"
  | "ferramenta"
  | "projetista"
  | "representante"

  | "analista"
  | "marca"

  | "solicitante"

  | "motivo_cancelamento";

export type ItemDeCadastro = {
  id: string;
  tipo: TipoDeCadastro;
  nome: string;
  origem: "manual" | "historico" | "erp";
  codigo_erp: string | null;
  ativo: boolean;
  vezes: number;
  ultimo_uso: string | null;
  centro: string | null;
  observacao: string | null;
};

export const SECOES: {
  tipo: TipoDeCadastro;
  rotulo: string;

  fonte: "erp" | "historico" | "manual";

  grupo: "material" | "quem" | "processo";

  paraQue: string;

  medida?: string;
}[] = [
  {
    tipo: "familia",
    rotulo: "Famílias",
    grupo: "material",
    fonte: "historico",
    paraQue: "o campo Produto da ficha",
    medida:
      "Só as famílias que já apareceram em alguma ficha, não o cadastro inteiro do ERP.",
  },
  {
    tipo: "base",
    rotulo: "Ligas",
    grupo: "material",
    fonte: "manual",
    paraQue: "o TIPO da base na ficha: “LIGA RHC 0.95”, “Chapa CH 0.40”",
    medida:
      "Semeada da planilha de compras, mais as ligas de chapa já em uso.",
  },
  {
    tipo: "variante_base",
    rotulo: "Variante de base",
    grupo: "material",
    fonte: "historico",
    paraQue: "a VARIANTE da base: “WHITE”, “BLACK”, “BISCOITO”",
    medida:
      "As variantes de base em uso.",
  },
  {
    tipo: "geometria",
    rotulo: "Geometrias",
    grupo: "material",
    fonte: "historico",
    paraQue: "o campo Geometria",
    medida:
      "Nenhuma casa com um código de ferramenta do ERP: " +
      "“D-101” é desenho, “F-204” é ferramenta. São coisas diferentes.",
  },

  {
    tipo: "projetista",
    rotulo: "Projetistas",
    grupo: "quem",
    fonte: "manual",
    paraQue: "direcionar quem faz cada variante, e medir a equipe",
    medida: "Não existe no ERP: é gente da casa.",
  },

  {
    tipo: "solicitante",
    rotulo: "Solicitantes do cliente",
    grupo: "quem",
    fonte: "manual",
    paraQue: "o campo Solicitante da ficha: quem, DENTRO do cliente, pediu a peça piloto",
    medida:
      "Não existe no ERP nem no histórico: é contato de cliente, e nasce " +
      "digitado pelo comercial na primeira vez que aquela pessoa pede uma variante.",
  },
  {
    tipo: "representante",
    rotulo: "Representantes",
    grupo: "quem",
    fonte: "historico",
    paraQue: "o campo Representante",
    medida: "Os representantes que já pediram variante.",
  },
  {
    tipo: "marca",
    rotulo: "Marcas",
    grupo: "quem",
    fonte: "historico",
    paraQue: "o campo Marca",
    medida: "As marcas que já apareceram em fichas.",
  },
  {
    tipo: "motivo_cancelamento",
    rotulo: "Motivos do cancelamento",
    grupo: "processo",
    fonte: "manual",
    paraQue: "a lista que aparece ao cancelar uma ficha, em todas as telas do módulo",
    medida:
      "Acrescentar um aqui passa a valer na hora, sem publicação.",
  },
];

export const GRUPOS_DE_CADASTRO: { id: "material" | "quem" | "processo"; rotulo: string; explica: string }[] = [
  { id: "material", rotulo: "O material", explica: "o que a ficha descreve: família, liga, variante de base e geometria" },

  { id: "quem", rotulo: "Quem", explica: "gente: projetista, representante, marca e quem pede dentro do cliente" },

  { id: "processo", rotulo: "O processo", explica: "o vocabulário das decisões: por que uma ficha foi cancelada" },
];

export function useCadastro() {
  const [itens, setItens] = useState<ItemDeCadastro[]>([]);
  const [tabelaExiste, setTabelaExiste] = useState(true);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const sb = criarClienteNavegador();

    const lido = await lerPaginado<ItemDeCadastro>((de, ate, contar) =>
      sb
        .from("projetos_cadastro")
        .select(
          "id, tipo, nome, origem, codigo_erp, ativo, vezes, ultimo_uso, centro, observacao",
          contar ? { count: "exact" } : undefined
        )
        .order("tipo")
        .order("vezes", { ascending: false })
        .range(de, ate)
    );
    if (!lido.ok) {
      if (INDISPONIVEL.includes(lido.erro.code ?? "")) setTabelaExiste(false);
      else setErro(mensagemErroBanco(lido.erro, "Falha ao ler o cadastro"));
      setCarregado(true);
      return;
    }
    setTabelaExiste(true);
    setItens(lido.linhas);
    setErro(null);
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const listas = useMemo(() => {
    const m = new Map<TipoDeCadastro, string[]>();
    for (const s of SECOES) m.set(s.tipo, []);
    const ordenado = [...itens]
      .filter((i) => i.ativo)
      .sort((a, b) => b.vezes - a.vezes || a.nome.localeCompare(b.nome, "pt-BR"));
    for (const i of ordenado) m.get(i.tipo)?.push(i.nome);
    return m;
  }, [itens]);

  const porTipo = useCallback(
    (tipo: TipoDeCadastro) => itens.filter((i) => i.tipo === tipo),
    [itens]
  );

  const criar = useCallback(
    async (
      tipo: TipoDeCadastro,
      nome: string,
      extras?: { centro?: string | null; observacao?: string | null }
    ): Promise<string | null> => {
      const limpo = nome.trim();
      if (!limpo) return "Escreva o nome antes de salvar.";
      const sb = criarClienteNavegador();
      const { error } = await sb.from("projetos_cadastro").insert({
        tipo,
        nome: limpo,
        origem: "manual",
        centro: extras?.centro?.trim() || null,
        observacao: extras?.observacao?.trim() || null,
      });
      if (error) {
        return error.message.includes("duplicate") || error.code === "23505"
          ? `"${limpo}" já está cadastrado nesta seção.`
          : mensagemErroBanco(error, "Não consegui cadastrar");
      }
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const alternar = useCallback(
    async (item: ItemDeCadastro): Promise<string | null> => {
      const sb = criarClienteNavegador();
      const { error } = await sb
        .from("projetos_cadastro")
        .update({ ativo: !item.ativo })
        .eq("id", item.id);
      if (error) return mensagemErroBanco(error, "Não consegui mudar");
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const renomear = useCallback(
    async (item: ItemDeCadastro, nome: string): Promise<string | null> => {
      const limpo = nome.trim();
      if (!limpo) return "O nome não pode ficar vazio.";
      const sb = criarClienteNavegador();
      const { error } = await sb
        .from("projetos_cadastro")
        .update({ nome: limpo })
        .eq("id", item.id);
      if (error) {
        return error.message.includes("duplicate") || error.code === "23505"
          ? `"${limpo}" já existe nesta seção.`
          : mensagemErroBanco(error, "Não consegui renomear");
      }
      await recarregar();
      return null;
    },
    [recarregar]
  );

  return { itens, listas, porTipo, carregado, tabelaExiste, erro, criar, alternar, renomear, recarregar };
}

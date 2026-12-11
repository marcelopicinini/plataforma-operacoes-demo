export const CAMINHO_AGUARDANDO_RETORNO = "/desenvolvimento/aguardando-retorno";

export function enderecoDoAguardandoRetorno(recorte?: { faixa?: "cobrar" | "decidir"; todas?: boolean }): string {
  const p = new URLSearchParams();
  if (recorte?.faixa) p.set("faixa", recorte.faixa);
  if (recorte?.todas) p.set("todas", "1");
  const q = p.toString();
  return q ? `${CAMINHO_AGUARDANDO_RETORNO}?${q}` : CAMINHO_AGUARDANDO_RETORNO;
}

export function destinoDoEnderecoAntigo(params: Record<string, string | string[] | undefined>): string | null {
  if (params.faixa === undefined && params.todas === undefined) return null;
  const p = new URLSearchParams();
  for (const [chave, valor] of Object.entries(params)) {
    if (valor === undefined) continue;
    for (const v of Array.isArray(valor) ? valor : [valor]) p.append(chave, v);
  }
  return `${CAMINHO_AGUARDANDO_RETORNO}?${p.toString()}`;
}

export const RECURSOS_QUE_VEEM_O_CABECALHO = [
  "projetos.fila",
  "projetos.ficha",
  "projetos.programacao",
  "projetos.programacao_eng",
  "projetos.validacao",
  "projetos.analises",
  "projetos.indicadores",
] as const;

export function veOCabecalhoDoEngenharia(podeVer: (recurso: string) => boolean): boolean {
  return RECURSOS_QUE_VEEM_O_CABECALHO.some((r) => podeVer(r));
}

export type GrupoDoInicio = "dia" | "pedidos" | "gestao";

export const GRUPOS_DO_INICIO: { id: GrupoDoInicio; titulo: string; explica: string }[] = [
  { id: "pedidos", titulo: "Solicitações", explica: "como o pedido de uma peça nova entra e onde está o que já entrou" },
  { id: "dia", titulo: "Execução", explica: "a programação única, a entrega e o retorno do cliente" },
  { id: "gestao", titulo: "Gestão", explica: "indicadores, histórico e cadastros" },
];

export const ATALHOS_DO_ENGENHARIA: { titulo: string; descricao: string; caminho: string; grupo: GrupoDoInicio }[] = [
  { titulo: "Nova solicitação", descricao: "O pedido de desenvolvimento entra num formulário único, já com o prazo calculado pelo cliente.", caminho: "/desenvolvimento/nova", grupo: "pedidos" },
  { titulo: "Solicitações dos representantes", descricao: "O que os representantes pediram e ainda não virou ficha: aceitar ou recusar.", caminho: "/desenvolvimento/solicitacoes", grupo: "pedidos" },
  { titulo: "Acompanhamento", descricao: "Onde está cada desenvolvimento, por representante, sem precisar perguntar.", caminho: "/desenvolvimento/acompanhamento", grupo: "pedidos" },
  { titulo: "Programação", descricao: "Uma programação só para comercial e engenharia: a ordem da fila, respeitando a capacidade de cada dia.", caminho: "/desenvolvimento/programacao", grupo: "dia" },
  { titulo: "Validação de entrega", descricao: "O ok do comercial na peça piloto liberada pela engenharia antes de seguir ao cliente.", caminho: "/desenvolvimento/validacao", grupo: "dia" },
  { titulo: "Aguardando retorno do cliente", descricao: "Peças piloto já entregues e ainda sem parecer do cliente, com o tempo de espera de cada uma.", caminho: CAMINHO_AGUARDANDO_RETORNO, grupo: "dia" },
  { titulo: "Indicadores", descricao: "Entradas, entregas e prazo da semana, prontos para a reunião.", caminho: "/desenvolvimento/indicadores", grupo: "gestao" },
  { titulo: "Análises", descricao: "Aprovação, prazo, motivos de reprovação e comparativo ano a ano.", caminho: "/desenvolvimento/analises", grupo: "gestao" },
  { titulo: "Histórico", descricao: "Todas as fichas de desenvolvimento, com filtro, busca e exportação.", caminho: "/desenvolvimento/historico", grupo: "gestao" },
  { titulo: "Cadastro", descricao: "Clientes, famílias, ligas, geometrias e projetistas usados nas fichas.", caminho: "/desenvolvimento/cadastro", grupo: "gestao" },
  { titulo: "Etiquetas", descricao: "As etiquetas das peças piloto saem preenchidas com os dados da ficha.", caminho: "/desenvolvimento/etiquetas", grupo: "gestao" },
];

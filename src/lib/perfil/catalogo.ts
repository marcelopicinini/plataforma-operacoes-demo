export type Recurso = {

  id: string;
  nome: string;
  caminho: string;

  temEdicao: boolean;

  oQueEdita?: string;

  emConstrucao?: boolean;

  porQueEmConstrucao?: string;
};

export type ModuloCatalogo = {

  id: string;
  nome: string;
  caminho: string;
  descricao: string;
  disponivel: boolean;

  recursos: Recurso[];
};

export const CATALOGO: ModuloCatalogo[] = [

  {
    id: "manutencao",
    nome: "Manutenção",
    caminho: "/manutencao",
    descricao: "Chamados, fila da equipe e plano preventivo",
    disponivel: true,
    recursos: [
      {
        id: "manutencao.solicitacoes",
        nome: "Minhas solicitações",
        caminho: "/manutencao/solicitacoes",
        temEdicao: false,
      },
      {
        id: "manutencao.tecnico",
        nome: "Controle de atividades",
        caminho: "/manutencao/tecnico",
        temEdicao: true,
        oQueEdita: "assumir, travar e concluir chamados",
      },
      {
        id: "manutencao.plano",
        nome: "Plano anual de preventivas",
        caminho: "/manutencao/plano",
        temEdicao: true,
        oQueEdita: "o plano e a geração do mês",
      },
      {
        id: "manutencao.parada",
        nome: "Planejamento da parada",
        caminho: "/manutencao/parada",
        temEdicao: true,
        oQueEdita: "as demandas da parada programada",
      },
      {

        id: "manutencao.painel",
        nome: "Gráficos e controles (com a reunião de alinhamento)",
        caminho: "/manutencao/painel",
        temEdicao: true,
        oQueEdita: "a ata da reunião de alinhamento",
      },
      {

        id: "manutencao.confiabilidade",
        nome: "Confiabilidade das máquinas (MTBF e MTTR)",
        caminho: "/manutencao/confiabilidade",
        temEdicao: false,
      },
      {
        id: "manutencao.cadastros",
        nome: "Cadastros (técnicos e equipamentos)",
        caminho: "/manutencao/cadastros",
        temEdicao: true,
        oQueEdita: "quem está na equipe e quais máquinas existem",
      },
      {

        id: "manutencao.nr",
        nome: "Conformidade NR (trabalho)",
        caminho: "/manutencao/nr",
        temEdicao: true,
        oQueEdita: "status, responsável, prazo e próxima etapa das pendências; decidir propostas e registrar ordens de compra; conciliar o investimento histórico",

      },
    ],
  },
  {
    id: "eficiencia",
    nome: "Eficiência / OEE",
    caminho: "/eficiencia",
    descricao: "Desempenho das máquinas, paradas, OEE e velocidade, lidos do MES e do ERP",
    disponivel: true,
    recursos: [
      { id: "eficiencia.gestao", nome: "Gestão à vista", caminho: "/eficiencia/gestao-a-vista", temEdicao: false },
      { id: "eficiencia.geral", nome: "Visão geral", caminho: "/eficiencia", temEdicao: false },
      { id: "eficiencia.maquinas", nome: "Máquinas", caminho: "/eficiencia/maquinas", temEdicao: false },
      { id: "eficiencia.oee", nome: "OEE", caminho: "/eficiencia/oee", temEdicao: false },
      { id: "eficiencia.analise", nome: "Análise de produção", caminho: "/eficiencia/analise-producao", temEdicao: false },
      { id: "eficiencia.paradas", nome: "Paradas", caminho: "/eficiencia/paradas", temEdicao: false },
      { id: "eficiencia.velocidades", nome: "Velocidades", caminho: "/eficiencia/velocidades", temEdicao: false },
      { id: "eficiencia.metas", nome: "Metas de tempo", caminho: "/eficiencia/metas", temEdicao: true, oQueEdita: "as metas de tempo por linha" },
    ],
  },
  {
    id: "projetos",
    nome: "Desenvolvimento de novas peças",
    caminho: "/desenvolvimento",
    descricao: "Solicitações de peças novas, programação única, prazo e retorno do cliente",
    disponivel: true,
    recursos: [
      { id: "projetos", nome: "Início do desenvolvimento", caminho: "/desenvolvimento", temEdicao: false },
      { id: "projetos.fila", nome: "Aguardando retorno do cliente", caminho: "/desenvolvimento/aguardando-retorno", temEdicao: false },
      { id: "projetos.programacao", nome: "Programação", caminho: "/desenvolvimento/programacao", temEdicao: false },
      { id: "projetos.acompanhamento", nome: "Acompanhamento por representante", caminho: "/desenvolvimento/acompanhamento", temEdicao: false },
      { id: "projetos.indicadores", nome: "Indicadores", caminho: "/desenvolvimento/indicadores", temEdicao: false },
      { id: "projetos.analises", nome: "Análises", caminho: "/desenvolvimento/analises", temEdicao: false },
      { id: "projetos.historico", nome: "Histórico de fichas", caminho: "/desenvolvimento/historico", temEdicao: false },
    ],
  },
  {
    id: "qualidade",
    nome: "Controle de Qualidade",
    caminho: "/qualidade",
    descricao: "Laudos de ensaio por OP, comparativos, tendência de resultados e reclamações de cliente",
    disponivel: true,
    recursos: [
      { id: "qualidade", nome: "Início da Qualidade", caminho: "/qualidade", temEdicao: false },
      { id: "qualidade.consulta", nome: "Consultar laudos", caminho: "/qualidade/consulta", temEdicao: false },
      { id: "qualidade.controle", nome: "Registro de ensaios", caminho: "/qualidade/controle", temEdicao: false },
      { id: "qualidade.graficos", nome: "Gráficos", caminho: "/qualidade/graficos", temEdicao: false },
      { id: "qualidade.reclamacoes", nome: "Reclamações de cliente", caminho: "/qualidade/reclamacoes", temEdicao: false },
    ],
  },
  {
    id: "pcp",
    nome: "PCP",
    caminho: "/pcp",
    descricao: "Programação das linhas, carteira de OPs, diagnóstico da fábrica e promessa de prazo",
    disponivel: true,
    recursos: [
      { id: "pcp", nome: "Início do PCP", caminho: "/pcp", temEdicao: false },
      { id: "pcp.sequenciar", nome: "Sequenciar", caminho: "/pcp/sequenciar", temEdicao: true },
      { id: "pcp.visualizar", nome: "Programação", caminho: "/pcp/visualizar", temEdicao: false },
      { id: "pcp.consultaOp", nome: "Consulta de OP", caminho: "/pcp/op", temEdicao: false },
      { id: "pcp.carteira", nome: "Carteira", caminho: "/pcp/carteira", temEdicao: false },
      { id: "pcp.diagnostico", nome: "Diagnóstico", caminho: "/pcp/diagnostico", temEdicao: false },
      { id: "pcp.rastrear", nome: "Quando sai o pedido", caminho: "/pcp/rastrear", temEdicao: false },
      { id: "pcp.promessa", nome: "Promessa de prazo", caminho: "/pcp/promessa", temEdicao: false },
      { id: "pcp.leadTime", nome: "Lead time", caminho: "/pcp/lead-time", temEdicao: false },
    ],
  },
  {
    id: "tv",
    nome: "Gestão à vista na planta",
    caminho: "/tv",
    descricao: "Painel em tempo real de cada linha, para os monitores da produção",
    disponivel: true,
    recursos: [{ id: "pcp.tv", nome: "Gestão à vista na planta", caminho: "/tv", temEdicao: false }],
  },
];

export const RECURSOS = CATALOGO.flatMap((m) =>
  m.recursos.map((r) => ({ ...r, moduloId: m.id, moduloNome: m.nome }))
);

export function recursoConhecido(id: string): boolean {
  return RECURSOS.some((r) => r.id === id);
}

export const IDS_QUE_MUDARAM_DE_MODULO: Readonly<Record<string, string>> = {};

export function moduloDoRecurso(id: string): string {
  return IDS_QUE_MUDARAM_DE_MODULO[id] ?? id.split(".")[0] ?? "";
}

export function moduloIdPorCaminho(caminho: string): string {
  return CATALOGO.find((m) => m.caminho === caminho)?.id ?? "";
}

export function recursoIdPorCaminho(caminho: string): string {
  return RECURSOS.find((r) => r.caminho === caminho)?.id ?? "";
}

export function emConstrucaoPorCaminho(
  caminho: string
): { emConstrucao: boolean; porQue?: string } {
  const r = RECURSOS.find((x) => x.caminho === caminho);
  return { emConstrucao: Boolean(r?.emConstrucao), porQue: r?.porQueEmConstrucao };
}

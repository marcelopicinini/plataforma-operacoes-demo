export interface Modulo {
  nome: string;
  caminho: string;
  descricao: string;
  disponivel: boolean;
}

const MODULOS_CADASTRADOS: Modulo[] = [
  {
    nome: "Manutenção",
    caminho: "/manutencao",
    descricao: "Chamados, fila da equipe, plano preventivo, confiabilidade e conformidade NR-12",
    disponivel: true,
  },
  {
    nome: "Eficiência / OEE",
    caminho: "/eficiencia",
    descricao: "Tempo de máquina, OEE, paradas, setup, perdas e velocidades, lidos do MES",
    disponivel: true,
  },
  {
    nome: "Desenvolvimento de novas peças",
    caminho: "/desenvolvimento",
    descricao: "Fichas de desenvolvimento de cor, fila do laboratório, prazo e retorno do cliente",
    disponivel: true,
  },
  {
    nome: "Controle de Qualidade",
    caminho: "/qualidade",
    descricao: "Laudos de ensaio por OP, controle estatístico, reprovações e reclamações de cliente",
    disponivel: true,
  },
  {
    nome: "PCP",
    caminho: "/pcp",
    descricao: "Programação das linhas, carteira de OPs, diagnóstico da fábrica e promessa de prazo",
    disponivel: true,
  },
  {
    nome: "Gestão à vista na planta",
    caminho: "/tv",
    descricao: "Painel em tempo real de cada linha, para os monitores da produção",
    disponivel: true,
  },
];

const ORDEM_DA_BARRA = ["/pcp", "/eficiencia", "/qualidade", "/desenvolvimento", "/manutencao", "/tv"];
const posicao = (m: Modulo) => {
  const i = ORDEM_DA_BARRA.indexOf(m.caminho);
  return i < 0 ? ORDEM_DA_BARRA.length + MODULOS_CADASTRADOS.indexOf(m) : i;
};
export const MODULOS: Modulo[] = [...MODULOS_CADASTRADOS].sort((a, b) => posicao(a) - posicao(b));


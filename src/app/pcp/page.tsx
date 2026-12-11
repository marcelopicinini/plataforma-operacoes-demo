"use client";

import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { CarteiraResumo } from "@/components/pcp/CarteiraResumo";
import CartaoDeAtalho from "@/components/layout/CartaoDeAtalho";
import ConsultaOp from "@/components/pcp/ConsultaOp";
import { PainelPendencias } from "@/components/pcp/PainelPendencias";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { apareceNaLista, filtrarPorAcesso } from "@/lib/perfil/visibilidade";
import { GRADE } from "@/components/layout/Pagina";
import { emConstrucaoPorCaminho, recursoIdPorCaminho } from "@/lib/perfil/catalogo";

type Grupo = "dia" | "carteira" | "entrada" | "estudo";

const GRUPOS: { id: Grupo; titulo: string; explica: string }[] = [
  { id: "dia", titulo: "Programação", explica: "sequenciar as máquinas e distribuir a programação para a fábrica" },
  {
    id: "carteira",
    titulo: "Carteira e pedidos",
    explica: "o que está prometido ao cliente e quando sai",
  },
  {
    id: "entrada",
    titulo: "Conferência",
    explica: "o que pode dar errado na programação antes de virar atraso",
  },
  {
    id: "estudo",
    titulo: "Análise",
    explica: "como a entrega ao cliente está se comportando ao longo do tempo",
  },
];

const TELAS_DA_DEMO = new Set(["/pcp/sequenciar", "/pcp/visualizar", "/pcp/carteira", "/pcp/diagnostico", "/pcp/rastrear", "/pcp/promessa", "/pcp/lead-time"]);

export default function PcpHome() {

  const { importadoEm } = useProgramacaoAtiva();

  const { carregado, podeVer, podeEditar } = usePermissoes();

  const opcoes = [
    {
      titulo: "Importar programação",
      descricao:
        "Subir o TXT do ERP (de preferência um arquivo só, sem filtrar centro de trabalho) e, na mesma tela, a checagem que mede se a plataforma teria visto sozinha o que o TXT trouxe.",
      caminho: "/pcp/importar",

      grupo: "dia" as Grupo,
      soEdicao: true,
    },

    {
      titulo: "Sequenciar a produção",
      descricao:
        "A função principal do PCP: a fila de cada máquina com origem e destino de cada produto, tempos de máquina, paradas e fins de semana trabalhados. A plataforma sugere onde encaixar cada OP nova e novas datas de entrega.",
      caminho: "/pcp/sequenciar",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },
    {
      titulo: "Central de Padrões",
      descricao:
        "A separação do dia com memória (chega de riscar folha) e o controle das pastas físicas de padrão por gaveta.",
      caminho: "/pcp/central-padroes",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Controle de ferramentas",
      descricao:
        "As materiais de ferramenta de ferramenta: ficha, passadas contra a meta, físico x sistema, chegadas do ERP e quando comprar.",
      caminho: "/pcp/papeis",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "OPs sem material",
      descricao:
        "Há OP que não vai dar para atender? Cada OP de produto, na ordem da fila, contra a matéria-prima, a ferramenta e os componentes que ainda vai requisitar.",
      caminho: "/pcp/ops-sem-material",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Divergências de apontamento",
      descricao:
        "As OPs finalizadas que requisitaram diferente do que passou na máquina (base e acabamento exatos, suporte e pinturas até 10%): o que fazer, quem resolve e o resumo com o código de barras.",
      caminho: "/pcp/divergencias",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },
    {
      titulo: "Materiais em risco",
      descricao:
        "Que material comprado vai faltar: consumo das últimas semanas x estoque x compras com data de chegada. E as tratamentos superficiais contra o estoque regulador.",
      caminho: "/pcp/materiais",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },
    {
      titulo: "Carteira",

      descricao:
        "As pendências do dia, OP a OP, com cliente, prazo e onde cada uma está, separando o que está pronto do que não está. Também a entrada de pedidos contra a produção e as novas liberações do comercial.",
      caminho: "/pcp/carteira",
      grupo: "carteira" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Simulador de urgência",
      descricao:
        "Antes de furar a fila: veja se a data é possível, o caminho menos custoso e quem atrasa por causa dela.",
      caminho: "/pcp/simulador",
      grupo: "carteira" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Promessa de prazo",
      descricao:
        "Antes de o pedido existir: quando dá para entregar uma quantidade de um item, sem furar a fila e furando.",
      caminho: "/pcp/promessa",
      grupo: "carteira" as Grupo,
      soEdicao: false,
    },
    {
      titulo: "Quando sai o pedido",
      descricao:
        "Cada pedido em aberto com a data prevista de entrega, calculada pela fila real das máquinas.",
      caminho: "/pcp/rastrear",
      grupo: "carteira" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Pedidos do comercial",
      descricao:
        "A liberação feita na aba Comercial chega aqui: o PCP cria as OPs no ERP e registra os números e a data de entrega prometida, que voltam para o comercial.",
      caminho: "/pcp/pedidos-comercial",
      grupo: "carteira" as Grupo,
      soEdicao: false,
    },
    {
      titulo: "Impressão da programação para a produção",
      descricao: "Escolher cópias por máquina e gerar um PDF único para imprimir.",
      caminho: "/pcp/imprimir",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Parâmetros de processo",
      descricao:
        "Os artigos com os roteiros e as máquinas que vêm do ERP, os itens que ainda não têm ficha técnica e os roteiros que mudaram. A folha da OP vem nas próximas etapas.",
      caminho: "/pcp/parametros-processo",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Consultar OP",
      descricao:
        "Pesquisar pelo número e ver o resumo: quantidade, ferramenta, prazo e por quais máquinas passa, com hora em cada uma.",
      caminho: "/pcp/op",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Pinturas da OP",
      descricao:
        "Que pinturas cada OP usou, de qual OP de pintura saíram e com quais insumos, pelo lote do ERP. Acha também pelo lote de um insumo.",
      caminho: "/pcp/pinturas-da-op",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },
    {
      titulo: "Visualizar programação",
      descricao:
        "A programação de cada máquina, hora a hora, aberta em qualquer computador da fábrica. Mais simples que a folha impressa e sem a poluição da tela do ERP.",
      caminho: "/pcp/visualizar",
      grupo: "dia" as Grupo,
      soEdicao: false,
    },

    {

      titulo: "Forecast de clientes",
      descricao:
        "A previsão de compra que o cliente manda, item a item e mês a mês, acompanhada contra o ERP, com o modelo padrão para importar.",
      caminho: "/pcp/forecast",
      grupo: "entrada" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Diagnóstico da programação",
      descricao:
        "Onde a programação não fecha: OPs que vão atrasar e por quê, carga por máquina e trocas de ferramenta evitáveis.",
      caminho: "/pcp/diagnostico",
      grupo: "entrada" as Grupo,
      soEdicao: false,
    },
    {
      titulo: "Otimizador de sequência",
      descricao:
        "Quanto dá para ganhar reordenando as filas e qual o preço em trocas de ferramenta.",
      caminho: "/pcp/otimizador",
      grupo: "estudo" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Calibração do plano",
      descricao:
        "O alarme de atraso é confiável? Cada dia das últimas semanas refeito e comparado com o que aconteceu: quanto acertou, o erro de cada máquina, as causas e as correções de cadastro testadas.",
      caminho: "/pcp/calibracao",
      grupo: "estudo" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Indicadores de produção",
      descricao:
        "Total produzido e % de perdas em qualquer período, contra o mesmo período do ano passado. Mês a mês em três anos, por segmento e por família.",
      caminho: "/pcp/indicadores-producao",
      grupo: "estudo" as Grupo,
      soEdicao: false,
    },
    {

      titulo: "Lead time e cumprimento de entrega",
      descricao:
        "Cada cliente com as entregas no prazo e em atraso, o histórico e o tempo médio de cada item. Uma análise por cliente, não uma média que mistura todos.",
      caminho: "/pcp/lead-time",
      grupo: "estudo" as Grupo,
      soEdicao: false,
    },

  ];

  const cartoes = filtrarPorAcesso(opcoes, {
    carregado,
    podeVer,
    recursoDe: (o) => recursoIdPorCaminho(o.caminho),
  })

    .filter((o) => TELAS_DA_DEMO.has(o.caminho))
    .filter(
      (o) => !o.soEdicao || apareceNaLista(carregado, podeEditar(recursoIdPorCaminho(o.caminho)))
    )
    .map((o) => ({ ...o, ...emConstrucaoPorCaminho(o.caminho) }))

    .sort((a, b) => Number(a.emConstrucao) - Number(b.emConstrucao));

  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            PCP: Programação da Produção
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Nesta página: as pendências que pedem decisão, a carteira (o que produzir e quando, por segmento),
            a fila de cada máquina e a consulta de OP. Digitando o número da OP aparece tudo de uma vez: em que
            máquina está, por onde já passou e os materiais requisitados, no lugar de abrir três ou quatro telas do ERP.
            {importadoEm ? ` Programação atual de ${importadoEm}.` : ""}
          </p>
        </header>

        <PainelPendencias />

        <CarteiraResumo />

        <div className="mb-6">
          <ConsultaOp compacta />
        </div>

        {GRUPOS.map((g) => {
          const doGrupo = cartoes.filter((o) => o.grupo === g.id);
          if (doGrupo.length === 0) return null;
          return (
            <section key={g.id} className="mt-5 first:mt-0">
              <header className="mb-2">
                <h2 className="text-sm font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-300">
                  {g.titulo}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{g.explica}</p>
              </header>
              <div className={GRADE.atalhos}>
                {doGrupo.map((o) => (
                  <CartaoDeAtalho key={o.caminho} caminho={o.caminho} titulo={o.titulo} descricao={o.descricao} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}

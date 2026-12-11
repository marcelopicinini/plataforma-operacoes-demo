import Link from "next/link";
import { CATALOGO } from "@/lib/perfil/catalogo";

const PROBLEMA = [
  "Os dados estavam espalhados: produção e estoque no ERP, paradas e peças no MES, ensaios e documentos no sistema de qualidade, e o resto em planilhas.",
  "Cada área montava o próprio Excel todo dia, copiando e editando números que já existiam em outro sistema. Várias pessoas perdiam tempo com isso, e o mesmo número podia sair diferente em cada planilha.",
  "Os gestores tinham dificuldade de ver as informações de forma organizada e clara, e principalmente em tempo real.",
  "Perguntas simples ('quando sai este pedido?', 'por que a linha parou?', 'a preventiva foi feita?') dependiam de alguém procurar em vários lugares ou montar a informação. Às vezes eram horas de trabalho para responder algo que deveria estar na tela de quem perguntou.",
];

const INTEGRACOES = [
  {
    sistema: "ERP TOTVS Datasul",
    papel: "OPs, roteiros, apontamentos por máquina, entrada no estoque, pedidos e expedição",
    como: "Consultas SQL somente leitura na base de dados do ERP, feitas pelo servidor da aplicação. Uma trava no código recusa tudo o que não for leitura, e o resultado fica em cache com validade para não sobrecarregar o ERP.",
  },
  {
    sistema: "MES CODI",
    papel: "Eventos das linhas a cada 2 minutos: produção, paradas com motivo, setup, peças por OP",
    como: "O MES só responde de dentro da rede da fábrica. Um coletor local consulta a API do MES a cada poucos minutos e envia os eventos em lotes, por HTTPS e com token, para um endpoint da plataforma. A gravação é idempotente: reenviar não duplica, e um evento em andamento é atualizado até fechar. Nenhuma porta da fábrica fica aberta.",
  },
  {
    sistema: "Qualyteam e SoftExpert",
    papel: "Gestão da qualidade: documentos do SGQ, não conformidades e reclamações",
    como: "As reclamações vêm da API REST do sistema de qualidade, com token guardado só no servidor, relida a cada 2 horas. Os documentos do SGQ entram por um coletor que lê a pasta oficial e cria revisões sozinho. Depois, tudo é cruzado com OP, nota fiscal e máquina.",
  },
  {
    sistema: "Entre os módulos",
    papel: "Um dado entra uma vez e vale para todas as áreas",
    como: "Chamado de máquina parada vira parada no MES e derruba o OEE; a velocidade real alimenta a promessa de prazo; a OP é a mesma do PCP à expedição.",
  },
];

const GANHOS = [
  { area: "Controle de Qualidade", horas: 2, sumiu: "montar cada laudo à mão a partir das OPs finalizadas", como: "Os laudos nascem sozinhos das OPs finalizadas no ERP, já com os ensaios e os requisitos do modelo de cada família, e ficam num registro único no lugar de um Excel por laudo. Médias por família saem calculadas, e passou a ser possível comparar produtos e laudos, acompanhar a tendência de cada ensaio e medir quanto do que entra é de fato testado." },
  { area: "PCP", horas: 2, sumiu: "consultar OPs no ERP tela por tela, sequenciar as máquinas, montar a carteira de entregas, caçar divergências de produção e imprimir as programações", como: "Programação, carteira e acompanhamento das OPs montados sozinhos a partir do ERP e do MES. A plataforma sugere onde encaixar cada OP nova na fila e uma data de entrega realista, acompanha as divergências de apontamento e de consumo de material e avisa quais OPs vão começar sem material." },
  { area: "Eficiência / OEE", horas: 0.5, sumiu: "montar os indicadores da fábrica em planilha", como: "OEE, paradas e velocidade calculados do MES e do ERP, OP por OP. Comparativos de semanas, meses e anos por máquina, produto e motivo de parada mostram tendências que não havia como montar à mão e apontam onde o gestor deve agir primeiro." },
  { area: "Desenvolvimento de novas peças", horas: 1, sumiu: "manter as planilhas paralelas do comercial e do desenvolvimento", como: "As planilhas paralelas do comercial e do desenvolvimento viraram um fluxo só: a solicitação entra num formulário, a programação é única e respeita a capacidade do dia, o andamento é visível para todos e nenhum protótipo fica esquecido esperando retorno do cliente." },
  { area: "Atendimento ao cliente", horas: 0.75, sumiu: "perguntar ao PCP o andamento de cada pedido", como: "'Quando sai o meu pedido?' respondido na hora, com a etapa atual e a data prevista de cada item, sem ligar para o PCP." },
  { area: "Manutenção", horas: 0.5, sumiu: "redigitar ordens de serviço e montar as preventivas do mês", como: "Ordem de serviço aberta pelo celular, sem redigitar. As preventivas são geradas no início de cada mês direto nas pendências da equipe, com acompanhamento ao longo do mês do que foi feito e do que falta, e gráficos de gestão prontos para a reunião." },
  { area: "Reclamações de cliente", horas: 0.5, sumiu: "rastrear à mão a nota fiscal, a OP, as máquinas e o laudo de cada reclamação", como: "Cada reclamação que entra é rastreada sozinha: a plataforma identifica o produto e a nota fiscal, encontra a OP e a data de produção, as máquinas por onde passou e o laudo daquele lote, já conferido. A qualidade começa a análise com o rastreio pronto." },
  { area: "Gestão à vista na planta", horas: 0, sumiu: "", como: "Meta e realizado de cada linha num monitor na fábrica, atualizados em tempo real: a equipe acompanha o turno e reage ao desvio enquanto ainda dá tempo." },
];

const TOTAL_DE_HORAS = GANHOS.reduce((s, g) => s + g.horas, 0);

function rotuloDoGanho(h: number): string {
  if (h === 0) return "capacidade nova";
  if (h < 1) return `cerca de ${Math.round(h * 60)} min por dia`;
  return `cerca de ${h.toLocaleString("pt-BR")} h por dia`;
}

const CONTROLES = [
  "Permissão por perfil e por tela, com regras de acesso no próprio banco (RLS)",
  "Auditoria de quem mudou o quê, inclusive parâmetros de máquina e metas",
  "Aviso quando uma integração atrasa ou falha, em vez de mostrar número velho como se fosse novo",
  "Conformidade NR-12 por máquina, com plano de ação, orçamentos e evidências",
  "Uso no celular, com login de dois fatores",
];

function Titulo({ children }: { children: React.ReactNode }) {
  return <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{children}</h2>;
}

export default function EntradaDaPlataforma() {
  const modulos = CATALOGO.filter((m) => m.disponivel);
  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-10 overflow-x-hidden px-4 py-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">Case · plataforma de operações industriais</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900 sm:text-3xl dark:text-slate-100">
          Uma plataforma única para PCP, produção, manutenção e qualidade
        </h1>
        <p className="mt-3 max-w-3xl text-sm text-slate-600 sm:text-base dark:text-slate-400">
          Criada por <strong className="text-slate-800 dark:text-slate-200">Marcelo Picinini</strong>, gestor de operações
          industriais, usando Claude Code, dentro de uma indústria em operação. Juntou ERP, MES e gestão da qualidade numa
          só ferramenta, usada no dia a dia por PCP, supervisores, manutenção, qualidade e diretoria. Esta é uma
          demonstração com uma fábrica fictícia: os números são simulados, mas as telas e as regras de cálculo são as
          mesmas da versão em produção.
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <p className="text-3xl font-semibold text-teal-700 dark:text-teal-400">~{Math.floor(TOTAL_DE_HORAS)} h por dia</p>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
          de trabalho das equipes liberado de digitação, planilha e busca de informação, somando as áreas. Esse tempo passou
          para temas que agregam mais valor ao negócio e aos clientes.
        </p>
        <details className="mt-3 text-sm text-slate-600 dark:text-slate-400">
          <summary className="cursor-pointer font-medium text-teal-700 dark:text-teal-400">Como esta conta foi feita</summary>
          <p className="mt-2 max-w-3xl">
            É uma estimativa do autor, que acompanhou essas rotinas antes e depois: o tempo diário que as pessoas da área gastavam em
            tarefas que deixaram de existir com a plataforma. Não é uma medição cronometrada, e por isso os valores foram
            arredondados para baixo. Não inclui o ganho de decidir melhor, só o tempo de trabalho manual que sumiu.
          </p>
          <table className="mt-3 w-full max-w-3xl text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th className="py-1.5 pr-3 font-semibold">Área</th>
                <th className="py-1.5 pr-3 font-semibold">O que deixou de ser feito à mão</th>
                <th className="py-1.5 text-right font-semibold">Por dia</th>
              </tr>
            </thead>
            <tbody>
              {GANHOS.filter((g) => g.horas > 0).map((g) => (
                <tr key={g.area} className="border-b border-slate-100 align-top dark:border-slate-800">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{g.area}</td>
                  <td className="py-1.5 pr-3">{g.sumiu}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">{g.horas < 1 ? `${Math.round(g.horas * 60)} min` : `${g.horas.toLocaleString("pt-BR")} h`}</td>
                </tr>
              ))}
              <tr>
                <td className="py-1.5 pr-3 font-semibold">Total</td>
                <td />
                <td className="py-1.5 text-right font-semibold whitespace-nowrap">{TOTAL_DE_HORAS.toLocaleString("pt-BR")} h</td>
              </tr>
            </tbody>
          </table>
        </details>
      </section>

      <section>
        <Titulo>O problema</Titulo>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-400">
          {PROBLEMA.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </section>

      <section>
        <Titulo>Integrações</Titulo>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {INTEGRACOES.map((i) => (
            <div key={i.sistema} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
              <p className="font-semibold text-slate-900 dark:text-slate-100">{i.sistema}</p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{i.papel}</p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{i.como}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          Nesta demonstração, o ERP e o MES são substituídos por simuladores que rodam no próprio app, alimentados por
          uma única fábrica fictícia; por isso os números batem entre os módulos.{" "}
          <Link href="/arquitetura" className="font-medium text-teal-700 hover:underline dark:text-teal-400">
            Ver a arquitetura
          </Link>
          {" · "}
          <a
            href="https://github.com/marcelopicinini/plataforma-operacoes-demo"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-teal-700 hover:underline dark:text-teal-400"
          >
            Ver o código no GitHub
          </a>
        </p>
      </section>

      <section>
        <Titulo>Módulos</Titulo>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modulos.map((m) => (
            <Link
              key={m.id}
              href={m.caminho}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-500 hover:shadow dark:border-slate-700 dark:bg-slate-900"
            >
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{m.nome}</p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{m.descricao}</p>
              <p className="mt-3 text-xs text-slate-400">
                {m.recursos.length} {m.recursos.length === 1 ? "tela" : "telas"} · abrir
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <Titulo>O que cada área ganhou</Titulo>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {GANHOS.map((g) => (
            <div key={g.area} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-slate-900 dark:text-slate-100">{g.area}</p>
                <p className="text-sm font-medium text-teal-700 dark:text-teal-400">{rotuloDoGanho(g.horas)}</p>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{g.como}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <Titulo>Controles</Titulo>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-400">
          {CONTROLES.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
        <p>
          <span className="font-semibold text-slate-900 dark:text-slate-100">Como foi feito: </span>
          Next.js, React e TypeScript, hospedado na Vercel, com Supabase (Postgres, autenticação e regras de acesso). Desenvolvida
          por Marcelo Picinini com Claude Code, a partir dos problemas reais do chão de fábrica.
        </p>
      </section>
    </div>
  );
}

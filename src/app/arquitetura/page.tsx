import Link from "next/link";

export const metadata = { title: "Arquitetura · Plataforma de Operações Industriais" };

const caixa = "fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-600";
const texto = "fill-slate-800 dark:fill-slate-100";
const sub = "fill-slate-500 dark:fill-slate-400";

function Caixa({ x, y, l, a, titulo, linhas, cor }: { x: number; y: number; l: number; a: number; titulo: string; linhas: string[]; cor?: string }) {
  return (
    <g>
      <rect x={x} y={y} width={l} height={a} rx={10} className={cor ?? caixa} strokeWidth={1.5} />
      <text x={x + l / 2} y={y + 24} textAnchor="middle" className={texto} fontSize={14} fontWeight={600}>{titulo}</text>
      {linhas.map((t, i) => (
        <text key={t} x={x + l / 2} y={y + 44 + i * 16} textAnchor="middle" className={sub} fontSize={11.5}>{t}</text>
      ))}
    </g>
  );
}

function Seta({ x1, y1, x2, y2, rotulo }: { x1: number; y1: number; x2: number; y2: number; rotulo?: string }) {
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-teal-600" strokeWidth={1.8} markerEnd="url(#ponta)" />
      {rotulo && (
        <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 6} textAnchor="middle" className="fill-teal-700 dark:fill-teal-400" fontSize={11}>{rotulo}</text>
      )}
    </g>
  );
}

const INTEGRACOES_REAIS = [
  {
    titulo: "ERP",
    padrao: "Leitura SQL no servidor (pull)",
    pontos: [
      "Consultas SQL somente leitura na base de dados do ERP, feitas só pelas rotas de API do servidor; o navegador nunca fala com o ERP.",
      "Uma trava no código recusa qualquer comando que não seja leitura, além do usuário de banco sem permissão de escrita.",
      "Cada resposta fica em cache no banco da plataforma, com validade por tela, e a tela avisa quando está mostrando uma leitura anterior.",
    ],
  },
  {
    titulo: "MES",
    padrao: "Coletor na fábrica que envia por API (push)",
    pontos: [
      "O servidor do MES só responde de dentro da rede da fábrica, então um coletor local consulta a API do MES a cada poucos minutos, com paginação e novas tentativas.",
      "Os eventos sobem em lotes, por HTTPS e com token secreto, para um endpoint da plataforma. Nenhuma porta da fábrica é aberta: o dado só sai.",
      "A gravação é idempotente (índice único + upsert): reenviar não duplica, e um evento ainda em andamento é atualizado até fechar.",
    ],
  },
  {
    titulo: "Sistema de qualidade",
    padrao: "API REST com token (pull)",
    pontos: [
      "As não conformidades e reclamações vêm de um dataset publicado na API REST do sistema de qualidade, com o token guardado só no servidor.",
      "A leitura é refeita a cada 2 horas e cruzada com o ERP: nota fiscal, faturado do cliente e máquinas por onde a OP passou.",
      "Os documentos do SGQ entram por um coletor que lê a pasta oficial e cria cada revisão nova sem digitação.",
    ],
  },
  {
    titulo: "Segurança e confiabilidade",
    padrao: "Regras do lado da plataforma",
    pontos: [
      "Supabase com RLS: cada linha do banco só é vista por quem tem o papel certo, inclusive nas rotas de API.",
      "Rotas chamadas por máquina (coletor, cron) exigem segredo próprio e recusam lotes acima do limite.",
      "Avisos na tela quando a fonte está atrasada ou incompleta, em vez de mostrar um número que parece certo.",
    ],
  },
];

export default function Arquitetura() {
  const sim = "fill-amber-50 stroke-amber-400 dark:fill-amber-950/40 dark:stroke-amber-600";
  const base = "fill-sky-50 stroke-sky-400 dark:fill-sky-950/40 dark:stroke-sky-600";
  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Arquitetura</h1>
      <p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
        Em produção, a plataforma lê o ERP (SQL Server) e o MES da fábrica e grava o que é dela no Supabase. Nesta
        demonstração, o ERP e o MES são substituídos por simuladores que rodam no próprio app, a partir de uma única fábrica
        fictícia: por isso os números batem entre os módulos.
      </p>

      <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/60">
        <svg viewBox="0 0 900 470" className="min-w-[760px]" role="img" aria-label="Diagrama dos módulos e das integrações">
          <defs>
            <marker id="ponta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className="fill-teal-600" />
            </marker>
          </defs>

          <Caixa x={30} y={30} l={240} a={96} titulo="MES simulado" linhas={["eventos das linhas: produção,", "paradas, setup, peças por OP"]} cor={sim} />
          <Caixa x={630} y={30} l={240} a={96} titulo="ERP simulado" linhas={["OPs, apontamentos por máquina,", "entrada no estoque e expedição"]} cor={sim} />
          <Caixa x={330} y={30} l={240} a={96} titulo="Fábrica fictícia" linhas={["2 linhas, OPs, itens, clientes;", "uma só simulação para tudo"]} cor={sim} />

          <Caixa x={30} y={200} l={240} a={110} titulo="Eficiência / OEE" linhas={["OEE, paradas, setup real,", "velocidades e perdas"]} />
          <Caixa x={330} y={200} l={240} a={110} titulo="Gestão à vista na planta" linhas={["situação de cada linha", "em tempo real"]} />
          <Caixa x={630} y={200} l={240} a={110} titulo="Manutenção + NR-12" linhas={["chamados, preventivas,", "MTBF/MTTR, parada programada"]} />

          <Caixa x={180} y={370} l={540} a={76} titulo="Supabase (Postgres + RLS + Auth)" linhas={["o que é da plataforma: chamados, planos, metas, permissões, auditoria"]} cor={base} />

          <Seta x1={330} y1={78} x2={274} y2={78} />
          <Seta x1={570} y1={78} x2={626} y2={78} />
          <Seta x1={150} y1={126} x2={150} y2={196} rotulo="eventos" />
          <Seta x1={250} y1={126} x2={420} y2={196} rotulo="agora" />
          <Seta x1={750} y1={126} x2={230} y2={200} rotulo="produção do ERP" />
          <Seta x1={630} y1={250} x2={274} y2={250} rotulo="máquina parada vira parada no MES" />
          <Seta x1={750} y1={310} x2={600} y2={368} />
          <Seta x1={150} y1={310} x2={300} y2={368} />
        </svg>
      </div>

      <h2 className="mt-8 text-lg font-semibold text-slate-900 dark:text-slate-100">Integrações que dá para ver na demo</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-400">
        <li>
          Um chamado de <strong>máquina parada</strong> na Linha Alfa ou na Linha Beta entra no MES como parada de manutenção
          enquanto o chamado está aberto. A queda aparece no OEE do dia, nas paradas e na gestão à vista da planta.
        </li>
        <li>
          A <strong>confiabilidade</strong> da Manutenção (MTBF) usa as horas produzindo que vêm do MES, não um número digitado.
        </li>
        <li>
          Cada OP passa pela linha (MES), depois pelas máquinas seguintes e pela inspeção (ERP), e entra no estoque com refugo e
          motivos; as telas de perdas e de análise de produção leem essa mesma trilha.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold text-slate-900 dark:text-slate-100">Como as integrações funcionam em produção</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {INTEGRACOES_REAIS.map((i) => (
          <div key={i.titulo} className="rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-700 dark:bg-slate-900">
            <p className="font-semibold text-slate-900 dark:text-slate-100">{i.titulo}</p>
            <p className="mt-1 text-xs font-medium uppercase tracking-wide text-teal-700 dark:text-teal-400">{i.padrao}</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-400">
              {i.pontos.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-semibold text-slate-900 dark:text-slate-100">Stack</h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Next.js (App Router) e React com TypeScript e Tailwind, hospedado na Vercel; Supabase para banco, autenticação e
        regras de acesso por linha (RLS). Rotas de API do próprio Next.js fazem a ponte com os sistemas externos; tarefas agendadas (cron da Vercel) disparam as releituras.
      </p>
      <Link href="/" className="mt-6 inline-block text-sm font-medium text-teal-700 hover:underline dark:text-teal-400">
        Voltar ao início
      </Link>
    </div>
  );
}

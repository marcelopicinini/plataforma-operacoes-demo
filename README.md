# Plataforma de Operações Industriais (demonstração)

[![CI](https://github.com/marcelopicinini/plataforma-operacoes-demo/actions/workflows/ci.yml/badge.svg)](https://github.com/marcelopicinini/plataforma-operacoes-demo/actions/workflows/ci.yml)

Plataforma de gestão industrial que eu projetei e construí sozinho, com Claude Code, e que rodou em produção numa indústria, integrada ao ERP, ao MES e ao sistema de gestão da qualidade. Junta **PCP, eficiência/OEE, qualidade, desenvolvimento de produtos, manutenção e NR-12** numa só ferramenta, usada no dia a dia por PCP, supervisores, manutenção, qualidade e diretoria.

Esta versão pública roda sobre uma **fábrica fictícia de metal mecânica** (duas linhas, seis famílias de produto). Os números são simulados; as telas e as regras de cálculo são as da versão em produção.

**Demo:** [plataforma-operacoes-industriais.vercel.app](https://plataforma-operacoes-industriais.vercel.app) · **Código:** [github.com/marcelopicinini/plataforma-operacoes-demo](https://github.com/marcelopicinini/plataforma-operacoes-demo) · clique em **"Entrar na demonstração (sem cadastro)"**. Funciona no computador e no celular. A base volta ao estado original todo dia, então pode mexer à vontade.

**Em 30 segundos:** numa fábrica, a informação de produção fica espalhada entre ERP, MES, sistema da qualidade e dezenas de planilhas. Esta plataforma junta tudo numa tela só, calcula sozinha os indicadores (OEE, paradas, prazos, risco de segurança) e responde perguntas em linguagem natural com um assistente de IA que consulta os dados.

![Assistente de IA respondendo "qual linha piorou nesta semana e por quê?" consultando os dados da fábrica](docs/telas/assistente-ia.gif)

## Por onde começar (5 minutos)

1. **Início**: o problema que a plataforma resolve, as integrações e o ganho por área.
2. **Eficiência › OEE e Paradas**: disponibilidade, desempenho, qualidade e Pareto de paradas, calculados evento a evento do MES.
3. **PCP › Sequenciar a produção**: onde encaixar uma OP nova na fila, com o custo de setup de cada troca e a data de entrega realista.
4. **Qualidade › Laudos**: laudos que nascem sozinhos das OPs finalizadas, com cartas de controle por ensaio.
5. **Pergunte à fábrica** (botão no canto): assistente de IA que responde consultando os dados, e mostra o que consultou.
6. **Eficiência › Gestão à vista**: o painel de gestão à vista que fica num monitor na fábrica.

## O que tem dentro

| Módulo | O que resolve |
|---|---|
| PCP | Programação, carteira e acompanhamento das OPs montados do ERP e do MES; sequenciamento com matriz de setup; divergências de apontamento e de consumo; OPs que vão começar sem material |
| Eficiência / OEE | Disponibilidade, desempenho e qualidade por OP, Pareto de paradas, velocidade por família, comparativos de semana, mês e ano |
| Qualidade | Laudos automáticos, cartas de controle, recebimento de material, reclamações rastreadas até a OP, as máquinas e o laudo do lote |
| Desenvolvimento | Fichas de novas peças, programação única com capacidade do dia, acompanhamento dos protótipos até o retorno do cliente |
| Manutenção | Chamados pelo celular, fila da equipe, plano anual de preventivas, MTBF/MTTR, parada programada |
| NR-12 | Pendências por máquina com HRN e classe de risco, orçamentos, etapas e resumo em PDF para a diretoria |
| TV | Meta e realizado de cada linha em tempo real, próximas OPs e trocas de ferramenta |

## Telas

| | |
|---|---|
| ![OEE: onde a linha perde tempo, em horas de máquina](docs/telas/oee.jpg) | ![Pareto das paradas por motivo](docs/telas/paradas.jpg) |
| **OEE**: disponibilidade, desempenho e qualidade, e em qual das grandes perdas o tempo foi embora | **Paradas**: Pareto por motivo, com as paradas raras e longas destacadas |
| ![Sequenciamento da produção](docs/telas/sequenciar.jpg) | ![Assistente de IA com as consultas feitas](docs/telas/assistente.jpg) |
| **Sequenciar a produção**: onde encaixar cada OP nova, trocas de ferramenta e feriados sem decisão | **Assistente de IA**: a resposta lista as consultas que fez, para conferir |
| ![Manutenção: chamados, atrasos e preventivas do mês](docs/telas/manutencao.jpg) | ![Conformidade NR-12 com HRN e investimento](docs/telas/nr.jpg) |
| **Manutenção**: chamados abertos, o que precisa de atenção e preventivas do mês | **NR-12**: risco por máquina (HRN), investimento e prazos legais |

## Arquitetura

```mermaid
flowchart LR
  subgraph Fabrica["Rede da fábrica"]
    MES[(MES)] --> Coletor[Coletor Node]
  end
  ERP[(ERP<br/>somente leitura)]
  SGQ[(Sistema de qualidade<br/>API REST)]
  subgraph Vercel["Next.js na Vercel"]
    API[Rotas de API<br/>no servidor]
    UI[Telas React]
    IA[Assistente de IA<br/>com ferramentas]
  end
  DB[(Supabase Postgres<br/>RLS + auditoria)]
  Coletor -- "push HTTPS em lotes,<br/>token, idempotente" --> API
  API -- "SELECT apenas" --> ERP
  API --> SGQ
  API <--> DB
  UI --> API
  IA --> API
```

Na demonstração, ERP, MES e sistema de qualidade são substituídos por **simuladores determinísticos** (`src/lib/fabrica`, `src/lib/erp/simulado`) alimentados por um único modelo de fábrica. Por isso os números batem entre módulos: a OP que aparece atrasada no PCP é a mesma cujas paradas aparecem na Eficiência e cujo laudo aparece na Qualidade.

### Decisões que importam

- **ERP só em leitura, com duas travas.** O usuário de banco não tem permissão de escrita e, além disso, o código recusa qualquer instrução que não seja um único `SELECT`/`WITH` ([`somenteLeitura.ts`](src/lib/integracoes/somenteLeitura.ts), com testes). O navegador nunca fala com o ERP.
- **O MES empurra, a fábrica não abre porta.** Um coletor local lê a API do MES e envia lotes por HTTPS com token. A gravação é idempotente (índice único + upsert): reenviar não duplica, e um evento em andamento é atualizado até fechar.
- **Segurança no banco, não só na tela.** Row Level Security em todas as tabelas, separação por empresa preenchida por gatilho, permissão por tela (ver × editar) e grupos de acesso. Rotas chamadas por máquina exigem segredo próprio.
- **Auditoria.** Alterações em parâmetros, metas, chamados e cadastros gravam quem, quando, antes e depois.
- **Dado velho avisa que é velho.** Cada leitura do ERP fica em cache com validade por tela, e a tela mostra quando a fonte atrasou, em vez de exibir um número que parece certo.
- **Regras de negócio em funções puras** (`src/lib`), separadas das telas e cobertas por testes: OEE, matriz de setup, régua de risco da NR-12, próximas OPs do painel.

### Assistente de IA

O botão **Pergunte à fábrica** abre um agente com *function calling*. O modelo não acessa o banco nem gera números: ele escolhe entre cinco consultas de leitura ([`ferramentas.ts`](src/lib/assistente/ferramentas.ts)): desempenho das linhas, paradas por motivo, refugo, carteira e prazos, situação de uma OP. O servidor executa e devolve agregados, e o modelo redige a resposta com esses números. Cada resposta lista as consultas feitas, para o usuário conferir.

- **Modelo: Google Gemini no plano gratuito**, escolhido para manter a demonstração com **custo zero**. Trocar de provedor mexe só em [`gemini.ts`](src/lib/assistente/gemini.ts).
- Limite de uso por visitante, exigência de sessão, histórico curto e respostas de erro amigáveis quando a cota gratuita acaba.
- O laço do agente é testado com o modelo simulado (`tests/assistente.test.ts`).

## Qualidade do código

- **TypeScript estrito**, ESLint e **60 testes** (Vitest) das regras de cálculo.
- **CI no GitHub Actions** em todo push: tipos, lint e testes.
- Cerca de 68 telas, 48 rotas de API e 90 tabelas com políticas de RLS.

```bash
npm run verificar   # tipos + lint + testes
```

## Como foi construído

Sou gestor de operações, não desenvolvedor de formação. Construí a plataforma sozinho, dentro da operação, usando **Claude Code** como par de programação: eu definia o problema, a regra de negócio e o critério de pronto, revisava cada mudança e validava com os dados reais da fábrica; a IA escrevia e refatorava o código. O resultado foi uma ferramenta usada todos os dias pelas equipes, com integrações reais e regras de segurança no banco.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, RLS) · Recharts · jsPDF · Vitest · Vercel · Google Gemini

## Rodar na sua máquina

Pré-requisitos: Node 22 a 24 e um projeto Supabase (o plano gratuito basta).

```bash
npm install
cp .env.example .env.local   # chaves do seu projeto Supabase; GEMINI_API_KEY é opcional
npm run dev
```

O passo a passo do banco e da publicação está em [`docs/IMPLANTACAO.md`](docs/IMPLANTACAO.md).

## Estrutura

```
src/app/          telas e rotas de API (App Router)
src/components/   componentes por módulo
src/lib/          regras de negócio, integrações e simuladores
  fabrica/        modelo da fábrica fictícia (determinístico)
  erp/simulado/   respostas do ERP simulado
  assistente/     agente de IA e suas ferramentas
supabase/         estrutura do banco (01 a 06), aplicada em ordem
tests/            testes automatizados
```

## Dados e privacidade

Todos os dados desta demonstração são fictícios e gerados pelo próprio código. Nenhum dado, nome ou número de empresa real está no repositório ou no banco da demo.

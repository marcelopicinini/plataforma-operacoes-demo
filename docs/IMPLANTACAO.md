# Implantação (tudo no plano gratuito)

Tempo estimado: 20 a 30 minutos. Ordem: Supabase, depois Vercel.

## 1. Supabase (banco e login)

1. Em <https://supabase.com>, **New project**. Região: a mais próxima das funções da Vercel (Americas). Use "Generate a password" para a senha do banco; o SQL Editor não precisa dela.
2. Abra **SQL Editor** e rode, **um por vez e nesta ordem**, colando o conteúdo de cada arquivo:
   1. `supabase/01-estrutura.sql`: tabelas, funções, gatilhos, políticas de segurança (RLS), permissões e espaços de arquivo. Rode **uma vez só**.
   2. `supabase/02-dados-ficticios.sql`: cria a função `demo_popular()` e carrega a manutenção e a NR-12 da fábrica fictícia. Pode rodar de novo para restaurar.
   3. `supabase/03-eficiencia.sql`, `04-qualidade.sql`, `05-engenharia.sql` e `06-sequenciamento.sql`: os demais módulos, nesta ordem.
3. **Authentication > Sign In / Providers > Email**: desligue **Allow new users to sign up** (ninguém cria conta sozinho na sua demo).

## 2. Vercel (publicação)

1. Em <https://vercel.com>, **Add New > Project** e importe o repositório do GitHub.
2. Framework: Next.js (detectado sozinho). Não mude o comando de build.
3. Ligue o Supabase ao projeto pela integração oficial (Vercel > Integrations > Supabase, ou no Supabase em Project Settings > Integrations > Vercel). Ela cadastra sozinha `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`; nenhuma chave precisa ser copiada à mão.
4. Opcional: cadastre `GEMINI_API_KEY` (chave gratuita do Google AI Studio) para ligar o assistente de IA. Sem ela, o painel do assistente avisa que está desligado e o resto funciona igual.
5. **Deploy**. Ao terminar, abra o link, clique em **Entrar na demonstração** e confira a Manutenção e a NR-12.
6. O agendamento de `vercel.json` restaura a demo uma vez por dia (03:00, horário de Brasília). A função só recria os dados se o último reset tiver mais de 20 horas, então a rota pode ser pública sem risco.

> O botão de demonstração não usa senha: o servidor cria (uma vez) o usuário `visitante@demo.local` e abre a sessão dele com um link mágico gerado pela chave de serviço, que nunca vai ao navegador.

## 3. Conferir

- `/login` mostra o botão **Entrar na demonstração**.
- `/manutencao` abre com chamados, gráficos e backlog.
- `/manutencao/nr` mostra pendências com HRN, propostas e etapas.
- `/abrir` abre o formulário público de chamado (sem login).

## Limites do plano gratuito

- Supabase Free: o projeto pausa após 7 dias sem uso. O reset diário da Vercel consulta o banco todo dia, o que costuma bastar para mantê-lo ativo; se pausar, reative pelo painel. Banco de 500 MB (a demo usa menos de 5 MB).
- Vercel Hobby: agendamentos uma vez por dia, uso não comercial. Atende uma demo de portfólio.

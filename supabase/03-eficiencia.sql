-- =====================================================================
-- 03-eficiencia.sql
-- Tabelas dos módulos de Eficiência/OEE, TV de produção e apoio do PCP.
-- Rode depois do 01 e do 02, no SQL Editor do Supabase.
-- O MES e o ERP desta demonstração são simulados no próprio app (src/lib/fabrica).
-- =====================================================================
-- tabelas
create table public.apontamento (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  maquina text not null,
  tipo text not null,
  op text,
  pecas numeric,
  motivo text,
  minutos integer,
  observacao text,
  quem text,
  origem text default 'manual'::text not null,
  origem_hash text,
  chave text,
  criado_em timestamp with time zone default now() not null,
  constraint apontamento_coerente CHECK ((((tipo = 'producao'::text) AND (op IS NOT NULL) AND (pecas IS NOT NULL)) OR ((tipo = 'parada'::text) AND (motivo IS NOT NULL) AND (minutos IS NOT NULL)))),
  constraint apontamento_pecas_check CHECK (((pecas IS NULL) OR (pecas > (0)::numeric))),
  constraint apontamento_minutos_check CHECK (((minutos IS NULL) OR (minutos > 0))),
  constraint apontamento_motivo_check CHECK (((motivo IS NULL) OR (motivo = ANY (ARRAY['setup'::text, 'troca_matriz'::text, 'rompimento'::text, 'ajuste_acabamento'::text, 'manutencao'::text, 'falta_material'::text, 'outro'::text])))),
  constraint apontamento_op_check CHECK (((op IS NULL) OR (op ~ '^[0-9]+$'::text))),
  constraint apontamento_origem_check CHECK ((origem = ANY (ARRAY['manual'::text, 'mes'::text]))),
  constraint apontamento_tipo_check CHECK ((tipo = ANY (ARRAY['producao'::text, 'parada'::text]))),
  constraint apontamento_pkey PRIMARY KEY (id)
);
CREATE INDEX apontamento_por_maquina_dia ON public.apontamento USING btree (empresa_id, maquina, criado_em DESC);
CREATE UNIQUE INDEX apontamento_chave ON public.apontamento USING btree (empresa_id, chave) WHERE (chave IS NOT NULL);
alter table public.apontamento enable row level security;
create table public.cache_consulta (
  empresa_id uuid not null,
  chave text not null,
  dado text not null,
  gravado_em timestamp with time zone default now() not null,
  constraint cache_consulta_pkey PRIMARY KEY (empresa_id, chave)
);
alter table public.cache_consulta enable row level security;
create table public.calendario_feriado (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  dia date not null,
  nome text not null,
  origem text default 'admin'::text not null,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  constraint calendario_feriado_nome_check CHECK ((length(btrim(nome)) > 0)),
  constraint calendario_feriado_origem_check CHECK ((origem = ANY (ARRAY['planilha_controladoria'::text, 'nacional'::text, 'estadual_rs'::text, 'facultativo'::text, 'admin'::text]))),
  constraint calendario_feriado_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX calendario_feriado_unico ON public.calendario_feriado USING btree (empresa_id, dia, origem);
CREATE INDEX calendario_feriado_por_dia ON public.calendario_feriado USING btree (empresa_id, dia);
alter table public.calendario_feriado enable row level security;
create table public.carteira_diaria (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  dia date not null,
  ops integer default 0 not null,
  pecas numeric(14,2) default 0 not null,
  programada_pecas numeric(14,2) default 0 not null,
  a_sequenciar_pecas numeric(14,2) default 0 not null,
  fonte text default 'dw.producao'::text not null,
  gravado_em timestamp with time zone default now() not null,
  constraint carteira_diaria_pkey PRIMARY KEY (id),
  constraint carteira_diaria_empresa_id_dia_key UNIQUE (empresa_id, dia)
);
alter table public.carteira_diaria enable row level security;
create table public.mes_resumo (
  empresa_id uuid not null,
  parte text not null,
  coleta timestamp with time zone,
  dado text not null,
  calculado_em timestamp with time zone default now() not null,
  constraint mes_resumo_pkey PRIMARY KEY (empresa_id, parte)
);
alter table public.mes_resumo enable row level security;
create table public.comercial_cliente (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  cliente text not null,
  percentual_acima numeric(5,2) default 0 not null,
  observacoes text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  regra text default 'padrao'::text not null,
  fixo_m numeric(10,2) default 0 not null,
  faixas jsonb,
  aceita_abaixo_pct numeric(5,2),
  aceita_abaixo_m numeric(10,2),
  folga_data_dias_uteis integer,
  julga_por text,
  observacao_da_regra text,
  prazo_entrega_dias_corridos integer,
  constraint comercial_cliente_abaixo_check CHECK ((((aceita_abaixo_pct IS NULL) OR ((aceita_abaixo_pct >= (0)::numeric) AND (aceita_abaixo_pct <= (100)::numeric))) AND ((aceita_abaixo_m IS NULL) OR (aceita_abaixo_m >= (0)::numeric)) AND ((folga_data_dias_uteis IS NULL) OR ((folga_data_dias_uteis >= 0) AND (folga_data_dias_uteis <= 30))) AND ((julga_por IS NULL) OR (julga_por = ANY (ARRAY['nota'::text, 'entrega'::text]))))),
  constraint comercial_cliente_cliente_check CHECK ((length(btrim(cliente)) > 0)),
  constraint comercial_cliente_percentual_acima_check CHECK (((percentual_acima >= (0)::numeric) AND (percentual_acima <= (100)::numeric))),
  constraint comercial_cliente_prazo_entrega_dias_corridos_check CHECK (((prazo_entrega_dias_corridos IS NULL) OR ((prazo_entrega_dias_corridos >= 1) AND (prazo_entrega_dias_corridos <= 365)))),
  constraint comercial_cliente_regra_check CHECK ((regra = ANY (ARRAY['padrao'::text, 'percentual'::text, 'faixas'::text, 'sem'::text]))),
  constraint comercial_cliente_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX comercial_cliente_unico ON public.comercial_cliente USING btree (empresa_id, cliente);
alter table public.comercial_cliente enable row level security;
create table public.eficiencia_import (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  importado_em timestamp with time zone default now() not null,
  arquivo text,
  tipo text not null,
  chave text not null,
  linha text,
  periodo text,
  total integer default 0 not null,
  descartados integer default 0 not null,
  dados jsonb default '[]'::jsonb not null,
  criado_por uuid,
  constraint eficiencia_import_tipo_check CHECK ((tipo = ANY (ARRAY['performance'::text, 'perdas_familia'::text, 'perdas_mes'::text]))),
  constraint eficiencia_import_pkey PRIMARY KEY (id)
);
CREATE INDEX eficiencia_import_chave_idx ON public.eficiencia_import USING btree (empresa_id, chave, importado_em DESC);
alter table public.eficiencia_import enable row level security;
create table public.estoque_aviso (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  enviado_em timestamp with time zone default now() not null,
  dia date generated always as (((enviado_em AT TIME ZONE 'America/Sao_Paulo'::text))::date) stored,
  destino text default ''::text not null,
  itens jsonb default '[]'::jsonb not null,
  pecas_a_vencer numeric default 0 not null,
  itens_a_vencer integer default 0 not null,
  pecas_salvos numeric default 0 not null,
  pecas_perdidos numeric default 0 not null,
  ok boolean default true not null,
  erro text,
  constraint estoque_aviso_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX estoque_aviso_um_por_dia ON public.estoque_aviso USING btree (empresa_id, dia);
CREATE INDEX estoque_aviso_ultimo ON public.estoque_aviso USING btree (empresa_id, enviado_em DESC);
alter table public.estoque_aviso enable row level security;
create table public.estoque_nota (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  item text not null,
  sinal text not null,
  nota text default ''::text not null,
  decisao text,
  criado_em timestamp with time zone default now() not null,
  criado_por text,
  constraint estoque_nota_item_check CHECK ((length(btrim(item)) > 0)),
  constraint estoque_nota_sinal_check CHECK ((length(btrim(sinal)) > 0)),
  constraint estoque_nota_tem_conteudo CHECK (((length(btrim(nota)) > 0) OR (length(btrim(COALESCE(decisao, ''::text))) > 0))),
  constraint estoque_nota_pkey PRIMARY KEY (id)
);
CREATE INDEX estoque_nota_por_item ON public.estoque_nota USING btree (empresa_id, item, criado_em DESC);
alter table public.estoque_nota enable row level security;
create table public.expedicao_vinculo (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  entrega date not null,
  cliente text not null,
  item text not null,
  op text not null,
  criado_em timestamp with time zone default now() not null,
  criado_por text,
  constraint expedicao_vinculo_op_check CHECK ((length(btrim(op)) > 0)),
  constraint expedicao_vinculo_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX expedicao_vinculo_unico ON public.expedicao_vinculo USING btree (empresa_id, entrega, cliente, item);
alter table public.expedicao_vinculo enable row level security;
create table public.gestao_meta_tempo (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  maquina text not null,
  velocidade_m_min numeric,
  inicio_turno_min numeric,
  setup_op_min numeric,
  troca_matriz_min numeric,
  parada_total_op_min numeric,
  outras jsonb default '[]'::jsonb not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por text,
  fim_turno_min numeric,
  ajuste_acabamento_op_min numeric,
  falha_alimentacao_op_min numeric,
  modo_velocidade text default 'maquina'::text not null,
  constraint gestao_meta_tempo_maquina_check CHECK ((length(btrim(maquina)) > 0)),
  constraint gestao_meta_tempo_modo_velocidade_check CHECK ((modo_velocidade = ANY (ARRAY['maquina'::text, 'real'::text, 'padrao'::text]))),
  constraint gestao_meta_tempo_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX gestao_meta_tempo_unica ON public.gestao_meta_tempo USING btree (empresa_id, maquina);
alter table public.gestao_meta_tempo enable row level security;
create table public.obs_indicador (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  dia date not null,
  area text not null,
  nome text not null,
  valor numeric,
  detalhe jsonb,
  gravado_em timestamp with time zone default now() not null,
  constraint obs_indicador_area_check CHECK ((length(btrim(area)) > 0)),
  constraint obs_indicador_nome_check CHECK ((length(btrim(nome)) > 0)),
  constraint obs_indicador_pkey PRIMARY KEY (id),
  constraint obs_indicador_empresa_id_dia_area_nome_key UNIQUE (empresa_id, dia, area, nome)
);
CREATE INDEX obs_indicador_serie ON public.obs_indicador USING btree (empresa_id, area, nome, dia DESC);
alter table public.obs_indicador enable row level security;
create table public.parametros_maquina (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  centro text not null,
  descricao text,
  velocidade numeric default 10 not null,
  setup_min numeric default 15 not null,
  parada_min numeric default 25 not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  hora_inicio text default '07:30'::text not null,
  jornada_horas numeric default 8.5 not null,
  virada_min numeric default 0 not null,
  intercala_intervalo boolean default true not null,
  intervalo_min numeric default 60 not null,
  inicio_de_dia_min numeric default 0 not null,
  fim_de_dia_min numeric default 0 not null,
  sabado_inicio text,
  sabado_fim text,
  domingo_inicio text,
  domingo_fim text,
  constraint parametros_maquina_fim_de_semana_check CHECK ((((sabado_inicio IS NULL) OR (sabado_inicio ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$'::text)) AND ((sabado_fim IS NULL) OR (sabado_fim ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$'::text)) AND ((domingo_inicio IS NULL) OR (domingo_inicio ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$'::text)) AND ((domingo_fim IS NULL) OR (domingo_fim ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$'::text)))),
  constraint parametros_maquina_pkey PRIMARY KEY (id),
  constraint parametros_maquina_empresa_id_centro_key UNIQUE (empresa_id, centro)
);
alter table public.parametros_maquina enable row level security;
create table public.parametros_maquina_historico (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  centro text not null,
  antes jsonb,
  depois jsonb not null,
  campos text[] default '{}'::text[] not null,
  mudado_em timestamp with time zone default now() not null,
  mudado_por uuid,
  origem text,
  achado_id uuid,
  constraint parametros_maquina_historico_origem_check CHECK (((origem IS NULL) OR (origem = ANY (ARRAY['tela'::text, 'calibracao'::text, 'observatorio'::text, 'migracao'::text])))),
  constraint parametros_maquina_historico_pkey PRIMARY KEY (id)
);
CREATE INDEX parametros_maquina_historico_centro ON public.parametros_maquina_historico USING btree (empresa_id, centro, mudado_em DESC);
alter table public.parametros_maquina_historico enable row level security;
create table public.pcp_corte_do_dia (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  centro text not null,
  op text not null,
  pecas_para_amanha integer default 0 not null,
  dia_calculado integer,
  fim_calculado text,
  observacao text,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  atualizado_em timestamp with time zone default now() not null,
  seq text default ''::text not null,
  constraint pcp_corte_do_dia_centro_check CHECK ((length(btrim(centro)) > 0)),
  constraint pcp_corte_do_dia_pecas_para_amanha_check CHECK ((pecas_para_amanha >= 0)),
  constraint pcp_corte_do_dia_op_check CHECK ((length(btrim(op)) > 0)),
  constraint pcp_corte_do_dia_pkey PRIMARY KEY (id)
);
CREATE INDEX pcp_corte_do_dia_centro ON public.pcp_corte_do_dia USING btree (empresa_id, centro);
CREATE UNIQUE INDEX pcp_corte_do_dia_unico ON public.pcp_corte_do_dia USING btree (empresa_id, centro, op, seq);
alter table public.pcp_corte_do_dia enable row level security;
create table public.pcp_lead_time_cliente_fora (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  cliente text not null,
  motivo text,
  criado_por text,
  criado_em timestamp with time zone default now() not null,
  constraint pcp_lead_time_cliente_fora_cliente_check CHECK ((length(btrim(cliente)) > 0)),
  constraint pcp_lead_time_cliente_fora_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX pcp_lead_time_cliente_fora_nome ON public.pcp_lead_time_cliente_fora USING btree (empresa_id, upper(btrim(cliente)));
alter table public.pcp_lead_time_cliente_fora enable row level security;
create table public.pcp_parada_fabrica (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  dia date not null,
  centro text not null,
  motivo text,
  marcado_em timestamp with time zone default now() not null,
  marcado_por uuid,
  constraint pcp_parada_fabrica_centro_check CHECK ((length(btrim(centro)) > 0)),
  constraint pcp_parada_fabrica_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX pcp_parada_unica ON public.pcp_parada_fabrica USING btree (empresa_id, dia, centro);
CREATE INDEX pcp_parada_por_dia ON public.pcp_parada_fabrica USING btree (empresa_id, dia);
alter table public.pcp_parada_fabrica enable row level security;
create table public.pcp_promessa_vista (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  cliente text not null,
  pedido text not null,
  sequencia text not null,
  item text not null,
  solicitada date,
  primeira_vista_em timestamp with time zone default now() not null,
  ultima_vista_em timestamp with time zone default now() not null,
  mudancas integer default 0 not null,
  historico jsonb default '[]'::jsonb not null,
  constraint pcp_promessa_vista_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX pcp_promessa_vista_chave ON public.pcp_promessa_vista USING btree (empresa_id, cliente, pedido, sequencia, item);
CREATE INDEX pcp_promessa_vista_cliente ON public.pcp_promessa_vista USING btree (empresa_id, cliente);
alter table public.pcp_promessa_vista enable row level security;
create table public.pedido_op (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  pedido text not null,
  sequencia integer not null,
  item text not null,
  op text not null,
  pecas numeric not null,
  observacao text,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  constraint pedido_op_pecas_check CHECK ((pecas > (0)::numeric)),
  constraint pedido_op_op_check CHECK ((op ~ '^[0-9]+$'::text)),
  constraint pedido_op_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX pedido_op_unico ON public.pedido_op USING btree (empresa_id, pedido, sequencia, op);
CREATE INDEX pedido_op_por_op ON public.pedido_op USING btree (empresa_id, op);
alter table public.pedido_op enable row level security;
create table public.producao_marca (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  centro text not null,
  op text not null,
  seq integer default 0 not null,
  item text,
  marcado_em timestamp with time zone default now() not null,
  marcado_por uuid,
  constraint producao_marca_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX producao_marca_unica ON public.producao_marca USING btree (empresa_id, centro, op, seq);
CREATE INDEX producao_marca_centro ON public.producao_marca USING btree (empresa_id, centro);
alter table public.producao_marca enable row level security;
create table public.programacao_pcp (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  centro text not null,
  descricao text not null,
  itens jsonb default '[]'::jsonb not null,
  importado_em timestamp with time zone default now() not null,
  importado_por uuid,
  publicado_em timestamp with time zone,
  publicado_por uuid,
  constraint programacao_pcp_pkey PRIMARY KEY (id),
  constraint programacao_pcp_empresa_id_centro_key UNIQUE (empresa_id, centro)
);
alter table public.programacao_pcp enable row level security;
create table public.programacao_snapshot (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  referencia date not null,
  centro text not null,
  descricao text not null,
  itens jsonb default '[]'::jsonb not null,
  gerado_em timestamp with time zone,
  importado_em timestamp with time zone default now() not null,
  importado_por uuid,
  constraint programacao_snapshot_pkey PRIMARY KEY (id),
  constraint programacao_snapshot_empresa_id_referencia_centro_key UNIQUE (empresa_id, referencia, centro)
);
CREATE INDEX idx_snapshot_referencia ON public.programacao_snapshot USING btree (empresa_id, referencia);
alter table public.programacao_snapshot enable row level security;
create table public.reuniao_meta (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  mes text not null,
  pecas_mes numeric,
  perda_pct numeric,
  vendas_semana_pecas numeric,
  vendas_semana_valor numeric,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint reuniao_meta_mes_check CHECK ((mes ~ '^\d{4}-\d{2}$'::text)),
  constraint reuniao_meta_perda_pct_check CHECK (((perda_pct IS NULL) OR ((perda_pct >= (0)::numeric) AND (perda_pct <= (100)::numeric)))),
  constraint reuniao_meta_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX reuniao_meta_mes ON public.reuniao_meta USING btree (empresa_id, mes);
alter table public.reuniao_meta enable row level security;
create table public.reuniao_quadro (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  setor text not null,
  texto text default ''::text not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint reuniao_quadro_setor_check CHECK ((length(btrim(setor)) > 0)),
  constraint reuniao_quadro_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX reuniao_quadro_setor ON public.reuniao_quadro USING btree (empresa_id, setor);
alter table public.reuniao_quadro enable row level security;
create table public.sensor_dispositivo (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  maquina text not null,
  serial text not null,
  mac text,
  modelo text,
  entrada_ligada integer default 0 not null,
  entrada_produzindo integer default 1 not null,
  ativo boolean default true not null,
  ip text,
  ultimo_contato timestamp with time zone,
  criado_em timestamp with time zone default now() not null,
  constraint sensor_dispositivo_pkey PRIMARY KEY (id),
  constraint sensor_dispositivo_empresa_id_serial_key UNIQUE (empresa_id, serial)
);
CREATE UNIQUE INDEX sensor_dispositivo_maquina_ativa ON public.sensor_dispositivo USING btree (empresa_id, maquina) WHERE ativo;
alter table public.sensor_dispositivo enable row level security;
create table public.sensor_evento (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  maquina text not null,
  estado text not null,
  inicio timestamp with time zone not null,
  fim timestamp with time zone,
  motivo text,
  motivo_por uuid,
  motivo_em timestamp with time zone,
  origem text default 'shelly'::text not null,
  criado_em timestamp with time zone default now() not null,
  constraint sensor_evento_estado_check CHECK ((estado = ANY (ARRAY['produzindo'::text, 'setup'::text, 'desligada'::text, 'sem_sinal'::text]))),
  constraint sensor_evento_fim_depois CHECK (((fim IS NULL) OR (fim >= inicio))),
  constraint sensor_evento_pkey PRIMARY KEY (id),
  constraint sensor_evento_empresa_id_maquina_inicio_key UNIQUE (empresa_id, maquina, inicio)
);
CREATE INDEX sensor_evento_por_maquina ON public.sensor_evento USING btree (empresa_id, maquina, inicio DESC);
alter table public.sensor_evento enable row level security;
create table public.sequencia_pcp (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  op text not null,
  seq integer not null,
  centro text not null,
  descricao text not null,
  item text,
  cliente text,
  ferramenta text,
  qtd numeric,
  dt_termino text,
  posicao numeric default 0 not null,
  estado text default 'nova'::text not null,
  fixada boolean default false not null,
  origem text default 'erp'::text not null,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  concluida_em timestamp with time zone,
  concluida_por text,
  roteiro_mudou_em timestamp with time zone,
  nao_antes_de timestamp with time zone,
  constraint sequencia_pcp_concluida_por_check CHECK (((concluida_por IS NULL) OR (concluida_por = ANY (ARRAY['txt'::text, 'erp'::text, 'fora do txt'::text, 'pcp'::text])))),
  constraint sequencia_pcp_estado_check CHECK ((estado = ANY (ARRAY['nova'::text, 'sequenciada'::text, 'concluida'::text]))),
  constraint sequencia_pcp_origem_check CHECK ((origem = ANY (ARRAY['erp'::text, 'sugerida'::text, 'manual'::text]))),
  constraint sequencia_pcp_pkey PRIMARY KEY (id),
  constraint sequencia_pcp_empresa_id_op_seq_key UNIQUE (empresa_id, op, seq)
);
CREATE INDEX idx_sequencia_centro ON public.sequencia_pcp USING btree (empresa_id, centro, posicao);
CREATE INDEX idx_sequencia_estado ON public.sequencia_pcp USING btree (empresa_id, estado);
alter table public.sequencia_pcp enable row level security;
create table public.erp_item_custo (
  empresa_id uuid not null,
  item text not null,
  descricao text,
  unidade text,
  grupo text,
  familia text,
  periodo date,
  custo_medio numeric,
  preco_ult_ent numeric,
  data_ult_ent date,
  busca text generated always as (upper(((item || ' '::text) || COALESCE(descricao, ''::text)))) stored,
  atualizado_em timestamp with time zone default now() not null,
  preco_fob numeric,
  moeda_fob text,
  data_fob date,
  custo_mat numeric,
  custo_ggf numeric,
  constraint erp_item_custo_pkey PRIMARY KEY (empresa_id, item)
);
CREATE INDEX erp_item_custo_busca ON public.erp_item_custo USING gin (busca gin_trgm_ops);
alter table public.erp_item_custo enable row level security;

-- chaves estrangeiras
alter table public.calendario_feriado add constraint calendario_feriado_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.eficiencia_import add constraint eficiencia_import_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.parametros_maquina add constraint parametros_maquina_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.parametros_maquina_historico add constraint parametros_maquina_historico_mudado_por_fkey FOREIGN KEY (mudado_por) REFERENCES auth.users(id);
alter table public.pcp_corte_do_dia add constraint pcp_corte_do_dia_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.pcp_parada_fabrica add constraint pcp_parada_fabrica_marcado_por_fkey FOREIGN KEY (marcado_por) REFERENCES auth.users(id);
alter table public.pedido_op add constraint pedido_op_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.producao_marca add constraint producao_marca_marcado_por_fkey FOREIGN KEY (marcado_por) REFERENCES auth.users(id);
alter table public.programacao_pcp add constraint programacao_pcp_importado_por_fkey FOREIGN KEY (importado_por) REFERENCES auth.users(id);
alter table public.programacao_pcp add constraint programacao_pcp_publicado_por_fkey FOREIGN KEY (publicado_por) REFERENCES auth.users(id);
alter table public.programacao_snapshot add constraint programacao_snapshot_importado_por_fkey FOREIGN KEY (importado_por) REFERENCES auth.users(id);
alter table public.reuniao_meta add constraint reuniao_meta_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.reuniao_quadro add constraint reuniao_quadro_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.sensor_evento add constraint sensor_evento_motivo_por_fkey FOREIGN KEY (motivo_por) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.sequencia_pcp add constraint sequencia_pcp_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);

-- funções
CREATE OR REPLACE FUNCTION public.pcp_corte_toca_atualizado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.atualizado_em := now();
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.acesso_ver(p_recurso text, p_papeis text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when public.papel_atual() = 'admin' then true
    when public.grupo_do_usuario() is not null then exists (
      select 1 from public.grupo_permissao
       where grupo_id = public.grupo_do_usuario()
         and recurso = p_recurso
         and ver
    )
    else false
  end;
$function$;
CREATE OR REPLACE FUNCTION public.centros_do_perfil()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(centros, '{}') from public.perfis where id = auth.uid();
$function$;
CREATE OR REPLACE FUNCTION public.precificacao_le()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.acesso_ver('precificacao.simulador', array[]::text[])
      or public.acesso_ver('precificacao.tabela', array[]::text[])
      or public.acesso_ver('precificacao.cadastro', array[]::text[])
      or public.acesso_editar('precificacao.cadastro', array[]::text[])
      or public.acesso_ver('precificacao.real', array[]::text[])
      or public.acesso_ver('precificacao.aprovar', array[]::text[])
      or public.acesso_ver('precificacao.comprador', array[]::text[]);
$function$;
CREATE OR REPLACE FUNCTION public.ped_ve_custo()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.acesso_ver('ped.desenvolvimentos', array[]::text[])
      or public.acesso_ver('ped.cadastro', array[]::text[])
      or public.acesso_ver('ped.materias_primas', array[]::text[])
      or public.acesso_editar('ped.desenvolvimentos', array[]::text[])
      or public.acesso_editar('ped.cadastro', array[]::text[])
      or public.acesso_editar('ped.materias_primas', array[]::text[])
$function$;
CREATE OR REPLACE FUNCTION public.observatorio_edita()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.acesso_editar('observatorio.painel', array[]::text[]);
$function$;
CREATE OR REPLACE FUNCTION public.parametros_maquina_registrar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_campos text[] := '{}';
  v_chave text;
  v_antes jsonb;
  v_depois jsonb := to_jsonb(new) - 'atualizado_em' - 'atualizado_por';
begin
  if tg_op = 'UPDATE' then
    v_antes := to_jsonb(old) - 'atualizado_em' - 'atualizado_por';
    for v_chave in select jsonb_object_keys(v_depois) loop
      if v_antes -> v_chave is distinct from v_depois -> v_chave then
        v_campos := v_campos || v_chave;
      end if;
    end loop;
    /* Gravar sem mudar nada (a tela regrava a linha inteira) não é história. */
    if cardinality(v_campos) = 0 then
      return new;
    end if;
  end if;
  insert into public.parametros_maquina_historico (empresa_id, centro, antes, depois, campos, mudado_por)
  values (new.empresa_id, new.centro, v_antes, v_depois, v_campos, coalesce(new.atualizado_por, auth.uid()));
  return new;
end;
$function$;

-- gatilhos
CREATE TRIGGER set_empresa_pcp BEFORE INSERT ON public.programacao_pcp FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_parametros BEFORE INSERT ON public.parametros_maquina FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_snapshot BEFORE INSERT ON public.programacao_snapshot FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_sequencia BEFORE INSERT ON public.sequencia_pcp FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_atualizado_sequencia BEFORE UPDATE ON public.sequencia_pcp FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();
CREATE TRIGGER set_empresa_eficiencia_import BEFORE INSERT ON public.eficiencia_import FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_expedicao_vinculo BEFORE INSERT ON public.expedicao_vinculo FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_estoque_nota BEFORE INSERT ON public.estoque_nota FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_estoque_aviso BEFORE INSERT ON public.estoque_aviso FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_gestao_meta_tempo BEFORE INSERT ON public.gestao_meta_tempo FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_pcp_corte BEFORE INSERT ON public.pcp_corte_do_dia FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER pcp_corte_atualizado BEFORE UPDATE ON public.pcp_corte_do_dia FOR EACH ROW EXECUTE FUNCTION pcp_corte_toca_atualizado();
CREATE TRIGGER set_empresa_comercial_cliente BEFORE INSERT ON public.comercial_cliente FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_atualizado_comercial_cliente BEFORE UPDATE ON public.comercial_cliente FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();
CREATE TRIGGER set_empresa_reuniao_meta BEFORE INSERT ON public.reuniao_meta FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_reuniao_quadro BEFORE INSERT ON public.reuniao_quadro FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_producao_marca BEFORE INSERT ON public.producao_marca FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_pcp_parada BEFORE INSERT ON public.pcp_parada_fabrica FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER pcp_promessa_vista_empresa BEFORE INSERT ON public.pcp_promessa_vista FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER pedido_op_empresa BEFORE INSERT ON public.pedido_op FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER auditoria_pedido_op AFTER INSERT OR DELETE OR UPDATE ON public.pedido_op FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER auditoria_expedicao_vinculo AFTER INSERT OR DELETE OR UPDATE ON public.expedicao_vinculo FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER auditoria_parametros_maquina AFTER INSERT OR DELETE OR UPDATE ON public.parametros_maquina FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER set_empresa_calendario_feriado BEFORE INSERT ON public.calendario_feriado FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER pcp_lead_time_cliente_fora_empresa BEFORE INSERT ON public.pcp_lead_time_cliente_fora FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER parametros_maquina_historico_gravar AFTER INSERT OR UPDATE ON public.parametros_maquina FOR EACH ROW EXECUTE FUNCTION parametros_maquina_registrar();
CREATE TRIGGER obs_indicador_empresa BEFORE INSERT ON public.obs_indicador FOR EACH ROW EXECUTE FUNCTION set_empresa_id();

-- políticas
create policy "eficiencia_import_leitura" on public.eficiencia_import as PERMISSIVE for SELECT to public using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "eficiencia_import_escrita" on public.eficiencia_import as PERMISSIVE for INSERT to public with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "eficiencia_import_exclusao" on public.eficiencia_import as PERMISSIVE for DELETE to public using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "estoque_nota_escrever" on public.estoque_nota as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "estoque_aviso_ler" on public.estoque_aviso as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "snapshot_write_ins" on public.programacao_snapshot as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "gestao_meta_tempo_escrever_ins" on public.gestao_meta_tempo as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('eficiencia.metas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "gestao_meta_tempo_escrever_del" on public.gestao_meta_tempo as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('eficiencia.metas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "sequencia_select" on public.sequencia_pcp as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.analise'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.gantt'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_ver('pcp.liberacoes'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.simulador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.expedicao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.controle'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.otimizador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.imprimir'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.diagnostico'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.gestao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.metas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.geral'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.paradas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.familias'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.analises'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.diario'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "parametros_write_ins" on public.parametros_maquina as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.analise'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "comercial_cliente_ler" on public.comercial_cliente as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('comercial.entregas'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_editar('comercial.entregas'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_ver('pcp.pedidosComercial'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_editar('pcp.pedidosComercial'::text, ARRAY[]::text[]) AS acesso_editar))));
create policy "producao_marca_inserir" on public.producao_marca as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('producao.programacao'::text, ARRAY[]::text[]) AS acesso_editar) AND ((cardinality(centros_do_perfil()) = 0) OR (centro = ANY (centros_do_perfil())))));
create policy "parametros_select" on public.parametros_maquina as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.analise'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.gantt'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.liberacoes'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.simulador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.expedicao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.controle'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.otimizador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.imprimir'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.diagnostico'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.analise'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_ver('producao.programacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.gestao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.metas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.geral'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.paradas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.familias'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.analises'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.diario'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "pcp_corte_ler" on public.pcp_corte_do_dia as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.analise'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.gantt'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.liberacoes'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.simulador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.expedicao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.controle'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.otimizador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.imprimir'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.diagnostico'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.gestao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('producao.programacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "pcp_parada_ler" on public.pcp_parada_fabrica as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.visualizarSequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.carteira'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.analise'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.gantt'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.liberacoes'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.simulador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.otimizador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.imprimir'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.diagnostico'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.consultaOp'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.controle'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.expedicao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('producao.programacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.gestao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.metas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.geral'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "pcp_select" on public.programacao_pcp as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.carteira'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.visualizarSequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.analise'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.gantt'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_ver('pcp.liberacoes'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.simulador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.expedicao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.controle'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.otimizador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.imprimir'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.diagnostico'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_editar('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_ver('producao.programacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.gestao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.metas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.geral'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.paradas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.familias'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.analises'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.diario'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "sensor_dispositivo_ler" on public.sensor_dispositivo as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('eficiencia.gestao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.tv'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('producao.programacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('producao.terminal'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "sensor_evento_ler" on public.sensor_evento as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('eficiencia.gestao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.tv'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('producao.programacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('producao.terminal'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "erp_item_custo_ler_precificacao" on public.erp_item_custo as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT precificacao_le() AS precificacao_le)));
create policy "erp_item_custo_ler" on public.erp_item_custo as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT ped_ve_custo() AS ped_ve_custo)));
create policy "estoque_nota_ler" on public.estoque_nota as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "parametros_write_upd" on public.parametros_maquina as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.analise'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "parametros_write_del" on public.parametros_maquina as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.analise'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "gestao_meta_tempo_ler" on public.gestao_meta_tempo as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('eficiencia.metas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.gestao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.geral'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.paradas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.familias'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.analises'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.diario'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('eficiencia.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_editar('eficiencia.metas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "snapshot_write_upd" on public.programacao_snapshot as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "snapshot_write_del" on public.programacao_snapshot as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "sequencia_write_ins" on public.sequencia_pcp as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "sequencia_write_upd" on public.sequencia_pcp as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "sequencia_write_del" on public.sequencia_pcp as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "gestao_meta_tempo_escrever_upd" on public.gestao_meta_tempo as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('eficiencia.metas'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "snapshot_select" on public.programacao_snapshot as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.analise'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.gantt'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.liberacoes'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.simulador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.expedicao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.controle'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.otimizador'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.imprimir'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.diagnostico'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_editar('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "pcp_write_del" on public.programacao_pcp as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "expedicao_vinculo_escrever_ins" on public.expedicao_vinculo as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('comercial.expedicao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "expedicao_vinculo_ler" on public.expedicao_vinculo as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_ver('comercial.expedicao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver)));
create policy "expedicao_vinculo_escrever_upd" on public.expedicao_vinculo as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('comercial.expedicao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "expedicao_vinculo_escrever_del" on public.expedicao_vinculo as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('comercial.expedicao'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "producao_marca_apagar" on public.producao_marca as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('producao.programacao'::text, ARRAY[]::text[]) AS acesso_editar) AND ((cardinality(centros_do_perfil()) = 0) OR (centro = ANY (centros_do_perfil())))));
create policy "reuniao_meta_inserir" on public.reuniao_meta as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('dw.reuniao'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "reuniao_meta_atualizar" on public.reuniao_meta as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('dw.reuniao'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "pcp_corte_ins" on public.pcp_corte_do_dia as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "pcp_corte_upd" on public.pcp_corte_do_dia as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "pcp_corte_del" on public.pcp_corte_do_dia as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "pcp_parada_escrever" on public.pcp_parada_fabrica as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "comercial_cliente_inserir" on public.comercial_cliente as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('comercial.entregas'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.pedidosComercial'::text, ARRAY[]::text[]) AS acesso_editar))));
create policy "comercial_cliente_atualizar" on public.comercial_cliente as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('comercial.entregas'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.pedidosComercial'::text, ARRAY[]::text[]) AS acesso_editar))));
create policy "pcp_promessa_vista_ler" on public.pcp_promessa_vista as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.leadTime'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('comercial.leadTime'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "pcp_write_ins" on public.programacao_pcp as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "pcp_write_upd" on public.programacao_pcp as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.importar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "pedido_op_ler" on public.pedido_op as PERMISSIVE for SELECT to authenticated using ((empresa_id = ( SELECT empresa_atual() AS empresa_atual)));
create policy "pedido_op_criar" on public.pedido_op as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.carteira'::text, ARRAY['admin'::text, 'gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('comercial.expedicao'::text, ARRAY['admin'::text, 'gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "pedido_op_apagar" on public.pedido_op as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.carteira'::text, ARRAY['admin'::text, 'gestor'::text, 'pcp'::text]) AS acesso_editar) OR ( SELECT acesso_editar('comercial.expedicao'::text, ARRAY['admin'::text, 'gestor'::text, 'pcp'::text]) AS acesso_editar))));
create policy "apontamento_ler" on public.apontamento as PERMISSIVE for SELECT to authenticated using ((empresa_id = ( SELECT empresa_atual() AS empresa_atual)));
create policy "apontamento_apagar" on public.apontamento as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.carteira'::text, ARRAY['admin'::text, 'gestor'::text, 'pcp'::text]) AS acesso_editar)));
create policy "carteira_diaria_ler" on public.carteira_diaria as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.leadTime'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.carteira'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "calendario_feriado_ler" on public.calendario_feriado as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.leadTime'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('comercial.leadTime'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.sequenciar'::text, ARRAY['gestor'::text, 'pcp'::text]) AS acesso_ver))));
create policy "calendario_feriado_escrever" on public.calendario_feriado as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "pcp_lead_time_cliente_fora_ler" on public.pcp_lead_time_cliente_fora as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.leadTime'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('comercial.leadTime'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "pcp_lead_time_cliente_fora_gravar" on public.pcp_lead_time_cliente_fora as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.leadTime'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "pcp_lead_time_cliente_fora_apagar" on public.pcp_lead_time_cliente_fora as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.leadTime'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "parametros_maquina_historico_ler" on public.parametros_maquina_historico as PERMISSIVE for SELECT to authenticated using ((empresa_id = ( SELECT empresa_atual() AS empresa_atual)));
create policy "parametros_maquina_historico_completar" on public.parametros_maquina_historico as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.analise'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.calibracao'::text, ARRAY[]::text[]) AS acesso_editar) OR observatorio_edita()))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('pcp.sequenciar'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.visualizar'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.analise'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('pcp.calibracao'::text, ARRAY[]::text[]) AS acesso_editar) OR observatorio_edita())));
create policy "obs_indicador_ler" on public.obs_indicador as PERMISSIVE for SELECT to authenticated using ((empresa_id = ( SELECT empresa_atual() AS empresa_atual)));
create policy "producao_marca_ler" on public.producao_marca as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('producao.programacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_editar('producao.programacao'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_ver('pcp.sequenciar'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.visualizar'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "quimicos_ler_programacao" on public.programacao_pcp as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('producao.quimicosPesador'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('producao.quimicosProjetista'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "quimicos_ler_sequencia" on public.sequencia_pcp as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('producao.quimicosPesador'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('producao.quimicosProjetista'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "reuniao_meta_ler" on public.reuniao_meta as PERMISSIVE for SELECT to authenticated using (((empresa_id = empresa_atual()) AND (acesso_ver('dw.reuniao'::text, ARRAY[]::text[]) OR acesso_editar('dw.reuniao'::text, ARRAY[]::text[]) OR acesso_ver('eficiencia.reunioes'::text, ARRAY[]::text[]) OR acesso_editar('eficiencia.reunioes'::text, ARRAY[]::text[]))));
create policy "reuniao_quadro_ler" on public.reuniao_quadro as PERMISSIVE for SELECT to authenticated using (((empresa_id = empresa_atual()) AND (acesso_ver('dw.reuniao'::text, ARRAY[]::text[]) OR acesso_editar('dw.reuniao'::text, ARRAY[]::text[]) OR acesso_ver('eficiencia.reunioes'::text, ARRAY[]::text[]) OR acesso_editar('eficiencia.reunioes'::text, ARRAY[]::text[]))));
create policy "reuniao_quadro_inserir" on public.reuniao_quadro as PERMISSIVE for INSERT to authenticated with check (((empresa_id = empresa_atual()) AND (acesso_editar('dw.reuniao'::text, ARRAY[]::text[]) OR acesso_editar('eficiencia.reunioes'::text, ARRAY[]::text[]))));
create policy "reuniao_quadro_atualizar" on public.reuniao_quadro as PERMISSIVE for UPDATE to authenticated using (((empresa_id = empresa_atual()) AND (acesso_editar('dw.reuniao'::text, ARRAY[]::text[]) OR acesso_editar('eficiencia.reunioes'::text, ARRAY[]::text[]))));

-- views

-- situação do coletor do MES simulado: sempre "coletou agora há pouco"
create or replace view public.mes_coleta with (security_invoker = true) as
  select now() - interval '2 minutes' as quando, true as ok, 14 as eventos_novos, null::text as mensagem;
grant select on public.mes_coleta to authenticated, service_role;
-- permissões (o Supabase dá acesso total por padrão; aqui fica só o que a plataforma concede)
revoke all on table public.apontamento from anon, authenticated;
grant delete, select on table public.apontamento to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.apontamento to service_role;
revoke all on table public.cache_consulta from anon, authenticated;
grant delete, insert, select, update on table public.cache_consulta to service_role;
revoke all on table public.calendario_feriado from anon, authenticated;
grant delete, insert, select, update on table public.calendario_feriado to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.calendario_feriado to service_role;
revoke all on table public.carteira_diaria from anon, authenticated;
grant select on table public.carteira_diaria to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.carteira_diaria to service_role;
revoke all on table public.mes_resumo from anon, authenticated;
grant select, insert, update, delete on table public.mes_resumo to service_role;
revoke all on table public.comercial_cliente from anon, authenticated;
grant insert, select, update on table public.comercial_cliente to authenticated;
grant delete, insert, select, update on table public.comercial_cliente to service_role;
revoke all on table public.eficiencia_import from anon, authenticated;
grant delete, insert, select on table public.eficiencia_import to authenticated;
grant delete, insert, select, update on table public.eficiencia_import to service_role;
revoke all on table public.estoque_aviso from anon, authenticated;
grant select on table public.estoque_aviso to authenticated;
grant delete, insert, select, update on table public.estoque_aviso to service_role;
revoke all on table public.estoque_nota from anon, authenticated;
grant delete, insert, select, update on table public.estoque_nota to authenticated;
grant delete, insert, select, update on table public.estoque_nota to service_role;
revoke all on table public.expedicao_vinculo from anon, authenticated;
grant delete, insert, select, update on table public.expedicao_vinculo to authenticated;
grant delete, insert, select, update on table public.expedicao_vinculo to service_role;
revoke all on table public.gestao_meta_tempo from anon, authenticated;
grant delete, insert, select, update on table public.gestao_meta_tempo to authenticated;
grant delete, insert, select, update on table public.gestao_meta_tempo to service_role;
revoke all on table public.obs_indicador from anon, authenticated;
grant select on table public.obs_indicador to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.obs_indicador to service_role;
revoke all on table public.parametros_maquina from anon, authenticated;
grant delete, insert, select, update on table public.parametros_maquina to authenticated;
grant delete, insert, select, update on table public.parametros_maquina to service_role;
revoke all on table public.parametros_maquina_historico from anon, authenticated;
grant select, update on table public.parametros_maquina_historico to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.parametros_maquina_historico to service_role;
revoke all on table public.pcp_corte_do_dia from anon, authenticated;
grant delete, insert, select, update on table public.pcp_corte_do_dia to authenticated;
grant delete, insert, select, update on table public.pcp_corte_do_dia to service_role;
revoke all on table public.pcp_lead_time_cliente_fora from anon, authenticated;
grant delete, insert, select on table public.pcp_lead_time_cliente_fora to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.pcp_lead_time_cliente_fora to service_role;
revoke all on table public.pcp_parada_fabrica from anon, authenticated;
grant delete, insert, select, update on table public.pcp_parada_fabrica to authenticated;
grant delete, insert, select, update on table public.pcp_parada_fabrica to service_role;
revoke all on table public.pcp_promessa_vista from anon, authenticated;
grant select on table public.pcp_promessa_vista to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.pcp_promessa_vista to service_role;
revoke all on table public.pedido_op from anon, authenticated;
grant delete, insert, select on table public.pedido_op to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.pedido_op to service_role;
revoke all on table public.producao_marca from anon, authenticated;
grant delete, insert, select on table public.producao_marca to authenticated;
grant delete, insert, select, update on table public.producao_marca to service_role;
revoke all on table public.programacao_pcp from anon, authenticated;
grant delete, insert, select, update on table public.programacao_pcp to authenticated;
grant delete, insert, select, update on table public.programacao_pcp to service_role;
revoke all on table public.programacao_snapshot from anon, authenticated;
grant delete, insert, select, update on table public.programacao_snapshot to authenticated;
grant delete, insert, select, update on table public.programacao_snapshot to service_role;
revoke all on table public.reuniao_meta from anon, authenticated;
grant insert, select, update on table public.reuniao_meta to authenticated;
grant delete, insert, select, update on table public.reuniao_meta to service_role;
revoke all on table public.reuniao_quadro from anon, authenticated;
grant insert, select, update on table public.reuniao_quadro to authenticated;
grant delete, insert, select, update on table public.reuniao_quadro to service_role;
revoke all on table public.sensor_dispositivo from anon, authenticated;
grant select on table public.sensor_dispositivo to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.sensor_dispositivo to service_role;
revoke all on table public.sensor_evento from anon, authenticated;
grant select on table public.sensor_evento to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.sensor_evento to service_role;
revoke all on table public.sequencia_pcp from anon, authenticated;
grant delete, insert, select, update on table public.sequencia_pcp to authenticated;
grant delete, insert, select, update on table public.sequencia_pcp to service_role;
revoke all on table public.erp_item_custo from anon, authenticated;
grant select, insert, update, delete on table public.erp_item_custo to service_role;

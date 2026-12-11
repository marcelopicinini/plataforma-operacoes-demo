-- =====================================================================
-- 01-estrutura.sql
-- Estrutura do banco da demonstração (Manutenção + NR-12).
-- Rode no SQL Editor de um projeto Supabase NOVO e VAZIO, uma única vez.
-- =====================================================================
create extension if not exists pg_trgm;

-- tabelas
create table public.audit_log (
  id bigint generated always as identity not null,
  empresa_id uuid,
  usuario uuid,
  tabela text,
  registro_id uuid,
  acao text,
  dados_antes jsonb,
  dados_depois jsonb,
  em timestamp with time zone default now() not null,
  constraint audit_log_pkey PRIMARY KEY (id)
);
CREATE INDEX audit_log_por_tabela_em ON public.audit_log USING btree (empresa_id, tabela, em DESC);
CREATE INDEX audit_log_por_em ON public.audit_log USING btree (empresa_id, em DESC);
alter table public.audit_log enable row level security;
create table public.aviso (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  para_usuario uuid,
  para_setor text,
  tipo text not null,
  titulo text not null,
  texto text,
  caminho text,
  origem_tabela text,
  origem_id text,
  criado_em timestamp with time zone default now() not null,
  constraint aviso_tem_destino CHECK (((para_usuario IS NOT NULL) OR (para_setor IS NOT NULL))),
  constraint aviso_pkey PRIMARY KEY (id)
);
CREATE INDEX aviso_para_setor_idx ON public.aviso USING btree (empresa_id, para_setor);
CREATE INDEX aviso_para_usuario_idx ON public.aviso USING btree (empresa_id, para_usuario);
CREATE INDEX aviso_criado_em_idx ON public.aviso USING btree (empresa_id, criado_em DESC);
alter table public.aviso enable row level security;
create table public.aviso_leitura (
  aviso_id uuid not null,
  usuario_id uuid not null,
  lido_em timestamp with time zone default now() not null,
  constraint aviso_leitura_pkey PRIMARY KEY (aviso_id, usuario_id)
);
alter table public.aviso_leitura enable row level security;
create table public.empresas (
  id uuid default gen_random_uuid() not null,
  nome text not null,
  criado_em timestamp with time zone default now() not null,
  constraint empresas_pkey PRIMARY KEY (id)
);
alter table public.empresas enable row level security;
create table public.grupo_acesso (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  nome text not null,
  descricao text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  papel_padrao text,
  constraint grupo_acesso_nome_check CHECK ((length(btrim(nome)) > 0)),
  constraint grupo_acesso_papel_padrao_check CHECK (((papel_padrao IS NULL) OR (papel_padrao = ANY (ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text, 'consulta'::text, 'manutencao'::text])))),
  constraint grupo_acesso_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX grupo_acesso_nome_unico ON public.grupo_acesso USING btree (empresa_id, lower(btrim(nome)));
alter table public.grupo_acesso enable row level security;
create table public.grupo_permissao (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  grupo_id uuid not null,
  recurso text not null,
  ver boolean default true not null,
  editar boolean default false not null,
  constraint grupo_permissao_recurso_check CHECK ((length(btrim(recurso)) > 0)),
  constraint grupo_permissao_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX grupo_permissao_unica ON public.grupo_permissao USING btree (grupo_id, recurso);
alter table public.grupo_permissao enable row level security;
create table public.manutencao_anexo (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  chamado_id uuid not null,
  nome text not null,
  caminho text not null,
  tipo text,
  tamanho bigint,
  momento text,
  enviado_por uuid,
  enviado_por_nome text,
  enviado_em timestamp with time zone default now() not null,
  constraint manutencao_anexo_momento_check CHECK (((momento IS NULL) OR (momento = ANY (ARRAY['problema'::text, 'servico'::text])))),
  constraint manutencao_anexo_nome_check CHECK ((length(btrim(nome)) > 0)),
  constraint manutencao_anexo_pkey PRIMARY KEY (id),
  constraint manutencao_anexo_caminho_key UNIQUE (caminho)
);
CREATE INDEX manutencao_anexo_chamado ON public.manutencao_anexo USING btree (chamado_id);
alter table public.manutencao_anexo enable row level security;
create table public.manutencao_chamados (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  origem text default 'lists'::text not null,
  origem_id text,
  aberto_em timestamp with time zone,
  solicitante text,
  setor text,
  local text,
  descricao text,
  urgencia text,
  tipo text,
  data_programada date,
  estado text default 'aberto'::text not null,
  iniciado_em timestamp with time zone,
  aguardando_o_que text,
  aguardando_desde timestamp with time zone,
  realizado_em date,
  servico_realizado text,
  custo_estimado numeric(12,2),
  tecnico text,
  fechado_em timestamp with time zone,
  fechado_por uuid,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  solicitante_email text,
  plano_id uuid,
  plano_ano smallint,
  plano_mes smallint,
  horas_trabalhadas numeric(6,2),
  tecnico_em timestamp with time zone,
  aviso_conclusao_em timestamp with time zone,
  solicitante_usuario uuid,
  plano_ids uuid[],
  tecnicos_apoio text[] default '{}'::text[] not null,
  local_original text,
  origem_hash text,
  constraint manutencao_chamados_apoio_check CHECK (((array_length(tecnicos_apoio, 1) IS NULL) OR ((array_length(tecnicos_apoio, 1) <= 2) AND (tecnicos_apoio[1] IS NOT NULL) AND (btrim(tecnicos_apoio[1]) <> ''::text) AND ((array_length(tecnicos_apoio, 1) = 1) OR ((tecnicos_apoio[2] IS NOT NULL) AND (btrim(tecnicos_apoio[2]) <> ''::text) AND (btrim(tecnicos_apoio[1]) IS DISTINCT FROM btrim(tecnicos_apoio[2]))))))),
  constraint manutencao_chamados_estado_check CHECK ((estado = ANY (ARRAY['aberto'::text, 'em_andamento'::text, 'aguardando_peca'::text, 'aguardando_fornecedor'::text, 'concluido'::text, 'cancelado'::text]))),
  constraint manutencao_chamados_origem_check CHECK ((origem = ANY (ARRAY['forms'::text, 'lists'::text, 'plataforma'::text]))),
  constraint manutencao_chamados_pkey PRIMARY KEY (id)
);
CREATE INDEX manutencao_chamados_fila_idx ON public.manutencao_chamados USING btree (empresa_id, estado, aberto_em);
CREATE UNIQUE INDEX manutencao_chamados_origem_idx ON public.manutencao_chamados USING btree (empresa_id, origem, origem_id) WHERE (origem_id IS NOT NULL);
CREATE UNIQUE INDEX manutencao_chamado_do_plano_unico ON public.manutencao_chamados USING btree (plano_id, plano_ano, plano_mes) WHERE (plano_id IS NOT NULL);
CREATE INDEX manutencao_chamados_do_usuario ON public.manutencao_chamados USING btree (empresa_id, solicitante_usuario) WHERE (solicitante_usuario IS NOT NULL);
CREATE INDEX manutencao_chamado_plano_ids ON public.manutencao_chamados USING gin (plano_ids);
CREATE INDEX manutencao_chamados_origem_hash_idx ON public.manutencao_chamados USING btree (empresa_id, origem_hash, criado_em);
alter table public.manutencao_chamados enable row level security;
create table public.manutencao_equipamento (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  nome text not null,
  ativo boolean default true not null,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  criticidade text,
  constraint manutencao_equipamento_criticidade_check CHECK (((criticidade IS NULL) OR (criticidade = ANY (ARRAY['A'::text, 'B'::text, 'C'::text])))),
  constraint manutencao_equipamento_nome_check CHECK ((length(btrim(nome)) > 0)),
  constraint manutencao_equipamento_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX manutencao_equipamento_nome_unico ON public.manutencao_equipamento USING btree (empresa_id, lower(btrim(nome)));
alter table public.manutencao_equipamento enable row level security;
create table public.manutencao_horimetro (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  maquina text not null,
  ano smallint not null,
  mes smallint not null,
  horas numeric(12,1) not null,
  observacao text,
  registrado_por uuid,
  registrado_em timestamp with time zone default now() not null,
  constraint manutencao_horimetro_horas_check CHECK ((horas >= (0)::numeric)),
  constraint manutencao_horimetro_mes_check CHECK (((mes >= 1) AND (mes <= 12))),
  constraint manutencao_horimetro_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX manutencao_horimetro_unico ON public.manutencao_horimetro USING btree (empresa_id, maquina, ano, mes);
alter table public.manutencao_horimetro enable row level security;
create table public.manutencao_parada (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  nome text not null,
  ano smallint not null,
  inicio date,
  fim date,
  situacao text default 'rascunho'::text not null,
  observacoes text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  constraint manutencao_parada_situacao_check CHECK ((situacao = ANY (ARRAY['rascunho'::text, 'aprovada'::text, 'em_execucao'::text, 'encerrada'::text]))),
  constraint manutencao_parada_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX manutencao_parada_ano_unica ON public.manutencao_parada USING btree (empresa_id, ano);
alter table public.manutencao_parada enable row level security;
create table public.manutencao_parada_item (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  parada_id uuid not null,
  equipamento text not null,
  atividade text not null,
  tipo text default 'Manutencao'::text not null,
  grupo_custo text,
  fornecedor text,
  executor text default 'Interno'::text not null,
  valor_previsto numeric(12,2) default 0 not null,
  valor_material numeric(12,2),
  valor_mao_obra numeric(12,2),
  valor_realizado numeric(12,2),
  status_orcamento text default 'A orcar'::text not null,
  status_execucao text default 'Pendente'::text not null,
  prioridade text default 'Media'::text not null,
  inicio_previsto date,
  fim_previsto date,
  recorrente boolean default false not null,
  observacoes text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  constraint manutencao_parada_item_executor_check CHECK ((executor = ANY (ARRAY['Interno'::text, 'Terceiro'::text, 'Misto'::text]))),
  constraint manutencao_parada_item_prioridade_check CHECK ((prioridade = ANY (ARRAY['Alta'::text, 'Media'::text, 'Baixa'::text]))),
  constraint manutencao_parada_item_status_execucao_check CHECK ((status_execucao = ANY (ARRAY['Pendente'::text, 'Em andamento'::text, 'Concluido'::text, 'Cancelado'::text]))),
  constraint manutencao_parada_item_status_orcamento_check CHECK ((status_orcamento = ANY (ARRAY['A orcar'::text, 'Orcado'::text, 'Aprovado'::text, 'Comprado'::text, 'Realizado'::text, 'Dispensa orcamento'::text]))),
  constraint manutencao_parada_item_tipo_check CHECK ((tipo = ANY (ARRAY['Manutencao'::text, 'Melhoria'::text, 'Preventiva'::text]))),
  constraint manutencao_parada_item_valor_mao_obra_check CHECK (((valor_mao_obra IS NULL) OR (valor_mao_obra >= (0)::numeric))),
  constraint manutencao_parada_item_valor_material_check CHECK (((valor_material IS NULL) OR (valor_material >= (0)::numeric))),
  constraint manutencao_parada_item_valor_previsto_check CHECK ((valor_previsto >= (0)::numeric)),
  constraint manutencao_parada_item_valor_realizado_check CHECK (((valor_realizado IS NULL) OR (valor_realizado >= (0)::numeric))),
  constraint manutencao_parada_item_pkey PRIMARY KEY (id)
);
CREATE INDEX idx_parada_item_parada ON public.manutencao_parada_item USING btree (parada_id);
alter table public.manutencao_parada_item enable row level security;
create table public.manutencao_plano (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  setor text,
  maquina text not null,
  componente text not null,
  servico text,
  meses smallint[] default '{}'::smallint[] not null,
  horas_intervalo integer,
  ativo boolean default true not null,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  constraint manutencao_plano_horas_intervalo_check CHECK (((horas_intervalo IS NULL) OR (horas_intervalo > 0))),
  constraint manutencao_plano_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX manutencao_plano_tarefa_unica ON public.manutencao_plano USING btree (empresa_id, maquina, componente);
alter table public.manutencao_plano enable row level security;
create table public.manutencao_reuniao_ata (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  data date not null,
  texto text default ''::text not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint manutencao_reuniao_ata_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX manutencao_reuniao_ata_data ON public.manutencao_reuniao_ata USING btree (empresa_id, data);
alter table public.manutencao_reuniao_ata enable row level security;
create table public.manutencao_tecnico (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  nome text not null,
  ativo boolean default true not null,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  usuario_id uuid,
  constraint manutencao_tecnico_nome_check CHECK ((length(btrim(nome)) > 0)),
  constraint manutencao_tecnico_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX manutencao_tecnico_nome_unico ON public.manutencao_tecnico USING btree (empresa_id, lower(btrim(nome)));
CREATE UNIQUE INDEX manutencao_tecnico_usuario_unico ON public.manutencao_tecnico USING btree (usuario_id) WHERE (usuario_id IS NOT NULL);
alter table public.manutencao_tecnico enable row level security;
create table public.nr_anexo (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  tabela text not null,
  registro_id uuid not null,
  nome text not null,
  caminho text not null,
  tipo text,
  tamanho bigint,
  enviado_por uuid,
  enviado_em timestamp with time zone default now() not null,
  momento text,
  constraint nr_anexo_momento_check CHECK (((momento IS NULL) OR (momento = ANY (ARRAY['antes'::text, 'depois'::text])))),
  constraint nr_anexo_nome_check CHECK ((length(btrim(nome)) > 0)),
  constraint nr_anexo_tabela_check CHECK ((tabela = ANY (ARRAY['nr_pendencia'::text, 'nr_proposta'::text, 'nr_equipamento'::text, 'nr_cronograma'::text]))),
  constraint nr_anexo_pkey PRIMARY KEY (id),
  constraint nr_anexo_caminho_key UNIQUE (caminho)
);
CREATE INDEX nr_anexo_registro ON public.nr_anexo USING btree (registro_id);
alter table public.nr_anexo enable row level security;
create table public.nr_cronograma (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  chave text not null,
  nome text not null,
  quantidade integer default 1 not null,
  tag text,
  patrimonio text,
  setor text,
  engenheiro text,
  tem_apr boolean default false not null,
  custo_apr numeric(14,2),
  custo_laudo numeric(14,2),
  plano_de_acao text,
  investimento_realizado numeric(14,2),
  orcamento text not null,
  investimento_a_realizar numeric(14,2),
  prazo_inicial text,
  status text not null,
  origem_arquivo text,
  importado_em timestamp with time zone default now() not null,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  constraint nr_cronograma_chave_check CHECK ((length(btrim(chave)) > 0)),
  constraint nr_cronograma_orcamento_check CHECK ((orcamento = ANY (ARRAY['orcada'::text, 'sem_orcamento'::text, 'nao_precisa'::text]))),
  constraint nr_cronograma_quantidade_check CHECK ((quantidade > 0)),
  constraint nr_cronograma_status_check CHECK ((status = ANY (ARRAY['concluido'::text, 'nao_iniciado'::text, 'em_andamento'::text, 'desconhecido'::text]))),
  constraint nr_cronograma_pkey PRIMARY KEY (id)
);
CREATE INDEX nr_cronograma_setor ON public.nr_cronograma USING btree (empresa_id, setor);
CREATE UNIQUE INDEX nr_cronograma_chave ON public.nr_cronograma USING btree (empresa_id, upper(btrim(chave)));
alter table public.nr_cronograma enable row level security;
create table public.nr_documento (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  documento text not null,
  norma text,
  status text default 'pendente'::text not null,
  observacao text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint nr_documento_status_check CHECK ((status = ANY (ARRAY['pendente'::text, 'solicitado'::text, 'recebido'::text, 'nao_aplica'::text]))),
  constraint nr_documento_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX nr_documento_unico ON public.nr_documento USING btree (empresa_id, upper(btrim(documento)));
alter table public.nr_documento enable row level security;
create table public.nr_equipamento (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  chave text not null,
  nome text not null,
  tag text,
  patrimonio text,
  setor text,
  local_id uuid,
  grupo text not null,
  quantidade integer default 1 not null,
  apr_emitida_em date,
  secoes_nr12_nao_atende text[] default '{}'::text[] not null,
  secoes_nr12_parciais integer,
  valor_material numeric(14,2),
  valor_mao_de_obra numeric(14,2),
  valor_total numeric(14,2),
  categoria_seguranca text,
  performance_level text,
  norma_categoria text,
  manutencao_equipamento_id uuid,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  constraint nr_equipamento_chave_check CHECK ((length(btrim(chave)) > 0)),
  constraint nr_equipamento_grupo_check CHECK ((grupo = ANY (ARRAY['maquina_com_apr'::text, 'grupo_sem_orcamento'::text, 'utilidade'::text, 'predial'::text]))),
  constraint nr_equipamento_quantidade_check CHECK ((quantidade > 0)),
  constraint nr_equipamento_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX nr_equipamento_chave ON public.nr_equipamento USING btree (empresa_id, upper(btrim(chave)));
alter table public.nr_equipamento enable row level security;
create table public.nr_etapa_proposta (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  proposta_id uuid not null,
  etapa text not null,
  ocorrida_em date default CURRENT_DATE not null,
  responsavel text not null,
  cargo text,
  parecer text,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  constraint nr_etapa_proposta_etapa_check CHECK ((etapa = ANY (ARRAY['solicitado'::text, 'analise_tecnica'::text, 'aprovacao_gerencial'::text, 'aprovacao_diretoria'::text, 'ordem_compra'::text, 'em_execucao'::text, 'concluido'::text, 'arquivado'::text]))),
  constraint nr_etapa_proposta_pkey PRIMARY KEY (id)
);
CREATE INDEX nr_etapa_por_proposta ON public.nr_etapa_proposta USING btree (proposta_id, ocorrida_em);
alter table public.nr_etapa_proposta enable row level security;
create table public.nr_fornecedor (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  codigo text not null,
  nome text not null,
  responsavel_tecnico text,
  crea text,
  formalidade_ok boolean default true not null,
  observacao text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  constraint nr_fornecedor_codigo_check CHECK ((length(btrim(codigo)) > 0)),
  constraint nr_fornecedor_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX nr_fornecedor_codigo ON public.nr_fornecedor USING btree (empresa_id, upper(btrim(codigo)));
alter table public.nr_fornecedor enable row level security;
create table public.nr_historico (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  tabela text not null,
  registro_id uuid not null,
  campo text not null,
  de text,
  para text,
  quem uuid,
  quando timestamp with time zone default now() not null,
  constraint nr_historico_pkey PRIMARY KEY (id)
);
CREATE INDEX nr_historico_registro ON public.nr_historico USING btree (registro_id, quando);
alter table public.nr_historico enable row level security;
create table public.nr_investimento (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  serie text not null,
  periodo text not null,
  bloco text not null,
  competencia date,
  descricao text not null,
  valor numeric(14,2) not null,
  fonte text not null,
  conciliado boolean default false not null,
  observacao text,
  proposta_id uuid,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint nr_investimento_serie_check CHECK ((serie = ANY (ARRAY['cronograma_2023'::text, 'estatistica_2026'::text, 'lancamento'::text]))),
  constraint nr_investimento_pkey PRIMARY KEY (id)
);
CREATE INDEX nr_investimento_bloco ON public.nr_investimento USING btree (empresa_id, serie, bloco);
alter table public.nr_investimento enable row level security;
create table public.nr_local (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  codigo text not null,
  nome text not null,
  tipo text,
  area_m2 numeric(12,2),
  dominio text,
  observacao text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  constraint nr_local_codigo_check CHECK ((length(btrim(codigo)) > 0)),
  constraint nr_local_dominio_check CHECK (((dominio IS NULL) OR (dominio = ANY (ARRAY['proprio'::text, 'locado'::text, 'terceiro'::text])))),
  constraint nr_local_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX nr_local_codigo ON public.nr_local USING btree (empresa_id, upper(btrim(codigo)));
alter table public.nr_local enable row level security;
create table public.nr_obrigacao_legal (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  codigo text not null,
  norma text not null,
  dispositivo text not null,
  descricao text not null,
  prazo date,
  vigencia text,
  aplicavel boolean default true not null,
  status text default 'pendente'::text not null,
  observacao text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint nr_obrigacao_legal_status_check CHECK ((status = ANY (ARRAY['pendente'::text, 'em_andamento'::text, 'concluido'::text, 'nao_aplica'::text]))),
  constraint nr_obrigacao_legal_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX nr_obrigacao_codigo ON public.nr_obrigacao_legal USING btree (empresa_id, upper(btrim(codigo)));
alter table public.nr_obrigacao_legal enable row level security;
create table public.nr_pendencia (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  codigo text not null,
  categoria text not null,
  titulo text not null,
  descricao_risco text,
  acao_proposta text,
  equipamento_id uuid,
  local_id uuid,
  cenario text,
  normas text[] default '{}'::text[] not null,
  hrn numeric(8,2),
  classe_risco text generated always as (
CASE
    WHEN (hrn IS NULL) THEN NULL::text
    WHEN (hrn >= 112.5) THEN 'alto'::text
    WHEN (hrn >= (80)::numeric) THEN 'significativo'::text
    WHEN (hrn >= (10)::numeric) THEN 'atencao'::text
    ELSE 'baixo'::text
END) stored,
  criticidade text,
  valor_estimado numeric(14,2),
  origem_valor text,
  competencia_valor date,
  alternativa_de text,
  status text default 'pendente'::text not null,
  responsavel text,
  area_responsavel text,
  prazo date,
  proxima_etapa text,
  proxima_etapa_em date,
  concluida_em date,
  evidencia_url text,
  fonte text not null,
  observacao text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint nr_pendencia_categoria_check CHECK ((categoria = ANY (ARRAY['risco_maquina'::text, 'documento_maquina'::text, 'sistema_programa'::text, 'trabalho_altura'::text, 'equipamento_sem_orcamento'::text, 'predio_verificacao'::text, 'predio_investimento'::text]))),
  constraint nr_pendencia_check CHECK (((status <> 'concluido'::text) OR (concluida_em IS NOT NULL))),
  constraint nr_pendencia_codigo_check CHECK ((length(btrim(codigo)) > 0)),
  constraint nr_pendencia_criticidade_check CHECK (((criticidade IS NULL) OR (criticidade = ANY (ARRAY['alto'::text, 'significativo'::text, 'atencao'::text])))),
  constraint nr_pendencia_hrn_check CHECK (((hrn IS NULL) OR (hrn > (0)::numeric))),
  constraint nr_pendencia_origem_valor_check CHECK (((origem_valor IS NULL) OR (origem_valor = ANY (ARRAY['proposta_formal'::text, 'estimativa_interna'::text, 'sem_orcamento'::text])))),
  constraint nr_pendencia_status_check CHECK ((status = ANY (ARRAY['pendente'::text, 'orcado'::text, 'aprovado'::text, 'em_execucao'::text, 'concluido'::text, 'nao_aplica'::text]))),
  constraint nr_pendencia_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX nr_pendencia_codigo ON public.nr_pendencia USING btree (empresa_id, upper(btrim(codigo)));
CREATE INDEX nr_pendencia_equipamento ON public.nr_pendencia USING btree (equipamento_id);
CREATE INDEX nr_pendencia_status ON public.nr_pendencia USING btree (empresa_id, categoria, status);
alter table public.nr_pendencia enable row level security;
create table public.nr_pendencia_etapa (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  pendencia_id uuid not null,
  tipo text not null,
  o_que text default ''::text not null,
  status text default 'pendente'::text not null,
  responsavel text,
  prazo date,
  horas numeric(8,2),
  material numeric(14,2),
  valor numeric(14,2),
  concluida_em date,
  observacao text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone,
  atualizado_por uuid,
  constraint nr_pendencia_etapa_check CHECK (((status <> 'concluido'::text) OR (concluida_em IS NOT NULL))),
  constraint nr_pendencia_etapa_horas_check CHECK (((horas IS NULL) OR (horas >= (0)::numeric))),
  constraint nr_pendencia_etapa_material_check CHECK (((material IS NULL) OR (material >= (0)::numeric))),
  constraint nr_pendencia_etapa_status_check CHECK ((status = ANY (ARRAY['pendente'::text, 'orcado'::text, 'aprovado'::text, 'em_execucao'::text, 'concluido'::text, 'nao_aplica'::text]))),
  constraint nr_pendencia_etapa_tipo_check CHECK ((tipo = ANY (ARRAY['fisica'::text, 'eletrica'::text]))),
  constraint nr_pendencia_etapa_valor_check CHECK (((valor IS NULL) OR (valor >= (0)::numeric))),
  constraint nr_pendencia_etapa_pkey PRIMARY KEY (id),
  constraint nr_pendencia_etapa_pendencia_id_tipo_key UNIQUE (pendencia_id, tipo)
);
CREATE INDEX nr_pendencia_etapa_pendencia ON public.nr_pendencia_etapa USING btree (pendencia_id);
alter table public.nr_pendencia_etapa enable row level security;
create table public.nr_proposta (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  codigo text not null,
  titulo text not null,
  fornecedor_id uuid,
  numero text,
  emitida_em date,
  validade_dias integer,
  vence_em date generated always as (
CASE
    WHEN ((emitida_em IS NOT NULL) AND (validade_dias IS NOT NULL)) THEN (emitida_em + validade_dias)
    ELSE NULL::date
END) stored,
  referencia text,
  escopo_resumo text,
  composicao text,
  valor_total numeric(14,2) not null,
  ressalva text,
  equipamento_id uuid,
  bloco text default 'maquinas_altura'::text not null,
  decisao text default 'pendente'::text not null,
  decidido_por text,
  decidido_em date,
  motivo_decisao text,
  ordem_compra text,
  ordem_compra_em date,
  ordem_compra_valor numeric(14,2),
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint nr_proposta_bloco_check CHECK ((bloco = ANY (ARRAY['maquinas_altura'::text, 'predial'::text]))),
  constraint nr_proposta_codigo_check CHECK ((length(btrim(codigo)) > 0)),
  constraint nr_proposta_decisao_check CHECK ((decisao = ANY (ARRAY['pendente'::text, 'em_negociacao'::text, 'aprovado'::text, 'reprovado'::text, 'substituido'::text]))),
  constraint nr_proposta_valor_total_check CHECK ((valor_total >= (0)::numeric)),
  constraint nr_proposta_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX nr_proposta_codigo ON public.nr_proposta USING btree (empresa_id, upper(btrim(codigo)));
alter table public.nr_proposta enable row level security;
create table public.nr_proposta_pendencia (
  proposta_id uuid not null,
  pendencia_id uuid not null,
  empresa_id uuid not null,
  constraint nr_proposta_pendencia_pkey PRIMARY KEY (proposta_id, pendencia_id)
);
alter table public.nr_proposta_pendencia enable row level security;
create table public.perfis (
  id uuid not null,
  empresa_id uuid not null,
  papel text default 'consulta'::text not null,
  nome text,
  criado_em timestamp with time zone default now() not null,
  email text,
  senha_temporaria_em timestamp with time zone,
  grupo_id uuid,
  setor text,
  liberado boolean default true not null,
  liberado_em timestamp with time zone,
  liberado_por uuid,
  centros text[] default '{}'::text[] not null,
  constraint perfis_papel_check CHECK ((papel = ANY (ARRAY['admin'::text, 'gestor'::text, 'engenharia'::text, 'pcp'::text, 'consulta'::text, 'manutencao'::text]))),
  constraint perfis_pkey PRIMARY KEY (id)
);
alter table public.perfis enable row level security;
create table public.push_inscricao (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  usuario_id uuid not null,
  tema text not null,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  aparelho text,
  criado_em timestamp with time zone default now() not null,
  ultimo_envio timestamp with time zone,
  falhas integer default 0 not null,
  constraint push_inscricao_tema_check CHECK ((tema = 'manutencao.chamado_novo'::text)),
  constraint push_inscricao_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX push_inscricao_unica ON public.push_inscricao USING btree (endpoint, tema);
CREATE INDEX push_inscricao_por_tema ON public.push_inscricao USING btree (empresa_id, tema);
alter table public.push_inscricao enable row level security;
create table public.reuniao_acao (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  o_que text not null,
  setor text not null,
  responsavel text not null,
  prazo date not null,
  prazo_inicial date,
  situacao text default 'aberta'::text not null,
  origem text default 'diaria'::text not null,
  contexto text,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  concluida_em timestamp with time zone,
  nota_fechamento text,
  motivo_reabertura text,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint reuniao_acao_o_que_check CHECK (((length(btrim(o_que)) > 0) AND (length(o_que) <= 500))),
  constraint reuniao_acao_origem_check CHECK ((origem = ANY (ARRAY['diaria'::text, 'semanal'::text, 'manutencao'::text]))),
  constraint reuniao_acao_responsavel_check CHECK ((length(btrim(responsavel)) > 0)),
  constraint reuniao_acao_setor_check CHECK ((length(btrim(setor)) > 0)),
  constraint reuniao_acao_situacao_check CHECK ((situacao = ANY (ARRAY['aberta'::text, 'feita'::text, 'cancelada'::text]))),
  constraint reuniao_acao_pkey PRIMARY KEY (id)
);
CREATE INDEX reuniao_acao_abertas ON public.reuniao_acao USING btree (empresa_id, situacao, prazo);
CREATE INDEX reuniao_acao_fechadas ON public.reuniao_acao USING btree (empresa_id, concluida_em DESC);
alter table public.reuniao_acao enable row level security;
create table public.reuniao_acao_evento (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  acao_id uuid not null,
  quando timestamp with time zone default now() not null,
  tipo text not null,
  nota text,
  prazo_de date,
  prazo_para date,
  por uuid,
  constraint reuniao_acao_evento_tipo_check CHECK ((tipo = ANY (ARRAY['criada'::text, 'feita'::text, 'cancelada'::text, 'reaberta'::text, 'prazo'::text]))),
  constraint reuniao_acao_evento_pkey PRIMARY KEY (id)
);
CREATE INDEX reuniao_acao_evento_acao ON public.reuniao_acao_evento USING btree (acao_id, quando);
alter table public.reuniao_acao_evento enable row level security;
create table public.setor (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  nome text not null,
  ativo boolean default true not null,
  criado_em timestamp with time zone default now() not null,
  responsavel_id uuid,
  constraint setor_nome_check CHECK ((length(btrim(nome)) > 0)),
  constraint setor_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX setor_nome_unico ON public.setor USING btree (empresa_id, lower(btrim(nome)));
alter table public.setor enable row level security;
create table public.tarefa_pessoal (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  usuario_id uuid not null,
  titulo text not null,
  nota text,
  data date,
  feita_em timestamp with time zone,
  origem_tabela text,
  origem_id text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  constraint tarefa_pessoal_titulo_check CHECK ((length(btrim(titulo)) > 0)),
  constraint tarefa_pessoal_pkey PRIMARY KEY (id)
);
CREATE INDEX tarefa_pessoal_dono_idx ON public.tarefa_pessoal USING btree (usuario_id, data);
alter table public.tarefa_pessoal enable row level security;

-- chaves estrangeiras
alter table public.aviso add constraint aviso_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.aviso add constraint aviso_para_usuario_fkey FOREIGN KEY (para_usuario) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.aviso_leitura add constraint aviso_leitura_aviso_id_fkey FOREIGN KEY (aviso_id) REFERENCES aviso(id) ON DELETE CASCADE;
alter table public.aviso_leitura add constraint aviso_leitura_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.grupo_acesso add constraint grupo_acesso_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.grupo_permissao add constraint grupo_permissao_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.grupo_permissao add constraint grupo_permissao_grupo_id_fkey FOREIGN KEY (grupo_id) REFERENCES grupo_acesso(id) ON DELETE CASCADE;
alter table public.manutencao_anexo add constraint manutencao_anexo_chamado_id_fkey FOREIGN KEY (chamado_id) REFERENCES manutencao_chamados(id) ON DELETE CASCADE;
alter table public.manutencao_anexo add constraint manutencao_anexo_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.manutencao_anexo add constraint manutencao_anexo_enviado_por_fkey FOREIGN KEY (enviado_por) REFERENCES auth.users(id);
alter table public.manutencao_chamados add constraint manutencao_chamados_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.manutencao_chamados add constraint manutencao_chamados_fechado_por_fkey FOREIGN KEY (fechado_por) REFERENCES auth.users(id);
alter table public.manutencao_chamados add constraint manutencao_chamados_plano_id_fkey FOREIGN KEY (plano_id) REFERENCES manutencao_plano(id) ON DELETE SET NULL;
alter table public.manutencao_chamados add constraint manutencao_chamados_solicitante_usuario_fkey FOREIGN KEY (solicitante_usuario) REFERENCES perfis(id) ON DELETE SET NULL;
alter table public.manutencao_equipamento add constraint manutencao_equipamento_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.manutencao_horimetro add constraint manutencao_horimetro_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.manutencao_horimetro add constraint manutencao_horimetro_registrado_por_fkey FOREIGN KEY (registrado_por) REFERENCES auth.users(id);
alter table public.manutencao_parada add constraint manutencao_parada_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.manutencao_parada_item add constraint manutencao_parada_item_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.manutencao_parada_item add constraint manutencao_parada_item_parada_id_fkey FOREIGN KEY (parada_id) REFERENCES manutencao_parada(id) ON DELETE CASCADE;
alter table public.manutencao_plano add constraint manutencao_plano_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.manutencao_reuniao_ata add constraint manutencao_reuniao_ata_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.manutencao_reuniao_ata add constraint manutencao_reuniao_ata_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.manutencao_tecnico add constraint manutencao_tecnico_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.manutencao_tecnico add constraint manutencao_tecnico_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.nr_anexo add constraint nr_anexo_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_anexo add constraint nr_anexo_enviado_por_fkey FOREIGN KEY (enviado_por) REFERENCES auth.users(id);
alter table public.nr_cronograma add constraint nr_cronograma_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_documento add constraint nr_documento_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.nr_documento add constraint nr_documento_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_equipamento add constraint nr_equipamento_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_equipamento add constraint nr_equipamento_local_id_fkey FOREIGN KEY (local_id) REFERENCES nr_local(id) ON DELETE SET NULL;
alter table public.nr_equipamento add constraint nr_equipamento_manutencao_equipamento_id_fkey FOREIGN KEY (manutencao_equipamento_id) REFERENCES manutencao_equipamento(id) ON DELETE SET NULL;
alter table public.nr_etapa_proposta add constraint nr_etapa_proposta_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.nr_etapa_proposta add constraint nr_etapa_proposta_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_etapa_proposta add constraint nr_etapa_proposta_proposta_id_fkey FOREIGN KEY (proposta_id) REFERENCES nr_proposta(id) ON DELETE CASCADE;
alter table public.nr_fornecedor add constraint nr_fornecedor_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_historico add constraint nr_historico_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_historico add constraint nr_historico_quem_fkey FOREIGN KEY (quem) REFERENCES auth.users(id);
alter table public.nr_investimento add constraint nr_investimento_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.nr_investimento add constraint nr_investimento_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_investimento add constraint nr_investimento_proposta_id_fkey FOREIGN KEY (proposta_id) REFERENCES nr_proposta(id) ON DELETE SET NULL;
alter table public.nr_local add constraint nr_local_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_obrigacao_legal add constraint nr_obrigacao_legal_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.nr_obrigacao_legal add constraint nr_obrigacao_legal_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_pendencia add constraint nr_pendencia_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.nr_pendencia add constraint nr_pendencia_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_pendencia add constraint nr_pendencia_equipamento_id_fkey FOREIGN KEY (equipamento_id) REFERENCES nr_equipamento(id) ON DELETE SET NULL;
alter table public.nr_pendencia add constraint nr_pendencia_local_id_fkey FOREIGN KEY (local_id) REFERENCES nr_local(id) ON DELETE SET NULL;
alter table public.nr_pendencia_etapa add constraint nr_pendencia_etapa_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.nr_pendencia_etapa add constraint nr_pendencia_etapa_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_pendencia_etapa add constraint nr_pendencia_etapa_pendencia_id_fkey FOREIGN KEY (pendencia_id) REFERENCES nr_pendencia(id) ON DELETE CASCADE;
alter table public.nr_proposta add constraint nr_proposta_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.nr_proposta add constraint nr_proposta_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_proposta add constraint nr_proposta_equipamento_id_fkey FOREIGN KEY (equipamento_id) REFERENCES nr_equipamento(id) ON DELETE SET NULL;
alter table public.nr_proposta add constraint nr_proposta_fornecedor_id_fkey FOREIGN KEY (fornecedor_id) REFERENCES nr_fornecedor(id) ON DELETE SET NULL;
alter table public.nr_proposta_pendencia add constraint nr_proposta_pendencia_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.nr_proposta_pendencia add constraint nr_proposta_pendencia_pendencia_id_fkey FOREIGN KEY (pendencia_id) REFERENCES nr_pendencia(id) ON DELETE CASCADE;
alter table public.nr_proposta_pendencia add constraint nr_proposta_pendencia_proposta_id_fkey FOREIGN KEY (proposta_id) REFERENCES nr_proposta(id) ON DELETE CASCADE;
alter table public.perfis add constraint perfis_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id);
alter table public.perfis add constraint perfis_grupo_id_fkey FOREIGN KEY (grupo_id) REFERENCES grupo_acesso(id) ON DELETE RESTRICT;
alter table public.perfis add constraint perfis_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.perfis add constraint perfis_liberado_por_fkey FOREIGN KEY (liberado_por) REFERENCES auth.users(id);
alter table public.push_inscricao add constraint push_inscricao_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.push_inscricao add constraint push_inscricao_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.reuniao_acao add constraint reuniao_acao_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.reuniao_acao add constraint reuniao_acao_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.reuniao_acao add constraint reuniao_acao_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.reuniao_acao_evento add constraint reuniao_acao_evento_acao_id_fkey FOREIGN KEY (acao_id) REFERENCES reuniao_acao(id) ON DELETE CASCADE;
alter table public.reuniao_acao_evento add constraint reuniao_acao_evento_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.reuniao_acao_evento add constraint reuniao_acao_evento_por_fkey FOREIGN KEY (por) REFERENCES auth.users(id);
alter table public.setor add constraint setor_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.setor add constraint setor_responsavel_id_fkey FOREIGN KEY (responsavel_id) REFERENCES auth.users(id);
alter table public.tarefa_pessoal add constraint tarefa_pessoal_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE;
alter table public.tarefa_pessoal add constraint tarefa_pessoal_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- funções
CREATE OR REPLACE FUNCTION public.papel_atual()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select papel from public.perfis where id = auth.uid() and liberado
$function$;
CREATE OR REPLACE FUNCTION public.set_empresa_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.empresa_id is null then
    new.empresa_id := public.empresa_atual();
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.registrar_auditoria()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare reg_id uuid; emp uuid;
begin
  reg_id := coalesce(new.id, old.id);
  emp := coalesce(new.empresa_id, old.empresa_id);
  insert into public.audit_log(empresa_id, usuario, tabela, registro_id, acao, dados_antes, dados_depois)
  values (emp, auth.uid(), tg_table_name, reg_id, tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $function$;
CREATE OR REPLACE FUNCTION public.set_atualizado_em()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.atualizado_em := now();
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.grupo_do_usuario()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select grupo_id from public.perfis where id = auth.uid();
$function$;
CREATE OR REPLACE FUNCTION public.empresa_atual()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select empresa_id from public.perfis where id = auth.uid() and liberado
$function$;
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
CREATE OR REPLACE FUNCTION public.chave_setor(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select nullif(
    upper(
      translate(
        regexp_replace(btrim(coalesce(t, '')), '\s+', ' ', 'g'),
        'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
        'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'
      )
    ),
    ''
  );
$function$;
CREATE OR REPLACE FUNCTION public.avisar_mudanca_de_chamado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_titulo text;
  v_tipo text;
begin
  v_tipo := 'manutencao.' || coalesce(new.estado, 'mudou');

  v_titulo := case new.estado
    when 'concluido' then 'Chamado concluído'
    when 'em_andamento' then 'Chamado em andamento'
    when 'aguardando_peca' then 'Chamado aguardando peça'
    when 'aberto' then 'Chamado reaberto'
    else 'Chamado atualizado'
  end;

  insert into public.aviso (
    empresa_id, para_usuario, para_setor, tipo, titulo, texto, caminho,
    origem_tabela, origem_id
  )
  values (
    new.empresa_id,
    new.solicitante_usuario,
    public.chave_setor(new.setor),
    v_tipo,
    v_titulo,
    -- O texto diz o QUE, não o estado: "a bomba da IN-03, na Produção".
    coalesce(nullif(btrim(new.descricao), ''), 'sem descrição')
      || coalesce(' · ' || nullif(btrim(new.local), ''), ''),
    '/manutencao',
    'manutencao_chamados',
    new.id::text
  );

  return new;
end;
$function$;
CREATE OR REPLACE FUNCTION public.acesso_editar(p_recurso text, p_papeis text[])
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
         and editar
    )
    else false
  end;
$function$;
CREATE OR REPLACE FUNCTION public.reuniao_acao_registrar()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if tg_op = 'INSERT' then
    new.prazo_inicial := coalesce(new.prazo_inicial, new.prazo);
    new.criado_por := coalesce(new.criado_por, auth.uid());
    if new.situacao <> 'aberta' then
      new.concluida_em := coalesce(new.concluida_em, now());
    else
      new.concluida_em := null;
    end if;
    return new;
  end if;

  -- UPDATE. O combinado só muda no dia em que a ação nasceu.
  if new.prazo is distinct from old.prazo then
    if (old.criado_em at time zone 'America/Sao_Paulo')::date = v_hoje then
      new.prazo_inicial := new.prazo;
    else
      new.prazo_inicial := old.prazo_inicial;
    end if;
  else
    new.prazo_inicial := old.prazo_inicial;
  end if;
  -- Quem criou e quando não mudam.
  new.criado_em := old.criado_em;
  new.criado_por := old.criado_por;

  if new.situacao is distinct from old.situacao then
    if new.situacao = 'aberta' then
      new.concluida_em := null;
    else
      new.concluida_em := now();
    end if;
  else
    new.concluida_em := old.concluida_em;
  end if;
  new.atualizado_em := now();
  new.atualizado_por := coalesce(auth.uid(), new.atualizado_por);
  return new;
end;
$function$;
CREATE OR REPLACE FUNCTION public.reuniao_acao_ve(p_origem text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.acesso_ver('dw.reuniao', array[]::text[])
      or public.acesso_editar('dw.reuniao', array[]::text[])
      or public.acesso_ver('eficiencia.reunioes', array[]::text[])
      or public.acesso_editar('eficiencia.reunioes', array[]::text[])
      or (p_origem = 'manutencao' and (
            public.acesso_ver('manutencao.painel', array['admin', 'gestor'])
         or public.acesso_editar('manutencao.painel', array['admin', 'gestor'])));
$function$;
CREATE OR REPLACE FUNCTION public.reuniao_acao_evento_gravar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    insert into public.reuniao_acao_evento (empresa_id, acao_id, tipo, nota, prazo_para, por)
    values (new.empresa_id, new.id, 'criada', new.contexto, new.prazo, auth.uid());
    if new.situacao <> 'aberta' then
      insert into public.reuniao_acao_evento (empresa_id, acao_id, tipo, nota, por)
      values (new.empresa_id, new.id, new.situacao, new.nota_fechamento, auth.uid());
    end if;
    return null;
  end if;

  if new.situacao is distinct from old.situacao then
    insert into public.reuniao_acao_evento (empresa_id, acao_id, tipo, nota, por)
    values (
      new.empresa_id, new.id,
      case when new.situacao = 'aberta' then 'reaberta' else new.situacao end,
      case when new.situacao = 'aberta' then new.motivo_reabertura else new.nota_fechamento end,
      auth.uid()
    );
  end if;
  if new.prazo is distinct from old.prazo then
    insert into public.reuniao_acao_evento (empresa_id, acao_id, tipo, prazo_de, prazo_para, por)
    values (new.empresa_id, new.id, 'prazo', old.prazo, new.prazo, auth.uid());
  end if;
  return null;
end;
$function$;
CREATE OR REPLACE FUNCTION public.reuniao_acao_edita(p_origem text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.acesso_editar('dw.reuniao', array[]::text[])
      or public.acesso_editar('eficiencia.reunioes', array[]::text[])
      or (p_origem = 'manutencao' and public.acesso_editar('manutencao.painel', array['admin', 'gestor']));
$function$;

-- gatilhos
CREATE TRIGGER set_empresa_manutencao_chamados BEFORE INSERT ON public.manutencao_chamados FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER auditoria_manutencao_chamados AFTER INSERT OR DELETE OR UPDATE ON public.manutencao_chamados FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER set_empresa_id_manutencao_plano BEFORE INSERT ON public.manutencao_plano FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_manutencao_horimetro BEFORE INSERT ON public.manutencao_horimetro FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_parada BEFORE INSERT ON public.manutencao_parada FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_parada_item BEFORE INSERT ON public.manutencao_parada_item FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_tecnico BEFORE INSERT ON public.manutencao_tecnico FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_equipamento BEFORE INSERT ON public.manutencao_equipamento FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_grupo BEFORE INSERT ON public.grupo_acesso FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_grupo_permissao BEFORE INSERT ON public.grupo_permissao FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_setor BEFORE INSERT ON public.setor FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER avisar_chamado_mudou AFTER UPDATE ON public.manutencao_chamados FOR EACH ROW WHEN ((old.estado IS DISTINCT FROM new.estado)) EXECUTE FUNCTION avisar_mudanca_de_chamado();
CREATE TRIGGER set_empresa_tarefa_pessoal BEFORE INSERT ON public.tarefa_pessoal FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER tarefa_pessoal_atualizada BEFORE UPDATE ON public.tarefa_pessoal FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();
CREATE TRIGGER set_empresa_manutencao_reuniao_ata BEFORE INSERT ON public.manutencao_reuniao_ata FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_local_empresa BEFORE INSERT ON public.nr_local FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_fornecedor_empresa BEFORE INSERT ON public.nr_fornecedor FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_equipamento_empresa BEFORE INSERT ON public.nr_equipamento FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_pendencia_empresa BEFORE INSERT ON public.nr_pendencia FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_proposta_empresa BEFORE INSERT ON public.nr_proposta FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_proposta_pendencia_empresa BEFORE INSERT ON public.nr_proposta_pendencia FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_etapa_proposta_empresa BEFORE INSERT ON public.nr_etapa_proposta FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_investimento_empresa BEFORE INSERT ON public.nr_investimento FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_obrigacao_legal_empresa BEFORE INSERT ON public.nr_obrigacao_legal FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_documento_empresa BEFORE INSERT ON public.nr_documento FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_historico_empresa BEFORE INSERT ON public.nr_historico FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_cronograma_empresa BEFORE INSERT ON public.nr_cronograma FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER auditoria_grupo_acesso AFTER INSERT OR DELETE OR UPDATE ON public.grupo_acesso FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER auditoria_grupo_permissao AFTER INSERT OR DELETE OR UPDATE ON public.grupo_permissao FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER auditoria_perfis AFTER INSERT OR DELETE OR UPDATE ON public.perfis FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER set_empresa_reuniao_acao BEFORE INSERT ON public.reuniao_acao FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER reuniao_acao_carimbar BEFORE INSERT OR UPDATE ON public.reuniao_acao FOR EACH ROW EXECUTE FUNCTION reuniao_acao_registrar();
CREATE TRIGGER reuniao_acao_historico AFTER INSERT OR UPDATE ON public.reuniao_acao FOR EACH ROW EXECUTE FUNCTION reuniao_acao_evento_gravar();
CREATE TRIGGER nr_anexo_empresa BEFORE INSERT ON public.nr_anexo FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER nr_pendencia_etapa_empresa BEFORE INSERT ON public.nr_pendencia_etapa FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER manutencao_anexo_empresa BEFORE INSERT ON public.manutencao_anexo FOR EACH ROW EXECUTE FUNCTION set_empresa_id();

-- políticas
create policy "perfis_self" on public.perfis as PERMISSIVE for SELECT to authenticated using (((id = auth.uid()) OR ((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text))));
create policy "perfis_admin_write" on public.perfis as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "parada_escrever_ins" on public.manutencao_parada as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.parada'::text, ARRAY['gestor'::text]) AS acesso_editar)));
create policy "parada_escrever_upd" on public.manutencao_parada as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.parada'::text, ARRAY['gestor'::text]) AS acesso_editar)));
create policy "grupo_permissao_ler" on public.grupo_permissao as PERMISSIVE for SELECT to authenticated using ((empresa_id = ( SELECT empresa_atual() AS empresa_atual)));
create policy "grupo_escrever" on public.grupo_acesso as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "grupo_permissao_escrever" on public.grupo_permissao as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "manutencao_chamados_do_solicitante" on public.manutencao_chamados as PERMISSIVE for SELECT to authenticated using (((empresa_id = empresa_atual()) AND ((solicitante_usuario = auth.uid()) OR ((setor IS NOT NULL) AND (setor = ( SELECT p.setor
   FROM perfis p
  WHERE (p.id = auth.uid())))))));
create policy "parada_item_ler" on public.manutencao_parada_item as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.parada'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_ver) OR ( SELECT acesso_editar('manutencao.parada'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar))));
create policy "tecnico_ler" on public.manutencao_tecnico as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.cadastros'::text, ARRAY['gestor'::text]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_ver) OR ( SELECT acesso_editar('manutencao.cadastros'::text, ARRAY['gestor'::text]) AS acesso_editar))));
create policy "manutencao_horimetro_ler" on public.manutencao_horimetro as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.plano'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_ver) OR ( SELECT acesso_editar('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar))));
create policy "tarefa_pessoal_criar" on public.tarefa_pessoal as PERMISSIVE for INSERT to authenticated with check ((usuario_id = auth.uid()));
create policy "aviso_meu" on public.aviso as PERMISSIVE for SELECT to authenticated using (((empresa_id = empresa_atual()) AND ((para_usuario = auth.uid()) OR ((para_setor IS NOT NULL) AND (para_setor = chave_setor(( SELECT p.setor
   FROM perfis p
  WHERE (p.id = auth.uid()))))))));
create policy "aviso_leitura_minha_ler" on public.aviso_leitura as PERMISSIVE for SELECT to authenticated using ((usuario_id = auth.uid()));
create policy "aviso_leitura_minha_marcar" on public.aviso_leitura as PERMISSIVE for INSERT to authenticated with check ((usuario_id = auth.uid()));
create policy "aviso_leitura_minha_desfazer" on public.aviso_leitura as PERMISSIVE for DELETE to authenticated using ((usuario_id = auth.uid()));
create policy "tarefa_pessoal_ler" on public.tarefa_pessoal as PERMISSIVE for SELECT to authenticated using ((usuario_id = auth.uid()));
create policy "tarefa_pessoal_mudar" on public.tarefa_pessoal as PERMISSIVE for UPDATE to authenticated using ((usuario_id = auth.uid())) with check ((usuario_id = auth.uid()));
create policy "tarefa_pessoal_apagar" on public.tarefa_pessoal as PERMISSIVE for DELETE to authenticated using ((usuario_id = auth.uid()));
create policy "push_inscricao_minhas" on public.push_inscricao as PERMISSIVE for SELECT to authenticated using ((usuario_id = auth.uid()));
create policy "push_inscricao_apagar_minhas" on public.push_inscricao as PERMISSIVE for DELETE to authenticated using ((usuario_id = auth.uid()));
create policy "reuniao_acao_evento_ler" on public.reuniao_acao_evento as PERMISSIVE for SELECT to authenticated using (((empresa_id = empresa_atual()) AND (EXISTS ( SELECT 1
   FROM reuniao_acao a
  WHERE (a.id = reuniao_acao_evento.acao_id)))));
create policy "empresas_select" on public.empresas as PERMISSIVE for SELECT to authenticated using ((id = ( SELECT empresa_atual() AS empresa_atual)));
create policy "manutencao_plano_ler" on public.manutencao_plano as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.plano'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_ver) OR ( SELECT acesso_editar('manutencao.plano'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar))));
create policy "manutencao_chamados_exclusao" on public.manutencao_chamados as PERMISSIVE for DELETE to public using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "setor_ler" on public.setor as PERMISSIVE for SELECT to authenticated using ((empresa_id = ( SELECT empresa_atual() AS empresa_atual)));
create policy "setor_escrever" on public.setor as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "manutencao_chamados_leitura" on public.manutencao_chamados as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_ver('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_ver)));
create policy "manutencao_chamados_insercao" on public.manutencao_chamados as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.tecnico'::text, ARRAY['gestor'::text]) AS acesso_editar)));
create policy "manutencao_chamados_atualizacao" on public.manutencao_chamados as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar)));
create policy "manutencao_horimetro_escrever_ins" on public.manutencao_horimetro as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar)));
create policy "manutencao_horimetro_escrever_upd" on public.manutencao_horimetro as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar)));
create policy "manutencao_horimetro_escrever_del" on public.manutencao_horimetro as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar)));
create policy "manutencao_plano_escrever_ins" on public.manutencao_plano as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.plano'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar)));
create policy "manutencao_plano_escrever_upd" on public.manutencao_plano as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.plano'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar)));
create policy "manutencao_plano_escrever_del" on public.manutencao_plano as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.plano'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar)));
create policy "parada_ler" on public.manutencao_parada as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.parada'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_ver) OR ( SELECT acesso_editar('manutencao.parada'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar))));
create policy "parada_escrever_del" on public.manutencao_parada as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.parada'::text, ARRAY['gestor'::text]) AS acesso_editar)));
create policy "parada_item_escrever_ins" on public.manutencao_parada_item as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.parada'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar)));
create policy "parada_item_escrever_upd" on public.manutencao_parada_item as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.parada'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar)));
create policy "parada_item_escrever_del" on public.manutencao_parada_item as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.parada'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_editar)));
create policy "tecnico_escrever_ins" on public.manutencao_tecnico as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.cadastros'::text, ARRAY['gestor'::text]) AS acesso_editar)));
create policy "tecnico_escrever_upd" on public.manutencao_tecnico as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.cadastros'::text, ARRAY['gestor'::text]) AS acesso_editar)));
create policy "tecnico_escrever_del" on public.manutencao_tecnico as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.cadastros'::text, ARRAY['gestor'::text]) AS acesso_editar)));
create policy "equipamento_escrever_ins" on public.manutencao_equipamento as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.cadastros'::text, ARRAY['gestor'::text]) AS acesso_editar)));
create policy "equipamento_escrever_upd" on public.manutencao_equipamento as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.cadastros'::text, ARRAY['gestor'::text]) AS acesso_editar)));
create policy "equipamento_escrever_del" on public.manutencao_equipamento as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.cadastros'::text, ARRAY['gestor'::text]) AS acesso_editar)));
create policy "grupo_ler" on public.grupo_acesso as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_ver('admin.usuarios'::text, ARRAY[]::text[]) AS acesso_ver)));
create policy "manutencao_reuniao_ata_ler" on public.manutencao_reuniao_ata as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.painel'::text, ARRAY['admin'::text, 'gestor'::text]) AS acesso_ver) OR ( SELECT acesso_editar('manutencao.painel'::text, ARRAY['admin'::text, 'gestor'::text]) AS acesso_editar))));
create policy "manutencao_reuniao_ata_inserir" on public.manutencao_reuniao_ata as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.painel'::text, ARRAY['admin'::text, 'gestor'::text]) AS acesso_editar)));
create policy "manutencao_reuniao_ata_atualizar" on public.manutencao_reuniao_ata as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.painel'::text, ARRAY['admin'::text, 'gestor'::text]) AS acesso_editar)));
create policy "nr_local_ler" on public.nr_local as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_local_gravar" on public.nr_local as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_local_mudar" on public.nr_local as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_fornecedor_ler" on public.nr_fornecedor as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_fornecedor_gravar" on public.nr_fornecedor as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_fornecedor_mudar" on public.nr_fornecedor as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "reuniao_acao_inserir" on public.reuniao_acao as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND reuniao_acao_edita(origem)));
create policy "nr_equipamento_ler" on public.nr_equipamento as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_equipamento_gravar" on public.nr_equipamento as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_equipamento_mudar" on public.nr_equipamento as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_pendencia_ler" on public.nr_pendencia as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_pendencia_gravar" on public.nr_pendencia as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_pendencia_mudar" on public.nr_pendencia as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_proposta_ler" on public.nr_proposta as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_proposta_gravar" on public.nr_proposta as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_proposta_mudar" on public.nr_proposta as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_proposta_pendencia_ler" on public.nr_proposta_pendencia as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_proposta_pendencia_gravar" on public.nr_proposta_pendencia as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_etapa_proposta_ler" on public.nr_etapa_proposta as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_etapa_proposta_gravar" on public.nr_etapa_proposta as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_investimento_ler" on public.nr_investimento as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_investimento_gravar" on public.nr_investimento as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_documento_gravar" on public.nr_documento as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_investimento_mudar" on public.nr_investimento as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_obrigacao_legal_ler" on public.nr_obrigacao_legal as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_obrigacao_legal_gravar" on public.nr_obrigacao_legal as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_obrigacao_legal_mudar" on public.nr_obrigacao_legal as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_documento_ler" on public.nr_documento as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_documento_mudar" on public.nr_documento as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_historico_ler" on public.nr_historico as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_historico_gravar" on public.nr_historico as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "audit_select" on public.audit_log as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('admin.auditoria'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "reuniao_acao_ler" on public.reuniao_acao as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND reuniao_acao_ve(origem)));
create policy "equipamento_ler" on public.manutencao_equipamento as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.cadastros'::text, ARRAY['gestor'::text]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.plano'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.parada'::text, ARRAY['gestor'::text, 'manutencao'::text]) AS acesso_ver) OR ( SELECT acesso_editar('manutencao.cadastros'::text, ARRAY['gestor'::text]) AS acesso_editar) OR ( SELECT acesso_editar('qualidade.auditorias'::text, ARRAY[]::text[]) AS acesso_editar))));
create policy "reuniao_acao_atualizar" on public.reuniao_acao as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND reuniao_acao_edita(origem))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND reuniao_acao_edita(origem)));
create policy "nr_anexo_ler" on public.nr_anexo as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_anexo_gravar" on public.nr_anexo as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_anexo_apagar" on public.nr_anexo as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_pendencia_etapa_ler" on public.nr_pendencia_etapa as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "nr_pendencia_etapa_gravar" on public.nr_pendencia_etapa as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_pendencia_etapa_mudar" on public.nr_pendencia_etapa as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "nr_cronograma_ler" on public.nr_cronograma as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('manutencao.nr'::text, ARRAY['coordenador'::text, 'manutencao'::text, 'tecnico_seguranca'::text]) AS acesso_ver) OR ( SELECT acesso_ver('manutencao.nrResumo'::text, ARRAY['diretoria'::text]) AS acesso_ver))));
create policy "nr_cronograma_escrever" on public.nr_cronograma as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY['coordenador'::text, 'manutencao'::text, 'tecnico_seguranca'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY['coordenador'::text, 'manutencao'::text, 'tecnico_seguranca'::text]) AS acesso_editar)));
create policy "manutencao_anexo_ler" on public.manutencao_anexo as PERMISSIVE for SELECT to authenticated using (((empresa_id = empresa_atual()) AND (acesso_ver('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) OR acesso_ver('manutencao.painel'::text, ARRAY['gestor'::text]) OR (EXISTS ( SELECT 1
   FROM manutencao_chamados c
  WHERE ((c.id = manutencao_anexo.chamado_id) AND (c.solicitante_usuario = auth.uid())))))));
create policy "manutencao_anexo_gravar" on public.manutencao_anexo as PERMISSIVE for INSERT to authenticated with check (((empresa_id = empresa_atual()) AND (acesso_ver('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text]) OR (EXISTS ( SELECT 1
   FROM manutencao_chamados c
  WHERE ((c.id = manutencao_anexo.chamado_id) AND (c.solicitante_usuario = auth.uid())))))));
create policy "manutencao_anexo_apagar" on public.manutencao_anexo as PERMISSIVE for DELETE to authenticated using (((empresa_id = empresa_atual()) AND acesso_editar('manutencao.tecnico'::text, ARRAY['gestor'::text, 'manutencao'::text])));
create policy "nr_pendencia_etapa_apagar" on public.nr_pendencia_etapa as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('manutencao.nr'::text, ARRAY[]::text[]) AS acesso_editar)));

-- views

-- permissões (o Supabase dá acesso total por padrão; aqui fica só o que a plataforma concede)
revoke all on table public.audit_log from anon, authenticated;
grant select on table public.audit_log to authenticated;
grant select on table public.audit_log to service_role;
revoke all on table public.aviso from anon, authenticated;
grant select on table public.aviso to authenticated;
grant delete, insert, select, update on table public.aviso to service_role;
revoke all on table public.aviso_leitura from anon, authenticated;
grant delete, insert, select on table public.aviso_leitura to authenticated;
grant delete, insert, select, update on table public.aviso_leitura to service_role;
revoke all on table public.empresas from anon, authenticated;
grant select on table public.empresas to authenticated;
grant select on table public.empresas to service_role;
revoke all on table public.grupo_acesso from anon, authenticated;
grant delete, insert, select, update on table public.grupo_acesso to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.grupo_acesso to service_role;
revoke all on table public.grupo_permissao from anon, authenticated;
grant delete, insert, select, update on table public.grupo_permissao to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.grupo_permissao to service_role;
revoke all on table public.manutencao_anexo from anon, authenticated;
grant delete, insert, select on table public.manutencao_anexo to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.manutencao_anexo to service_role;
revoke all on table public.manutencao_chamados from anon, authenticated;
grant delete, insert, select, update on table public.manutencao_chamados to authenticated;
grant delete, insert, select, update on table public.manutencao_chamados to service_role;
revoke all on table public.manutencao_equipamento from anon, authenticated;
grant insert, select, update on table public.manutencao_equipamento to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.manutencao_equipamento to service_role;
revoke all on table public.manutencao_horimetro from anon, authenticated;
grant delete, insert, select, update on table public.manutencao_horimetro to authenticated;
grant delete, insert, select, update on table public.manutencao_horimetro to service_role;
revoke all on table public.manutencao_parada from anon, authenticated;
grant delete, insert, select, update on table public.manutencao_parada to authenticated;
grant delete, insert, select, update on table public.manutencao_parada to service_role;
revoke all on table public.manutencao_parada_item from anon, authenticated;
grant delete, insert, select, update on table public.manutencao_parada_item to authenticated;
grant delete, insert, select, update on table public.manutencao_parada_item to service_role;
revoke all on table public.manutencao_plano from anon, authenticated;
grant delete, insert, select, update on table public.manutencao_plano to authenticated;
grant delete, insert, select, update on table public.manutencao_plano to service_role;
revoke all on table public.manutencao_reuniao_ata from anon, authenticated;
grant insert, select, update on table public.manutencao_reuniao_ata to authenticated;
grant delete, insert, select, update on table public.manutencao_reuniao_ata to service_role;
revoke all on table public.manutencao_tecnico from anon, authenticated;
grant delete, insert, select, update on table public.manutencao_tecnico to authenticated;
grant delete, insert, select, update on table public.manutencao_tecnico to service_role;
revoke all on table public.nr_anexo from anon, authenticated;
grant delete, insert, select on table public.nr_anexo to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_anexo to service_role;
revoke all on table public.nr_cronograma from anon, authenticated;
grant delete, insert, select, update on table public.nr_cronograma to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_cronograma to service_role;
revoke all on table public.nr_documento from anon, authenticated;
grant insert, select, update on table public.nr_documento to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_documento to service_role;
revoke all on table public.nr_equipamento from anon, authenticated;
grant insert, select, update on table public.nr_equipamento to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_equipamento to service_role;
revoke all on table public.nr_etapa_proposta from anon, authenticated;
grant insert, select on table public.nr_etapa_proposta to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_etapa_proposta to service_role;
revoke all on table public.nr_fornecedor from anon, authenticated;
grant insert, select, update on table public.nr_fornecedor to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_fornecedor to service_role;
revoke all on table public.nr_historico from anon, authenticated;
grant insert, select on table public.nr_historico to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_historico to service_role;
revoke all on table public.nr_investimento from anon, authenticated;
grant insert, select, update on table public.nr_investimento to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_investimento to service_role;
revoke all on table public.nr_local from anon, authenticated;
grant insert, select, update on table public.nr_local to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_local to service_role;
revoke all on table public.nr_obrigacao_legal from anon, authenticated;
grant insert, select, update on table public.nr_obrigacao_legal to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_obrigacao_legal to service_role;
revoke all on table public.nr_pendencia from anon, authenticated;
grant insert, select, update on table public.nr_pendencia to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_pendencia to service_role;
revoke all on table public.nr_pendencia_etapa from anon, authenticated;
grant delete, insert, select, update on table public.nr_pendencia_etapa to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_pendencia_etapa to service_role;
revoke all on table public.nr_proposta from anon, authenticated;
grant insert, select, update on table public.nr_proposta to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_proposta to service_role;
revoke all on table public.nr_proposta_pendencia from anon, authenticated;
grant insert, select on table public.nr_proposta_pendencia to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.nr_proposta_pendencia to service_role;
revoke all on table public.perfis from anon, authenticated;
grant delete, insert, select, update on table public.perfis to authenticated;
grant delete, insert, select, update on table public.perfis to service_role;
revoke all on table public.push_inscricao from anon, authenticated;
grant delete, select on table public.push_inscricao to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.push_inscricao to service_role;
revoke all on table public.reuniao_acao from anon, authenticated;
grant insert, select, update on table public.reuniao_acao to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.reuniao_acao to service_role;
revoke all on table public.reuniao_acao_evento from anon, authenticated;
grant select on table public.reuniao_acao_evento to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.reuniao_acao_evento to service_role;
revoke all on table public.setor from anon, authenticated;
grant delete, insert, select, update on table public.setor to authenticated;
grant delete, insert, select, update on table public.setor to service_role;
revoke all on table public.tarefa_pessoal from anon, authenticated;
grant delete, insert, select, update on table public.tarefa_pessoal to authenticated;
grant delete, insert, select, update on table public.tarefa_pessoal to service_role;

-- novo usuário do Supabase Auth ganha um perfil (bloqueado até ser liberado)
create or replace function public.handle_novo_usuario()
 returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  insert into public.perfis (id, empresa_id, papel, email, liberado)
  values (new.id, (select id from public.empresas order by criado_em limit 1), 'consulta', new.email, false)
  on conflict (id) do nothing;
  return new;
end $function$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_novo_usuario();

-- arquivos: espaços privados, só leitura na demonstração (sem envio de arquivos por visitantes)
insert into storage.buckets (id, name, public, file_size_limit) values
  ('manutencao-fotos', 'manutencao-fotos', false, 15728640),
  ('nr-anexos', 'nr-anexos', false, 26214400)
on conflict (id) do nothing;
create policy manutencao_fotos_baixar on storage.objects for select to authenticated
  using (bucket_id = 'manutencao-fotos' and (storage.foldername(name))[1] = (select public.empresa_atual())::text);
create policy nr_anexos_baixar on storage.objects for select to authenticated
  using (bucket_id = 'nr-anexos' and (storage.foldername(name))[1] = (select public.empresa_atual())::text);

-- =====================================================================
-- 05-engenharia.sql
-- Tabelas do Laboratório de amostras.
-- Rode depois do 01 a 04. As amostras fictícias são criadas pelo app (src/lib/fabrica/engenharia.ts).
-- =====================================================================
-- tabelas
create table public.projetos_cadastro (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  tipo text not null,
  nome text not null,
  origem text default 'manual'::text not null,
  codigo_erp text,
  ativo boolean default true not null,
  vezes integer default 0 not null,
  ultimo_uso date,
  centro text,
  observacao text,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  constraint projetos_cadastro_origem_check CHECK ((origem = ANY (ARRAY['manual'::text, 'historico'::text, 'erp'::text]))),
  constraint projetos_cadastro_tipo_check CHECK ((tipo = ANY (ARRAY['familia'::text, 'base'::text, 'variante_base'::text, 'geometria'::text, 'ferramenta'::text, 'projetista'::text, 'representante'::text, 'analista'::text, 'marca'::text, 'solicitante'::text, 'motivo_cancelamento'::text]))),
  constraint projetos_cadastro_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_cadastro_unico ON public.projetos_cadastro USING btree (empresa_id, tipo, upper(btrim(nome)));
CREATE INDEX projetos_cadastro_por_tipo ON public.projetos_cadastro USING btree (empresa_id, tipo, ativo, ultimo_uso DESC);
alter table public.projetos_cadastro enable row level security;
create table public.projetos_capacidade (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  dia date,
  projetos integer not null,
  nota text,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint projetos_capacidade_projetos_check CHECK (((projetos >= 0) AND (projetos <= 99))),
  constraint projetos_capacidade_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_capacidade_unica ON public.projetos_capacidade USING btree (empresa_id, dia) NULLS NOT DISTINCT;
alter table public.projetos_capacidade enable row level security;
create table public.projetos_cliente (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  codigo text,
  nome text not null,
  grupo text,
  representante text,
  uf text,
  dias_uteis integer default 5 not null,
  ativo boolean default true not null,
  criado_em timestamp with time zone default now() not null,
  marca text,
  constraint projetos_cliente_dias_uteis_check CHECK (((dias_uteis >= 0) AND (dias_uteis <= 60))),
  constraint projetos_cliente_nome_check CHECK ((length(btrim(nome)) > 0)),
  constraint projetos_cliente_pkey PRIMARY KEY (id),
  constraint projetos_cliente_empresa_nome UNIQUE (empresa_id, nome)
);
CREATE UNIQUE INDEX projetos_cliente_nome_unico ON public.projetos_cliente USING btree (empresa_id, upper(btrim(nome)));
alter table public.projetos_cliente enable row level security;
create table public.projetos_cliente_marca (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  cliente_id uuid not null,
  marca text not null,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  constraint projetos_cliente_marca_marca_check CHECK ((length(btrim(marca)) > 0)),
  constraint projetos_cliente_marca_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_cliente_marca_unica ON public.projetos_cliente_marca USING btree (cliente_id, upper(btrim(marca)));
CREATE INDEX projetos_cliente_marca_por_cliente ON public.projetos_cliente_marca USING btree (empresa_id, cliente_id);
alter table public.projetos_cliente_marca enable row level security;
create table public.projetos_corte_do_dia (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  ficha integer not null,
  versao integer not null,
  seq integer not null,
  dia_calculado date,
  marcado_em timestamp with time zone default now() not null,
  marcado_por uuid,
  repeticao integer,
  constraint projetos_corte_do_dia_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_corte_unico ON public.projetos_corte_do_dia USING btree (empresa_id, ficha, versao, seq, COALESCE(repeticao, 0));
alter table public.projetos_corte_do_dia enable row level security;
create table public.projetos_depara (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  familia text not null,
  geometria text,
  base text,
  observacao text,
  ativo boolean default true not null,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  atualizado_em timestamp with time zone default now() not null,
  constraint projetos_depara_familia_check CHECK ((length(btrim(familia)) > 0)),
  constraint projetos_depara_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_depara_familia ON public.projetos_depara USING btree (empresa_id, familia);
alter table public.projetos_depara enable row level security;
create table public.projetos_depara_geometria (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  depara_id uuid not null,
  geometria text not null,
  criado_em timestamp with time zone default now() not null,
  constraint projetos_depara_geometria_geometria_check CHECK ((length(btrim(geometria)) > 0)),
  constraint projetos_depara_geometria_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_depara_geometria_unica ON public.projetos_depara_geometria USING btree (depara_id, upper(btrim(geometria)));
CREATE INDEX projetos_depara_geometria_por_depara ON public.projetos_depara_geometria USING btree (empresa_id, depara_id);
alter table public.projetos_depara_geometria enable row level security;
create table public.projetos_feriado (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  dia date not null,
  nome text,
  criado_em timestamp with time zone default now() not null,
  constraint projetos_feriado_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_feriado_unico ON public.projetos_feriado USING btree (empresa_id, dia);
alter table public.projetos_feriado enable row level security;
create table public.projetos_ficha (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  ficha integer not null,
  versao integer default 1 not null,
  seq integer default 10 not null,
  entrada_em date default CURRENT_DATE not null,
  entrega_prevista date,
  entrega_manual boolean default false not null,
  cliente text not null,
  cliente_codigo text,
  cliente_grupo text,
  marca text,
  representante text,
  solicitante text,
  canal_venda text,
  motivo text not null,
  produto text not null,
  geometria text,
  familia_base text,
  variante_comercial text not null,
  dp text,
  item text,
  item_meia text,
  qtd_prancheta integer,
  qtd_provas integer,
  tamanho_provas text,
  observacoes text,
  estado text default 'aguardando'::text not null,
  prioridade integer,
  eng_inicio timestamp with time zone,
  eng_fim timestamp with time zone,
  eng_veredito text,
  eng_responsavel text,
  eng_observacao text,
  enviada_em date,
  entregue_a text,
  retorno_em date,
  motivo_situacao text,
  manifestacao text,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  atualizado_em timestamp with time zone default now() not null,
  programada_para date,
  programada_hora text,
  origem text default 'plataforma'::text not null,
  nota_importacao text,
  urgente boolean default false not null,
  comercial_ok_em timestamp with time zone,
  veredito_em timestamp with time zone,
  retorno_eng_em timestamp with time zone,
  retorno_eng_por text,
  data_solicitada date,
  desfecho text,
  item_erp text,
  item_origem text,
  entrega_no_dia boolean default false not null,
  entrega_hora text,
  busca text generated always as (((((((((((((((((((((((((((((((COALESCE((ficha)::text, ''::text) || ' | '::text) || COALESCE((versao)::text, ''::text)) || ' | '::text) || COALESCE((seq)::text, ''::text)) || ' | '::text) || COALESCE(cliente, ''::text)) || ' | '::text) || COALESCE(marca, ''::text)) || ' | '::text) || COALESCE(produto, ''::text)) || ' | '::text) || COALESCE(geometria, ''::text)) || ' | '::text) || COALESCE(variante_comercial, ''::text)) || ' | '::text) || COALESCE(familia_base, ''::text)) || ' | '::text) || COALESCE(item, ''::text)) || ' | '::text) || COALESCE(item_meia, ''::text)) || ' | '::text) || COALESCE(motivo, ''::text)) || ' | '::text) || COALESCE(representante, ''::text)) || ' | '::text) || COALESCE(solicitante, ''::text)) || ' | '::text) || COALESCE(eng_responsavel, ''::text)) || ' | '::text) || COALESCE(dp, ''::text))) stored,
  base_tipo text,
  variante_base text,
  status_alterado_em timestamp with time zone,
  status_alterado_por uuid,
  sem_data_motivo text,
  entrega_a_partir_de date,
  qtd_pecas numeric(10,2),
  constraint projetos_ficha_cliente_check CHECK ((length(btrim(cliente)) > 0)),
  constraint projetos_ficha_variante_comercial_check CHECK ((length(btrim(variante_comercial)) > 0)),
  constraint projetos_ficha_desfecho_check CHECK ((desfecho = ANY (ARRAY['aprovado_com_pedido'::text, 'aprovado_sem_pedido'::text, 'reprovado_nova_versao'::text, 'reprovado_encerrado'::text]))),
  constraint projetos_ficha_entrega_hora_check CHECK (((entrega_hora IS NULL) OR (entrega_hora ~ '^[0-2][0-9]:[0-5][0-9]$'::text))),
  constraint projetos_ficha_estado_check CHECK ((estado = ANY (ARRAY['aguardando'::text, 'desenvolvendo'::text, 'eng_reprovou'::text, 'aguardando_envio'::text, 'aguardando_retorno'::text, 'aprovado'::text, 'reprovado'::text, 'cancelado'::text]))),
  constraint projetos_ficha_item_origem_check CHECK (((item_origem IS NULL) OR (item_origem = ANY (ARRAY['pessoa'::text, 'descricao_exata'::text])))),
  constraint projetos_ficha_eng_veredito_check CHECK ((eng_veredito = ANY (ARRAY['liberada'::text, 'reprovada'::text, 'cancelada'::text]))),
  constraint projetos_ficha_pecas_check CHECK (((qtd_pecas IS NULL) OR (qtd_pecas >= (0)::numeric))) NOT VALID,
  constraint projetos_ficha_origem_check CHECK ((origem = ANY (ARRAY['plataforma'::text, 'planilha'::text]))),
  constraint projetos_ficha_produto_check CHECK ((length(btrim(produto)) > 0)),
  constraint projetos_ficha_qtd_prancheta_check CHECK ((qtd_prancheta >= 0)),
  constraint projetos_ficha_qtd_provas_check CHECK ((qtd_provas >= 0)),
  constraint projetos_ficha_seq_check CHECK (((seq >= 1) AND (seq <= 99999))),
  constraint projetos_ficha_versao_check CHECK (((versao >= 1) AND (versao <= 99))),
  constraint projetos_ficha_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_ficha_unica ON public.projetos_ficha USING btree (empresa_id, ficha, versao, seq);
CREATE INDEX projetos_ficha_fila ON public.projetos_ficha USING btree (empresa_id, estado, entrega_prevista);
CREATE INDEX projetos_ficha_esperando ON public.projetos_ficha USING btree (empresa_id, enviada_em) WHERE (retorno_em IS NULL);
CREATE INDEX projetos_ficha_cliente ON public.projetos_ficha USING btree (empresa_id, cliente);
CREATE INDEX projetos_ficha_programada ON public.projetos_ficha USING btree (empresa_id, programada_para);
CREATE INDEX projetos_ficha_origem ON public.projetos_ficha USING btree (empresa_id, origem);
CREATE INDEX projetos_ficha_urgente_idx ON public.projetos_ficha USING btree (urgente) WHERE (urgente = true);
CREATE INDEX projetos_ficha_item_erp_idx ON public.projetos_ficha USING btree (empresa_id, item_erp) WHERE (item_erp IS NOT NULL);
CREATE INDEX projetos_ficha_busca_trgm ON public.projetos_ficha USING gin (busca gin_trgm_ops);
CREATE INDEX projetos_ficha_entrada ON public.projetos_ficha USING btree (empresa_id, entrada_em);
CREATE INDEX projetos_ficha_por_atualizacao ON public.projetos_ficha USING btree (empresa_id, atualizado_em);
alter table public.projetos_ficha enable row level security;
create table public.projetos_ficha_evento (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  ficha_id uuid not null,
  evento text not null,
  em timestamp with time zone default now() not null,
  por uuid,
  por_nome text,
  detalhe text,
  constraint projetos_ficha_evento_evento_check CHECK ((evento = ANY (ARRAY['criada'::text, 'sequenciada'::text, 'recebida'::text, 'projetista'::text, 'finalizada'::text, 'ok_comercial'::text, 'enviada'::text, 'aprovada'::text, 'reprovada'::text, 'nova_versao'::text, 'cancelada'::text, 'eng_reprovou'::text, 'editada'::text, 'base'::text, 'entrega'::text, 'retorno_conferido'::text, 'retorno_desfeito'::text, 'itens_completados'::text]))),
  constraint projetos_ficha_evento_pkey PRIMARY KEY (id)
);
CREATE INDEX projetos_ficha_evento_por_ficha ON public.projetos_ficha_evento USING btree (ficha_id, em);
CREATE INDEX projetos_ficha_evento_por_data ON public.projetos_ficha_evento USING btree (empresa_id, evento, em DESC);
alter table public.projetos_ficha_evento enable row level security;
create table public.projetos_regra_etiqueta (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  cliente text,
  por_prancheta integer default 1 not null,
  por_prova integer default 1 not null,
  extras integer default 0 not null,
  observacao text,
  ativo boolean default true not null,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  atualizado_em timestamp with time zone default now() not null,
  mostrar_geometria boolean default true not null,
  constraint projetos_regra_etiqueta_extras_check CHECK ((extras >= 0)),
  constraint projetos_regra_etiqueta_por_prancheta_check CHECK ((por_prancheta >= 0)),
  constraint projetos_regra_etiqueta_por_prova_check CHECK ((por_prova >= 0)),
  constraint projetos_regra_etiqueta_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_regra_etiqueta_unica ON public.projetos_regra_etiqueta USING btree (empresa_id, cliente) NULLS NOT DISTINCT;
alter table public.projetos_regra_etiqueta enable row level security;
create table public.projetos_repeticao (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  ficha integer not null,
  versao integer default 1 not null,
  seq integer default 10 not null,
  numero integer default 1 not null,
  entrada_em date default CURRENT_DATE not null,
  entrega_prevista date,
  qtd_prancheta integer,
  qtd_provas integer,
  tamanho_provas text,
  observacoes text,
  estado text default 'aguardando'::text not null,
  entregue_em date,
  entregue_a text,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  prioridade integer,
  programada_para date,
  programada_hora text,
  eng_responsavel text,
  familia_base text,
  eng_inicio timestamp with time zone,
  atualizado_em timestamp with time zone,
  base_tipo text,
  variante_base text,
  eng_fim timestamp with time zone,
  entrega_no_dia boolean default false not null,
  entrega_hora text,
  cliente text,
  marca text,
  representante text,
  solicitante text,
  canal_venda text,
  entrega_a_partir_de date,
  qtd_pecas numeric(10,2),
  constraint projetos_repeticao_entrega_hora_check CHECK (((entrega_hora IS NULL) OR (entrega_hora ~ '^[0-2][0-9]:[0-5][0-9]$'::text))),
  constraint projetos_repeticao_estado_check CHECK ((estado = ANY (ARRAY['aguardando'::text, 'desenvolvendo'::text, 'aguardando_envio'::text, 'entregue'::text, 'cancelado'::text]))),
  constraint projetos_repeticao_pecas_check CHECK (((qtd_pecas IS NULL) OR (qtd_pecas >= (0)::numeric))) NOT VALID,
  constraint projetos_repeticao_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_repeticao_unica ON public.projetos_repeticao USING btree (empresa_id, ficha, versao, seq, numero);
alter table public.projetos_repeticao enable row level security;
create table public.projetos_representante (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  email text not null,
  nome text,
  clientes text[] default '{}'::text[] not null,
  marcas text[] default '{}'::text[] not null,
  ativo boolean default true not null,
  observacao text,
  criado_em timestamp with time zone default now() not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint projetos_representante_email_check CHECK ((POSITION(('@'::text) IN (email)) > 1)),
  constraint projetos_representante_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX projetos_representante_email_unico ON public.projetos_representante USING btree (empresa_id, lower(btrim(email)));
alter table public.projetos_representante enable row level security;
create table public.projetos_solicitacao (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid default auth.uid() not null,
  email text,
  representante text,
  cliente text not null,
  marca text,
  solicitante text,
  canal_venda text,
  motivo text default 'Desenvolvimento'::text not null,
  produto text,
  geometria text,
  familia_base text,
  variante_comercial text not null,
  dp text,
  qtd_prancheta integer,
  qtd_provas integer,
  tamanho_provas text,
  data_desejada date,
  urgente boolean default false not null,
  observacoes text,
  estado text default 'aberta'::text not null,
  respondida_em timestamp with time zone,
  respondida_por uuid,
  resposta text,
  ficha_id uuid,
  origem text default 'representante'::text not null,
  ficha_base_id uuid,
  ficha integer,
  versao integer,
  seq integer,
  tipo text default 'novo'::text not null,
  variante_base text,
  qtd_pecas numeric(10,2),
  lote uuid,
  constraint projetos_solicitacao_cliente_check CHECK ((length(btrim(cliente)) > 0)),
  constraint projetos_solicitacao_variante_comercial_check CHECK ((length(btrim(variante_comercial)) > 0)),
  constraint projetos_solicitacao_estado_check CHECK ((estado = ANY (ARRAY['aberta'::text, 'atendida'::text, 'recusada'::text]))),
  constraint projetos_solicitacao_pecas_check CHECK (((qtd_pecas IS NULL) OR (qtd_pecas >= (0)::numeric))),
  constraint projetos_solicitacao_origem_check CHECK ((origem = ANY (ARRAY['representante'::text, 'nova_versao'::text]))),
  constraint projetos_solicitacao_qtd_prancheta_check CHECK (((qtd_prancheta IS NULL) OR (qtd_prancheta >= 0))),
  constraint projetos_solicitacao_qtd_provas_check CHECK (((qtd_provas IS NULL) OR (qtd_provas >= 0))),
  constraint projetos_solicitacao_repeticao_identidade CHECK (((tipo <> 'repeticao'::text) OR ((ficha IS NOT NULL) AND (versao IS NOT NULL) AND (seq IS NOT NULL)))),
  constraint projetos_solicitacao_tipo_check CHECK ((tipo = ANY (ARRAY['novo'::text, 'repeticao'::text]))),
  constraint projetos_solicitacao_pkey PRIMARY KEY (id)
);
CREATE INDEX projetos_solicitacao_estado ON public.projetos_solicitacao USING btree (empresa_id, estado, criado_em DESC);
CREATE INDEX projetos_solicitacao_autor ON public.projetos_solicitacao USING btree (empresa_id, criado_por);
CREATE INDEX projetos_solicitacao_lote ON public.projetos_solicitacao USING btree (lote) WHERE (lote IS NOT NULL);
alter table public.projetos_solicitacao enable row level security;

-- chaves estrangeiras
alter table public.projetos_cadastro add constraint projetos_cadastro_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.projetos_capacidade add constraint projetos_capacidade_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.projetos_cliente_marca add constraint projetos_cliente_marca_cliente_id_fkey FOREIGN KEY (cliente_id) REFERENCES projetos_cliente(id) ON DELETE CASCADE;
alter table public.projetos_cliente_marca add constraint projetos_cliente_marca_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.projetos_corte_do_dia add constraint projetos_corte_do_dia_marcado_por_fkey FOREIGN KEY (marcado_por) REFERENCES auth.users(id);
alter table public.projetos_depara add constraint projetos_depara_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.projetos_depara_geometria add constraint projetos_depara_geometria_depara_id_fkey FOREIGN KEY (depara_id) REFERENCES projetos_depara(id) ON DELETE CASCADE;
alter table public.projetos_ficha add constraint projetos_ficha_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.projetos_ficha add constraint projetos_ficha_status_alterado_por_fkey FOREIGN KEY (status_alterado_por) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.projetos_ficha_evento add constraint projetos_ficha_evento_ficha_id_fkey FOREIGN KEY (ficha_id) REFERENCES projetos_ficha(id) ON DELETE CASCADE;
alter table public.projetos_ficha_evento add constraint projetos_ficha_evento_por_fkey FOREIGN KEY (por) REFERENCES auth.users(id);
alter table public.projetos_regra_etiqueta add constraint projetos_regra_etiqueta_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.projetos_repeticao add constraint projetos_repeticao_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.projetos_representante add constraint projetos_representante_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.projetos_solicitacao add constraint projetos_solicitacao_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.projetos_solicitacao add constraint projetos_solicitacao_ficha_base_id_fkey FOREIGN KEY (ficha_base_id) REFERENCES projetos_ficha(id) ON DELETE SET NULL;
alter table public.projetos_solicitacao add constraint projetos_solicitacao_ficha_id_fkey FOREIGN KEY (ficha_id) REFERENCES projetos_ficha(id) ON DELETE SET NULL;
alter table public.projetos_solicitacao add constraint projetos_solicitacao_respondida_por_fkey FOREIGN KEY (respondida_por) REFERENCES auth.users(id);

-- funções
CREATE OR REPLACE FUNCTION public.projetos_regra_etiqueta_toca()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.atualizado_em := now();
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.projetos_ficha_marcar_atualizacao()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.atualizado_em := now();
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.ped_ve()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.acesso_ver('ped.solicitar', array[]::text[])
      or public.acesso_ver('ped.desenvolvimentos', array[]::text[])
      or public.acesso_ver('ped.cadastro', array[]::text[])
      or public.acesso_ver('ped.materias_primas', array[]::text[])
      or public.acesso_editar('ped.solicitar', array[]::text[])
      or public.acesso_editar('ped.desenvolvimentos', array[]::text[])
      or public.acesso_editar('ped.cadastro', array[]::text[])
      or public.acesso_editar('ped.materias_primas', array[]::text[])
      or public.acesso_editar('qualidade.ensaio', array[]::text[])
$function$;
CREATE OR REPLACE FUNCTION public.precificacao_ve()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.acesso_ver('precificacao.simulador', array[]::text[])
      or public.acesso_ver('precificacao.tabela', array[]::text[])
      or public.acesso_ver('precificacao.cadastro', array[]::text[]);
$function$;

-- gatilhos
CREATE TRIGGER set_empresa_id_projetos_ficha BEFORE INSERT ON public.projetos_ficha FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_projetos_cliente BEFORE INSERT ON public.projetos_cliente FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_projetos_feriado BEFORE INSERT ON public.projetos_feriado FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_projetos_repeticao BEFORE INSERT ON public.projetos_repeticao FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_projetos_cadastro BEFORE INSERT ON public.projetos_cadastro FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_projetos_ficha_evento BEFORE INSERT ON public.projetos_ficha_evento FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_projetos_regra_etiqueta BEFORE INSERT ON public.projetos_regra_etiqueta FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER projetos_regra_etiqueta_atualizado BEFORE UPDATE ON public.projetos_regra_etiqueta FOR EACH ROW EXECUTE FUNCTION projetos_regra_etiqueta_toca();
CREATE TRIGGER set_empresa_projetos_depara BEFORE INSERT ON public.projetos_depara FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_projetos_capacidade BEFORE INSERT ON public.projetos_capacidade FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_projetos_corte BEFORE INSERT ON public.projetos_corte_do_dia FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_projetos_representante BEFORE INSERT ON public.projetos_representante FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_projetos_solicitacao BEFORE INSERT ON public.projetos_solicitacao FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_projetos_cliente_marca BEFORE INSERT ON public.projetos_cliente_marca FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_projetos_depara_geometria BEFORE INSERT ON public.projetos_depara_geometria FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER projetos_ficha_atualizado_em BEFORE UPDATE ON public.projetos_ficha FOR EACH ROW EXECUTE FUNCTION projetos_ficha_marcar_atualizacao();

-- políticas
create policy "projetos_ficha_apagar" on public.projetos_ficha as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "projetos_feriado_escrever" on public.projetos_feriado as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_cliente_ler" on public.projetos_cliente as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.fila'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.analises'::text, ARRAY['admin'::text]) AS acesso_ver))));
create policy "projetos_cadastro_ler" on public.projetos_cadastro as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_ver('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_ver)));
create policy "projetos_depara_upd" on public.projetos_depara as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_depara_del" on public.projetos_depara as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_capacidade_escrever" on public.projetos_capacidade as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.programacao'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao_eng'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.programacao'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao_eng'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar))));
create policy "projetos_solicitacao_responder" on public.projetos_solicitacao as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.solicitacoes'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.ficha'::text, ARRAY[]::text[]) AS acesso_editar)))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.solicitacoes'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.ficha'::text, ARRAY[]::text[]) AS acesso_editar))));
create policy "projetos_ficha_ler_representante" on public.projetos_ficha as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (EXISTS ( SELECT 1
   FROM projetos_representante r
  WHERE ((r.empresa_id = projetos_ficha.empresa_id) AND r.ativo AND (lower(btrim(r.email)) = lower(COALESCE(( SELECT (auth.jwt() ->> 'email'::text)), ''::text))) AND (((COALESCE(btrim(r.nome), ''::text) <> ''::text) AND (upper(btrim(COALESCE(projetos_ficha.representante, ''::text))) = upper(btrim(r.nome)))) OR (EXISTS ( SELECT 1
           FROM unnest(r.clientes) c(c)
          WHERE (upper(btrim(c.c)) = upper(btrim(COALESCE(projetos_ficha.cliente, ''::text))))))))))));
create policy "projetos_ficha_ler" on public.projetos_ficha as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.fila'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.analises'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('pcp.centralPadroes'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_editar('pcp.centralPadroes'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_ver('projetos.historico'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao_eng'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.retorno_eng'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.validacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.indicadores'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "projetos_feriado_ler" on public.projetos_feriado as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.fila'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.analises'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao_eng'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.validacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.acompanhamento'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.solicitacoes'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.solicitar'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.cadastro'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.retorno_eng'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.etiquetas'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.historico'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.indicadores'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "projetos_cliente_ler_ped" on public.projetos_cliente as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT ped_ve() AS ped_ve)));
create policy "projetos_cadastro_ler_ped" on public.projetos_cadastro as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT ped_ve() AS ped_ve)));
create policy "projetos_cliente_marca_ler_ped" on public.projetos_cliente_marca as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT ped_ve() AS ped_ve)));
create policy "projetos_cadastro_ler_telas_do_eng" on public.projetos_cadastro as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.programacao_eng'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.ficha'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.fila'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.historico'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.retorno_eng'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.validacao'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.etiquetas'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.solicitacoes'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "projetos_cliente_ler_precificacao" on public.projetos_cliente as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT precificacao_ve() AS precificacao_ve)));
create policy "projetos_cadastro_ler_precificacao" on public.projetos_cadastro as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT precificacao_ve() AS precificacao_ve)));
create policy "projetos_cliente_marca_ler_precificacao" on public.projetos_cliente_marca as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT precificacao_ve() AS precificacao_ve)));
create policy "projetos_repeticao_ler" on public.projetos_repeticao as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.fila'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao_eng'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.validacao'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.retorno_eng'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.etiquetas'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.analises'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.indicadores'::text, ARRAY[]::text[]) AS acesso_ver) OR (( SELECT acesso_ver('projetos.acompanhamento'::text, ARRAY[]::text[]) AS acesso_ver) AND (EXISTS ( SELECT 1
   FROM projetos_ficha m
  WHERE ((m.empresa_id = projetos_repeticao.empresa_id) AND (m.ficha = projetos_repeticao.ficha) AND (m.versao = projetos_repeticao.versao) AND (m.seq = projetos_repeticao.seq))))))));
create policy "projetos_cadastro_apagar" on public.projetos_cadastro as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "projetos_ficha_criar" on public.projetos_ficha as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_cliente_escrever" on public.projetos_cliente as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_cadastro_escrever" on public.projetos_cadastro as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_evento_ler" on public.projetos_ficha_evento as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_ver('projetos.fila'::text, ARRAY['admin'::text]) AS acesso_ver)));
create policy "projetos_regra_etiqueta_ler" on public.projetos_regra_etiqueta as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.etiquetas'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.fila'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.validacao'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao_eng'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.analises'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar))));
create policy "projetos_regra_etiqueta_ins" on public.projetos_regra_etiqueta as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_regra_etiqueta_upd" on public.projetos_regra_etiqueta as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_regra_etiqueta_del" on public.projetos_regra_etiqueta as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_depara_ler" on public.projetos_depara as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.fila'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.validacao'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao_eng'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.etiquetas'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.analises'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar))));
create policy "projetos_depara_ins" on public.projetos_depara as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_solicitacao_ler" on public.projetos_solicitacao as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ((criado_por = auth.uid()) OR ( SELECT acesso_ver('projetos.solicitacoes'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_editar('projetos.solicitacoes'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.ficha'::text, ARRAY[]::text[]) AS acesso_editar))));
create policy "projetos_capacidade_ler" on public.projetos_capacidade as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.programacao'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao_eng'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.fila'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.validacao'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.analises'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "projetos_corte_ler" on public.projetos_corte_do_dia as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.programacao'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao_eng'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.fila'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.validacao'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.analises'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "projetos_corte_escrever" on public.projetos_corte_do_dia as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.programacao'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao_eng'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.programacao'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao_eng'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar))));
create policy "projetos_solicitacao_abrir" on public.projetos_solicitacao as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (criado_por = auth.uid()) AND (( SELECT acesso_editar('projetos.solicitar'::text, ARRAY[]::text[]) AS acesso_editar) OR ((origem = 'nova_versao'::text) AND (( SELECT acesso_editar('projetos.validacao'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.fila'::text, ARRAY[]::text[]) AS acesso_editar))))));
create policy "projetos_representante_ler" on public.projetos_representante as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ((lower(btrim(email)) = lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text))) OR ( SELECT acesso_ver('projetos.solicitacoes'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_editar('projetos.solicitacoes'::text, ARRAY[]::text[]) AS acesso_editar))));
create policy "projetos_representante_escrever" on public.projetos_representante as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.solicitacoes'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.solicitacoes'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "projetos_representante_ler_trading" on public.projetos_representante as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('trading.solicitacoes'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_editar('trading.solicitacoes'::text, ARRAY['admin'::text]) AS acesso_editar))));
create policy "projetos_ficha_editar" on public.projetos_ficha as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.ficha'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.fila'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.historico'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao_eng'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.retorno_eng'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.validacao'::text, ARRAY[]::text[]) AS acesso_editar)))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.ficha'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.fila'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.historico'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao_eng'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.retorno_eng'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.validacao'::text, ARRAY[]::text[]) AS acesso_editar))));
create policy "projetos_evento_criar" on public.projetos_ficha_evento as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.ficha'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.fila'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.historico'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao_eng'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.retorno_eng'::text, ARRAY[]::text[]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.validacao'::text, ARRAY[]::text[]) AS acesso_editar))));
create policy "projetos_repeticao_escrever" on public.projetos_repeticao as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao'::text, ARRAY['admin'::text]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao_eng'::text, ARRAY['admin'::text]) AS acesso_editar)))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_editar('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao'::text, ARRAY['admin'::text]) AS acesso_editar) OR ( SELECT acesso_editar('projetos.programacao_eng'::text, ARRAY['admin'::text]) AS acesso_editar))));
create policy "projetos_cliente_marca_ler" on public.projetos_cliente_marca as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.fila'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.programacao'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.analises'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.etiquetas'::text, ARRAY['admin'::text]) AS acesso_ver))));
create policy "projetos_cliente_marca_escrever" on public.projetos_cliente_marca as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_depara_geometria_ler" on public.projetos_depara_geometria as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.ficha'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_ver('projetos.fila'::text, ARRAY['admin'::text]) AS acesso_ver))));
create policy "projetos_depara_geometria_escrever" on public.projetos_depara_geometria as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('projetos.cadastro'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "projetos_cliente_ler_representante" on public.projetos_cliente as PERMISSIVE for SELECT to authenticated using (((empresa_id = empresa_atual()) AND (EXISTS ( SELECT 1
   FROM projetos_representante r
  WHERE ((r.empresa_id = projetos_cliente.empresa_id) AND r.ativo AND (lower(btrim(r.email)) = lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text))) AND (EXISTS ( SELECT 1
           FROM unnest(r.clientes) c(c)
          WHERE (upper(btrim(c.c)) = upper(btrim(projetos_cliente.nome))))))))));
create policy "projetos_cliente_marca_ler_representante" on public.projetos_cliente_marca as PERMISSIVE for SELECT to authenticated using (((empresa_id = empresa_atual()) AND (EXISTS ( SELECT 1
   FROM (projetos_cliente c
     JOIN projetos_representante r ON (((r.empresa_id = c.empresa_id) AND r.ativo AND (lower(btrim(r.email)) = lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text))))))
  WHERE ((c.id = projetos_cliente_marca.cliente_id) AND (EXISTS ( SELECT 1
           FROM unnest(r.clientes) x(x)
          WHERE (upper(btrim(x.x)) = upper(btrim(c.nome))))))))));

-- views
create or replace view public.projetos_vocabulario with (security_invoker = true) as  SELECT 'produto'::text AS campo,
    NULLIF(btrim(projetos_ficha.produto), ''::text) AS valor,
    count(*) AS vezes,
    max(projetos_ficha.entrada_em) AS usado_em
   FROM projetos_ficha
  WHERE (NULLIF(btrim(projetos_ficha.produto), ''::text) IS NOT NULL)
  GROUP BY NULLIF(btrim(projetos_ficha.produto), ''::text)
UNION ALL
 SELECT 'geometria'::text AS campo,
    NULLIF(btrim(projetos_ficha.geometria), ''::text) AS valor,
    count(*) AS vezes,
    max(projetos_ficha.entrada_em) AS usado_em
   FROM projetos_ficha
  WHERE (NULLIF(btrim(projetos_ficha.geometria), ''::text) IS NOT NULL)
  GROUP BY NULLIF(btrim(projetos_ficha.geometria), ''::text)
UNION ALL
 SELECT 'familia_base'::text AS campo,
    NULLIF(btrim(projetos_ficha.familia_base), ''::text) AS valor,
    count(*) AS vezes,
    max(projetos_ficha.entrada_em) AS usado_em
   FROM projetos_ficha
  WHERE (NULLIF(btrim(projetos_ficha.familia_base), ''::text) IS NOT NULL)
  GROUP BY NULLIF(btrim(projetos_ficha.familia_base), ''::text)
UNION ALL
 SELECT 'cliente'::text AS campo,
    NULLIF(btrim(projetos_ficha.cliente), ''::text) AS valor,
    count(*) AS vezes,
    max(projetos_ficha.entrada_em) AS usado_em
   FROM projetos_ficha
  WHERE (NULLIF(btrim(projetos_ficha.cliente), ''::text) IS NOT NULL)
  GROUP BY NULLIF(btrim(projetos_ficha.cliente), ''::text);
create or replace view public.projetos_vocabulario_por_cliente with (security_invoker = true) as  SELECT upper(btrim(cliente)) AS cliente,
    campo,
    valor,
    count(*) AS vezes
   FROM ( SELECT projetos_ficha.cliente,
            'produto'::text AS campo,
            NULLIF(btrim(projetos_ficha.produto), ''::text) AS valor
           FROM projetos_ficha
        UNION ALL
         SELECT projetos_ficha.cliente,
            'geometria'::text AS text,
            NULLIF(btrim(projetos_ficha.geometria), ''::text) AS "nullif"
           FROM projetos_ficha
        UNION ALL
         SELECT projetos_ficha.cliente,
            'familia_base'::text AS text,
            NULLIF(btrim(projetos_ficha.familia_base), ''::text) AS "nullif"
           FROM projetos_ficha
        UNION ALL
         SELECT projetos_ficha.cliente,
            'marca'::text AS text,
            NULLIF(btrim(projetos_ficha.marca), ''::text) AS "nullif"
           FROM projetos_ficha
        UNION ALL
         SELECT projetos_ficha.cliente,
            'canal_venda'::text AS text,
            NULLIF(btrim(projetos_ficha.canal_venda), ''::text) AS "nullif"
           FROM projetos_ficha
        UNION ALL
         SELECT projetos_ficha.cliente,
            'representante'::text AS text,
            NULLIF(btrim(projetos_ficha.representante), ''::text) AS "nullif"
           FROM projetos_ficha) t
  WHERE ((NULLIF(btrim(cliente), ''::text) IS NOT NULL) AND (valor IS NOT NULL))
  GROUP BY (upper(btrim(cliente))), campo, valor;

-- permissões (o Supabase dá acesso total por padrão; aqui fica só o que a plataforma concede)
revoke all on table public.projetos_cadastro from anon, authenticated;
grant delete, insert, select, update on table public.projetos_cadastro to authenticated;
grant delete, insert, select, update on table public.projetos_cadastro to service_role;
revoke all on table public.projetos_capacidade from anon, authenticated;
grant delete, insert, select, update on table public.projetos_capacidade to authenticated;
grant delete, insert, select, update on table public.projetos_capacidade to service_role;
revoke all on table public.projetos_cliente from anon, authenticated;
grant delete, insert, select, update on table public.projetos_cliente to authenticated;
grant delete, insert, select, update on table public.projetos_cliente to service_role;
revoke all on table public.projetos_cliente_marca from anon, authenticated;
grant delete, insert, select, update on table public.projetos_cliente_marca to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.projetos_cliente_marca to service_role;
revoke all on table public.projetos_corte_do_dia from anon, authenticated;
grant delete, insert, select, update on table public.projetos_corte_do_dia to authenticated;
grant delete, insert, select, update on table public.projetos_corte_do_dia to service_role;
revoke all on table public.projetos_depara from anon, authenticated;
grant delete, insert, select, update on table public.projetos_depara to authenticated;
grant delete, insert, select, update on table public.projetos_depara to service_role;
revoke all on table public.projetos_depara_geometria from anon, authenticated;
grant delete, insert, select, update on table public.projetos_depara_geometria to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.projetos_depara_geometria to service_role;
revoke all on table public.projetos_feriado from anon, authenticated;
grant delete, insert, select, update on table public.projetos_feriado to authenticated;
grant delete, insert, select, update on table public.projetos_feriado to service_role;
revoke all on table public.projetos_ficha from anon, authenticated;
grant delete, insert, select, update on table public.projetos_ficha to authenticated;
grant delete, insert, select, update on table public.projetos_ficha to service_role;
revoke all on table public.projetos_ficha_evento from anon, authenticated;
grant insert, select on table public.projetos_ficha_evento to authenticated;
grant insert, select on table public.projetos_ficha_evento to service_role;
revoke all on table public.projetos_regra_etiqueta from anon, authenticated;
grant delete, insert, select, update on table public.projetos_regra_etiqueta to authenticated;
grant delete, insert, select, update on table public.projetos_regra_etiqueta to service_role;
revoke all on table public.projetos_repeticao from anon, authenticated;
grant delete, insert, select, update on table public.projetos_repeticao to authenticated;
grant delete, insert, select, update on table public.projetos_repeticao to service_role;
revoke all on table public.projetos_representante from anon, authenticated;
grant delete, insert, select, update on table public.projetos_representante to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.projetos_representante to service_role;
revoke all on table public.projetos_solicitacao from anon, authenticated;
grant insert, select, update on table public.projetos_solicitacao to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.projetos_solicitacao to service_role;

-- As views do vocabulário rodam com as permissões de quem consulta (security_invoker),
-- então respeitam o RLS de projetos_ficha. Visitante sem login não lê nada.
revoke all on table public.projetos_vocabulario from anon, authenticated;
revoke all on table public.projetos_vocabulario_por_cliente from anon, authenticated;
grant select on table public.projetos_vocabulario to authenticated;
grant select on table public.projetos_vocabulario_por_cliente to authenticated;

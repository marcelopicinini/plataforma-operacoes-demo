-- =====================================================================
-- 04-qualidade.sql
-- Tabelas da Qualidade (ensaios, tipos de teste, modelos, documentos do SGQ).
-- Rode depois do 01, 02 e 03. Os ensaios fictícios são criados pelo app a partir
-- das OPs da fábrica simulada (src/lib/fabrica/qualidade.ts).
-- =====================================================================
-- tabelas
create table public.comercial_anotacao (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  pedido text not null,
  sequencia integer not null,
  item text not null,
  etiquetas text[] default '{}'::text[] not null,
  data_cliente date,
  data_faturar date,
  texto text,
  pagamento_ok_em timestamp with time zone,
  pagamento_ok_por uuid,
  origem text default 'plataforma'::text not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint comercial_anotacao_item_check CHECK ((length(btrim(item)) > 0)),
  constraint comercial_anotacao_origem_check CHECK ((origem = ANY (ARRAY['plataforma'::text, 'planilha'::text]))),
  constraint comercial_anotacao_pedido_check CHECK ((length(btrim(pedido)) > 0)),
  constraint comercial_anotacao_pkey PRIMARY KEY (id),
  constraint comercial_anotacao_empresa_id_pedido_sequencia_item_key UNIQUE (empresa_id, pedido, sequencia, item)
);
alter table public.comercial_anotacao enable row level security;
create table public.comercial_impressao (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  pedido text not null,
  sequencia integer not null,
  item text not null,
  cliente text,
  pecas numeric(14,2),
  impresso_em timestamp with time zone default now() not null,
  impresso_por uuid,
  impresso_por_nome text,
  origem text default 'plataforma'::text not null,
  desfeita_em timestamp with time zone,
  desfeita_por uuid,
  separado_em timestamp with time zone,
  separado_por uuid,
  constraint comercial_impressao_item_check CHECK ((length(btrim(item)) > 0)),
  constraint comercial_impressao_origem_check CHECK ((origem = ANY (ARRAY['plataforma'::text, 'planilha'::text]))),
  constraint comercial_impressao_pedido_check CHECK ((length(btrim(pedido)) > 0)),
  constraint comercial_impressao_pkey PRIMARY KEY (id)
);
CREATE INDEX comercial_impressao_item ON public.comercial_impressao USING btree (empresa_id, pedido, sequencia, item);
alter table public.comercial_impressao enable row level security;
create table public.ensaios (
  id uuid default gen_random_uuid() not null,
  numero text,
  ano integer default 2026 not null,
  familia text,
  produto text,
  op text,
  tipo_material text,
  data_texto text,
  arquivo text,
  testes jsonb default '[]'::jsonb not null,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  empresa_id uuid not null,
  quantidade numeric,
  origem_teste text,
  observacoes_qualidade text,
  caixa text,
  testado boolean default true not null,
  resultado_geral text,
  atualizado_em timestamp with time zone default now() not null,
  fornecedor text,
  cliente text,
  outras_ops text[] default '{}'::text[] not null,
  constraint ensaios_pkey PRIMARY KEY (id)
);
CREATE INDEX idx_ensaios_familia ON public.ensaios USING btree (familia);
CREATE INDEX idx_ensaios_ano ON public.ensaios USING btree (ano);
CREATE INDEX idx_ensaios_testado ON public.ensaios USING btree (testado);
CREATE UNIQUE INDEX ensaios_empresa_numero_unico ON public.ensaios USING btree (empresa_id, numero) WHERE ((numero IS NOT NULL) AND (btrim(numero) <> ''::text));
CREATE UNIQUE INDEX ensaios_numero_unico ON public.ensaios USING btree (empresa_id, numero) WHERE (numero IS NOT NULL);
CREATE INDEX ensaios_outras_ops ON public.ensaios USING gin (outras_ops);
alter table public.ensaios enable row level security;
create table public.modelos (
  id uuid default gen_random_uuid() not null,
  slug text not null,
  familia text not null,
  origem text default 'plataforma'::text not null,
  testes jsonb default '[]'::jsonb not null,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  empresa_id uuid not null,
  constraint modelos_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX modelos_empresa_slug ON public.modelos USING btree (empresa_id, slug);
alter table public.modelos enable row level security;
create table public.pcp_cliente_acompanhado (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  cliente text not null,
  ativo boolean default true not null,
  nota text,
  criado_por text,
  criado_em timestamp with time zone default now() not null,
  constraint pcp_cliente_acompanhado_cliente_check CHECK ((length(btrim(cliente)) > 0)),
  constraint pcp_cliente_acompanhado_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX pcp_cliente_acompanhado_nome ON public.pcp_cliente_acompanhado USING btree (empresa_id, upper(btrim(cliente)));
alter table public.pcp_cliente_acompanhado enable row level security;
create table public.pcp_entrega_retirada (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  chave text not null,
  pedido text,
  item text,
  cliente text,
  pendente numeric default 0 not null,
  motivo text not null,
  retirado_em timestamp with time zone default now() not null,
  retirado_por uuid,
  retirado_por_nome text,
  constraint pcp_entrega_retirada_chave_check CHECK ((length(btrim(chave)) > 0)),
  constraint pcp_entrega_retirada_motivo_check CHECK ((length(btrim(motivo)) > 0)),
  constraint pcp_entrega_retirada_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX pcp_entrega_retirada_unica ON public.pcp_entrega_retirada USING btree (empresa_id, chave);
alter table public.pcp_entrega_retirada enable row level security;
create table public.revisao_fila (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  op text not null,
  posicao integer not null,
  atualizado_em timestamp with time zone default now() not null,
  atualizado_por uuid,
  constraint revisao_fila_op_check CHECK ((op ~ '^[0-9]+$'::text)),
  constraint revisao_fila_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX revisao_fila_op ON public.revisao_fila USING btree (empresa_id, op);
alter table public.revisao_fila enable row level security;
create table public.sgq_documento (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  tipo text not null,
  numero integer not null,
  titulo text not null,
  area_texto text,
  setor_id uuid,
  localizacao text,
  status text,
  periodicidade_meses integer,
  requer_treinamento boolean,
  observacoes text,
  ativo boolean default true not null,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  constraint sgq_documento_numero_check CHECK ((numero > 0)),
  constraint sgq_documento_periodicidade_meses_check CHECK (((periodicidade_meses IS NULL) OR (periodicidade_meses > 0))),
  constraint sgq_documento_status_check CHECK (((status IS NULL) OR (status = ANY (ARRAY['aprovado'::text, 'em_revisao'::text, 'em_desenvolvimento'::text, 'vago'::text, 'obsoleto'::text])))),
  constraint sgq_documento_titulo_check CHECK ((length(btrim(titulo)) > 0)),
  constraint sgq_documento_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX sgq_documento_codigo_unico ON public.sgq_documento USING btree (empresa_id, upper(btrim(tipo)), numero);
CREATE INDEX sgq_documento_tipo ON public.sgq_documento USING btree (empresa_id, tipo);
CREATE INDEX sgq_documento_area ON public.sgq_documento USING btree (empresa_id, area_texto);
alter table public.sgq_documento enable row level security;
create table public.sgq_revisao (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  documento_id uuid not null,
  numero integer not null,
  descricao_alteracao text,
  data_revisao date,
  data_proxima_revisao date,
  evidencia_aprovacao text,
  status text default 'vigente'::text not null,
  elaborado_por uuid,
  aprovado_por uuid,
  aprovado_em timestamp with time zone,
  motivo_reprovacao text,
  arquivo_nome text,
  arquivo_hash text,
  arquivo_visto_em timestamp with time zone,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  origem text default 'pasta'::text not null,
  constraint sgq_revisao_numero_check CHECK ((numero >= 0)),
  constraint sgq_revisao_origem_check CHECK ((origem = ANY (ARRAY['pasta'::text, 'plataforma'::text]))),
  constraint sgq_revisao_status_check CHECK ((status = ANY (ARRAY['em_elaboracao'::text, 'em_aprovacao'::text, 'vigente'::text, 'substituida'::text, 'reprovada'::text]))),
  constraint sgq_revisao_vigente_com_evidencia CHECK (((origem <> 'plataforma'::text) OR (status <> 'vigente'::text) OR ((aprovado_por IS NOT NULL) AND (length(btrim(COALESCE(evidencia_aprovacao, ''::text))) > 0)))),
  constraint sgq_revisao_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX sgq_revisao_numero_unico ON public.sgq_revisao USING btree (documento_id, numero);
CREATE UNIQUE INDEX sgq_revisao_uma_vigente ON public.sgq_revisao USING btree (documento_id) WHERE (status = 'vigente'::text);
alter table public.sgq_revisao enable row level security;
create table public.sgq_tipo (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  sigla text not null,
  nome text not null,
  periodicidade_meses integer,
  ordem integer default 0 not null,
  criado_em timestamp with time zone default now() not null,
  constraint sgq_tipo_periodicidade_meses_check CHECK (((periodicidade_meses IS NULL) OR (periodicidade_meses > 0))),
  constraint sgq_tipo_sigla_check CHECK ((length(btrim(sigla)) > 0)),
  constraint sgq_tipo_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX sgq_tipo_sigla_unica ON public.sgq_tipo USING btree (empresa_id, upper(btrim(sigla)));
alter table public.sgq_tipo enable row level security;
create table public.tela_registro (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  usuario_id uuid default auth.uid(),
  tela text not null,
  tipo text not null,
  mensagem text,
  ms integer,
  detalhe jsonb,
  navegador text,
  criado_em timestamp with time zone default now() not null,
  constraint tela_registro_ms_check CHECK (((ms IS NULL) OR (ms >= 0))),
  constraint tela_registro_tela_check CHECK ((length(btrim(tela)) > 0)),
  constraint tela_registro_tipo_check CHECK ((tipo = ANY (ARRAY['erro'::text, 'lento'::text]))),
  constraint tela_registro_pkey PRIMARY KEY (id)
);
CREATE INDEX tela_registro_por_data ON public.tela_registro USING btree (empresa_id, criado_em DESC);
CREATE INDEX tela_registro_por_tela ON public.tela_registro USING btree (empresa_id, tela, criado_em DESC);
alter table public.tela_registro enable row level security;
create table public.tipos_teste (
  id uuid default gen_random_uuid() not null,
  empresa_id uuid not null,
  nome text not null,
  nome_chave text not null,
  sub_medidas jsonb default '[]'::jsonb not null,
  especificacao_padrao text,
  grupo text default 'inicial'::text not null,
  ativo boolean default true not null,
  criado_em timestamp with time zone default now() not null,
  criado_por uuid,
  atualizado_em timestamp with time zone default now() not null,
  tipo_medida text,
  unidade text,
  escala_valores jsonb default '[]'::jsonb not null,
  rotulo_ok text,
  rotulo_falha text,
  mede_direcoes boolean default false not null,
  mede_posicoes boolean default false not null,
  posicoes_valores jsonb default '[]'::jsonb not null,
  sentido_melhor text,
  mede_ciclos boolean default false not null,
  constraint tipos_teste_sentido_melhor_check CHECK (((sentido_melhor IS NULL) OR (sentido_melhor = ANY (ARRAY['maior'::text, 'menor'::text, 'faixa'::text])))),
  constraint tipos_teste_tipo_medida_valido CHECK (((tipo_medida IS NULL) OR (tipo_medida = ANY (ARRAY['numerico'::text, 'ordinal'::text, 'binario'::text])))),
  constraint tipos_teste_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX tipos_teste_nome_unico ON public.tipos_teste USING btree (empresa_id, nome_chave);
alter table public.tipos_teste enable row level security;

-- chaves estrangeiras
alter table public.comercial_anotacao add constraint comercial_anotacao_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.comercial_anotacao add constraint comercial_anotacao_pagamento_ok_por_fkey FOREIGN KEY (pagamento_ok_por) REFERENCES auth.users(id);
alter table public.comercial_impressao add constraint comercial_impressao_desfeita_por_fkey FOREIGN KEY (desfeita_por) REFERENCES auth.users(id);
alter table public.comercial_impressao add constraint comercial_impressao_impresso_por_fkey FOREIGN KEY (impresso_por) REFERENCES auth.users(id);
alter table public.comercial_impressao add constraint comercial_impressao_separado_por_fkey FOREIGN KEY (separado_por) REFERENCES auth.users(id);
alter table public.ensaios add constraint ensaios_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.modelos add constraint modelos_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.pcp_entrega_retirada add constraint pcp_entrega_retirada_retirado_por_fkey FOREIGN KEY (retirado_por) REFERENCES auth.users(id);
alter table public.revisao_fila add constraint revisao_fila_atualizado_por_fkey FOREIGN KEY (atualizado_por) REFERENCES auth.users(id);
alter table public.sgq_documento add constraint sgq_documento_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.sgq_revisao add constraint sgq_revisao_aprovado_por_fkey FOREIGN KEY (aprovado_por) REFERENCES auth.users(id);
alter table public.sgq_revisao add constraint sgq_revisao_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);
alter table public.sgq_revisao add constraint sgq_revisao_documento_id_fkey FOREIGN KEY (documento_id) REFERENCES sgq_documento(id) ON DELETE CASCADE;
alter table public.sgq_revisao add constraint sgq_revisao_elaborado_por_fkey FOREIGN KEY (elaborado_por) REFERENCES auth.users(id);
alter table public.tela_registro add constraint tela_registro_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.tipos_teste add constraint tipos_teste_criado_por_fkey FOREIGN KEY (criado_por) REFERENCES auth.users(id);

-- funções
CREATE OR REPLACE FUNCTION public.sgq_revisao_aplicar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_meses integer;
begin
  -- Só interessa o momento em que a revisão PASSA a vigente. Um update numa
  -- vigente que continua vigente (o carimbo do arquivo pelo coletor) não mexe
  -- em nada: recalcular a próxima data ali congelaria a periodicidade de hoje
  -- em 456 revisões antigas, e a régua da tela já calcula sem gravar.
  if new.status <> 'vigente' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'vigente' then
    return new;
  end if;

  update public.sgq_revisao
     set status = 'substituida'
   where documento_id = new.documento_id
     and status = 'vigente'
     and id <> new.id;

  if new.data_proxima_revisao is null and new.data_revisao is not null then
    select coalesce(d.periodicidade_meses, t.periodicidade_meses)
      into v_meses
      from public.sgq_documento d
      left join public.sgq_tipo t
        on t.empresa_id = d.empresa_id
       and upper(btrim(t.sigla)) = upper(btrim(d.tipo))
     where d.id = new.documento_id;
    -- Mês somado com o dia preso ao fim do mês (31/01 + 1 = 28/02), igual ao
    -- `somarMeses` de lib/sgq/validade.ts. REG fica nulo: não vence.
    if v_meses is not null and v_meses > 0 then
      new.data_proxima_revisao := (new.data_revisao + make_interval(months => v_meses))::date;
    end if;
  end if;

  return new;
end;
$function$;

-- gatilhos
CREATE TRIGGER set_empresa_modelos BEFORE INSERT ON public.modelos FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_ensaios BEFORE INSERT ON public.ensaios FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER audit_modelos AFTER INSERT OR DELETE OR UPDATE ON public.modelos FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER audit_ensaios AFTER INSERT OR DELETE OR UPDATE ON public.ensaios FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER set_atualizado_ensaios BEFORE UPDATE ON public.ensaios FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();
CREATE TRIGGER set_empresa_tipos_teste BEFORE INSERT ON public.tipos_teste FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_sgq_tipo BEFORE INSERT ON public.sgq_tipo FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_sgq_documento BEFORE INSERT ON public.sgq_documento FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_id_sgq_revisao BEFORE INSERT ON public.sgq_revisao FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_revisao_fila BEFORE INSERT ON public.revisao_fila FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER pcp_cliente_acompanhado_empresa BEFORE INSERT ON public.pcp_cliente_acompanhado FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER tela_registro_empresa BEFORE INSERT ON public.tela_registro FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER sgq_revisao_aplicar BEFORE INSERT OR UPDATE ON public.sgq_revisao FOR EACH ROW EXECUTE FUNCTION sgq_revisao_aplicar();
CREATE TRIGGER auditoria_sgq_documento AFTER INSERT OR DELETE OR UPDATE ON public.sgq_documento FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER auditoria_sgq_revisao AFTER INSERT OR DELETE OR UPDATE ON public.sgq_revisao FOR EACH ROW EXECUTE FUNCTION registrar_auditoria();
CREATE TRIGGER comercial_impressao_empresa BEFORE INSERT ON public.comercial_impressao FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER comercial_anotacao_empresa BEFORE INSERT ON public.comercial_anotacao FOR EACH ROW EXECUTE FUNCTION set_empresa_id();
CREATE TRIGGER set_empresa_pcp_entrega_retirada BEFORE INSERT ON public.pcp_entrega_retirada FOR EACH ROW EXECUTE FUNCTION set_empresa_id();

-- políticas
create policy "ensaios_select" on public.ensaios as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('qualidade.consulta'::text, ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.controle'::text, ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.graficos'::text, ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.reprovacoes'::text, ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.ensaio'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.entregas'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_editar('qualidade.ensaio'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar) OR ( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "ensaios_delete" on public.ensaios as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.ensaio'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)));
create policy "tipos_teste_select" on public.tipos_teste as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('qualidade.catalogo'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.consulta'::text, ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.controle'::text, ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.graficos'::text, ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.reprovacoes'::text, ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.ensaio'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.modelos'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.entregas'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_editar('qualidade.catalogo'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar) OR ( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "tela_registro_ler" on public.tela_registro as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT papel_atual() AS papel_atual) = 'admin'::text)));
create policy "tela_registro_gravar" on public.tela_registro as PERMISSIVE for INSERT to authenticated with check (((usuario_id = ( SELECT auth.uid() AS uid)) AND (empresa_id = ( SELECT empresa_atual() AS empresa_atual))));
create policy "modelos_select" on public.modelos as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('qualidade.modelos'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.ensaio'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.entregas'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.consulta'::text, ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_ver('qualidade.controle'::text, ARRAY['gestor'::text, 'engenharia'::text, 'pcp'::text]) AS acesso_ver) OR ( SELECT acesso_editar('qualidade.modelos'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar) OR ( SELECT acesso_ver('admin.backup'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "ensaios_insert" on public.ensaios as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.ensaio'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)));
create policy "ensaios_update" on public.ensaios as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.ensaio'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)));
create policy "modelos_insert" on public.modelos as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.modelos'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)));
create policy "modelos_update" on public.modelos as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.modelos'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)));
create policy "modelos_delete" on public.modelos as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.modelos'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)));
create policy "tipos_teste_insert" on public.tipos_teste as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.catalogo'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)));
create policy "tipos_teste_update" on public.tipos_teste as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.catalogo'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)));
create policy "tipos_teste_delete" on public.tipos_teste as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.catalogo'::text, ARRAY['gestor'::text, 'engenharia'::text]) AS acesso_editar)));
create policy "sgq_tipo_ler" on public.sgq_tipo as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_ver('qualidade.documentos'::text, ARRAY['admin'::text, 'gestor'::text]) AS acesso_ver)));
create policy "sgq_documento_ler" on public.sgq_documento as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_ver('qualidade.documentos'::text, ARRAY['admin'::text, 'gestor'::text]) AS acesso_ver)));
create policy "sgq_revisao_ler" on public.sgq_revisao as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_ver('qualidade.documentos'::text, ARRAY['admin'::text, 'gestor'::text]) AS acesso_ver)));
create policy "sgq_tipo_esc" on public.sgq_tipo as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.documentos'::text, ARRAY['admin'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.documentos'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "sgq_documento_esc" on public.sgq_documento as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.documentos'::text, ARRAY['admin'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.documentos'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "sgq_revisao_esc" on public.sgq_revisao as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.documentos'::text, ARRAY['admin'::text]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('qualidade.documentos'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "revisao_fila_ler" on public.revisao_fila as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.carteira'::text, ARRAY['admin'::text]) AS acesso_ver) OR ( SELECT acesso_editar('pcp.carteira'::text, ARRAY['admin'::text]) AS acesso_editar))));
create policy "revisao_fila_inserir" on public.revisao_fila as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.carteira'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "revisao_fila_atualizar" on public.revisao_fila as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.carteira'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "revisao_fila_apagar" on public.revisao_fila as PERMISSIVE for DELETE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.carteira'::text, ARRAY['admin'::text]) AS acesso_editar)));
create policy "pcp_cliente_acompanhado_ler" on public.pcp_cliente_acompanhado as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.leadTime'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_ver('comercial.leadTime'::text, ARRAY[]::text[]) AS acesso_ver))));
create policy "pcp_cliente_acompanhado_gravar" on public.pcp_cliente_acompanhado as PERMISSIVE for INSERT to authenticated with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.leadTime'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "pcp_cliente_acompanhado_mudar" on public.pcp_cliente_acompanhado as PERMISSIVE for UPDATE to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.leadTime'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.leadTime'::text, ARRAY[]::text[]) AS acesso_editar)));
create policy "comercial_impressao_ler" on public.comercial_impressao as PERMISSIVE for SELECT to authenticated using (((empresa_id = empresa_atual()) AND (acesso_ver('comercial.entregas'::text, ARRAY[]::text[]) OR acesso_ver('comercial.expedicao'::text, ARRAY[]::text[]) OR acesso_ver('comercial.expedicaoGestao'::text, ARRAY[]::text[]) OR acesso_ver('pcp.carteira'::text, ARRAY[]::text[]))));
create policy "comercial_impressao_gravar" on public.comercial_impressao as PERMISSIVE for INSERT to authenticated with check (((empresa_id = empresa_atual()) AND (acesso_editar('comercial.entregas'::text, ARRAY[]::text[]) OR acesso_editar('comercial.expedicao'::text, ARRAY[]::text[]))));
create policy "comercial_impressao_mudar" on public.comercial_impressao as PERMISSIVE for UPDATE to authenticated using (((empresa_id = empresa_atual()) AND (acesso_editar('comercial.entregas'::text, ARRAY[]::text[]) OR acesso_editar('comercial.expedicao'::text, ARRAY[]::text[])))) with check ((empresa_id = empresa_atual()));
create policy "comercial_anotacao_ler" on public.comercial_anotacao as PERMISSIVE for SELECT to authenticated using (((empresa_id = empresa_atual()) AND (acesso_ver('comercial.entregas'::text, ARRAY[]::text[]) OR acesso_ver('comercial.expedicao'::text, ARRAY[]::text[]) OR acesso_ver('comercial.expedicaoGestao'::text, ARRAY[]::text[]) OR acesso_ver('pcp.carteira'::text, ARRAY[]::text[]))));
create policy "comercial_anotacao_gravar" on public.comercial_anotacao as PERMISSIVE for INSERT to authenticated with check (((empresa_id = empresa_atual()) AND (acesso_editar('comercial.entregas'::text, ARRAY[]::text[]) OR acesso_editar('comercial.expedicao'::text, ARRAY[]::text[]))));
create policy "comercial_anotacao_mudar" on public.comercial_anotacao as PERMISSIVE for UPDATE to authenticated using (((empresa_id = empresa_atual()) AND (acesso_editar('comercial.entregas'::text, ARRAY[]::text[]) OR acesso_editar('comercial.expedicao'::text, ARRAY[]::text[])))) with check ((empresa_id = empresa_atual()));
create policy "pcp_entrega_retirada_ler" on public.pcp_entrega_retirada as PERMISSIVE for SELECT to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND (( SELECT acesso_ver('pcp.carteira'::text, ARRAY[]::text[]) AS acesso_ver) OR ( SELECT acesso_editar('pcp.carteira'::text, ARRAY[]::text[]) AS acesso_editar))));
create policy "pcp_entrega_retirada_escrever" on public.pcp_entrega_retirada as PERMISSIVE for ALL to authenticated using (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.carteira'::text, ARRAY[]::text[]) AS acesso_editar))) with check (((empresa_id = ( SELECT empresa_atual() AS empresa_atual)) AND ( SELECT acesso_editar('pcp.carteira'::text, ARRAY[]::text[]) AS acesso_editar)));

-- views

-- permissões (o Supabase dá acesso total por padrão; aqui fica só o que a plataforma concede)
revoke all on table public.comercial_anotacao from anon, authenticated;
grant insert, select, update on table public.comercial_anotacao to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.comercial_anotacao to service_role;
revoke all on table public.comercial_impressao from anon, authenticated;
grant insert, select, update on table public.comercial_impressao to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.comercial_impressao to service_role;
revoke all on table public.ensaios from anon, authenticated;
grant delete, insert, select, update on table public.ensaios to authenticated;
grant delete, insert, select, update on table public.ensaios to service_role;
revoke all on table public.modelos from anon, authenticated;
grant delete, insert, select, update on table public.modelos to authenticated;
grant delete, insert, select, update on table public.modelos to service_role;
revoke all on table public.pcp_cliente_acompanhado from anon, authenticated;
grant insert, select, update on table public.pcp_cliente_acompanhado to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.pcp_cliente_acompanhado to service_role;
revoke all on table public.pcp_entrega_retirada from anon, authenticated;
grant delete, insert, select, update on table public.pcp_entrega_retirada to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.pcp_entrega_retirada to service_role;
revoke all on table public.revisao_fila from anon, authenticated;
grant delete, insert, select, update on table public.revisao_fila to authenticated;
grant delete, insert, select, update on table public.revisao_fila to service_role;
revoke all on table public.sgq_documento from anon, authenticated;
grant delete, insert, select, update on table public.sgq_documento to authenticated;
grant delete, insert, select, update on table public.sgq_documento to service_role;
revoke all on table public.sgq_revisao from anon, authenticated;
grant delete, insert, select, update on table public.sgq_revisao to authenticated;
grant delete, insert, select, update on table public.sgq_revisao to service_role;
revoke all on table public.sgq_tipo from anon, authenticated;
grant delete, insert, select, update on table public.sgq_tipo to authenticated;
grant delete, insert, select, update on table public.sgq_tipo to service_role;
revoke all on table public.tela_registro from anon, authenticated;
grant insert, select on table public.tela_registro to authenticated;
grant delete, insert, references, select, trigger, truncate, update on table public.tela_registro to service_role;
revoke all on table public.tipos_teste from anon, authenticated;
grant delete, insert, select, update on table public.tipos_teste to authenticated;
grant delete, insert, select, update on table public.tipos_teste to service_role;

-- Sequenciamento: dias de feriado em que a fábrica decidiu trabalhar.
begin;

create table if not exists public.pcp_feriado_trabalhado (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references public.empresas(id) on delete cascade,
  dia           date not null,
  nome          text,
  observacao    text check (observacao is null or length(observacao) <= 500),
  decidido_em   timestamptz not null default now(),
  decidido_por  uuid references auth.users(id) on delete set null default auth.uid()
);

create unique index if not exists pcp_feriado_trabalhado_unico
  on public.pcp_feriado_trabalhado (empresa_id, dia);

drop trigger if exists set_empresa_pcp_feriado_trabalhado on public.pcp_feriado_trabalhado;
create trigger set_empresa_pcp_feriado_trabalhado
  before insert on public.pcp_feriado_trabalhado
  for each row execute function public.set_empresa_id();

alter table public.pcp_feriado_trabalhado enable row level security;

drop policy if exists pcp_feriado_trabalhado_ler on public.pcp_feriado_trabalhado;
create policy pcp_feriado_trabalhado_ler on public.pcp_feriado_trabalhado
  for select to authenticated using (
    empresa_id = public.empresa_atual()
    and (public.acesso_ver('pcp.sequenciar', array['gestor','pcp'])
         or public.acesso_editar('pcp.sequenciar', array['gestor','pcp']))
  );

drop policy if exists pcp_feriado_trabalhado_escrever on public.pcp_feriado_trabalhado;
create policy pcp_feriado_trabalhado_escrever on public.pcp_feriado_trabalhado
  for all to authenticated
  using (empresa_id = public.empresa_atual() and public.acesso_editar('pcp.sequenciar', array['gestor','pcp']))
  with check (empresa_id = public.empresa_atual() and public.acesso_editar('pcp.sequenciar', array['gestor','pcp']));

revoke all on table public.pcp_feriado_trabalhado from anon;
grant select, insert, update, delete on table public.pcp_feriado_trabalhado to authenticated;
grant all on table public.pcp_feriado_trabalhado to service_role;

commit;

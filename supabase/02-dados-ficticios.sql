-- =====================================================================
-- 02-dados-ficticios.sql
-- Dados 100% fictícios de uma fábrica genérica ("Indústria Demo").
-- Cria a função public.demo_popular(), que apaga e recria tudo, com datas
-- relativas a hoje (a demo nunca fica "velha"), e roda uma vez no final.
-- Pode ser rodado de novo a qualquer momento para restaurar a demonstração.
-- =====================================================================

create or replace function public.demo_popular()
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  emp constant uuid := '00000000-0000-4000-8000-000000000001';
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  maquinas text[] := array[
    'Linha Alfa','Linha Beta','Pintura 01','Pintura 02','Prensa 01','Prensa 02',
    'Centro de Usinagem 01','Inspeção 01','Compressor 01','Compressor 02','Chiller 01',
    'Caldeira','Ponte Rolante','Empilhadeira 01','Esteira de Expedição','Misturador 01'];
  crit text[] := array['A','A','B','A','A','B','B','C','A','B','B','A','B','C','C','B'];
  setor_maq text[] := array['Produção','Produção','Produção','Produção','Produção','Produção',
    'Produção','Produção','Utilidades','Utilidades','Utilidades','Utilidades','Logística','Logística','Expedição','Produção'];
  tecnicos text[] := array['Helena Castro','Igor Martins','Murilo Pereira','Heitor Vieira','Patrícia Monteiro'];
  solicitantes text[] := array['Fernanda Alves','Raul Nunes','Beatriz Cardoso','Valter Barros','Débora Teixeira','Rogério Moreira','Mariana Rezende','Otávio Prado'];
  setores_sol text[] := array['Produção','Produção','Produção','Qualidade','Logística','Expedição','PCP','Almoxarifado'];
  problemas text[] := array[
    'Vazamento de óleo hidráulico','Ruído anormal no motor principal','Sensor de posição sem leitura',
    'Resistência de aquecimento queimada','Correia com desgaste','Falha no painel elétrico (disjuntor desarmando)',
    'Temperatura acima do normal','Válvula pneumática travando','Rolamento com vibração alta',
    'Botão de emergência sem retorno','Mangueira de ar ressecada','Parafusos de fixação soltos',
    'Lubrificação insuficiente no fuso','Contator queimado','Bomba de refrigeração sem pressão'];
  servicos text[] := array[
    'Troca do retentor e reposição do óleo','Substituição do rolamento e alinhamento','Ajuste e troca do sensor',
    'Troca da resistência e teste de aquecimento','Troca da correia e tensionamento','Troca do disjuntor e reaperto dos bornes',
    'Limpeza do trocador de calor','Troca da válvula solenoide','Balanceamento e troca do rolamento',
    'Troca do bloco de contato da emergência','Troca da mangueira','Reaperto geral e torque conferido',
    'Lubrificação e limpeza do fuso','Troca do contator','Troca do selo mecânico da bomba'];
  prediais text[] := array['Lâmpada queimada no corredor da produção','Torneira pingando no vestiário',
    'Porta do almoxarifado emperrada','Calha entupida sobre a expedição','Ar-condicionado da sala de reuniões sem gelar',
    'Tomada sem energia no laboratório'];
  melhorias text[] := array['Instalar suporte para ferramentas na bancada','Proteção acrílica no painel do operador',
    'Iluminação LED na área de setup','Identificação visual dos pontos de lubrificação'];
  i int; n int; m int; r double precision; ab timestamptz; ini timestamptz; fim timestamptz;
  tipo_ text; urg text; est text; tec text; loc text; descr text; serv text;
  pid uuid; plano_ids uuid[]; mref date;
  parada_id uuid; prop uuid; forn uuid[]; equip uuid[]; locais uuid[]; pend uuid;
begin
  perform setseed(0.42);

  -- limpa tudo da empresa demo (ordem respeita as chaves estrangeiras)
  delete from public.nr_proposta_pendencia where empresa_id = emp;
  delete from public.nr_etapa_proposta where empresa_id = emp;
  delete from public.nr_investimento where empresa_id = emp;
  delete from public.nr_proposta where empresa_id = emp;
  delete from public.nr_pendencia_etapa where empresa_id = emp;
  delete from public.nr_historico where empresa_id = emp;
  delete from public.nr_anexo where empresa_id = emp;
  delete from public.nr_pendencia where empresa_id = emp;
  delete from public.nr_equipamento where empresa_id = emp;
  delete from public.nr_local where empresa_id = emp;
  delete from public.nr_fornecedor where empresa_id = emp;
  delete from public.nr_obrigacao_legal where empresa_id = emp;
  delete from public.nr_documento where empresa_id = emp;
  delete from public.nr_cronograma where empresa_id = emp;
  delete from public.manutencao_anexo where empresa_id = emp;
  delete from public.manutencao_chamados where empresa_id = emp;
  delete from public.manutencao_plano where empresa_id = emp;
  delete from public.manutencao_horimetro where empresa_id = emp;
  delete from public.manutencao_parada_item where empresa_id = emp;
  delete from public.manutencao_parada where empresa_id = emp;
  delete from public.manutencao_reuniao_ata where empresa_id = emp;
  delete from public.manutencao_tecnico where empresa_id = emp;
  delete from public.manutencao_equipamento where empresa_id = emp;
  delete from public.reuniao_acao_evento where empresa_id = emp;
  delete from public.reuniao_acao where empresa_id = emp;
  delete from public.tarefa_pessoal where empresa_id = emp;
  delete from public.aviso_leitura where aviso_id in (select id from public.aviso where empresa_id = emp);
  delete from public.aviso where empresa_id = emp;
  delete from public.audit_log where empresa_id = emp;

  insert into public.empresas (id, nome) values (emp, 'Indústria Demo (fictícia)')
  on conflict (id) do update set nome = excluded.nome;

  -- setores
  delete from public.setor where empresa_id = emp;
  insert into public.setor (empresa_id, nome)
  select emp, x from unnest(array['Administrativo','PCP','Qualidade','Laboratório','Engenharia','Manutenção',
    'Comercial','Logística','Expedição','Almoxarifado','RH','Segurança do Trabalho','Produção','Utilidades']) x;

  -- equipe e equipamentos
  insert into public.manutencao_tecnico (empresa_id, nome) select emp, x from unnest(tecnicos) x;
  for i in 1..array_length(maquinas,1) loop
    insert into public.manutencao_equipamento (empresa_id, nome, criticidade) values (emp, maquinas[i], crit[i]);
  end loop;

  -- plano anual de preventivas
  insert into public.manutencao_plano (empresa_id, setor, maquina, componente, servico, meses, horas_intervalo)
  select emp, setor_maq[k], maquinas[k], c.componente, c.servico, c.meses::smallint[], c.horas
  from generate_series(1, array_length(maquinas,1)) k
  cross join lateral (values
    ('Sistema hidráulico','Troca de filtro e análise do óleo', array[1,4,7,10], null::int),
    ('Painel elétrico','Reaperto de bornes e termografia', array[3,9], null::int),
    ('Lubrificação geral','Lubrificar conforme carta de lubrificação', array[1,2,3,4,5,6,7,8,9,10,11,12], null::int)
  ) as c(componente, servico, meses, horas)
  where k <= 8 or c.componente <> 'Sistema hidráulico';
  insert into public.manutencao_plano (empresa_id, setor, maquina, componente, servico, meses, horas_intervalo) values
    (emp,'Utilidades','Compressor 01','Elemento compressor','Troca de óleo, filtro de ar e separador','{}',4000),
    (emp,'Utilidades','Compressor 02','Elemento compressor','Troca de óleo, filtro de ar e separador','{}',4000),
    (emp,'Utilidades','Caldeira','Inspeção NR-13','Inspeção periódica de segurança', array[6]::smallint[], null),
    (emp,'Logística','Ponte Rolante','Cabo de aço e freio','Inspeção do cabo, gancho e freio', array[2,5,8,11]::smallint[], null);

  -- horímetro mensal das máquinas principais
  for m in 0..11 loop
    insert into public.manutencao_horimetro (empresa_id, maquina, ano, mes, horas)
    select emp, x,
      extract(year from (hoje - (m || ' months')::interval))::smallint,
      extract(month from (hoje - (m || ' months')::interval))::smallint,
      (5000 + (11 - m) * 480 + round((random()*40)::numeric,1))
    from unnest(array['Linha Alfa','Linha Beta','Pintura 02','Compressor 01','Compressor 02']) x;
  end loop;

  -- chamados dos últimos 12 meses
  for i in 1..420 loop
    n := 1 + floor(random() * array_length(maquinas,1))::int;
    ab := (hoje - (floor(random()*365))::int) + make_interval(hours => 6 + floor(random()*14)::int, mins => floor(random()*60)::int);
    r := random();
    if r < 0.62 then
      tipo_ := 'Manutenção industrial'; loc := maquinas[n];
      descr := problemas[1 + floor(random()*array_length(problemas,1))::int];
      serv := servicos[1 + floor(random()*array_length(servicos,1))::int];
    elsif r < 0.80 then
      tipo_ := 'Preventiva'; loc := maquinas[n]; descr := 'Preventiva do plano: lubrificação e inspeção'; serv := 'Executada conforme plano, sem anomalias';
    elsif r < 0.93 then
      tipo_ := 'Manutenção predial'; loc := 'Prédio';
      descr := prediais[1 + floor(random()*array_length(prediais,1))::int]; serv := 'Serviço predial executado';
    else
      tipo_ := 'Melhoria'; loc := maquinas[n];
      descr := melhorias[1 + floor(random()*array_length(melhorias,1))::int]; serv := 'Melhoria implantada';
    end if;
    urg := case when tipo_ = 'Preventiva' then 'Baixa'
                when random() < 0.12 and crit[n] = 'A' then 'Máquina parada'
                when random() < 0.35 then 'Alta' when random() < 0.7 then 'Média' else 'Baixa' end;
    tec := tecnicos[1 + floor(random()*array_length(tecnicos,1))::int];
    -- os mais antigos estão concluídos; os recentes ficam espalhados pelos estados
    if ab < hoje - 20 or random() < 0.55 then est := case when random() < 0.04 then 'cancelado' else 'concluido' end;
    else est := (array['aberto','aberto','em_andamento','aguardando_peca','aguardando_fornecedor'])[1 + floor(random()*5)::int];
    end if;
    ini := case when est = 'aberto' then null else ab + make_interval(mins => 10 + floor(random() * case when urg = 'Máquina parada' then 40 else 1200 end)::int) end;
    fim := case when est in ('concluido','cancelado') then ini + make_interval(mins => 30 + floor(random()*480)::int) end;
    insert into public.manutencao_chamados (empresa_id, origem, aberto_em, solicitante, setor, local, descricao, urgencia, tipo,
      estado, iniciado_em, tecnico, tecnico_em, aguardando_o_que, aguardando_desde, realizado_em, servico_realizado,
      horas_trabalhadas, fechado_em, custo_estimado)
    values (emp, 'plataforma', ab,
      case when tipo_ = 'Preventiva' then 'Plano preventivo' else solicitantes[1 + floor(random()*array_length(solicitantes,1))::int] end,
      case when tipo_ = 'Preventiva' then setor_maq[n] else setores_sol[1 + floor(random()*array_length(setores_sol,1))::int] end,
      loc, descr, urg, tipo_, est, ini,
      case when est = 'aberto' then null else tec end,
      case when est = 'aberto' then null else ini end,
      case est when 'aguardando_peca' then 'Peça de reposição solicitada ao almoxarifado' when 'aguardando_fornecedor' then 'Orçamento com fornecedor externo' end,
      case when est like 'aguardando%' then ini + interval '2 hours' end,
      case when est = 'concluido' then (fim at time zone 'America/Sao_Paulo')::date end,
      case when est = 'concluido' then serv end,
      case when est = 'concluido' then round((extract(epoch from fim - ini)/3600)::numeric, 1) end,
      fim,
      case when random() < 0.2 then round((150 + random()*3500)::numeric, 2) end);
  end loop;

  -- integração com o MES simulado: uma quebra recente na Linha Beta (chamado com máquina parada)
  -- aparece como parada de manutenção nos eventos da linha e derruba o OEE daquele dia
  mref := (select max(d)::date from generate_series(hoje - 6, hoje - 1, interval '1 day') d where extract(isodow from d) < 6);
  ab := (mref + time '09:12') at time zone 'America/Sao_Paulo';
  insert into public.manutencao_chamados (empresa_id, origem, aberto_em, solicitante, setor, local, descricao, urgencia, tipo,
    estado, iniciado_em, tecnico, tecnico_em, realizado_em, servico_realizado, horas_trabalhadas, fechado_em, custo_estimado)
  values (emp, 'plataforma', ab, 'Fernanda Alves', 'Produção', 'Linha Beta', 'Rolamento do lote_parcial de tração com vibração alta, linha parada',
    'Máquina parada', 'Manutenção industrial', 'concluido', ab + interval '12 minutes', 'Igor Martins', ab + interval '12 minutes',
    mref, 'Troca do rolamento e alinhamento do lote_parcial de tração', 3.4, ab + interval '3 hours 40 minutes', 1840.00);

  -- preventivas do mês corrente, ligadas ao plano (algumas já feitas, outras pendentes)
  for pid in select id from public.manutencao_plano where empresa_id = emp and extract(month from hoje)::smallint = any(meses) loop
    est := case when random() < 0.45 then 'concluido' else 'aberto' end;
    insert into public.manutencao_chamados (empresa_id, origem, aberto_em, solicitante, setor, local, descricao, urgencia, tipo, estado,
      plano_id, plano_ids, plano_ano, plano_mes, tecnico, iniciado_em, fechado_em, realizado_em, servico_realizado, horas_trabalhadas)
    select emp, 'plataforma', date_trunc('month', hoje)::timestamptz + interval '7 hours', 'Plano preventivo', p.setor, p.maquina,
      p.componente || ': ' || coalesce(p.servico, ''), 'Baixa', 'Preventiva', est,
      p.id, array[p.id], extract(year from hoje)::smallint, extract(month from hoje)::smallint,
      case when est = 'concluido' then tecnicos[1 + floor(random()*5)::int] end,
      case when est = 'concluido' then date_trunc('month', hoje)::timestamptz + interval '1 day 8 hours' end,
      case when est = 'concluido' then date_trunc('month', hoje)::timestamptz + interval '1 day 10 hours' end,
      case when est = 'concluido' then date_trunc('month', hoje)::date + 1 end,
      case when est = 'concluido' then 'Executada conforme plano' end,
      case when est = 'concluido' then 2 end
    from public.manutencao_plano p where p.id = pid;
  end loop;

  -- preventivas dos meses anteriores desde o início do registro (01/09/2026): quase todas feitas, poucas atrasadas
  for mref in select generate_series(date '2026-09-01', (date_trunc('month', hoje) - interval '1 month')::date, interval '1 month')::date loop
    for pid in select id from public.manutencao_plano where empresa_id = emp and extract(month from mref)::smallint = any(meses) loop
      continue when random() < 0.04;
      tec := tecnicos[1 + floor(random()*5)::int];
      ini := mref::timestamptz + make_interval(days => floor(random()*20)::int, hours => 8);
      insert into public.manutencao_chamados (empresa_id, origem, aberto_em, solicitante, setor, local, descricao, urgencia, tipo, estado,
        plano_id, plano_ids, plano_ano, plano_mes, tecnico, tecnico_em, iniciado_em, fechado_em, realizado_em, servico_realizado, horas_trabalhadas)
      select emp, 'plataforma', mref::timestamptz + interval '7 hours', 'Plano preventivo', p.setor, p.maquina,
        p.componente || ': ' || coalesce(p.servico, ''), 'Baixa', 'Preventiva', 'concluido',
        p.id, array[p.id], extract(year from mref)::smallint, extract(month from mref)::smallint,
        tec, ini, ini, ini + interval '2 hours', (ini at time zone 'America/Sao_Paulo')::date, 'Executada conforme plano', 2
      from public.manutencao_plano p where p.id = pid;
    end loop;
  end loop;

  -- parada programada
  insert into public.manutencao_parada (empresa_id, nome, ano, inicio, fim, situacao, observacoes)
  values (emp, 'Parada programada de fim de ano', extract(year from hoje)::smallint,
          make_date(extract(year from hoje)::int, 12, 22), make_date(extract(year from hoje)::int + 1, 1, 6), 'aprovada',
          'Janela de 15 dias com a fábrica parada.')
  returning id into parada_id;
  insert into public.manutencao_parada_item (empresa_id, parada_id, equipamento, atividade, tipo, fornecedor, executor,
    valor_previsto, valor_material, valor_mao_obra, status_orcamento, status_execucao, prioridade, recorrente) values
    (emp, parada_id, 'Linha Alfa', 'Revisão geral do cabeçote de pintura', 'Manutencao', 'Hidráulica Sul (fictícia)', 'Terceiro', 18500, 9800, 8700, 'Aprovado', 'Pendente', 'Alta', false),
    (emp, parada_id, 'Linha Beta', 'Troca das resistências da estufa', 'Manutencao', null, 'Interno', 4200, 4200, 0, 'Comprado', 'Pendente', 'Alta', false),
    (emp, parada_id, 'Compressor 01', 'Revisão de 40 mil horas', 'Preventiva', 'Ar Comprimido Brasil (fictícia)', 'Terceiro', 12900, 7400, 5500, 'Orcado', 'Pendente', 'Alta', true),
    (emp, parada_id, 'Caldeira', 'Inspeção de segurança NR-13', 'Preventiva', 'Inspeções Delta (fictícia)', 'Terceiro', 6800, 0, 6800, 'Aprovado', 'Pendente', 'Alta', true),
    (emp, parada_id, 'Ponte Rolante', 'Troca do cabo de aço', 'Manutencao', null, 'Misto', 5300, 3900, 1400, 'A orcar', 'Pendente', 'Media', false),
    (emp, parada_id, 'Prédio', 'Pintura de demarcação de piso', 'Melhoria', null, 'Interno', 3600, 3600, 0, 'Orcado', 'Pendente', 'Baixa', false),
    (emp, parada_id, 'Pintura 02', 'Troca do lote_parcial de borracha e do mancal', 'Manutencao', 'Extrusão Técnica (fictícia)', 'Terceiro', 42000, 36000, 6000, 'A orcar', 'Pendente', 'Media', false),
    (emp, parada_id, 'Chiller 01', 'Limpeza do condensador e carga de gás', 'Preventiva', null, 'Interno', 2100, 1500, 600, 'Dispensa orcamento', 'Pendente', 'Media', true);

  -- reunião de alinhamento da manutenção
  insert into public.manutencao_reuniao_ata (empresa_id, data, texto) values
    (emp, hoje - 7, 'Pauta: backlog de chamados, preventivas do mês e itens da parada. Decidido priorizar a Linha Beta (3 falhas no mês).'),
    (emp, hoje - 14, 'Pauta: MTBF das máquinas críticas e compras pendentes. Peças do compressor chegam na próxima semana.');
  insert into public.reuniao_acao (empresa_id, o_que, setor, responsavel, prazo, prazo_inicial, situacao, origem, contexto) values
    (emp, 'Levantar causa raiz das falhas repetidas na Linha Beta', 'Manutenção', 'Murilo Pereira', hoje + 5, hoje + 5, 'aberta', 'manutencao', 'Reunião de alinhamento'),
    (emp, 'Cotar kit de reparo do matriz da Linha Alfa com dois fornecedores', 'Manutenção', 'Helena Castro', hoje + 10, hoje + 3, 'aberta', 'manutencao', 'Parada programada'),
    (emp, 'Atualizar carta de lubrificação das prensas', 'Manutenção', 'Igor Martins', hoje - 2, hoje - 2, 'aberta', 'manutencao', null),
    (emp, 'Treinar operadores no check-list diário das injetoras', 'Produção', 'Heitor Vieira', hoje - 5, hoje - 5, 'feita', 'manutencao', null);

  -- ===================== NR-12 =====================
  insert into public.nr_local (empresa_id, codigo, nome, tipo, area_m2, dominio) values
    (emp, 'P1', 'Pavilhão de produção', 'industrial', 4200, 'proprio'),
    (emp, 'P2', 'Almoxarifado e expedição', 'logística', 1600, 'proprio'),
    (emp, 'P3', 'Central de utilidades', 'utilidades', 350, 'proprio');
  select array_agg(id order by codigo) into locais from public.nr_local where empresa_id = emp;

  insert into public.nr_fornecedor (empresa_id, codigo, nome, responsavel_tecnico, crea, formalidade_ok) values
    (emp, 'F1', 'Alfa Automação e Segurança (fictícia)', 'Eng. Responsável A', 'CREA 000001', true),
    (emp, 'F2', 'Beta Engenharia de Máquinas (fictícia)', 'Eng. Responsável B', 'CREA 000002', true),
    (emp, 'F3', 'Gama Serviços Elétricos (fictícia)', null, null, false);
  select array_agg(id order by codigo) into forn from public.nr_fornecedor where empresa_id = emp;

  insert into public.nr_equipamento (empresa_id, chave, nome, tag, patrimonio, setor, local_id, grupo, apr_emitida_em,
    secoes_nr12_nao_atende, valor_material, valor_mao_de_obra, valor_total, categoria_seguranca, performance_level, norma_categoria)
  select emp, lower(replace(x.nome, ' ', '-')), x.nome, x.tag, x.pat, 'Produção', locais[1], x.grupo, hoje - x.dias,
    x.secoes, x.mat, x.mo, x.mat + x.mo, x.cat, x.pl, 'ISO 13849-1'
  from (values
    ('Linha Alfa','INJ-01','1001','maquina_com_apr', 180, array['12.38','12.42','12.56'], 14200::numeric, 9800::numeric, '3','d'),
    ('Linha Beta','INJ-02','1002','maquina_com_apr', 180, array['12.38','12.56'], 11800, 7600, '3','d'),
    ('Pintura 01','INJ-03','1003','maquina_com_apr', 150, array['12.38'], 6900, 4200, '3','d'),
    ('Pintura 02','EXT-01','1010','maquina_com_apr', 210, array['12.38','12.47','12.56','12.86'], 22800, 13500, '4','e'),
    ('Prensa 01','PRE-01','1020','maquina_com_apr', 240, array['12.38','12.39','12.42'], 31500, 16800, '4','e'),
    ('Prensa 02','PRE-02','1042','maquina_com_apr', 240, array['12.38','12.42'], 27400, 14100, '4','e'),
    ('Centro de Usinagem 01','CNC-01','1030','maquina_com_apr', 120, array['12.38'], 4300, 2900, '3','d'),
    ('Misturador 01','MIS-01','1050','maquina_com_apr', 90, array['12.38','12.47'], 8800, 5100, '3','c')
  ) as x(nome, tag, pat, grupo, dias, secoes, mat, mo, cat, pl);
  insert into public.nr_equipamento (empresa_id, chave, nome, setor, local_id, grupo, quantidade) values
    (emp, 'furadeiras-de-bancada', 'Furadeiras de bancada', 'Manutenção', locais[1], 'grupo_sem_orcamento', 4),
    (emp, 'esmeris', 'Esmeris', 'Manutenção', locais[1], 'grupo_sem_orcamento', 3),
    (emp, 'compressores', 'Compressores', 'Utilidades', locais[3], 'utilidade', 2),
    (emp, 'docas', 'Docas de expedição', 'Expedição', locais[2], 'predial', 3);
  select array_agg(id order by nome) into equip from public.nr_equipamento where empresa_id = emp and grupo = 'maquina_com_apr';

  -- pendências: máquinas (A), sistema/programa (B), prédio (C)
  insert into public.nr_pendencia (empresa_id, codigo, categoria, titulo, descricao_risco, acao_proposta, equipamento_id, local_id,
    normas, hrn, valor_estimado, origem_valor, status, responsavel, area_responsavel, prazo, proxima_etapa, proxima_etapa_em, concluida_em, fonte)
  select emp, 'A-' || g, 'risco_maquina',
    'Proteção da zona de ' || (array['aplicação','lotes_parciais de tração','alimentação','estampagem','reprocesso'])[1 + g % 5] || ' · ' || e.nome,
    'Acesso à zona perigosa sem proteção fixa ou móvel intertravada.',
    'Instalar proteção móvel com chave de segurança monitorada por relé de segurança.',
    e.id, locais[1], array['NR-12'],
    (array[250, 160, 120, 90, 60, 45, 30, 18])[1 + (g - 1) % 8],
    round((6000 + random()*24000)::numeric, -2),
    (array['proposta_formal','estimativa_interna','sem_orcamento'])[1 + g % 3],
    (array['pendente','orcado','aprovado','em_execucao','concluido','pendente'])[1 + g % 6],
    (array['Murilo Pereira','Helena Castro','Engenharia'])[1 + g % 3], 'Manutenção',
    hoje + ((g * 23) % 200) - 40,
    case when g % 6 <> 4 then 'Cobrar orçamento do fornecedor' end,
    case when g % 6 <> 4 then hoje + (g % 15) end,
    case when g % 6 = 4 then hoje - (g * 3) end,
    'APR da máquina'
  from generate_series(1, 12) g
  join lateral (select id, nome from public.nr_equipamento where id = equip[1 + (g - 1) % array_length(equip,1)]) e on true;

  insert into public.nr_pendencia (empresa_id, codigo, categoria, titulo, acao_proposta, normas, hrn, valor_estimado, origem_valor,
    status, responsavel, area_responsavel, prazo, concluida_em, fonte) values
    (emp, 'B-1', 'sistema_programa', 'Procedimento de bloqueio e etiquetagem (LOTO) para todas as máquinas', 'Elaborar procedimento e treinar equipe', array['NR-12','NR-10'], null, 4500, 'estimativa_interna', 'em_execucao', 'Segurança do Trabalho', 'SESMT', hoje + 45, null, 'Levantamento interno'),
    (emp, 'B-2', 'sistema_programa', 'Capacitação NR-12 dos operadores', 'Treinamento de 8 h por operador', array['NR-12'], null, 7200, 'proposta_formal', 'aprovado', 'RH', 'RH', hoje + 60, null, 'Levantamento interno'),
    (emp, 'B-3', 'sistema_programa', 'Sinalização de segurança nas máquinas', 'Adesivos e placas conforme NR-26', array['NR-12','NR-26'], null, 2800, 'estimativa_interna', 'concluido', 'Segurança do Trabalho', 'SESMT', hoje - 30, hoje - 35, 'Levantamento interno'),
    (emp, 'B-4', 'trabalho_altura', 'Linha de vida no telhado do pavilhão', 'Instalar linha de vida certificada', array['NR-35'], 96, 18500, 'proposta_formal', 'orcado', 'Engenharia', 'Manutenção', hoje + 90, null, 'Inspeção de altura'),
    (emp, 'C-1', 'predio_investimento', 'Guarda-corpo do mezanino do almoxarifado', 'Instalar guarda-corpo com rodapé', array['NR-8'], 72, 9600, 'estimativa_interna', 'pendente', 'Engenharia', 'Manutenção', hoje + 120, null, 'Vistoria predial'),
    (emp, 'C-2', 'predio_verificacao', 'Laudo de SPDA (para-raios)', 'Contratar medição e laudo', array['NBR 5419'], null, 3200, 'proposta_formal', 'pendente', 'Manutenção', 'Manutenção', hoje + 30, null, 'Vistoria predial'),
    (emp, 'C-3', 'predio_investimento', 'Adequação das escadas fixas da central de utilidades', 'Instalar gaiola e plataformas de descanso', array['NR-12'], 85, 14800, 'sem_orcamento', 'pendente', null, 'Manutenção', hoje + 150, null, 'Vistoria predial');

  insert into public.nr_pendencia_etapa (empresa_id, pendencia_id, tipo, o_que, status, responsavel, prazo, horas, material, valor, concluida_em)
  select emp, p.id, t.tipo,
    case t.tipo when 'fisica' then 'Fabricar e instalar proteção' else 'Relé de segurança e chave monitorada' end,
    case when p.status = 'concluido' then 'concluido' when t.tipo = 'fisica' then p.status else 'pendente' end,
    case t.tipo when 'fisica' then 'Equipe interna' else 'Alfa Automação e Segurança (fictícia)' end,
    p.prazo, case t.tipo when 'fisica' then 24 end, case t.tipo when 'fisica' then 1800 end,
    case t.tipo when 'fisica' then 24*80 + 1800 else round(coalesce(p.valor_estimado,0) * 0.6, 2) end,
    case when p.status = 'concluido' then p.concluida_em end
  from public.nr_pendencia p cross join (values ('fisica'), ('eletrica')) t(tipo)
  where p.empresa_id = emp and p.categoria = 'risco_maquina';

  -- propostas de fornecedores
  for i in 1..5 loop
    insert into public.nr_proposta (empresa_id, codigo, titulo, fornecedor_id, numero, emitida_em, validade_dias, escopo_resumo,
      valor_total, equipamento_id, bloco, decisao, decidido_por, decidido_em, ordem_compra, ordem_compra_em, ordem_compra_valor)
    values (emp, 'P-' || i, 'Adequação NR-12 · ' || (select nome from public.nr_equipamento where id = equip[i]),
      forn[1 + (i - 1) % 3], 'ORC-' || (2400 + i), hoje - (i * 20), 30 + (i % 2) * 30,
      'Proteções móveis intertravadas, relé de segurança e validação',
      round((18000 + i * 7300)::numeric, 2), equip[i], 'maquinas_altura',
      (array['aprovado','pendente','em_negociacao','pendente','reprovado'])[i],
      case when i in (1,5) then 'Diretoria' end, case when i in (1,5) then hoje - (i * 20) + 10 end,
      case when i = 1 then 'OC-7781' end, case when i = 1 then hoje - 8 end, case when i = 1 then 24800 end)
    returning id into prop;
    insert into public.nr_proposta_pendencia (proposta_id, pendencia_id, empresa_id)
    select prop, id, emp from public.nr_pendencia where empresa_id = emp and equipamento_id = equip[i];
    insert into public.nr_etapa_proposta (empresa_id, proposta_id, etapa, ocorrida_em, responsavel, cargo, parecer) values
      (emp, prop, 'solicitado', hoje - (i * 20) - 5, 'Murilo Pereira', 'Coordenador de Manutenção', null),
      (emp, prop, 'analise_tecnica', hoje - (i * 20) + 2, 'Helena Castro', 'Técnica de Segurança', 'Escopo atende às seções apontadas na APR.');
  end loop;

  insert into public.nr_obrigacao_legal (empresa_id, codigo, norma, dispositivo, descricao, prazo, status) values
    (emp, 'O-1', 'NR-12', 'Capacitação', 'Reciclagem da capacitação dos operadores', hoje + 75, 'em_andamento'),
    (emp, 'O-2', 'NR-13', 'Inspeção periódica', 'Inspeção de segurança da caldeira', hoje + 160, 'pendente'),
    (emp, 'O-3', 'NR-35', 'Treinamento', 'Treinamento de trabalho em altura da equipe de manutenção', hoje + 40, 'pendente'),
    (emp, 'O-4', 'NR-10', 'Prontuário', 'Atualização do prontuário das instalações elétricas', hoje + 220, 'pendente');
  insert into public.nr_documento (empresa_id, documento, norma, status, observacao) values
    (emp, 'Inventário de máquinas', 'NR-12', 'recebido', null),
    (emp, 'APRs das máquinas críticas', 'NR-12', 'recebido', '8 de 8 máquinas'),
    (emp, 'Manuais das injetoras em português', 'NR-12', 'solicitado', 'Pedido ao fabricante'),
    (emp, 'Laudo de SPDA', 'NBR 5419', 'pendente', null),
    (emp, 'ART das proteções instaladas', 'NR-12', 'pendente', null);

  insert into public.nr_cronograma (empresa_id, chave, nome, quantidade, tag, patrimonio, setor, engenheiro, tem_apr, custo_apr,
    plano_de_acao, investimento_realizado, orcamento, investimento_a_realizar, prazo_inicial, status)
  select emp, e.chave, e.nome, 1, e.tag, e.patrimonio, e.setor, 'Beta Engenharia de Máquinas (fictícia)', true, 1800,
    'Proteções e comando de segurança', case when random() < 0.4 then round((5000 + random()*15000)::numeric, 2) else 0 end,
    'orcada', e.valor_total, to_char(hoje + 90, 'MM/YYYY'),
    (array['concluido','em_andamento','nao_iniciado'])[1 + floor(random()*3)::int]
  from public.nr_equipamento e where e.empresa_id = emp and e.grupo = 'maquina_com_apr';

  insert into public.nr_investimento (empresa_id, serie, periodo, bloco, competencia, descricao, valor, fonte, conciliado)
  select emp, 'lancamento', to_char(c, 'YYYY-MM'), 'maquinas', c,
    'Adequação NR-12 · ' || (array['Linha Alfa','Prensa 01','Pintura 02','Linha Beta'])[1 + (g % 4)],
    round((4000 + random()*16000)::numeric, 2), 'Notas fiscais', g % 3 <> 0
  from generate_series(1, 10) g, lateral (select (date_trunc('month', hoje) - (g || ' months')::interval)::date c) x;
end;
$$;

revoke all on function public.demo_popular() from public, anon, authenticated;
grant execute on function public.demo_popular() to service_role;

select public.demo_popular();

-- reset diário: o agendamento da Vercel chama esta função; ela só recria se o
-- último reset tiver mais de 20 horas, então chamadas extras não fazem nada.
create table if not exists public.demo_controle (
  id int primary key default 1 check (id = 1),
  ultimo_reset timestamptz not null default now()
);
alter table public.demo_controle enable row level security;
revoke all on table public.demo_controle from anon, authenticated;
insert into public.demo_controle (id, ultimo_reset) values (1, now())
on conflict (id) do update set ultimo_reset = now();

create or replace function public.demo_resetar_diario()
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if exists (select 1 from public.demo_controle where ultimo_reset > now() - interval '20 hours') then
    return false;
  end if;
  perform public.demo_popular();
  update public.demo_controle set ultimo_reset = now() where id = 1;
  return true;
end;
$$;
revoke all on function public.demo_resetar_diario() from public, anon, authenticated;
grant execute on function public.demo_resetar_diario() to service_role;

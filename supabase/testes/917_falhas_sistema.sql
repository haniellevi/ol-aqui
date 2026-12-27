\set ON_ERROR_STOP on
\set QUIET on
-- Etapa 1 · Tarefa 3: falhas e alarme. Registro, leitura só do administrador, resolução e checagem de saúde.
begin;
set local timezone='America/Fortaleza';
reset role;
set local request.jwt.claim.role='';
set local request.jwt.claim.sub='';
select id as reg from microrregioes where slug='corrente-pi' \gset
insert into perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,e_admin) values
 ('user_falha917',:'reg','Comum 917','Corrente','5589999990917',now(),false),
 ('user_admin917',:'reg','Admin 917','Corrente','5589999990918',now(),true);

-- Permissões: só o serviço registra; só administrador lê e resolve; nenhuma conta lê a tabela direto.
do $$ begin
  assert not has_function_privilege('anon','public.registrar_falha(text,integer,boolean)','execute'), 'anon registra falha';
  assert not has_function_privilege('authenticated','public.registrar_falha(text,integer,boolean)','execute'), 'conta comum registra falha';
  assert has_function_privilege('service_role','public.registrar_falha(text,integer,boolean)','execute'), 'serviço não registra falha';
  assert not has_function_privilege('anon','public.admin_falhas_abertas()','execute'), 'anon lê falhas';
  assert has_function_privilege('authenticated','public.admin_falhas_abertas()','execute'), 'administrador não lê falhas';
  assert not has_function_privilege('anon','public.admin_resolver_falha(text,date)','execute'), 'anon resolve falha';
  assert has_function_privilege('authenticated','public.admin_resolver_falha(text,date)','execute'), 'administrador não resolve falha';
  assert not has_function_privilege('authenticated','public.falhas_checar_saude()','execute'), 'conta comum roda a checagem';
  assert not has_function_privilege('anon','public.falhas_limpar_diario_cron()','execute'), 'anon limpa o diário';
  assert not has_table_privilege('anon','public.falhas_sistema','select'), 'anon lê a tabela de falhas';
  assert not has_table_privilege('authenticated','public.falhas_sistema','select'), 'conta comum lê a tabela de falhas';
  assert not has_table_privilege('authenticated','public.falhas_checagem','select'), 'conta comum lê a checagem';
end $$;

-- A chave nova nasce desligada para o público.
do $$ begin
  assert (select valor = '48'::jsonb and publico = false from public.configuracoes
           where chave = 'falhas.rotina_sem_rodar_horas' and microrregiao_id is null), 'chave de horas sem semente 48 desligada';
end $$;

-- Registro: três eventos do mesmo tipo no mesmo dia viram uma linha com contagem 3.
do $$ begin
  perform public.registrar_falha('medicao');
  perform public.registrar_falha('medicao', 2);
  assert (select count(*) from public.falhas_sistema where tipo = 'medicao') = 1, 'eventos do mesmo dia viraram mais de uma linha';
  assert (select contagem from public.falhas_sistema where tipo = 'medicao') = 3, 'contagem de eventos não somou';
  -- Tipo fora da lista é recusado.
  begin
    perform public.registrar_falha('tipo_inventado');
    raise exception 'aceitou tipo fora da lista';
  exception when sqlstate '22023' then null;
  end;
end $$;

-- Situação atual: zero resolve sozinha; evento depois reabre.
do $$ begin
  perform public.registrar_falha('whatsapp_incerta', 2, true);
  assert (select contagem = 2 and resolvida_em is null from public.falhas_sistema
           where tipo = 'whatsapp_incerta' and dia = (now() at time zone 'America/Fortaleza')::date), 'situação não ficou aberta com contagem 2';
  perform public.registrar_falha('whatsapp_incerta', 0, true);
  assert (select resolvida_em is not null from public.falhas_sistema
           where tipo = 'whatsapp_incerta' and dia = (now() at time zone 'America/Fortaleza')::date), 'situação zerada não resolveu sozinha';
  perform public.registrar_falha('whatsapp_incerta');
  assert (select resolvida_em is null from public.falhas_sistema
           where tipo = 'whatsapp_incerta' and dia = (now() at time zone 'America/Fortaleza')::date), 'evento depois de resolvida não reabriu';
end $$;

-- Situação de outro dia que segue aberta é fechada quando chega a situação de hoje (sem cartão duplicado).
insert into public.falhas_sistema (tipo, dia, contagem) values ('funil', (now() at time zone 'America/Fortaleza')::date - 1, 4);
do $$ begin
  perform public.registrar_falha('funil', 1, true);
  assert (select resolvida_em is not null from public.falhas_sistema
           where tipo = 'funil' and dia = (now() at time zone 'America/Fortaleza')::date - 1), 'situação de ontem continuou aberta';
  assert (select count(*) from public.falhas_sistema where tipo = 'funil' and resolvida_em is null) = 1, 'funil com dois cartões abertos';
end $$;

-- Conta comum não lê a lista nem resolve.
set local role authenticated;
select set_config('request.jwt.claim.sub', 'user_falha917', true);
do $$ begin
  begin
    perform public.admin_falhas_abertas();
    raise exception 'conta comum leu a lista de falhas';
  exception when sqlstate '42501' then null;
  end;
  begin
    perform public.admin_resolver_falha('medicao', (now() at time zone 'America/Fortaleza')::date);
    raise exception 'conta comum resolveu falha';
  exception when sqlstate '42501' then null;
  end;
end $$;

-- Administrador lê as abertas (medição e funil de hoje, a de ontem já está fechada) e resolve.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'user_admin917', true);
do $$ begin
  assert (select count(*) from public.admin_falhas_abertas() where tipo in ('medicao', 'funil')) = 2, 'administrador não viu as falhas abertas';
  assert exists (select 1 from public.admin_falhas_abertas() where tipo = 'whatsapp_incerta'), 'evento que reabriu não apareceu na lista';
  perform public.admin_resolver_falha('medicao', (now() at time zone 'America/Fortaleza')::date);
  perform public.admin_resolver_falha('medicao', (now() at time zone 'America/Fortaleza')::date);
  begin
    perform public.admin_resolver_falha('tipo_inventado', current_date);
    raise exception 'resolveu falha que não existe';
  exception when sqlstate 'P0002' then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select resolvida_por = 'user_admin917' and resolvida_em is not null from public.falhas_sistema
           where tipo = 'medicao' and dia = (now() at time zone 'America/Fortaleza')::date), 'resolução não gravou quem resolveu';
end $$;

-- Checagem de saúde: roda sem pg_cron (não inventa rotina parada), grava a hora e zera o que não existe.
reset role;
select public.falhas_checar_saude();
do $$ begin
  assert not exists (select 1 from public.falhas_sistema where tipo in ('rotina_nao_rodou', 'rotina_respondeu_erro')), 'checagem inventou falha de rotina sem pg_cron';
  assert (select count(*) from public.falhas_sistema where tipo = 'limpeza_documento_pf' and contagem > 0) = 0, 'checagem inventou documento vencido';
  assert (select checado_em is not null from public.falhas_checagem where id = 1), 'checagem não gravou a hora';
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'user_admin917', true);
do $$ begin
  assert (select public.admin_falhas_checagem()) is not null, 'administrador não vê a última checagem';
end $$;
reset role;

-- Limpeza do diário sem pg_cron não faz nada e não falha.
do $$ begin
  assert public.falhas_limpar_diario_cron() = 0, 'limpeza do diário sem pg_cron apagou algo';
end $$;

commit;

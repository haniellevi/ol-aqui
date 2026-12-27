\set ON_ERROR_STOP on
\set QUIET on
-- Etapa 1 · Tarefa 3: falhas e alarme. Registro, leitura só do administrador, resolução, checagem de saúde e execuções da limpeza.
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

-- Chave de horas no grupo "falhas" (minúsculo, como os outros grupos).
do $$ begin
  assert (select grupo = 'falhas' from public.configuracoes where chave = 'falhas.rotina_sem_rodar_horas' and microrregiao_id is null), 'grupo da chave de horas não é falhas';
end $$;

-- As funções recriadas mantêm o dono e as permissões de antes (só postgres e service_role).
do $$ begin
  assert (select proacl::text from pg_proc where proname = 'funil_loja_cadastrada' and pronamespace = 'public'::regnamespace) = '{postgres=X/postgres,service_role=X/postgres}', 'permissões do funil mudaram';
  assert (select proacl::text from pg_proc where proname = 'funil_loja_pagou' and pronamespace = 'public'::regnamespace) = '{postgres=X/postgres,service_role=X/postgres}', 'permissões do funil de pagamento mudaram';
  assert (select proacl::text from pg_proc where proname = 'verificacao_loja_expirar_pf' and pronamespace = 'public'::regnamespace) = '{postgres=X/postgres,service_role=X/postgres}', 'permissões da expiração PF mudaram';
end $$;

-- Funil: se gravar a loja no funil falha, o cadastro da loja segue e a falha entra no painel como "funil".
alter table public.funil_lojistas add constraint teste917_funil check (nome_loja <> 'Loja que falha 917');
do $$ declare antes integer; depois integer; loja uuid; begin
  select coalesce((select contagem from public.falhas_sistema where tipo = 'funil' and dia = (now() at time zone 'America/Fortaleza')::date), 0) into antes;
  insert into public.vitrines_lojas (dono_id, microrregiao_id, slug, nome, cidade, whatsapp, tipo, plano, plano_expira_em)
    values ('user_falha917', (select id from public.microrregioes where slug = 'corrente-pi'), 'loja-falha-917', 'Loja que falha 917', 'Corrente', '5589999990919', 'loja', 'full', now() + interval '30 days')
    returning id into loja;
  select coalesce((select contagem from public.falhas_sistema where tipo = 'funil' and dia = (now() at time zone 'America/Fortaleza')::date), 0) into depois;
  assert loja is not null, 'a loja não foi cadastrada';
  assert depois = antes + 1, 'o funil que falhou não entrou no painel';
end $$;
alter table public.funil_lojistas drop constraint teste917_funil;

-- Documento de pessoa física que não pode ser apagado: o pedido fica como está e a falha entra como "limpeza_documento_pf".
alter table public.verificacoes_loja add constraint teste917_pf check (motivo is distinct from 'prazo_esgotado');
insert into public.verificacoes_loja (vitrine_id, perfil_id, identidade, revisao_loja, titular, status, criado_em, nome_completo, nascimento, comprovante, tipo_comprovante)
  values ((select id from public.vitrines_lojas where slug = 'loja-falha-917'), 'user_falha917', 'pendente', 1, 'pf', 'equipe', now() - interval '7 days', 'Teste 917', '1990-01-01', '\x00'::bytea, 'image/jpeg');
do $$ declare antes integer; feitos integer; begin
  select coalesce((select contagem from public.falhas_sistema where tipo = 'limpeza_documento_pf' and dia = (now() at time zone 'America/Fortaleza')::date), 0) into antes;
  feitos := public.verificacao_loja_expirar_pf();
  assert feitos = 0, 'documento que não podia ser apagado contou como apagado';
  assert (select status = 'equipe' from public.verificacoes_loja where perfil_id = 'user_falha917' and titular = 'pf' and nome_completo = 'Teste 917'), 'o pedido mudou mesmo com a falha';
  assert (select contagem from public.falhas_sistema where tipo = 'limpeza_documento_pf' and dia = (now() at time zone 'America/Fortaleza')::date) = antes + 1, 'a falha do documento não entrou no painel';
end $$;
delete from public.verificacoes_loja where perfil_id = 'user_falha917' and titular = 'pf' and nome_completo = 'Teste 917';
alter table public.verificacoes_loja drop constraint teste917_pf;

-- Fila de WhatsApp travada: envio "enviando" há mais de 10 minutos entra como whatsapp_travada na checagem de hora em hora.
insert into public.whatsapp_fila (usuario_id, numero, texto, estado, tentativas, enviar_apos)
  values ('user_falha917', '5589999990917', 'Travada 917', 'enviando', 1, now() - interval '20 minutes');
do $$ begin
  perform public.falhas_checar_saude();
  assert (select contagem = 1 and resolvida_em is null from public.falhas_sistema
           where tipo = 'whatsapp_travada' and dia = (now() at time zone 'America/Fortaleza')::date), 'fila travada não foi anotada';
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

-- Execuções da limpeza: cada rodada grava quantidade e falhas; a tela Hoje lê só a última.
do $$ begin
  assert not has_function_privilege('anon','public.registrar_limpeza(integer,integer)','execute'), 'anon grava execução da limpeza';
  assert not has_function_privilege('authenticated','public.registrar_limpeza(integer,integer)','execute'), 'conta comum grava execução da limpeza';
  assert has_function_privilege('service_role','public.registrar_limpeza(integer,integer)','execute'), 'serviço não grava execução da limpeza';
  assert not has_function_privilege('anon','public.admin_ultima_limpeza()','execute'), 'anon lê a última limpeza';
  assert has_function_privilege('authenticated','public.admin_ultima_limpeza()','execute'), 'administrador não lê a última limpeza';
  assert not has_table_privilege('authenticated','public.limpezas_execucoes','select'), 'conta comum lê a tabela de limpezas';
  assert not has_table_privilege('anon','public.limpezas_execucoes','select'), 'anon lê a tabela de limpezas';
end $$;
insert into public.limpezas_execucoes (executado_em, quantidade, falhas) values
  ('2026-12-26 04:00:00+00', 9, 9), ('2026-12-27 04:00:00+00', 5, 2);
set local role authenticated;
select set_config('request.jwt.claim.sub', 'user_admin917', true);
do $$ declare r record; begin
  select * into r from public.admin_ultima_limpeza();
  assert r.quantidade = 5 and r.falhas = 2, 'a última limpeza não é a mais recente';
end $$;
reset role;
select public.registrar_limpeza(-4, null);
do $$ begin
  assert (select quantidade = 0 and falhas = 0 from public.limpezas_execucoes order by id desc limit 1), 'contagem negativa ou vazia não virou zero';
end $$;

-- Limpeza do diário sem pg_cron não faz nada e não falha.
do $$ begin
  assert public.falhas_limpar_diario_cron() = 0, 'limpeza do diário sem pg_cron apagou algo';
end $$;

commit;

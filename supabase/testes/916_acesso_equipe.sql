\set ON_ERROR_STOP on
\set QUIET on
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text) returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo then raise; end if; end $$;
select id as reg from microrregioes where slug='corrente-pi' \gset
-- Dados fictícios desta tarefa (prefixo acesso_). Administrador principal, administrador comum, moderador e duas contas fora da equipe.
insert into perfis(id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,e_admin,e_super_admin) values
 ('user_acessoSuper',:'reg','Administrador principal de teste','5589999920001',now(),true,true),
 ('user_acessoAdmin',:'reg','Administrador comum de teste','5589999920002',now(),true,false),
 ('user_acessoMod',:'reg','Moderador de teste','5589999920003',now(),false,false),
 ('user_acessoFora',:'reg','Titular fora da equipe','5589999920004',now(),false,false),
 ('user_acessoOutro',:'reg','Outro titular fora da equipe','5589999920005',now(),false,false);
insert into equipe(usuario_id,papel,ativo) values('user_acessoMod','moderador',true);
-- Antes de qualquer teste: as contas de administrador entraram na equipe pelo gatilho de perfis.
select pg_temp.confere(exists(select 1 from equipe where usuario_id='user_acessoSuper' and papel='administrador' and ativo),'administrador principal entra na equipe');
select pg_temp.confere(exists(select 1 from equipe where usuario_id='user_acessoAdmin' and papel='administrador' and ativo),'administrador comum entra na equipe');

-- 1. Administrador comum: conta da equipe só com o administrador principal
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='user_acessoAdmin';
select pg_temp.confere(conta_da_equipe('user_acessoMod') and conta_da_equipe('user_acessoSuper') and conta_da_equipe('user_acessoAdmin'),'conta da equipe reconhece membros e administradores');
select pg_temp.confere(not conta_da_equipe('user_acessoFora'),'conta fora da equipe não é da equipe');
select pg_temp.recusa($q$select admin_registrar_acesso('user_acessoMod','senha_solicitada','Teste de acesso')$q$,'42501');
select pg_temp.recusa($q$select admin_registrar_acesso('user_acessoSuper','senha_solicitada','Teste de acesso')$q$,'42501');
select pg_temp.recusa($q$select admin_registrar_acesso('user_acessoSuper','email_solicitado','Teste de acesso')$q$,'42501');
select admin_registrar_acesso('user_acessoFora','senha_solicitada','Troca de teste');
select admin_registrar_acesso('user_acessoAdmin','senha_solicitada','Troca da própria senha');
select pg_temp.recusa($q$select admin_bloquear_usuario('user_acessoMod',true,'Teste')$q$,'42501');
select pg_temp.recusa($q$select admin_bloquear_usuario('user_acessoSuper',true,'Teste')$q$,'23514');
select pg_temp.recusa($q$select admin_bloquear_usuario('user_acessoAdmin',true,'Teste')$q$,'23514');
select admin_bloquear_usuario('user_acessoOutro',true,'Bloqueio de teste pelo administrador comum');
select admin_bloquear_usuario('user_acessoOutro',false,'Liberado');

-- 2. Administrador comum: número e verificação de quem é da equipe só pelo administrador principal
--    (o cliente não muda o número direto: o gatilho z_proteger_origem_whatsapp desfaz; o caminho real é admin_salvar_usuario)
select pg_temp.recusa(format('select admin_salvar_usuario(%L,%L,%L,%L)','user_acessoMod',admin_usuario('user_acessoMod')->>'atualizado_em','{"whatsapp":"5589999929999"}','Teste de número'),'42501');
select pg_temp.recusa(format('select admin_salvar_usuario(%L,%L,%L,%L)','user_acessoSuper',admin_usuario('user_acessoSuper')->>'atualizado_em','{"whatsapp":"5589999929998"}','Teste de número'),'42501');
select pg_temp.recusa($q$update perfis set e_admin=true where id='user_acessoMod'$q$,'42501');
-- Nome de membro é dado da equipe: o administrador comum não muda (só o principal ou a própria pessoa)
select pg_temp.recusa(format('select admin_salvar_usuario(%L,%L,%L,%L)','user_acessoMod',admin_usuario('user_acessoMod')->>'atualizado_em','{"nome":"Moderador de teste renomeado"}','Correção de nome'),'42501');
-- Número de conta fora da equipe e número da própria conta continuam como antes
select admin_salvar_usuario('user_acessoFora',(admin_usuario('user_acessoFora')->>'atualizado_em')::timestamptz,'{"whatsapp":"5589999929997"}','Número de titular fora da equipe');
select admin_salvar_usuario('user_acessoAdmin',(admin_usuario('user_acessoAdmin')->>'atualizado_em')::timestamptz,'{"whatsapp":"5589999929996"}','Número da própria conta');
reset role;
select pg_temp.confere((select whatsapp from perfis where id='user_acessoMod')='5589999920003','número do membro da equipe preservado');
select pg_temp.confere((select whatsapp from perfis where id='user_acessoFora')='5589999929997','número de conta fora da equipe muda');
select pg_temp.confere((select e_admin from perfis where id='user_acessoMod')=false,'papel do membro preservado');

-- 3. Administrador principal: pode o que o comum não pode
set local role authenticated;
set local request.jwt.claim.sub='user_acessoSuper';
select admin_registrar_acesso('user_acessoMod','senha_solicitada','Troca pelo administrador principal');
select admin_registrar_acesso('user_acessoAdmin','email_solicitado','Conferência pelo administrador principal');
select admin_bloquear_usuario('user_acessoMod',true,'Bloqueio pelo administrador principal');
select admin_bloquear_usuario('user_acessoMod',false,'Liberado pelo administrador principal');
select admin_salvar_usuario('user_acessoMod',(admin_usuario('user_acessoMod')->>'atualizado_em')::timestamptz,'{"whatsapp":"5589999929995"}','Troca de número pelo administrador principal');
select pg_temp.recusa($q$select admin_excluir_loja(gen_random_uuid(),now(),'slug','teste')$q$,'22023');

-- 4. Exclusão de loja para sempre: só o administrador principal (o administrador comum recebe 42501 antes de procurar a loja)
set local request.jwt.claim.sub='user_acessoAdmin';
select pg_temp.recusa($q$select admin_excluir_loja(gen_random_uuid(),now(),'slug','teste')$q$,'42501');
set local request.jwt.claim.sub='user_acessoMod';
select pg_temp.recusa($q$select admin_excluir_loja(gen_random_uuid(),now(),'slug','teste')$q$,'42501');

-- 5. Conta da equipe sem administrador (membro) não lê a regra: consulta de conta da equipe só para administrador
select pg_temp.confere(not conta_da_equipe('user_acessoSuper'),'conta da equipe não responde a quem não é administrador');
reset role;

-- 6. Trilha: recusas não deixam registro; aceitas deixam
select pg_temp.confere(not exists(select 1 from admin_gestao_eventos where alvo='user_acessoMod' and acao in ('senha_solicitada','bloquear')
  and autor='user_acessoAdmin'),'recusa do administrador comum não registra');
select pg_temp.confere(exists(select 1 from admin_gestao_eventos where alvo='user_acessoFora' and autor='user_acessoAdmin' and acao='senha_solicitada'),'troca em conta fora da equipe registra');

-- 7. Permissões: a checagem de equipe não fica aberta a quem está de fora
select pg_temp.confere(not has_function_privilege('anon','public.conta_da_equipe(text)','execute'),'anon não usa conta_da_equipe');
select pg_temp.confere(not has_function_privilege('public','public.conta_da_equipe(text)','execute'),'public não usa conta_da_equipe');
select pg_temp.confere(has_function_privilege('authenticated','public.conta_da_equipe(text)','execute'),'administrador consegue checar a equipe pelo servidor');

-- 8. Equipe: mudar o papel de quem já é da equipe é só do administrador principal
set local role authenticated;
set local request.jwt.claim.sub='user_acessoAdmin';
select pg_temp.recusa($q$select equipe_salvar('user_acessoMod','financeiro',null,'Troca de papel pelo administrador comum')$q$,'42501');
set local request.jwt.claim.sub='user_acessoSuper';
select equipe_salvar('user_acessoMod','financeiro',null,'Troca de papel pelo administrador principal');
reset role;
select pg_temp.confere((select papel from equipe where usuario_id='user_acessoMod')='financeiro','quem muda o papel de alguém da equipe é o administrador principal');

-- 9. Promover a administrador é só do administrador principal; o comum não cria administrador principal
set local role authenticated;
set local request.jwt.claim.sub='user_acessoAdmin';
select pg_temp.recusa($q$select equipe_salvar('user_acessoMod','administrador',null,'Promoção pelo administrador comum')$q$,'42501');
set local request.jwt.claim.sub='user_acessoSuper';
select equipe_salvar('user_acessoMod','administrador',null,'Promoção pelo administrador principal');
set local request.jwt.claim.sub='user_acessoAdmin';
update perfis set e_super_admin=true where id='user_acessoMod';
reset role;
select pg_temp.confere((select e_admin from perfis where id='user_acessoMod')=true,'equipe_salvar promove membro a administrador pelo caminho oficial, com o principal');
select pg_temp.confere((select e_super_admin from perfis where id='user_acessoMod')=false,'administrador comum não se torna administrador principal, nem de quem é da equipe');
rollback;

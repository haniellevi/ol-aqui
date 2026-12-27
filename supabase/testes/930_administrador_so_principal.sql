\set ON_ERROR_STOP on
\set QUIET on
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text default 'administrador principal') returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo or position(trecho in sqlerrm)=0 then raise; end if; end $$;
select id as reg from microrregioes where slug='corrente-pi' \gset
-- Dados fictícios (prefixo chefe_): administrador principal, dois administradores comuns, um moderador e duas contas comuns.
insert into perfis(id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,e_admin,e_super_admin) values
 ('user_chefeSuper',:'reg','Administrador principal de teste','5589999930001',now(),true,true),
 ('user_chefeAdm1',:'reg','Administrador comum de teste','5589999930002',now(),true,false),
 ('user_chefeAdm2',:'reg','Outro administrador comum de teste','5589999930003',now(),true,false),
 ('user_chefeMod',:'reg','Moderador de teste','5589999930004',now(),false,false),
 ('user_chefeFora',:'reg','Titular fora da equipe','5589999930005',now(),false,false);
insert into equipe(usuario_id,papel,ativo) values('user_chefeMod','moderador',true);

-- 1. Administrador comum não cria, não rebaixa e não tira administrador
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='user_chefeAdm1';
select pg_temp.recusa($q$select equipe_salvar('user_chefeFora','administrador')$q$,'42501');
select pg_temp.recusa($q$select equipe_salvar('user_chefeMod','administrador')$q$,'42501');
select pg_temp.recusa($q$select equipe_salvar('user_chefeAdm2','moderador')$q$,'42501');
select pg_temp.recusa($q$select equipe_desativar('user_chefeAdm2')$q$,'42501');
select pg_temp.recusa($q$update perfis set e_admin=true where id='user_chefeFora'$q$,'42501');
-- ...mas continua mexendo nos outros papéis da equipe
select equipe_salvar('user_chefeFora','suporte');
select equipe_salvar('user_chefeFora','moderador');
select equipe_desativar('user_chefeFora');
reset role;
select pg_temp.confere((select not e_admin from perfis where id='user_chefeFora'),'conta comum continua sem administrador');
select pg_temp.confere((select e_admin from perfis where id='user_chefeAdm2'),'o outro administrador continua administrador');

-- 2. Administrador principal cria, muda e tira
set local role authenticated;
set local request.jwt.claim.sub='user_chefeSuper';
select equipe_salvar('user_chefeFora','administrador');
select equipe_salvar('user_chefeAdm2','moderador');
select equipe_desativar('user_chefeAdm1');
reset role;
select pg_temp.confere((select e_admin from perfis where id='user_chefeFora'),'principal cria administrador');
select pg_temp.confere((select not e_admin from perfis where id='user_chefeAdm2'),'principal muda o papel de um administrador');
select pg_temp.confere((select not e_admin from perfis where id='user_chefeAdm1'),'principal tira um administrador');

-- 3. Quem já foi administrador e saiu pode voltar em outro papel por um administrador comum
set local role authenticated;
set local request.jwt.claim.sub='user_chefeFora';
select equipe_salvar('user_chefeAdm1','suporte');
reset role;
select pg_temp.confere((select papel='suporte' and ativo from equipe where usuario_id='user_chefeAdm1'),'ex-administrador volta como suporte');

-- 4. O identificador da conta só é trocado pelo sistema, nunca por uma sessão do site
-- (contas sem WhatsApp confirmado: nas outras, a regra de número único já recusaria a troca)
insert into perfis(id,microrregiao_id,nome) values
 ('user_chefeSemZap',:'reg','Equipe sem WhatsApp de teste'),
 ('user_chefeSemZapFora',:'reg','Conta sem WhatsApp de teste');
insert into equipe(usuario_id,papel,ativo) values('user_chefeSemZap','suporte',true);
set local request.jwt.claim.sub='user_chefeFora';
set local role authenticated;
select pg_temp.recusa($q$update perfis set id='user_chefeSemZapNovo' where id='user_chefeSemZap'$q$,'42501','só é trocado pelo sistema');
select pg_temp.recusa($q$update perfis set id='user_chefeSemZapForaNovo' where id='user_chefeSemZapFora'$q$,'42501','só é trocado pelo sistema');
set local request.jwt.claim.sub='user_chefeSuper';
select pg_temp.recusa($q$update perfis set id='user_chefeSemZapNovo' where id='user_chefeSemZap'$q$,'42501','só é trocado pelo sistema');
reset role;

-- 5. O sistema (chave de serviço) continua podendo
set local request.jwt.claim.role='service_role';
set local request.jwt.claim.sub='';
update perfis set e_admin=true where id='user_chefeAdm2';
select pg_temp.confere((select papel='administrador' and ativo from equipe where usuario_id='user_chefeAdm2'),'sistema liga administrador');
rollback;

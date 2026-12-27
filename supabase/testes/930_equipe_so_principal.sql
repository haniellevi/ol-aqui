\set ON_ERROR_STOP on
\set QUIET on
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text default 'administrador principal') returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo or position(trecho in sqlerrm)=0 then raise; end if; end $$;
select id as reg from microrregioes where slug='corrente-pi' \gset
insert into microrregioes (slug,nome,cidade_sede) values ('chefe-regiao','Região de teste 930','Longe') returning id as reg2 \gset
-- Dados fictícios (prefixo chefe_): administrador principal, dois administradores comuns, um moderador,
-- um franqueado e contas fora da equipe.
insert into perfis(id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,e_admin,e_super_admin) values
 ('user_chefeSuper',:'reg','Administrador principal de teste','5589999930001',now(),true,true),
 ('user_chefeAdm1',:'reg','Administrador comum de teste','5589999930002',now(),true,false),
 ('user_chefeAdm2',:'reg','Outro administrador comum de teste','5589999930003',now(),true,false),
 ('user_chefeMod',:'reg','Moderador de teste','5589999930004',now(),false,false),
 ('user_chefeFora',:'reg','Titular fora da equipe','5589999930005',now(),false,false),
 ('user_chefeFran',:'reg','Franqueado de teste','5589999930006',now(),false,false),
 ('user_chefeFora2',:'reg','Outra conta fora da equipe','5589999930007',now(),false,false);
insert into equipe(usuario_id,papel,ativo) values('user_chefeMod','moderador',true);
insert into equipe(usuario_id,papel,microrregiao_id,ativo) values('user_chefeFran','franqueado',:'reg2',true);

-- 1. Administrador comum adiciona gente nova (menos administrador)...
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='user_chefeAdm1';
select equipe_salvar('user_chefeFora','suporte');
-- ...mas não muda nem tira quem já é da equipe, seja qual for o papel
select pg_temp.recusa($q$select equipe_salvar('user_chefeFora','moderador')$q$,'42501','muda ou tira quem é da equipe');
select pg_temp.recusa($q$select equipe_desativar('user_chefeFora')$q$,'42501','muda ou tira quem é da equipe');
select pg_temp.recusa($q$select equipe_salvar('user_chefeMod','financeiro')$q$,'42501','muda ou tira quem é da equipe');
select pg_temp.recusa($q$select equipe_salvar('user_chefeMod','moderador',null,'nota trocada')$q$,'42501','muda ou tira quem é da equipe');
select pg_temp.recusa($q$select equipe_desativar('user_chefeMod')$q$,'42501','muda ou tira quem é da equipe');
select pg_temp.recusa($q$select equipe_desativar('user_chefeFran')$q$,'42501','muda ou tira quem é da equipe');
-- franqueado também não sai nem é trocado pela gravação direta na região
select pg_temp.recusa(format($q$update microrregioes set franqueado_id=null where id=%L$q$, :'reg2'),'42501','muda ou tira quem é da equipe');
select pg_temp.recusa(format($q$update microrregioes set franqueado_id='user_chefeFora2' where id=%L$q$, :'reg2'),'42501','muda ou tira quem é da equipe');
-- região ocupada: a mensagem diz quem pode liberar (o administrador comum não consegue)
select pg_temp.recusa(format($q$select equipe_salvar('user_chefeFora2','franqueado',%L)$q$, :'reg2'),'P0001','administrador principal');
-- e nada que envolva administrador
select pg_temp.recusa($q$select equipe_salvar('user_chefeFora2','administrador')$q$,'42501','um administrador');
select pg_temp.recusa($q$select equipe_salvar('user_chefeAdm2','moderador')$q$,'42501','um administrador');
select pg_temp.recusa($q$select equipe_desativar('user_chefeAdm2')$q$,'42501','um administrador');
select pg_temp.recusa($q$update perfis set e_admin=true where id='user_chefeFora2'$q$,'42501','um administrador');
reset role;
select pg_temp.confere((select string_agg(usuario_id||':'||papel||':'||ativo::text, ',' order by usuario_id) from equipe
   where usuario_id in ('user_chefeFora','user_chefeMod','user_chefeFran'))
   = 'user_chefeFora:suporte:true,user_chefeFran:franqueado:true,user_chefeMod:moderador:true','ninguém da equipe mudou');
select pg_temp.confere((select franqueado_id from microrregioes where id=:'reg2')='user_chefeFran','a região continua com o mesmo franqueado');

-- 2. Administrador principal cria, muda e tira
set local role authenticated;
set local request.jwt.claim.sub='user_chefeSuper';
select equipe_salvar('user_chefeFora','moderador');
select equipe_desativar('user_chefeMod');
select equipe_desativar('user_chefeFran');
select equipe_salvar('user_chefeFora2','administrador');
select equipe_salvar('user_chefeAdm2','moderador');
select equipe_desativar('user_chefeAdm1');
reset role;
select pg_temp.confere((select papel='moderador' from equipe where usuario_id='user_chefeFora'),'principal muda o papel');
select pg_temp.confere((select not ativo from equipe where usuario_id='user_chefeMod'),'principal tira da equipe');
select pg_temp.confere((select franqueado_id is null from microrregioes where id=:'reg2'),'principal tira o franqueado');
select pg_temp.confere((select e_admin from perfis where id='user_chefeFora2'),'principal cria administrador');
select pg_temp.confere((select not e_admin from perfis where id='user_chefeAdm2'),'principal muda o papel de um administrador');
select pg_temp.confere((select not e_admin from perfis where id='user_chefeAdm1'),'principal tira um administrador');

-- 3. Quem já saiu da equipe pode voltar por um administrador comum, em papel que não seja administrador
set local role authenticated;
set local request.jwt.claim.sub='user_chefeFora2';
select equipe_salvar('user_chefeAdm1','suporte');
reset role;
select pg_temp.confere((select papel='suporte' and ativo from equipe where usuario_id='user_chefeAdm1'),'ex-administrador volta como suporte');

-- 4. O identificador da conta só é trocado pelo sistema, nunca por uma sessão do site
-- (contas sem WhatsApp confirmado: nas outras, a regra de número único já recusaria a troca)
insert into perfis(id,microrregiao_id,nome) values
 ('user_chefeSemZap',:'reg','Equipe sem WhatsApp de teste'),
 ('user_chefeSemZapFora',:'reg','Conta sem WhatsApp de teste');
insert into equipe(usuario_id,papel,ativo) values('user_chefeSemZap','suporte',true);
set local request.jwt.claim.sub='user_chefeFora2';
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

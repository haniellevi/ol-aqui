\set ON_ERROR_STOP on
\set QUIET on
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text default 'permission denied') returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo or position(trecho in sqlerrm)=0 then raise; end if; end $$;

select id as reg from microrregioes where slug='corrente-pi' \gset
-- Dados fictícios (prefixo busca_): um administrador e uma conta comum.
insert into perfis(id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,e_admin,e_super_admin) values
 ('user_buscaAdm',:'reg','Administrador de teste','5589999934001',now(),true,false),
 ('user_buscaComum',:'reg','Conta comum de teste','5589999934002',now(),false,false);
insert into robo_buscas_vazias (microrregiao_id, termo, termo_normalizado) values (:'reg', 'termo ficticio 934', 'termo ficticio 934') returning id as busca \gset
select set_config('teste.busca', :'busca', false) \g /dev/null

-- 1. Q10: o administrador resolve (apaga com returning id), e os termos continuam fechados
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',false), set_config('request.jwt.claim.sub','user_buscaAdm',false) \g /dev/null
select pg_temp.recusa('select termo from robo_buscas_vazias','42501');
do $$ declare n integer; begin
  with apagadas as (delete from robo_buscas_vazias where id = current_setting('teste.busca')::bigint returning id) select count(*) into n from apagadas;
  perform pg_temp.confere(n=1, 'administrador resolve (apaga com returning id)');
end $$;
reset role;

-- 2. conta comum não lê nem vê nenhuma linha (a política só deixa administrador)
insert into robo_buscas_vazias (microrregiao_id, termo, termo_normalizado) values (:'reg', 'termo oculto 934', 'termo oculto 934');
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',false), set_config('request.jwt.claim.sub','user_buscaComum',false) \g /dev/null
select pg_temp.confere((select count(*) from robo_buscas_vazias)=0, 'conta comum não vê busca sem resultado');
reset role;

-- 3. visitante (anon) não tem permissão nenhuma na tabela
set local role anon;
select pg_temp.recusa('select 1 from robo_buscas_vazias','42501');
reset role;

-- 4. chave do jeito antigo do Radar nasce desligada e não aparece para visitante
select pg_temp.confere((select valor = 'false'::jsonb and publico = false from configuracoes where chave='radar.contato_direto_aposentado' and microrregiao_id is null),'chave do Radar nasce desligada e privada');
select pg_temp.confere((select count(*) from configuracoes where chave='radar.contato_direto_aposentado')=1,'chave do Radar não duplica');
rollback;

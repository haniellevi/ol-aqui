\set ON_ERROR_STOP on
-- Etapa 1 · guarda de loja de membro da equipe nas ações do painel (27/12/2026).
-- Cobre: salvar, arquivar e aplicar ação (suspender, cortesia, selo, plano) em loja cujo titular
-- é da equipe. Só o administrador principal mexe; o administrador comum é recusado (42501) e a loja
-- não muda. Loja de cliente segue como antes. Só dados sintéticos, com prefixo 927, em transação local.
begin;
select set_config('olaki.sistema','1',true);
reset role;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text default '') returns void language plpgsql as $$
begin
  begin execute comando;
  exception when others then
    if sqlstate = codigo and position(trecho in sqlerrm) > 0 then return; end if;
    raise exception 'FALHA: esperado % e veio % (%)', codigo, sqlstate, sqlerrm;
  end;
  raise exception 'FALHA: aceitou comando proibido: %', comando;
end $$;
insert into public.perfis(id,nome,microrregiao_id,e_admin,e_super_admin)
select 'user_'||chave||'927','Conta '||chave,r.id,chave in ('super','adm'),chave='super'
from unnest(array['super','adm','eq','eq2','sup','cli']) chave
join public.microrregioes r on r.slug='corrente-pi';
insert into public.equipe(usuario_id,papel,microrregiao_id,ativo,adicionado_por)
select 'user_'||chave||'927',case chave when 'eq2' then 'moderador' else 'suporte' end,null,true,'user_super927'
from unnest(array['eq','eq2','sup']) chave;
insert into public.vitrines_lojas(dono_id,microrregiao_id,nome,slug,cidade,tipo)
select 'user_eq927', r.id, 'Loja equipe 927', 'loja-equipe-927', c.nome, 'loja'
from public.microrregioes r join public.cidades c on c.microrregiao_id=r.id and c.ativa
where r.slug='corrente-pi' limit 1;
insert into public.vitrines_lojas(dono_id,microrregiao_id,nome,slug,cidade,tipo)
select 'user_cli927', r.id, 'Loja cliente 927', 'loja-cliente-927', c.nome, 'loja'
from public.microrregioes r join public.cidades c on c.microrregiao_id=r.id and c.ativa
where r.slug='corrente-pi' limit 1;
select set_config('t927.loja_eq',(select id::text from public.vitrines_lojas where dono_id='user_eq927'),true),
       set_config('t927.loja_cli',(select id::text from public.vitrines_lojas where dono_id='user_cli927'),true),
       set_config('t927.v_eq',(select atualizado_em::text from public.vitrines_lojas where dono_id='user_eq927'),true),
       set_config('t927.v_cli',(select atualizado_em::text from public.vitrines_lojas where dono_id='user_cli927'),true),
       set_config('t927.reg',(select microrregiao_id::text from public.vitrines_lojas where dono_id='user_cli927'),true),
       set_config('t927.cidade',(select cidade from public.vitrines_lojas where dono_id='user_cli927'),true);

-- [1] Administrador comum: loja de membro da equipe é recusada em salvar, arquivar e ação.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_adm927',true);
select pg_temp.recusa(format('select public.admin_salvar_loja(%L,%L,%L,%L)',
  current_setting('t927.loja_eq'),current_setting('t927.v_eq'),'{"nome":"Loja trocada pelo administrador comum"}','Teste 927'),'42501');
select pg_temp.recusa(format('select public.admin_salvar_loja(%L,%L,%L,%L)',
  current_setting('t927.loja_eq'),current_setting('t927.v_eq'),'{"dono_id":"user_cli927"}','Teste 927'),'42501');
select pg_temp.recusa(format('select public.admin_arquivar_loja(%L,%L,%L,%L)',
  current_setting('t927.loja_eq'),true,'Teste 927 arquivar',current_setting('t927.v_eq')),'42501');
select pg_temp.recusa(format('select public.admin_acao_loja(%L,%L,%L)',
  current_setting('t927.loja_eq'),'suspender','Teste 927 suspender'),'42501');
select pg_temp.recusa(format('select public.admin_acao_loja(%L,%L,%L,%s)',
  current_setting('t927.loja_eq'),'cortesia','Teste 927 cortesia',10),'42501');
reset role;
-- A loja de membro da equipe ficou como estava.
do $$
begin
  if (select nome||'|'||dono_id||'|'||status||'|'||coalesce(arquivada_em::text,'-') from public.vitrines_lojas where id=current_setting('t927.loja_eq')::uuid)
     <> 'Loja equipe 927|user_eq927|ativa|-' then
    raise exception 'FALHA: administrador comum mexeu na loja de membro da equipe apesar da recusa';
  end if;
end $$;

-- [2] Administrador comum: loja de cliente segue funcionando.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_adm927',true);
select public.admin_salvar_loja(current_setting('t927.loja_cli')::uuid,current_setting('t927.v_cli')::timestamptz,'{"nome":"Loja cliente 927 renomeada"}'::jsonb,'Teste 927 controle');
select public.admin_acao_loja(current_setting('t927.loja_cli')::uuid,'suspender','Teste 927 controle suspender');
reset role;
do $$
begin
  if (select nome||'|'||status from public.vitrines_lojas where id=current_setting('t927.loja_cli')::uuid) <> 'Loja cliente 927 renomeada|suspensa' then
    raise exception 'FALHA: administrador comum deixou de mexer na loja de cliente';
  end if;
end $$;
-- Reativa a loja de cliente para a próxima etapa (como dono da conta de teste).
update public.vitrines_lojas set status='ativa' where id=current_setting('t927.loja_cli')::uuid;

-- [3] Administrador principal: pode salvar, suspender, arquivar e restaurar a loja de membro da equipe.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_super927',true);
select public.admin_salvar_loja(current_setting('t927.loja_eq')::uuid,current_setting('t927.v_eq')::timestamptz,'{"nome":"Loja equipe 927 pelo principal"}'::jsonb,'Teste 927 principal');
select public.admin_acao_loja(current_setting('t927.loja_eq')::uuid,'suspender','Teste 927 principal suspender');
select public.admin_acao_loja(current_setting('t927.loja_eq')::uuid,'reativar','Teste 927 principal reativar');
reset role;
do $$
begin
  if (select nome||'|'||status from public.vitrines_lojas where id=current_setting('t927.loja_eq')::uuid) <> 'Loja equipe 927 pelo principal|ativa' then
    raise exception 'FALHA: administrador principal não consegue mexer na loja de membro da equipe';
  end if;
end $$;

-- [4] Loja que não existe continua respondendo "Loja não encontrada" (salvar, arquivar e restaurar).
set local role authenticated;
select set_config('request.jwt.claim.sub','user_adm927',true);
select pg_temp.recusa(format('select public.admin_arquivar_loja(%L,%L,%L,%L)',gen_random_uuid(),false,'Teste 927 restaurar',now()),'22023','Loja não encontrada');
select pg_temp.recusa(format('select public.admin_arquivar_loja(%L,%L,%L,%L)',gen_random_uuid(),true,'Teste 927 arquivar',now()),'22023','Loja não encontrada');
select pg_temp.recusa(format('select public.admin_salvar_loja(%L,%L,%L,%L)',gen_random_uuid(),now(),'{"nome":"Nada"}','Teste 927'),'22023','Loja não encontrada');

-- [5] Suporte (não é administrador) suspende loja de cliente, mas não a de quem é da equipe.
select set_config('request.jwt.claim.sub','user_sup927',true);
select pg_temp.recusa(format('select public.admin_acao_loja(%L,%L,%L)',
  current_setting('t927.loja_eq'),'suspender','Teste 927 suporte'),'42501','quem é da equipe');
select public.admin_acao_loja(current_setting('t927.loja_cli')::uuid,'suspender','Teste 927 suporte em cliente');
reset role;
do $$
begin
  if (select string_agg(status::text, ',' order by slug) from public.vitrines_lojas where dono_id in ('user_cli927','user_eq927')) <> 'suspensa,ativa' then
    raise exception 'FALHA: suporte deveria suspender só a loja de cliente';
  end if;
end $$;

select set_config('t927.v_cli2',(select atualizado_em::text from public.vitrines_lojas where id=current_setting('t927.loja_cli')::uuid),true);
-- [6] Administrador comum não cria loja para quem é da equipe nem passa loja de cliente para essa conta.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_adm927',true);
select pg_temp.recusa(format('select public.admin_salvar_loja(%L,%L,%L,%L)', null, null,
  jsonb_build_object('dono_id','user_eq2927','nome','Loja nova para a equipe','slug','loja-nova-equipe-927',
    'microrregiao_id',current_setting('t927.reg'),'cidade',current_setting('t927.cidade'),'tipo','loja'),
  'Teste 927 criar'),'42501','quem é da equipe');
select pg_temp.recusa(format('select public.admin_salvar_loja(%L,%L,%L,%L)', current_setting('t927.loja_cli'),
  current_setting('t927.v_cli2'),
  '{"dono_id":"user_eq2927"}','Teste 927 transferir'),'42501','quem é da equipe');
reset role;

-- [7] Gravação direta na tabela segue a mesma regra: administrador comum não mexe na loja de quem é da equipe.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_adm927',true);
select pg_temp.recusa(format('update public.vitrines_lojas set dono_id=%L where id=%L','user_adm927',current_setting('t927.loja_eq')),'42501','quem é da equipe');
select pg_temp.recusa(format('update public.vitrines_lojas set status=%L where id=%L','suspensa',current_setting('t927.loja_eq')),'42501','quem é da equipe');
select pg_temp.recusa(format('update public.vitrines_lojas set dono_id=%L where id=%L','user_eq2927',current_setting('t927.loja_cli')),'42501','quem é da equipe');
update public.vitrines_lojas set bairro='Bairro pelo administrador comum' where id=current_setting('t927.loja_cli')::uuid;
-- A própria pessoa da equipe continua editando a sua loja, e o principal também.
select set_config('request.jwt.claim.sub','user_eq927',true);
update public.vitrines_lojas set bairro='Bairro pela própria pessoa' where id=current_setting('t927.loja_eq')::uuid;
select set_config('request.jwt.claim.sub','user_super927',true);
update public.vitrines_lojas set sobre='Ajuste do administrador principal' where id=current_setting('t927.loja_eq')::uuid;
reset role;
do $$
begin
  if (select bairro||'|'||sobre||'|'||dono_id from public.vitrines_lojas where id=current_setting('t927.loja_eq')::uuid)
     is distinct from 'Bairro pela própria pessoa|Ajuste do administrador principal|user_eq927' then
    raise exception 'FALHA: a própria pessoa ou o principal deixou de editar a loja da equipe';
  end if;
  if (select bairro||'|'||dono_id from public.vitrines_lojas where id=current_setting('t927.loja_cli')::uuid)
     is distinct from 'Bairro pelo administrador comum|user_cli927' then
    raise exception 'FALHA: administrador comum deixou de editar loja de cliente';
  end if;
end $$;

rollback;
select 'PASS: 927 loja de equipe só pelo administrador principal; loja de cliente segue' as resultado;

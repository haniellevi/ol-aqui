\set ON_ERROR_STOP on
-- Dados fictícios com prefixo lp921. Período de 2001 para não misturar com dados reais.
begin;
select id as reg, nome as nome_regiao from microrregioes where slug='corrente-pi' \gset
insert into perfis(id,microrregiao_id,nome,cidade,e_admin,criado_em,whatsapp_verificado_em) values
 ('user_admin921',:'reg','Admin fictício','Corrente',true,'2001-01-10T15:00:00Z',null),
 ('user_lp9211',:'reg','Pessoa fictícia 1','Corrente',false,'2001-01-10T15:00:00Z','2001-01-11T15:00:00Z'),
 ('user_lp9212',:'reg','Pessoa fictícia 2','Corrente',false,'2001-01-10T16:00:00Z','2001-01-11T16:00:00Z'),
 ('user_lp9213',:'reg','Pessoa fictícia 3','Corrente',false,'2001-01-10T17:00:00Z',null),
 ('user_lp921equipe',:'reg','Equipe fictícia','Corrente',false,'2001-01-10T18:00:00Z',null),
 ('user_lp921antiga',:'reg','Conta antiga fictícia','Corrente',false,'2000-12-15T15:00:00Z','2001-01-05T15:00:00Z');
insert into equipe(usuario_id,papel,ativo) values ('user_lp921equipe','suporte',true);
insert into vitrines_lojas(id,dono_id,microrregiao_id,slug,nome,cidade,tipo,criado_em) values
 ('92100000-0000-4000-a000-000000000001','user_lp9211',:'reg','loja-lp921-1','Loja fictícia 1','Corrente','loja','2001-01-10T15:30:00Z'),
 ('92100000-0000-4000-a000-000000000002','user_lp9213',:'reg','pf-lp921-3','Vendedora fictícia','Corrente','pf','2001-01-10T17:30:00Z'),
 ('92100000-0000-4000-a000-000000000003','user_lp9212',:'reg','loja-lp921-2','Loja fictícia 2','Corrente','loja','2001-01-20T15:00:00Z'),
 ('92100000-0000-4000-a000-000000000004','user_lp921antiga',:'reg','loja-lp921-antiga','Loja antiga fictícia','Corrente','loja','2000-12-01T15:00:00Z');
select id as cat from categorias where slug='sofas-e-poltronas' \gset
insert into anuncios(id,vitrine_id,microrregiao_id,categoria_id,titulo,cidade,status,criado_em,publicado_em) values
 ('92100000-0000-4000-a000-000000000101','92100000-0000-4000-a000-000000000001',:'reg',:'cat','Anúncio fictício 1','Corrente','ativo','2001-01-12T15:00:00Z','2001-01-14T15:00:00Z'),
 ('92100000-0000-4000-a000-000000000102','92100000-0000-4000-a000-000000000001',:'reg',:'cat','Anúncio fictício 2','Corrente','rascunho','2001-01-13T15:00:00Z',null),
 ('92100000-0000-4000-a000-000000000103','92100000-0000-4000-a000-000000000002',:'reg',:'cat','Anúncio fictício 3','Corrente','ativo','2001-01-12T15:00:00Z','2001-01-12T16:00:00Z'),
 ('92100000-0000-4000-a000-000000000104','92100000-0000-4000-a000-000000000003',:'reg',:'cat','Anúncio fictício 4','Corrente','ativo','2001-01-20T15:00:00Z','2001-01-25T15:00:00Z'),
 ('92100000-0000-4000-a000-000000000105','92100000-0000-4000-a000-000000000004',:'reg',:'cat','Anúncio fictício 5','Corrente','ativo','2000-12-30T15:00:00Z','2000-12-31T15:00:00Z');

-- Sem papel de administrador: recusa. Anônimo sem execução.
set local role authenticated;
set local request.jwt.claim.sub='user_lp9211';
do $$ begin
 begin perform public.admin_linha_partida('2001-01-01','2001-01-31');raise exception 'Acesso indevido';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 assert not has_function_privilege('anon','public.admin_linha_partida(date,date)','execute'),'anon não pode executar';
 assert has_function_privilege('authenticated','public.admin_linha_partida(date,date)','execute'),'autenticado precisa executar';
end $$;

-- Administrador: totais, região, dias. Nada suprimido: célula de 1 aparece.
set local role authenticated;
set local request.jwt.claim.sub='user_admin921';
do $$ declare r jsonb; d jsonb; begin
 r:=public.admin_linha_partida('2001-01-01','2001-01-31');
 assert r->>'de'='2001-01-01' and r->>'ate'='2001-01-31';
 -- contas: p1, p2, p3 (sem admin, sem equipe, sem conta antiga)
 assert r->'total'->>'contas'='3','contas: admin, equipe ou conta antiga entraram';
 -- WhatsApp por data de verificação: p1, p2 (dia 11) e conta antiga (dia 5)
 assert r->'total'->>'whatsapp'='3','WhatsApp fora da janela ou de equipe';
 -- primeiro anúncio criado por loja: V1 (dia 12) e V3 (dia 20); pf e anúncio antigo ficam de fora
 assert r->'total'->>'primeiro_anuncio_criado'='2','primeiro anúncio criado errado';
 -- publicado usa publicado_em: V1 (dia 14) e V3 (dia 25)
 assert r->'total'->>'primeiro_anuncio_publicado'='2','primeiro publicado errado';
 -- lojas tipo loja criadas no período: V1 e V3
 assert r->'total'->>'lojas'='2','lojas errado';
 assert jsonb_array_length(r->'regioes')=1,'deveria haver uma região';
 assert r->'regioes'->0->>'contas'='3';
 assert r->'regioes'->0->>'lojas'='2';
 select x into d from jsonb_array_elements(r->'dias') x where x->>'dia'='2001-01-10';
 assert d->>'contas'='3' and d->>'lojas'='1','dia 10: contas e lojas';
 assert d->>'primeiro_anuncio_criado'='0';
 select x into d from jsonb_array_elements(r->'dias') x where x->>'dia'='2001-01-05';
 assert d->>'whatsapp'='1','célula pequena deve aparecer, sem supressão';
 select x into d from jsonb_array_elements(r->'dias') x where x->>'dia'='2001-01-14';
 assert d->>'primeiro_anuncio_publicado'='1';
 -- nada de nome, id ou loja no retorno
 assert r::text not like '%lp921%' and r::text not like '%9210000%' and r::text not like '%Pessoa%' and r::text not like '%Loja fict%','vazou identificador';
 -- período sem dados: zeros e listas vazias
 r:=public.admin_linha_partida('1999-01-01','1999-01-31');
 assert r->'total'->>'contas'='0' and r->'dias'='[]'::jsonb and r->'regioes'='[]'::jsonb,'período vazio precisa de zeros';
 -- período inválido
 begin perform public.admin_linha_partida('2001-02-01','2001-01-01');raise exception 'Intervalo invertido aceito';
 exception when invalid_parameter_value then null;end;
 begin perform public.admin_linha_partida('2001-01-01','2002-01-03');raise exception 'Intervalo acima de 366 dias aceito';
 exception when invalid_parameter_value then null;end;
 begin perform public.admin_linha_partida(null,'2001-01-03');raise exception 'Data nula aceita';
 exception when invalid_parameter_value then null;end;
end $$;
reset role;
rollback;

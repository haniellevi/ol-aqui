\set ON_ERROR_STOP on
\set QUIET on
-- Códigos de WhatsApp: número de outra conta não recebe código; tetos diários por número e por conta
-- (valores no painel, 0 = sem teto). Dados fictícios.
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %', caso; end if; end $$;
create or replace function pg_temp.pedir(u text, n text) returns text language sql as $$
  select reservar_codigo_whatsapp(u, gen_random_uuid(), n, md5(random()::text) || md5(random()::text))
$$;
-- A checagem de 60 segundos barra o mesmo número ou a mesma conta; o teste envelhece os pedidos para testar o teto.
create or replace function pg_temp.envelhecer() returns void language sql as $$
  update whatsapp_desafios set criado_em = criado_em - interval '2 minutes'
$$;
create or replace function pg_temp.ajustar(p_chave text, p_teto int) returns void language sql as $$
  update configuracoes set valor = to_jsonb(p_teto) where chave = p_chave and microrregiao_id is null
$$;

insert into perfis(id,nome,microrregiao_id,whatsapp,whatsapp_verificado_em) values
 ('user_codigoA','Conta de teste A',(select id from microrregioes where slug='corrente-pi'),'5589999931001',now()),
 ('user_codigoB','Conta de teste B',(select id from microrregioes where slug='corrente-pi'),null,null),
 ('user_codigoC','Conta de teste C',(select id from microrregioes where slug='corrente-pi'),null,null),
 ('user_codigoD','Conta de teste D',(select id from microrregioes where slug='corrente-pi'),null,null),
 ('user_codigoE','Conta de teste E',(select id from microrregioes where slug='corrente-pi'),null,null),
 ('user_codigoF','Conta de teste F',(select id from microrregioes where slug='corrente-pi'),null,null),
 ('user_codigoG','Conta de teste G',(select id from microrregioes where slug='corrente-pi'),null,null),
 ('user_codigoH','Conta de teste H',(select id from microrregioes where slug='corrente-pi'),null,null);

-- 1. Os dois tetos nascem em 0 (sem teto), desligados do site.
select pg_temp.confere((select count(*) = 2 from configuracoes
  where chave in ('whatsapp.codigos_por_numero_dia','whatsapp.codigos_por_conta_dia')
    and microrregiao_id is null and valor = '0'::jsonb and publico = false),
  'as duas chaves de teto nascem com 0 e fora do site');

-- 2. Número livre recebe código normalmente.
select pg_temp.confere(pg_temp.pedir('user_codigoB','5589999932002') = 'reservado', 'número livre recebe código');

-- 3. Número já de outra conta: não envia, não registra pedido e responde de forma neutra ("em_uso").
select pg_temp.confere(pg_temp.pedir('user_codigoB','5589999931001') = 'em_uso', 'número de outra conta é recusado');
select pg_temp.confere(not exists(select 1 from whatsapp_desafios where usuario_id = 'user_codigoB' and numero = '5589999931001'),
  'recusa de número alheio não grava pedido');

-- 4. A própria conta continua podendo pedir código para o número que já é dela.
select pg_temp.envelhecer();
select pg_temp.confere(pg_temp.pedir('user_codigoA','5589999931001') = 'reservado', 'a dona do número pede código para ele');

-- 5. Teto por número: 2 por dia. O terceiro pedido, de outra conta, é barrado com o motivo.
select pg_temp.ajustar('whatsapp.codigos_por_numero_dia', 2);
select pg_temp.confere(pg_temp.pedir('user_codigoC','5589999933003') = 'reservado', 'primeiro pedido do número');
select pg_temp.envelhecer();
select pg_temp.confere(pg_temp.pedir('user_codigoD','5589999933003') = 'reservado', 'segundo pedido do número');
select pg_temp.envelhecer();
select pg_temp.confere(pg_temp.pedir('user_codigoE','5589999933003') = 'teto_numero', 'terceiro pedido do número no dia é barrado');
select pg_temp.confere(not exists(select 1 from whatsapp_desafios where usuario_id = 'user_codigoE'), 'pedido barrado pelo teto não grava');
select pg_temp.ajustar('whatsapp.codigos_por_numero_dia', 0);

-- 6. Teto por conta: 2 por dia, com números diferentes.
select pg_temp.ajustar('whatsapp.codigos_por_conta_dia', 2);
select pg_temp.confere(pg_temp.pedir('user_codigoF','5589999934004') = 'reservado', 'conta F, primeiro código');
select pg_temp.envelhecer();
select pg_temp.confere(pg_temp.pedir('user_codigoF','5589999934005') = 'reservado', 'conta F, segundo código');
select pg_temp.envelhecer();
select pg_temp.confere(pg_temp.pedir('user_codigoF','5589999934006') = 'teto_conta', 'conta F, terceiro código no dia é barrado');

-- 7. Pedido que falhou no envio ('falha') não gasta o teto.
select pg_temp.ajustar('whatsapp.codigos_por_conta_dia', 1);
select pg_temp.confere(pg_temp.pedir('user_codigoG','5589999935001') = 'reservado', 'conta G, primeiro código');
update whatsapp_desafios set envio = 'falha' where usuario_id = 'user_codigoG';
select pg_temp.envelhecer();
select pg_temp.confere(pg_temp.pedir('user_codigoG','5589999935002') = 'reservado', 'falha de envio não conta no teto');
select pg_temp.envelhecer();
select pg_temp.confere(pg_temp.pedir('user_codigoG','5589999935003') = 'teto_conta', 'envio feito conta no teto');
select pg_temp.ajustar('whatsapp.codigos_por_conta_dia', 0);

-- 8. Pedido de ontem não conta: o dia vira à meia-noite de Fortaleza.
select pg_temp.ajustar('whatsapp.codigos_por_conta_dia', 1);
insert into whatsapp_desafios(id,usuario_id,numero,resumo,criado_em)
values (gen_random_uuid(),'user_codigoH','5589999936001',md5(random()::text)||md5(random()::text),
        date_trunc('day', now() at time zone 'America/Fortaleza') at time zone 'America/Fortaleza' - interval '1 minute');
select pg_temp.confere(pg_temp.pedir('user_codigoH','5589999936002') = 'reservado', 'pedido de ontem não conta no teto de hoje');
select pg_temp.ajustar('whatsapp.codigos_por_conta_dia', 0);

-- 9. Com os dois tetos em 0, nada é barrado pelo teto.
select pg_temp.envelhecer();
select pg_temp.confere(pg_temp.pedir('user_codigoC','5589999937001') = 'reservado', 'sem teto, a conta pede de novo');

-- 10. Permissões: só o servidor executa; função com caminho de busca fixo.
select pg_temp.confere(not has_function_privilege('anon','reservar_codigo_whatsapp(text,uuid,text,text)','execute')
  and not has_function_privilege('authenticated','reservar_codigo_whatsapp(text,uuid,text,text)','execute')
  and has_function_privilege('service_role','reservar_codigo_whatsapp(text,uuid,text,text)','execute'),
  'só o servidor executa a reserva');
select pg_temp.confere((select prosecdef and coalesce(proconfig @> array['search_path=public'], false)
  from pg_proc where oid = 'public.reservar_codigo_whatsapp(text,uuid,text,text)'::regprocedure),
  'reserva é security definer com search_path fixo');

begin;
-- 11. Região nova com DDD: a região e a cidade-sede recebem o DDD; DDD inválido é recusado; sem DDD também cria.
insert into perfis(id,nome,microrregiao_id,e_admin) values
 ('user_codigoAdm','Administradora de teste',(select id from microrregioes where slug='corrente-pi'),true);
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='user_codigoAdm';
select pg_temp.confere(admin_criar_regiao('Região teste 931','regiao-teste-931','Sede Teste','PI','89') is not null, 'admin cria região com DDD');
select pg_temp.confere(admin_criar_regiao('Região sem DDD 931','regiao-sem-ddd-931','Outra Sede','PI') is not null, 'admin cria região sem DDD (opcional)');
reset role;
select pg_temp.confere((select ddd from microrregioes where slug='regiao-teste-931') = '89', 'DDD da região gravado');
select pg_temp.confere((select c.ddd from cidades c join microrregioes m on m.id = c.microrregiao_id where m.slug='regiao-teste-931' and c.nome='Sede Teste') = '89', 'DDD da sede gravado');
select pg_temp.confere((select ddd from microrregioes where slug='regiao-sem-ddd-931') is null, 'região sem DDD fica sem DDD');
set local role authenticated;
set local request.jwt.claim.sub='user_codigoAdm';
do $$ begin
  perform admin_criar_regiao('Região ruim 931','regiao-ruim-931','Sede Ruim','PI','10');
  raise exception 'FALHOU: DDD inexistente foi aceito';
exception when sqlstate '23514' then
  if sqlerrm not like 'DDD inválido%' then raise; end if;
end $$;
do $$ begin
  perform admin_criar_regiao('Região comum 931','regiao-comum-931','Sede Comum','PI','89');
  set local request.jwt.claim.sub='user_codigoB';
  perform admin_criar_regiao('Região de outra 931','regiao-outra-931','Sede Outra','PI','89');
  raise exception 'FALHOU: não administrador criou região';
exception when sqlstate '42501' then null;
end $$;
reset role;
commit;

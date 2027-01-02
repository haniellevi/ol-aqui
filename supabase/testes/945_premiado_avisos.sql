\set ON_ERROR_STOP on
\set QUIET on
-- Mercado Premiado, lembrete do número do dia: quem é lembrado, quando, o sino, os aparelhos e a rotina.
-- O que não pode acontecer: lembrar fora da hora, lembrar quem já pegou, mandar dois no mesmo dia, guardar endereço que
-- não é de um serviço de notificação ou um erro no aviso derrubar quem pega o número.
-- Datas: 10/03/2031 é segunda; 14/03, sexta; a lista fecha na sexta 04/04 (o primeiro sábado de abril é 05/04).
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text) returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo or position(trecho in sqlerrm)=0 then raise; end if; end $$;
-- Roda uma consulta de um valor só como a pessoa logada no site (mesmo acesso do navegador)
create or replace function pg_temp.como(p_pessoa text, comando text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub',p_pessoa,true), set_config('request.jwt.claim.role','authenticated',true), set_config('role','authenticated',true);
  execute comando into r;
  perform set_config('role','postgres',true), set_config('request.jwt.claim.sub','',true), set_config('request.jwt.claim.role','',true);
  return r;
end $$;
create or replace function pg_temp.ajuste(p_chave text, p_valor text) returns void language sql as $$
  update configuracoes set valor=p_valor::jsonb where chave='premiado.'||p_chave and microrregiao_id is null $$;
-- Quem seria lembrado neste instante, pelo final do nome da conta
create or replace function pg_temp.quem(p_quando timestamptz) returns text language sql as $$
  select coalesce(string_agg(substr(usuario_id,8),',' order by usuario_id),'') from premiado_quem_lembrar(p_quando) where usuario_id like 'user\_pl%' $$;
-- O sino das contas do teste: conta, dia e se já foi lido
create or replace function pg_temp.sino() returns text language sql as $$
  select coalesce(string_agg(substr(usuario_id,8)||':'||substr(chave,19)||case when lida_em is not null then ':lido' else '' end,',' order by usuario_id,chave),'')
    from notificacoes where tipo='premiado_lembrete' and usuario_id like 'user\_pl%' $$;
create or replace function pg_temp.endereco(p text) returns text language sql as $$ select 'https://fcm.googleapis.com/fcm/send/'||p $$;
create or replace function pg_temp.salva(p_pessoa text, p_endpoint text) returns void language sql as $$
  select pg_temp.como(p_pessoa,format('select premiado_salvar_aparelho(%L)::text',p_endpoint)) $$;
create or replace function pg_temp.ligado(p_pessoa text, p_endpoint text) returns boolean language sql as $$
  select pg_temp.como(p_pessoa,format('select premiado_aparelho_ligado(%L)',p_endpoint))::boolean $$;
-- Os aparelhos guardados: conta e final do endereço
create or replace function pg_temp.aparelhos() returns text language sql as $$
  select coalesce(string_agg(substr(usuario_id,8)||':'||substring(endpoint from '[^/]*$'),',' order by usuario_id,endpoint),'') from premiado_aparelhos $$;
create or replace function pg_temp.pegar(p_quando timestamptz, p_limite integer default 200) returns text language sql as $$
  select coalesce(string_agg(substring(endpoint from '[^/]*$'),',' order by endpoint),'') from premiado_lembretes_pegar_em(p_quando,p_limite) $$;
create or replace function pg_temp.id_de(p text) returns uuid language sql as $$ select id from premiado_aparelhos where endpoint=pg_temp.endereco(p) $$;

select id as reg from microrregioes where slug='corrente-pi' \gset
insert into microrregioes (slug,nome) values ('premiado-avisos','Região de teste dos avisos') returning id as outra \gset
insert into perfis (id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,e_admin)
select 'user_pl'||x.n,case when x.n='Fora' then :'outra'::uuid else :'reg'::uuid end,x.n||' de teste','Corrente',
       case when x.n<>'SemZap' then '55899999450'||lpad(x.o::text,2,'0') end,case when x.n not in ('SemZap','SemCodigo') then now() end,x.n='Admin'
  from unnest(array['A','B','Admin','Equipe','Bloq','Lixo','SemZap','SemCodigo','Fora']) with ordinality x(n,o);
insert into equipe (usuario_id,papel,ativo) values ('user_plEquipe','moderador',true);
insert into contas_bloqueadas (usuario_id) values ('user_plBloq');
insert into lixeira_contas (usuario_id,apagar_apos,origem) values ('user_plLixo',now()+interval '30 days','usuario');

-- Os ajustes de que o teste depende, no valor inicial
select pg_temp.ajuste('ligado','false'), pg_temp.ajuste('dias_captura','[1,5]'), pg_temp.ajuste('numeros_captura','1'), pg_temp.ajuste('limite_periodo','0') \g /dev/null

-- 1. Acesso: a pessoa só liga, desliga e pergunta do próprio aparelho; a rotina só pelo servidor; a tabela, ninguém
select pg_temp.confere(count(*)=13 and bool_and(p.proconfig @> array['search_path=public, extensions'] and not has_function_privilege('anon',p.oid,'execute')
    and (p.prosecdef or p.proname='premiado_endereco_aceito')),'guarda das funções: '||string_agg(p.proname,','))
  from pg_proc p where p.pronamespace='public'::regnamespace and (p.proname like 'premiado\_lembr%' or p.proname like 'premiado\_%aparelho%'
    or p.proname in ('premiado_quem_lembrar','premiado_endereco_aceito','premiado_capturar'));
select pg_temp.confere(string_agg(p.proname,',' order by p.proname)='premiado_aparelho_ligado,premiado_capturar,premiado_salvar_aparelho,premiado_tirar_aparelho','pessoa: '||string_agg(p.proname,','))
  from pg_proc p where p.pronamespace='public'::regnamespace and has_function_privilege('authenticated',p.oid,'execute') and (p.proname like 'premiado\_lembr%'
    or p.proname like 'premiado\_%aparelho%' or p.proname in ('premiado_quem_lembrar','premiado_endereco_aceito','premiado_capturar'));
select pg_temp.confere(bool_and(has_function_privilege('service_role',f::regprocedure,'execute')),'servidor')
  from unnest(array['premiado_lembrar_sino()','premiado_lembretes_pegar(integer)','premiado_lembretes_resultado(uuid[],uuid[],uuid[])','premiado_lembrete_disparar()']) f;
select pg_temp.recusa(format('select pg_temp.como(%L,%L)','user_plA',c),'42501','permission denied')
  from unnest(array['select count(*) from premiado_aparelhos','delete from premiado_aparelhos returning 1','select premiado_lembrar_sino()','select count(*) from premiado_lembretes_pegar()',
    'select premiado_lembretes_resultado(null,null,null)','select premiado_lembrete_disparar()','select count(*) from premiado_quem_lembrar(now())']) c;
select pg_temp.confere((select relrowsecurity from pg_class where oid='premiado_aparelhos'::regclass),'proteção por linha ligada');

-- 2. Quem é lembrado: dia e hora de Fortaleza, e só quem pode pegar
select pg_temp.confere(pg_temp.quem('2031-03-10 09:30-03')='','programa desligado não lembra');
select pg_temp.ajuste('ligado','true') \g /dev/null
insert into configuracoes (chave,microrregiao_id,valor,grupo,publico) values ('premiado.ligado',:'outra','false','premiado',true);
select pg_temp.confere(pg_temp.quem(q::timestamptz)=quem,format('%s: %s',q,pg_temp.quem(q::timestamptz)))
  from (values ('2031-03-10 08:59:59-03',''),('2031-03-10 09:00-03','A,B'),('2031-03-10 10:59:59-03','A,B'),('2031-03-10 11:00-03',''),('2031-03-10 21:30-03',''),
               ('2031-03-11 09:30-03',''),('2031-03-14 12:00+00','A,B'),('2031-03-15 09:30-03','')) x(q,quem);
select pg_temp.confere((select bool_and(not ultimo_dia) from premiado_quem_lembrar('2031-03-14 09:30-03')) and (select bool_and(ultimo_dia) and count(*)>=2 from premiado_quem_lembrar('2031-04-04 09:30-03')),'último dia da lista');
-- Exceção da região: só ela muda
insert into configuracoes (chave,microrregiao_id,valor,grupo,publico) values ('premiado.dias_captura',:'outra','[2]','premiado',true);
update configuracoes set valor='true' where chave='premiado.ligado' and microrregiao_id=:'outra';
select pg_temp.confere(pg_temp.quem('2031-03-10 09:30-03')='A,B' and pg_temp.quem('2031-03-11 09:30-03')='Fora','cada região com os dias dela');
update configuracoes set valor='false' where chave='premiado.ligado' and microrregiao_id=:'outra';
select pg_temp.ajuste('numeros_captura','0') \g /dev/null
select pg_temp.confere(pg_temp.quem('2031-03-10 09:30-03')='','quantidade zero não lembra');
select pg_temp.ajuste('numeros_captura','1') \g /dev/null
-- Já pegou hoje
savepoint pegou;
select premiado_capturar_em('user_plA','2031-03-10 07:00-03') \g /dev/null
select pg_temp.confere(pg_temp.quem('2031-03-10 09:30-03')='B' and pg_temp.quem('2031-03-14 09:30-03')='A,B','quem já pegou hoje não é lembrado hoje, e na sexta é');
-- Chegou ao máximo da lista: só nesta lista
select pg_temp.ajuste('limite_periodo','1') \g /dev/null
select pg_temp.confere(pg_temp.quem('2031-03-14 09:30-03')='B' and pg_temp.quem('2031-04-07 09:30-03')='A,B','limite atingido');
select pg_temp.ajuste('limite_periodo','2') \g /dev/null
select pg_temp.confere(pg_temp.quem('2031-03-14 09:30-03')='A,B','abaixo do limite');
rollback to pegou;
-- Desligou o aviso em Preferências
insert into preferencias_avisos (usuario_id,tipo,ligado) values ('user_plB','premiado_lembrete',false),('user_plA','proposta_nova',false);
select pg_temp.confere(pg_temp.quem('2031-03-10 09:30-03')='A','preferência desligada');
delete from preferencias_avisos where usuario_id like 'user\_pl%';

-- A escolha em Preferências (a 20270102040000 põe o tipo na lista)
select pg_temp.confere((select valor ? 'premiado_lembrete' from configuracoes where chave='radar.avisos_escolha' and microrregiao_id is null),'aviso na lista de escolha');
select pg_temp.confere(pg_temp.como('user_plB','select salvar_preferencia_aviso(''premiado_lembrete'',false)')='false','a pessoa desliga em Preferências');
select pg_temp.confere(pg_temp.quem('2031-03-10 09:30-03')='A','desligado em Preferências');
delete from preferencias_avisos where usuario_id like 'user\_pl%';

-- 3. Sino: um por dia; o de outro dia some na primeira rodada, seja qual for o dia; quem já pegou fica com ele lido
select pg_temp.confere(premiado_lembrar_sino_em('2031-03-10 08:59-03')=0 and pg_temp.sino()='','antes da hora, nenhum');
select pg_temp.confere(premiado_lembrar_sino_em('2031-03-10 09:00-03')>=2 and pg_temp.sino()='A:2031-03-10,B:2031-03-10','sino da segunda: '||pg_temp.sino());
select pg_temp.confere(premiado_lembrar_sino_em('2031-03-10 09:05-03')=0 and pg_temp.sino()='A:2031-03-10,B:2031-03-10','a segunda rodada não repete');
select pg_temp.confere(titulo='Hoje é dia de pegar seu número' and texto='Toque para pegar seu número da sorte.' and link='/minha-conta/numeros','texto do sino')
  from notificacoes where usuario_id='user_plA' and chave='premiado:lembrete:2031-03-10';
insert into notificacoes (usuario_id,tipo,titulo,texto,chave) values ('user_plA','proposta_nova','Chegou proposta','Outro aviso da pessoa.','outro-aviso');
savepoint segunda;
select pg_temp.confere(premiado_lembrar_sino_em('2031-03-11 08:59-03')=0 and pg_temp.sino()='A:2031-03-10,B:2031-03-10','antes das 9h nada é mexido');
select pg_temp.confere(premiado_lembrar_sino_em('2031-03-11 09:00-03')=0 and pg_temp.sino()='','terça, sem número para pegar: o de segunda some: '||pg_temp.sino());
rollback to segunda;
select pg_temp.ajuste('ligado','false') \g /dev/null
select pg_temp.confere(premiado_lembrar_sino_em('2031-03-14 09:00-03')=0 and pg_temp.sino()='','programa desligado: o antigo some também: '||pg_temp.sino());
rollback to segunda;
insert into preferencias_avisos (usuario_id,tipo,ligado) values ('user_plB','premiado_lembrete',false);
select pg_temp.confere(premiado_lembrar_sino_em('2031-03-14 09:00-03')>=1 and pg_temp.sino()='A:2031-03-14','o de segunda some também para quem desligou o aviso: '||pg_temp.sino());
select pg_temp.confere(exists(select 1 from notificacoes where usuario_id='user_plA' and tipo='proposta_nova'),'os outros avisos ficam');
delete from preferencias_avisos where usuario_id like 'user\_pl%';
select premiado_lembrar_sino_em('2031-04-04 09:00-03') \g /dev/null
select pg_temp.confere(texto='É o último dia desta lista. Toque para pegar seu número da sorte.','texto do último dia') from notificacoes where usuario_id='user_plA' and tipo='premiado_lembrete';
-- Pegou enquanto a rotina rodava: a rodada seguinte marca como lido
select premiado_capturar_em('user_plB','2031-04-04 09:01-03') \g /dev/null
select premiado_lembrar_sino_em('2031-04-04 09:05-03') \g /dev/null
select pg_temp.confere(pg_temp.sino()='A:2031-04-04,B:2031-04-04:lido','quem pegou no meio: '||pg_temp.sino());
-- Erro no aviso de uma pessoa não tira o das outras
create function public.pl_estraga() returns trigger language plpgsql as $$ begin raise exception 'estragado de propósito'; end $$;
create trigger pl_estraga before insert on public.notificacoes for each row when (new.usuario_id='user_plA' and new.chave='premiado:lembrete:2031-04-07') execute function public.pl_estraga();
select premiado_lembrar_sino_em('2031-04-07 09:00-03') \g /dev/null
select pg_temp.confere(pg_temp.sino()='B:2031-04-07','o erro de uma pessoa fica só nela: '||pg_temp.sino());

-- 4. Pegar o número marca os lembretes da pessoa como lidos, o de hoje e o de outro dia, e uma falha nisso não tira o número de ninguém
select pg_temp.ajuste('dias_captura','[0,1,2,3,4,5,6]') \g /dev/null
select (now() at time zone 'America/Fortaleza')::date as hoje \gset
delete from notificacoes where tipo='premiado_lembrete';
insert into notificacoes (usuario_id,tipo,titulo,texto,chave) select p,'premiado_lembrete','Hoje é dia de pegar seu número','Toque.','premiado:lembrete:'||:'hoje' from unnest(array['user_plA','user_plB']) p;
select pg_temp.confere(pg_temp.como('user_plA','select resultado from premiado_capturar()')='pegou' and pg_temp.sino()=format('A:%s:lido,B:%s',:'hoje',:'hoje'),'pegou, lembrete lido: '||pg_temp.sino());
savepoint cedo; -- às 8h50 de sexta ainda é o de segunda que está no sino
update notificacoes set chave='premiado:lembrete:2031-03-10', lida_em=null where usuario_id='user_plA' and tipo='premiado_lembrete';
select pg_temp.confere(pg_temp.como('user_plA','select resultado from premiado_capturar()')='ja_pegou' and pg_temp.sino()=format('A:2031-03-10:lido,B:%s',:'hoje'),'o de outro dia também fica lido: '||pg_temp.sino());
select pg_temp.confere(lida_em is null,'os outros avisos da pessoa continuam por ler') from notificacoes where usuario_id='user_plA' and chave='outro-aviso';
rollback to cedo;
create trigger pl_estraga_leitura before update on public.notificacoes for each row when (new.usuario_id='user_plB') execute function public.pl_estraga();
select pg_temp.confere(pg_temp.como('user_plB','select resultado from premiado_capturar()')='pegou' and pg_temp.sino()=format('A:%s:lido,B:%s',:'hoje',:'hoje'),'falha no lembrete não derruba quem pega o número');
drop trigger pl_estraga_leitura on public.notificacoes;
select pg_temp.confere(pg_temp.como('user_plB','select resultado from premiado_capturar()')='ja_pegou' and pg_temp.sino()=format('A:%s:lido,B:%s:lido',:'hoje',:'hoje'),'o segundo toque também marca');
select pg_temp.ajuste('dias_captura','[1,5]') \g /dev/null

-- 5. Endereços: só os quatro serviços de notificação, sem usuário, sem porta
select pg_temp.confere(premiado_endereco_aceito(e),'aceita '||e) from unnest(array['https://fcm.googleapis.com/fcm/send/abc:DEF-_1','https://updates.push.services.mozilla.com/wpush/v2/gAAA',
  'https://wns2-by3p.notify.windows.com/w/?token=BQYA%2b','https://web.push.apple.com/QGx','https://fcm.googleapis.com/'||repeat('a',2048-27)]) e;
select pg_temp.confere(premiado_endereco_aceito(e) is not true,'recusa '||coalesce(left(e,80),'nulo')) from unnest(array[null,'','http://fcm.googleapis.com/a','https://evilpush.apple.com/a','https://fcm.googleapis.com.evil.com/a',
  'https://outro.googleapis.com/a','https://evilfcm.googleapis.com/a','https://push.apple.com.evil.com/a','https://evil.com/fcm.googleapis.com/a','https://pessoa'||chr(64)||'fcm.googleapis.com/a','https://fcm.googleapis.com'||chr(64)||'evil.com/a',
  'https://fcm.googleapis.com:8443/a','https://fcm.googleapis.com','https://evil.com\.push.apple.com/a','https://evil.com#.push.apple.com/a','https://evil.com?.push.apple.com/a','https://web.push.apple.com/a b',
  E'https://web.push.apple.com/a\n','https://127.0.0.1/a','https://localhost/a','https://fcm.googleapis.com/'||repeat('a',2049-27)]) e;
select pg_temp.recusa(format('select pg_temp.salva(%L,%L)','user_plA',e),'22023','não pode receber') from unnest(array['https://evilpush.apple.com/a','https://fcm.googleapis.com.evil.com/a','http://web.push.apple.com/a']) e;
select pg_temp.recusa('insert into premiado_aparelhos (usuario_id,endpoint) values (''user_plA'',''https://evil.com/a'')','23514','premiado_aparelhos');

-- 6. Ligar, trocar de conta e desligar
select pg_temp.recusa(format('select pg_temp.salva(%L,%L)','user_pl'||p,pg_temp.endereco('x')),'42501','não participa') from unnest(array['Equipe','Admin','SemZap','SemCodigo']) p;
select pg_temp.recusa(format('select pg_temp.salva(%L,%L)','user_pl'||p,pg_temp.endereco('x')),'28000','Entre na sua conta') from unnest(array['Bloq','Lixo']) p;
insert into preferencias_avisos (usuario_id,tipo,ligado) values ('user_plA','premiado_lembrete',false);
select pg_temp.confere(not pg_temp.ligado('user_plA',pg_temp.endereco('a1')),'ainda desligado');
select pg_temp.salva('user_plA',pg_temp.endereco('a1')) \g /dev/null
select pg_temp.confere(pg_temp.ligado('user_plA',pg_temp.endereco('a1')) and (select ligado from preferencias_avisos where usuario_id='user_plA' and tipo='premiado_lembrete' and canal='app'),'ligar também liga a preferência');
select pg_temp.confere(not pg_temp.ligado('user_plB',pg_temp.endereco('a1')) and not pg_temp.ligado('user_plA',pg_temp.endereco('outro')),'só o próprio aparelho');
update preferencias_avisos set ligado=false where usuario_id='user_plA' and tipo='premiado_lembrete';
select pg_temp.confere(not pg_temp.ligado('user_plA',pg_temp.endereco('a1')),'preferência desligada: a tela não diz ligado');
update preferencias_avisos set ligado=true where usuario_id='user_plA' and tipo='premiado_lembrete';
-- Celular compartilhado: fica com quem ligou por último, sem as falhas de antes e sem receber duas vezes no dia
update premiado_aparelhos set falhas=4, ultimo_envio='2031-03-10';
select pg_temp.salva('user_plB',pg_temp.endereco('a1')) \g /dev/null
select pg_temp.confere(pg_temp.aparelhos()='B:a1' and not pg_temp.ligado('user_plA',pg_temp.endereco('a1')) and (select falhas=0 and ultimo_envio='2031-03-10' from premiado_aparelhos),'troca de conta: '||pg_temp.aparelhos());
select pg_temp.como('user_plA',format('select premiado_tirar_aparelho(%L)::text',pg_temp.endereco('a1'))) \g /dev/null
select pg_temp.confere(pg_temp.aparelhos()='B:a1','ninguém tira o aparelho de outra conta');
select pg_temp.como('user_plB',format('select premiado_tirar_aparelho(%L)::text',pg_temp.endereco('a1'))) \g /dev/null
select pg_temp.confere(pg_temp.aparelhos()='','desligar tira');
-- Sexto aparelho: sai o mais antigo
insert into premiado_aparelhos (usuario_id,endpoint,criado_em) select 'user_plA',pg_temp.endereco('v'||n),now()-make_interval(days=>n) from generate_series(1,5) n;
select pg_temp.salva('user_plB',pg_temp.endereco('b1')), pg_temp.salva('user_plA',pg_temp.endereco('v5')) \g /dev/null
select pg_temp.confere(pg_temp.aparelhos()='A:v1,A:v2,A:v3,A:v4,A:v5,B:b1','guardar de novo não tira ninguém: '||pg_temp.aparelhos());
select pg_temp.salva('user_plA',pg_temp.endereco('v6')) \g /dev/null
select pg_temp.confere(pg_temp.aparelhos()='A:v1,A:v2,A:v3,A:v5,A:v6,B:b1','entra o novo e sai o mais antigo, só da própria conta: '||pg_temp.aparelhos());

-- 7. Aparelhos da vez: marca antes de enviar, uma vez por dia, só de quem é lembrado
select pg_temp.confere(pg_temp.pegar('2031-03-10 08:59-03')='' and pg_temp.pegar('2031-03-10 11:00-03')='' and pg_temp.pegar('2031-03-11 09:30-03')='','fora do dia ou da hora');
select pg_temp.confere(pg_temp.pegar('2031-03-10 09:00-03',0)='' and pg_temp.pegar('2031-03-10 09:00-03',-1)='','limite zero');
select pg_temp.confere(not exists(select 1 from premiado_aparelhos where ultimo_envio is not null),'quem não foi escolhido não perde a vez');
select pg_temp.confere(array_length(string_to_array(pg_temp.pegar('2031-03-10 09:00-03',4),','),1)=4,'em partes');
select pg_temp.confere(count(*)=4 and bool_and(ultimo_envio='2031-03-10'),'marca o dia antes de o site enviar') from premiado_aparelhos where ultimo_envio is not null;
select pg_temp.confere(array_length(string_to_array(pg_temp.pegar('2031-03-10 09:05-03'),','),1)=2,'o resto na rodada seguinte');
select pg_temp.confere(pg_temp.pegar('2031-03-10 09:10-03')='','ninguém recebe duas vezes no dia');
select premiado_capturar_em('user_plA','2031-03-14 08:00-03') \g /dev/null
select pg_temp.confere(pg_temp.pegar('2031-03-14 09:00-03')='b1','quem já pegou não recebe');
select premiado_lembretes_pegar(200) \g /dev/null

-- 8. Resultado do lote
select pg_temp.id_de('v1') as v1, pg_temp.id_de('v2') as v2, pg_temp.id_de('v3') as v3, pg_temp.id_de('b1') as b1 \gset
set local role service_role;
select premiado_lembretes_resultado('{}','{}',array[:'v1',:'v2']::uuid[]), premiado_lembretes_resultado(null,null,null) \g /dev/null
reset role;
select pg_temp.confere((select sum(falhas)=0 from premiado_aparelhos),'lote inteiro falhando não conta contra o aparelho');
select premiado_lembretes_resultado(array[:'b1']::uuid[],array[:'v3']::uuid[],array[:'v1']::uuid[]) \g /dev/null
select pg_temp.confere(pg_temp.aparelhos()='A:v1,A:v2,A:v5,A:v6,B:b1' and (select falhas=1 from premiado_aparelhos where id=:'v1'),'404 e 410 saem, falha conta');
select premiado_lembretes_resultado(array[:'b1']::uuid[],'{}',array[:'v1']::uuid[]) from generate_series(1,3) \g /dev/null
select pg_temp.confere((select falhas=4 from premiado_aparelhos where id=:'v1'),'quatro seguidas ainda ficam');
select premiado_lembretes_resultado(array[:'v1']::uuid[],'{}','{}') \g /dev/null
select pg_temp.confere((select falhas=0 from premiado_aparelhos where id=:'v1'),'um envio certo zera');
select premiado_lembretes_resultado(array[:'b1']::uuid[],'{}',array[:'v1']::uuid[]) from generate_series(1,5) \g /dev/null
select pg_temp.confere(pg_temp.aparelhos()='A:v2,A:v5,A:v6,B:b1','cinco seguidas apagam: '||pg_temp.aparelhos());

-- Excluir a conta: a função apaga os aparelhos dela, e o servidor não lê endereço nenhum
set local role service_role;
select pg_temp.recusa('select endpoint from premiado_aparelhos','42501','permission denied');
savepoint excluir;
select premiado_apagar_conta('user_plA') \g /dev/null
reset role;
select pg_temp.confere(pg_temp.aparelhos()='B:b1','conta excluída leva os aparelhos dela');
rollback to excluir;
reset role;

-- 9. Rotina: faz o sino sempre, e só chama o site com aparelho para avisar agora. Um erro não impede o outro
do $$ begin
  create schema if not exists vault;
  create schema if not exists net;
  if to_regclass('vault.decrypted_secrets') is null then create table vault.decrypted_secrets (name text primary key, decrypted_secret text); end if;
end $$;
create table public.pl_pedidos (url text, headers jsonb, body jsonb, prazo integer);
create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb, headers jsonb default '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds integer default 5000)
returns bigint language plpgsql as $$ begin insert into public.pl_pedidos values (url,headers,body,timeout_milliseconds); return 9; end $$;
delete from vault.decrypted_secrets where name in ('olaki_loja_ia_endpoint','olaki_moderacao_ia_token');
create or replace function pg_temp.cofre(p_endereco text, p_segredo text) returns void language sql as $$
  insert into vault.decrypted_secrets values ('olaki_loja_ia_endpoint',p_endereco),('olaki_moderacao_ia_token',p_segredo) on conflict (name) do update set decrypted_secret=excluded.decrypted_secret $$;
create or replace function pg_temp.zera() returns void language plpgsql as $$
begin
  delete from notificacoes where tipo='premiado_lembrete'; update premiado_aparelhos set ultimo_envio=null; delete from public.pl_pedidos;
  delete from falhas_sistema where tipo='rotina_respondeu_erro';
end $$;
create or replace function pg_temp.falhou() returns boolean language sql as $$ select exists(select 1 from falhas_sistema where tipo='rotina_respondeu_erro') $$;
select pg_temp.zera(), pg_temp.cofre('https://site.example.test/api/interno/loja-ia',repeat('m',31)) \g /dev/null
select pg_temp.confere(premiado_lembrete_disparar_em('2031-03-17 09:00-03') is null and pg_temp.sino()='A:2031-03-17,B:2031-03-17' and not pg_temp.falhou(),'sem segredo: só o sino');
select pg_temp.zera() \g /dev/null
select pg_temp.confere((select bool_and(premiado_lembrete_disparar_em('2031-03-17 09:00-03') is null) from (select pg_temp.cofre(e,repeat('m',32)) from unnest(array[e]) ) y),'endereço recusado: '||e)
  from unnest(array['http://site.example.test/api/interno/loja-ia','https://site.example.test/api/interno/outra','https://a@b.test/api/interno/loja-ia','']) e;
select pg_temp.confere(not exists(select 1 from public.pl_pedidos),'nenhum pedido até aqui');
select pg_temp.zera(), pg_temp.cofre('https://site.example.test/api/interno/loja-ia',repeat('m',32)) \g /dev/null
select pg_temp.confere(premiado_lembrete_disparar_em('2031-03-17 08:59-03') is null and premiado_lembrete_disparar_em('2031-03-18 09:00-03') is null,'fora do dia ou da hora');
select pg_temp.confere(not exists(select 1 from public.pl_pedidos) and pg_temp.sino()='','fora do dia ou da hora, nem pedido nem sino');
select pg_temp.confere(premiado_lembrete_disparar_em('2031-03-17 09:00-03')=9,'chama o site com aparelho para avisar');
select pg_temp.confere(count(*)=1 and min(url)='https://site.example.test/api/interno/premiado/lembrete' and bool_and(body='{}' and prazo=60000
  and headers=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||repeat('m',32))),'um pedido, no endereço certo') from public.pl_pedidos;
select pg_temp.pegar('2031-03-17 09:01-03') \g /dev/null
select pg_temp.confere(premiado_lembrete_disparar_em('2031-03-17 09:05-03') is null,'todos avisados');
select pg_temp.confere(count(*)=1,'nenhum pedido novo') from public.pl_pedidos;
-- Sino com erro: o site é chamado assim mesmo, e o painel fica sabendo
select pg_temp.zera() \g /dev/null
create or replace function public.premiado_lembrar_sino_em(p_quando timestamptz) returns integer language plpgsql as $$ begin raise exception 'sino estragado de propósito'; end $$;
select pg_temp.confere(premiado_lembrete_disparar_em('2031-03-17 09:00-03')=9 and pg_temp.falhou(),'erro no sino não impede a chamada');
rollback;

-- Chamada com erro: o sino fica (outra transação, com o sino de verdade)
begin;
do $$ begin
  create schema if not exists vault;
  create schema if not exists net;
  if to_regclass('vault.decrypted_secrets') is null then create table vault.decrypted_secrets (name text primary key, decrypted_secret text); end if;
end $$;
delete from vault.decrypted_secrets where name in ('olaki_loja_ia_endpoint','olaki_moderacao_ia_token');
insert into vault.decrypted_secrets values ('olaki_loja_ia_endpoint','https://site.example.test/api/interno/loja-ia'),('olaki_moderacao_ia_token',repeat('m',32));
create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb, headers jsonb default '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds integer default 5000)
returns bigint language plpgsql as $$ begin raise exception 'rede estragada de propósito'; end $$;
insert into perfis (id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em) select 'user_plZ',id,'Z de teste','Corrente','5589999945099',now() from microrregioes where slug='corrente-pi';
update configuracoes set valor='true' where chave='premiado.ligado' and microrregiao_id is null;
insert into premiado_aparelhos (usuario_id,endpoint) values ('user_plZ','https://web.push.apple.com/z');
delete from falhas_sistema where tipo='rotina_respondeu_erro';
do $$ begin
  assert premiado_lembrete_disparar_em('2031-03-17 09:00-03') is null, 'a chamada deu erro';
  assert exists(select 1 from notificacoes where usuario_id='user_plZ' and chave='premiado:lembrete:2031-03-17'), 'FALHOU: erro na chamada não desfaz o sino';
  assert exists(select 1 from falhas_sistema where tipo='rotina_respondeu_erro'), 'FALHOU: erro na chamada aparece no painel';
  -- Conta apagada leva os aparelhos
  delete from perfis where id='user_plZ';
  assert not exists(select 1 from premiado_aparelhos), 'FALHOU: aparelho sem dono';
end $$;
rollback;

\set ON_ERROR_STOP on
\set QUIET on
-- Mercado Premiado, sorteio: resultado da Loteria Federal, prévia, confirmação, avisos e entrega.
-- O que não pode acontecer: valer a extração errada, aparecer algo antes da confirmação, mudar algo depois dela ou uma
-- tela velha confirmar outro ganhador.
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
create or replace function pg_temp.hoje() returns date language sql as $$ select (now() at time zone 'America/Fortaleza')::date $$;
create or replace function pg_temp.regiao(p_slug text default 'corrente-pi') returns uuid language sql as $$ select id from microrregioes where slug=p_slug $$;
-- Período que fechou há tantos dias (negativo: ainda aberto). O ID termina com o número dado.
create or replace function pg_temp.ed(n integer) returns uuid language sql as $$ select ('94400000-0000-4000-a000-'||lpad(n::text,12,'0'))::uuid $$;
create or replace function pg_temp.periodo(n integer, p_dias integer, p_regiao text default 'corrente-pi') returns void language sql as $$
  insert into premiado_edicoes (id,microrregiao_id,sabado,abre_em,fecha_em)
  values (pg_temp.ed(n),pg_temp.regiao(p_regiao),pg_temp.hoje()-p_dias,(pg_temp.hoje()-p_dias-28)::timestamp at time zone 'America/Fortaleza',
          (pg_temp.hoje()-p_dias)::timestamp at time zone 'America/Fortaleza') $$;
create or replace function pg_temp.da(n integer, p_pessoa text, p_numero text, p_acao text default 'captura', p_origem text default null, p_estado text default 'valendo') returns void language sql as $$
  insert into premiado_numeros (edicao_id,numero,usuario_id,acao,origem,estado) values (pg_temp.ed(n),p_numero,p_pessoa,p_acao,coalesce(p_origem,p_numero||'-'||n),p_estado) $$;
create or replace function pg_temp.previa(n integer) returns jsonb language sql as $$
  select pg_temp.como('user_psAdmin',format('select admin_premiado_previa(%L)',pg_temp.ed(n)))::jsonb $$;
-- O resultado gravado agora, no formato em que a tela o devolve; nulo quando não há
create or replace function pg_temp.visto(n integer) returns jsonb language sql as $$
  select case when numero_loteria is not null then jsonb_build_object('numero',numero_loteria,'concurso',concurso,'data',extracao_em) end from premiado_edicoes where id=pg_temp.ed(n) $$;
create or replace function pg_temp.confirma_vendo(n integer, p_numero text, p_visto jsonb) returns text language sql as $$
  select pg_temp.como('user_psAdmin',format('select admin_premiado_confirmar(%L,%L,%L)',pg_temp.ed(n),p_numero,p_visto)) $$;
-- Tela que mostrava estes 5 números, com o concurso e a data certos
create or replace function pg_temp.confirma(n integer, p_numero text, p_resultado text) returns text language sql as $$
  select pg_temp.confirma_vendo(n,p_numero,pg_temp.visto(n)||jsonb_build_object('numero',p_resultado)) $$;
create or replace function pg_temp.digita_vendo(n integer, p_concurso integer, p_data date, p_numero text, p_visto jsonb) returns void language sql as $$
  select pg_temp.como('user_psAdmin',format('select admin_premiado_digitar_resultado(%L,%L,%L,%L,%L)',pg_temp.ed(n),p_concurso,p_data,p_numero,p_visto)) $$;
create or replace function pg_temp.digita(n integer, p_concurso integer, p_data date, p_numero text) returns void language sql as $$
  select pg_temp.digita_vendo(n,p_concurso,p_data,p_numero,pg_temp.visto(n)) $$;
create or replace function pg_temp.entrega(n integer, p_entregue boolean, p_foto text, p_autorizada boolean) returns jsonb language sql as $$
  select pg_temp.como('user_psAdmin',format('select admin_premiado_entrega(%L,%L,%L,%L)',pg_temp.ed(n),p_entregue,p_foto,p_autorizada))::jsonb $$;
-- Foto enviada pelo painel: pasta da conta, subpasta do programa
create or replace function pg_temp.foto(p_conta text, n integer) returns text language sql as $$
  select 'https://abc.supabase.co/storage/v1/object/public/anuncios/'||p_conta||'/premiado/admin-'||pg_temp.ed(n)||'.webp' $$;
create or replace function pg_temp.na_fila(p_url text) returns boolean language sql as $$ select exists(select 1 from limpeza_arquivos where url=p_url) $$;
create or replace function pg_temp.foto_no_site() returns text language sql as $$ select premiado_resumo(pg_temp.regiao())#>>'{ultimo,foto_url}' $$;
create or replace function pg_temp.guarda(n integer, p_concurso integer, p_data date, p_numero text) returns boolean language sql as $$
  select premiado_guardar_resultado(pg_temp.ed(n),p_concurso,p_data,p_numero) $$;
-- A linha inteira do período, para provar que nada mudou
create or replace function pg_temp.linha(n integer) returns jsonb language sql as $$ select to_jsonb(e) from premiado_edicoes e where id=pg_temp.ed(n) $$;
create or replace function pg_temp.avisos(p_tipo text, n integer) returns text language sql as $$
  select coalesce(string_agg(usuario_id,',' order by usuario_id),'') from notificacoes where tipo=p_tipo and chave like 'premiado:%'||pg_temp.ed(n)::text and usuario_id like 'user\_ps%' $$;
create or replace function pg_temp.registros(n integer) returns bigint language sql as $$
  select count(*) from logs_atividade where tabela='premiado_edicoes' and registro_id=pg_temp.ed(n)::text $$;

insert into perfis (id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,e_admin)
select x.id,pg_temp.regiao(),x.nome,'Corrente',x.zap,case when x.zap is not null then now() end,x.id='user_psAdmin'
  from (values ('user_psAdmin','Administradora de teste','5589999944000'),('user_psA','Ana Teste Silva','5589999944001'),('user_psB','Bia Teste','5589999944002'),
               ('user_psC','Caio Teste','5589999944003'),('user_psEquipe','Equipe de teste','5589999944004'),('user_psBloq','Bloqueada de teste','5589999944005'),
               ('user_psSemZap','Sem WhatsApp de teste',null),('user_psLixo','Na lixeira de teste','5589999944006')) x(id,nome,zap);
insert into equipe (usuario_id,papel,ativo) values ('user_psEquipe','moderador',true);
insert into contas_bloqueadas (usuario_id) values ('user_psBloq');
insert into lixeira_contas (usuario_id,apagar_apos,origem) values ('user_psLixo',now()+interval '30 days','usuario');
update configuracoes set valor='"https://abc.supabase.co"' where chave='fotos.origem' and microrregiao_id is null;
select pg_temp.hoje() as hoje, pg_temp.hoje()-11 as sexta, pg_temp.hoje()-10 as sabado \gset

-- 1. Acesso: a rotina só pelo servidor, o painel só por administrador, a conta que apura por ninguém
select pg_temp.confere(bool_and(p.prosecdef and p.proconfig @> array['search_path=public, extensions'] and not has_function_privilege('anon',p.oid,'execute')) and count(*)=12,'guarda das funções: '||string_agg(p.proname,','))
  from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('premiado_esperando_resultado','premiado_guardar_resultado','premiado_anotar_busca','premiado_disparar',
    'premiado_apurar','premiado_avisar_resultado','admin_premiado_sorteios','admin_premiado_previa','admin_premiado_digitar_resultado','admin_premiado_confirmar','admin_premiado_entrega','premiado_meus_numeros');
select pg_temp.confere(string_agg(p.proname,',' order by p.proname)='admin_premiado_confirmar,admin_premiado_digitar_resultado,admin_premiado_entrega,admin_premiado_previa,admin_premiado_sorteios','painel: '||string_agg(p.proname,','))
  from pg_proc p where p.pronamespace='public'::regnamespace and has_function_privilege('authenticated',p.oid,'execute')
   and (p.proname like 'admin\_premiado\_%' or p.proname like 'premiado\_%') and p.proname not in ('premiado_resumo','premiado_meus_numeros','premiado_capturar','premiado_numeros_novos',
     'premiado_marcar_vistos','premiado_meu_codigo','premiado_salvar_aparelho','premiado_tirar_aparelho','premiado_aparelho_ligado','admin_premiado_indicacoes','admin_premiado_decidir','admin_premiado_resumo','admin_premiado_salvar_premio');
select pg_temp.confere(bool_and(has_function_privilege('service_role',p.oid,'execute')) and count(*)=4,'servidor: '||string_agg(p.proname,','))
  from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('premiado_esperando_resultado','premiado_guardar_resultado','premiado_anotar_busca','premiado_disparar');
select pg_temp.confere(has_function_privilege('anon','premiado_resumo(uuid)','execute') and has_function_privilege('authenticated','premiado_meus_numeros()','execute'),'grants das recriadas');
select pg_temp.recusa(format('select pg_temp.como(%L,%L)','user_psA',format(c,pg_temp.ed(1))),'42501','Acesso restrito')
  from unnest(array['select admin_premiado_previa(%L)','select admin_premiado_confirmar(%L,null,null)','select admin_premiado_digitar_resultado(%L,1,current_date,''12345'',null)','select admin_premiado_entrega(%L,true,null,false)']) c;
select pg_temp.recusa('select pg_temp.como(''user_psEquipe'',''select admin_premiado_sorteios()'')','42501','Acesso restrito');

-- 2. Períodos esperando resultado: fechado, sem resultado, até 45 dias, com pelo menos um número entregue, mesmo que cancelado
--    depois (o 6). O 5 nunca deu número: não pede resultado, nem com o programa ligado
select pg_temp.periodo(1,10), pg_temp.periodo(2,45), pg_temp.periodo(3,46), pg_temp.periodo(4,-3), pg_temp.periodo(5,20), pg_temp.periodo(6,25) \g /dev/null
select pg_temp.da(1,'user_psA','10000'), pg_temp.da(2,'user_psA','10000'), pg_temp.da(3,'user_psA','10000'), pg_temp.da(4,'user_psA','10000'), pg_temp.da(6,'user_psA','10000','captura','so-cancelado','cancelado') \g /dev/null
create or replace function pg_temp.esperando() returns text language sql as $$ select coalesce(string_agg(right(edicao_id::text,1)||':'||(pg_temp.hoje()-sexta),',' order by sexta desc),'') from premiado_esperando_resultado() $$;
select pg_temp.confere(pg_temp.esperando()='1:11,6:26,2:46','desligado, só quem teve número: '||pg_temp.esperando());
select pg_temp.ajuste('ligado','true') \g /dev/null
select pg_temp.confere(pg_temp.esperando()='1:11,6:26,2:46','ligado, a mesma lista: '||pg_temp.esperando());
select pg_temp.ajuste('ligado','false') \g /dev/null

-- 3. Guardar o resultado da Caixa: a dúvida nunca grava
select pg_temp.linha(1) as antes \gset
select pg_temp.confere(pg_temp.guarda(1,c,d,n) is false,format('recusa %s %s %s',c,d,n))
  from (values (6114,:'sexta'::date,'56338'),(6114,:'sexta'::date-1,'56338'),(6114,:'hoje'::date+1,'56338'),(6114,null,'56338'),(0,:'sabado','56338'),(-1,:'sabado','56338'),(null,:'sabado','56338'),
               (6114,:'sabado','5633'),(6114,:'sabado','056338'),(6114,:'sabado','5633a'),(6114,:'sabado',' 6338'),(6114,:'sabado',E'56338\n'),(6114,:'sabado',null),(6114,:'sabado','')) x(c,d,n);
select pg_temp.confere(pg_temp.linha(1)=:'antes'::jsonb,'recusado não muda nada');
select pg_temp.confere(pg_temp.guarda(4,6114,:'hoje','56338') is false,'período aberto não recebe resultado');
select pg_temp.confere(pg_temp.guarda(99,6114,:'hoje','56338') is false,'período que não existe');
select premiado_anotar_busca(pg_temp.ed(1),true) \g /dev/null
select pg_temp.confere(busca_falhou and busca_em is not null,'busca que falhou fica anotada') from premiado_edicoes where id=pg_temp.ed(1);
select premiado_anotar_busca(pg_temp.ed(1),false) \g /dev/null
select pg_temp.confere(not busca_falhou and numero_loteria is null and status='aberta','busca sem novidade') from premiado_edicoes where id=pg_temp.ed(1);
select pg_temp.confere(pg_temp.avisos('premiado_resultado',1)='','ainda sem aviso');
select pg_temp.confere(pg_temp.guarda(1,6114,:'sabado','03296'),'guarda o primeiro resultado');
select pg_temp.confere(numero_loteria='03296' and concurso=6114 and extracao_em=:'sabado' and resultado_digitado_por is null and not busca_falhou
  and status='aberta' and numero_ganhador is null and ganhador_id is null and vizinhos is null and confirmado_em is null,'só o resultado foi gravado') from premiado_edicoes where id=pg_temp.ed(1);
select pg_temp.confere(pg_temp.avisos('premiado_resultado',1)='user_psAdmin','avisa só administrador: '||pg_temp.avisos('premiado_resultado',1));
select pg_temp.confere(titulo='Saiu o resultado. Confira e confirme o ganhador.' and link='/admin/premiado?aba=sorteio&regiao='||pg_temp.regiao()||'&edicao='||pg_temp.ed(1),'texto e link do aviso: '||link)
  from notificacoes where tipo='premiado_resultado' and usuario_id='user_psAdmin';
select pg_temp.linha(1) as antes \gset
select pg_temp.confere(pg_temp.guarda(1,6115,:'hoje','99999') is false,'nunca por cima de outro resultado');
select premiado_anotar_busca(pg_temp.ed(1),true) \g /dev/null
select pg_temp.confere(pg_temp.linha(1)=:'antes'::jsonb,'nem a busca seguinte muda o que está guardado');
select pg_temp.confere(pg_temp.esperando()='6:26,2:46','com resultado não é mais procurado');

-- 4. Nada aparece para o público antes de confirmar
select pg_temp.ajuste('ligado','true') \g /dev/null
select pg_temp.confere(r->'ultimo'='null' and (r->>'esperando')::date=:'sexta' and position('03296' in r::text)=0 and position('10000' in r::text)=0,'resumo antes de confirmar: '||r::text) from premiado_resumo(pg_temp.regiao()) r;
select pg_temp.confere(m->'esperando'=jsonb_build_object('fechou_em',:'sexta'::date,'numeros',array['10000']) and position('03296' in m::text)=0,'meus números esperando: '||m::text)
  from (select pg_temp.como('user_psA','select premiado_meus_numeros()')::jsonb m) x;
select pg_temp.confere(pg_temp.como('user_psB','select premiado_meus_numeros()->''esperando''')='null','quem não tem número naquela lista');

-- 5. Digitar: só antes de confirmar, corrige até o da Caixa, com os mesmos limites e registro
select pg_temp.recusa(format('select pg_temp.digita(1,%L,%L,%L)',c,d,n),'22023',t)
  from (values (0,:'sabado'::date,'56338','concurso'),(null,:'sabado','56338','concurso'),(6114,:'sexta','56338','depois de'),(6114,:'hoje'::date+1,'56338','ainda não chegou'),(6114,null,'56338','data'),
               (6114,:'sabado','5633','5 números'),(6114,:'sabado','056338','5 números'),(6114,:'sabado',null,'5 números')) x(c,d,n,t);
select pg_temp.recusa('select pg_temp.digita(4,6114,pg_temp.hoje(),''56338'')','55000','ainda não fechou');
select pg_temp.recusa('select pg_temp.digita(99,6114,pg_temp.hoje(),''56338'')','P0002','Período não encontrado');
select pg_temp.confere(pg_temp.linha(1)=:'antes'::jsonb and pg_temp.registros(1)=0,'digitação recusada não muda nada');
select pg_temp.digita(1,6114,:'sabado','03296') \g /dev/null
select pg_temp.confere(pg_temp.linha(1)=:'antes'::jsonb and pg_temp.registros(1)=0,'digitar o mesmo resultado não troca a origem');
-- Tela velha não passa por cima do que chegou depois: aberta sem resultado, ou com outro número, concurso ou data
select pg_temp.recusa(format('select pg_temp.digita_vendo(1,6115,pg_temp.hoje(),''20000'',%L)',v),'40001','O resultado mudou. Confira de novo.')
  from unnest(array[null,pg_temp.visto(1)||'{"numero":"03297"}',pg_temp.visto(1)||'{"concurso":6113}',pg_temp.visto(1)||jsonb_build_object('data',:'hoje'::date),'{}','{"numero":"03296"}']::jsonb[]) v;
select pg_temp.recusa('select pg_temp.digita_vendo(5,6115,pg_temp.hoje(),''20000'',''{"numero":"03296","concurso":6114,"data":"2026-12-01"}'')','40001','O resultado mudou');
select pg_temp.confere(pg_temp.linha(1)=:'antes'::jsonb and pg_temp.registros(1)=0 and pg_temp.visto(5) is null,'tela velha não grava nada');
select pg_temp.digita(1,6115,:'hoje','20000') \g /dev/null
select pg_temp.confere(numero_loteria='20000' and concurso=6115 and extracao_em=:'hoje' and resultado_digitado_por='user_psAdmin','corrigiu e marcou quem digitou') from premiado_edicoes where id=pg_temp.ed(1);
select pg_temp.confere(usuario_id='user_psAdmin' and dados_antes->>'numero_loteria'='03296' and dados_depois->>'numero_loteria'='20000' and (dados_antes->>'concurso')::int=6114,'antes e depois registrados')
  from logs_atividade where tabela='premiado_edicoes' and registro_id=pg_temp.ed(1)::text;
select pg_temp.confere(pg_temp.guarda(1,6114,:'sabado','03296') is false,'a rotina não passa por cima do digitado');

-- 6. Quem concorre, quem ganha e a prévia
select pg_temp.confere(p->>'situacao'='pronto' and p->>'sexta'=:'sexta' and p#>>'{resultado,numero}'='20000' and p#>>'{resultado,digitado_por}'='Administradora de teste' and p#>>'{ganhador,id}'='user_psA'
  and p#>>'{ganhador,numero}'='10000' and p#>>'{ganhador,nome}'='Ana Teste Silva' and p#>>'{ganhador,cidade}'='Corrente' and p#>>'{ganhador,acao}'='captura' and p#>'{ganhador,anuncio}'='null'
  and p->'vizinhos'='["10000"]' and (p->>'total_numeros')::int=1 and (p->>'total_pessoas')::int=1 and position('99999944' in p::text)=0,'prévia: '||p::text) from pg_temp.previa(1) p;
-- Mais perto que o ganhador, mas não concorrem: em análise, cancelado, sem dono, bloqueada, equipe, administradora, sem WhatsApp, na lixeira
select pg_temp.da(1,'user_psB','20000','indicou','x','em_analise'), pg_temp.da(1,'user_psB','20001','indicou','y','cancelado'), pg_temp.da(1,null,'20002'), pg_temp.da(1,'user_psBloq','20003'),
  pg_temp.da(1,'user_psEquipe','20004'), pg_temp.da(1,'user_psAdmin','20005'), pg_temp.da(1,'user_psSemZap','20006'), pg_temp.da(1,'user_psLixo','20007') \g /dev/null
select pg_temp.confere(p#>>'{ganhador,numero}'='10000' and (p->>'total_numeros')::int=1 and p->'vizinhos'='["10000"]','só concorre quem vale: '||p::text) from pg_temp.previa(1) p;
-- Empate de distância: fica o maior. Número exato ganha de todos.
select pg_temp.da(1,'user_psB','19990'), pg_temp.da(1,'user_psC','20010') \g /dev/null
select pg_temp.confere(p#>>'{ganhador,numero}'='20010' and p->'vizinhos'='["20010","19990","10000"]' and (p->>'total_pessoas')::int=3,'empate fica com o maior: '||p::text) from pg_temp.previa(1) p;
-- Só os 10 mais próximos, do mais perto para o mais longe; 99999 e 00000 não são vizinhos
select pg_temp.da(2,'user_psB',lpad(g::text,5,'0')) from generate_series(0,11) g \g /dev/null
select pg_temp.confere(pg_temp.guarda(2,6100,pg_temp.hoje()-45,'00003'),'resultado do período 2');
select pg_temp.confere(p->'vizinhos'='["00003","00004","00002","00005","00001","00006","00000","00007","00008","00009"]' and (p->>'total_numeros')::int=13,'dez mais próximos: '||p::text) from pg_temp.previa(2) p;
select pg_temp.da(2,'user_psC','99999') \g /dev/null
update premiado_edicoes set numero_loteria='00000' where id=pg_temp.ed(2);
select pg_temp.confere(p#>>'{ganhador,numero}'='00000' and not p->'vizinhos' ? '99999','a conta não dá a volta do 99999 para o 00000: '||p::text) from pg_temp.previa(2) p;
update premiado_edicoes set numero_loteria='99990' where id=pg_temp.ed(2);
select pg_temp.confere(p#>>'{ganhador,numero}'='99999' and p#>>'{vizinhos,1}'='10000','nem do 00000 para o 99999: '||p::text) from pg_temp.previa(2) p;
-- WhatsApp confirmado depois de a lista fechar: só um aviso na prévia, o ganhador é o mesmo
select pg_temp.confere(p#>'{ganhador,whatsapp_depois}'='true' and p#>>'{ganhador,numero}'='20010','confirmou o WhatsApp depois de fechar: '||p::text) from pg_temp.previa(1) p;
update perfis set whatsapp_verificado_em=(select fecha_em from premiado_edicoes where id=pg_temp.ed(1)) where id='user_psC';
select pg_temp.confere(p#>'{ganhador,whatsapp_depois}'='false' and p#>>'{ganhador,numero}'='20010','confirmou até a lista fechar: '||p::text) from pg_temp.previa(1) p;
update perfis set whatsapp_verificado_em=now() where id='user_psC';
-- Número vencedor que veio de anúncio: a situação do anúncio hoje
insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,whatsapp) select 'user_psC',pg_temp.regiao(),'ps-loja-teste','Loja do sorteio teste','Corrente','5589999944003';
insert into anuncios (id,vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,fotos,status)
select pg_temp.ed(70),v.id,c.id,'Sofá de teste','Corrente',10000,'{"estado":"novo"}',array['https://abc.supabase.co/storage/v1/object/public/anuncios/user_psC/x/1.webp'],'rascunho'
  from vitrines_lojas v, categorias c where v.slug='ps-loja-teste' and c.slug='sofas-e-poltronas';
create or replace function pg_temp.anuncio(p_acao text, p_status text) returns text language plpgsql as $$
begin
  update premiado_numeros set acao=p_acao, origem=pg_temp.ed(70)::text where edicao_id=pg_temp.ed(1) and numero='20010';
  set local session_replication_role=replica;
  update anuncios set status=p_status::status_anuncio, excluido_em=case when p_status='excluido' then now() end,
    status_antes_exclusao=case when p_status='excluido' then 'ativo'::status_anuncio end where id=pg_temp.ed(70);
  set local session_replication_role=origin;
  return pg_temp.previa(1)#>>'{ganhador,anuncio}';
end $$;
select pg_temp.confere(pg_temp.anuncio(a,s)=e,format('%s %s deveria ser %s',a,s,e))
  from (values ('anuncio','ativo','no_ar'),('anuncio','vendido','vendido'),('vendido','vendido','vendido'),('anuncio','pausado','fora_do_ar'),('anuncio','congelado','bloqueado'),('vendido','congelado','bloqueado'),('anuncio','excluido','apagado')) x(a,s,e);
update premiado_numeros set origem=pg_temp.ed(71)::text where edicao_id=pg_temp.ed(1) and numero='20010';
select pg_temp.confere(pg_temp.previa(1)#>>'{ganhador,anuncio}'='apagado','anúncio que nem existe mais');
update premiado_numeros set acao='captura', origem='volta' where edicao_id=pg_temp.ed(1) and numero='20010';
select pg_temp.recusa('select pg_temp.previa(4)','55000','ainda não fechou'), pg_temp.recusa('select pg_temp.previa(99)','P0002','Período não encontrado') \g /dev/null
select pg_temp.confere(p->>'situacao'='esperando' and p->'resultado'='null' and p->'ganhador'='null' and p->'vizinhos'='null' and (p->'procurando')::boolean and p->>'busca_em' is null,'sem resultado não há ganhador: '||p::text) from pg_temp.previa(6) p;
select pg_temp.confere(not (pg_temp.previa(5)->'procurando')::boolean,'lista sem nenhum número não é procurada');
select pg_temp.confere(not (pg_temp.previa(3)->'procurando')::boolean and (pg_temp.previa(3)->>'total_numeros')::int=1,'depois de 45 dias a busca automática para, e a prévia diz');

-- 7. Lista da aba e da tela Hoje
create or replace function pg_temp.lista(p_regiao uuid default null) returns text language sql as $$
  select string_agg(right(i->>'id',1)||':'||(i->>'situacao'),',' order by o) from jsonb_array_elements(pg_temp.como('user_psAdmin',format('select admin_premiado_sorteios(%L)',p_regiao))::jsonb) with ordinality x(i,o) $$;
select pg_temp.confere(pg_temp.lista(pg_temp.regiao())='1:pronto,6:esperando,2:pronto,3:esperando','fechados que tiveram número, do mais novo para o mais antigo: '||pg_temp.lista(pg_temp.regiao()));
select pg_temp.ajuste('ligado','false') \g /dev/null
select pg_temp.confere(pg_temp.lista()='1:pronto,6:esperando,2:pronto,3:esperando','desligado, a mesma lista: '||pg_temp.lista());
select pg_temp.ajuste('ligado','true') \g /dev/null

-- 8. Tela velha nunca confirma outro ganhador
select pg_temp.linha(1) as antes \gset
select pg_temp.recusa(format('select pg_temp.confirma(1,%L,%L)',n,r),'40001','O resultado mudou. Confira de novo.')
  from (values ('19990','20000'),('10000','20000'),(null,'20000'),('20010','03296'),('20010',null),(null,null),('20010','20001')) x(n,r);
-- Os mesmos 5 números, de outro concurso ou de outro dia
select pg_temp.recusa(format('select pg_temp.confirma_vendo(1,''20010'',%L)',v),'40001','O resultado mudou. Confira de novo.')
  from unnest(array[null,pg_temp.visto(1)||'{"concurso":6114}',pg_temp.visto(1)||jsonb_build_object('data',:'sabado'::date),pg_temp.visto(1)-'data']::jsonb[]) v;
-- A conta do ganhador foi bloqueada entre a prévia e o toque
insert into contas_bloqueadas (usuario_id) values ('user_psC');
select pg_temp.recusa('select pg_temp.confirma(1,''20010'',''20000'')','40001','O resultado mudou');
select pg_temp.confere(pg_temp.previa(1)#>>'{ganhador,numero}'='19990','a prévia nova mostra o próximo');
delete from contas_bloqueadas where usuario_id='user_psC';
-- A conta foi apagada no Clerk (revogada) e o perfil ainda está aqui: nem na prévia, nem na confirmação
insert into contas_revogadas (usuario_id) values ('user_psC');
select pg_temp.recusa('select pg_temp.confirma(1,''20010'',''20000'')','40001','O resultado mudou');
select pg_temp.confere(pg_temp.previa(1)#>>'{ganhador,numero}'='19990','conta revogada não aparece na prévia');
delete from contas_revogadas where usuario_id='user_psC';
select pg_temp.recusa('select pg_temp.confirma(4,null,null)','55000','ainda não fechou'), pg_temp.recusa('select pg_temp.confirma(5,null,null)','55000','ainda não saiu'),
  pg_temp.recusa('select pg_temp.confirma(99,null,null)','P0002','Período não encontrado') \g /dev/null
select pg_temp.confere(pg_temp.linha(1)=:'antes'::jsonb and pg_temp.avisos('premiado_ganhador',1)||pg_temp.avisos('premiado_saiu',1)='','recusa não grava nem avisa');

-- 9. Confirmar grava o retrato do sorteio e avisa; aviso que falha não desfaz
create function public.ps_derruba() returns trigger language plpgsql as $$ begin raise exception 'falha sintética do aviso'; end $$;
create trigger ps_derruba before insert on notificacoes for each row when (new.usuario_id='user_psA' and new.tipo='premiado_saiu') execute function public.ps_derruba();
select pg_temp.registros(1) as registros \gset
select pg_temp.confere(pg_temp.confirma(1,'20010','20000')='confirmada','confirmou');
drop trigger ps_derruba on notificacoes;
select pg_temp.confere(status='confirmada' and numero_ganhador='20010' and ganhador_id='user_psC' and ganhador_nome='Caio' and ganhador_cidade='Corrente' and total_numeros=3 and total_pessoas=3
  and vizinhos=array['20010','19990','10000'] and confirmado_por='user_psAdmin' and confirmado_em is not null and entregue_em is null and foto_ganhador_url is null and numero_loteria='20000','retrato gravado') from premiado_edicoes where id=pg_temp.ed(1);
select pg_temp.confere(pg_temp.avisos('premiado_ganhador',1)='user_psC' and pg_temp.avisos('premiado_saiu',1)='user_psB','avisos: '||pg_temp.avisos('premiado_ganhador',1)||' / '||pg_temp.avisos('premiado_saiu',1));
select pg_temp.confere(titulo='Você ganhou o Mercado Premiado!' and link='/minha-conta/numeros' and texto='Seu número 20010 foi o mais próximo do resultado. A equipe vai chamar você pelo WhatsApp confirmado na conta. Você não paga nada nem passa código para receber.','texto do ganhador: '||texto)
  from notificacoes where tipo='premiado_ganhador';
select pg_temp.confere(titulo='Saiu o resultado do Mercado Premiado' and texto='Veja o número que ganhou.' and link='/minha-conta/numeros','texto dos outros') from notificacoes where tipo='premiado_saiu';
select pg_temp.confere(pg_temp.registros(1)=:registros+1 and (select dados_antes->>'status'='aberta' and dados_depois->>'status'='confirmada' and dados_depois->>'numero_ganhador'='20010' and usuario_id='user_psAdmin'
  from logs_atividade where registro_id=pg_temp.ed(1)::text and dados_depois ? 'status'),'confirmação registrada');

-- 10. Depois de confirmar nada muda: nem repetir, nem tela velha, nem rotina, nem digitar, nem conta bloqueada depois
select pg_temp.linha(1) as antes \gset
select pg_temp.confere(pg_temp.confirma(1,'20010','20000')='confirmada' and pg_temp.confirma(1,'19990','11111')='confirmada' and pg_temp.confirma(1,null,null)='confirmada','repetir devolve o que está gravado');
select pg_temp.confere(pg_temp.guarda(1,6116,:'hoje','55555') is false,'a rotina não muda');
select premiado_anotar_busca(pg_temp.ed(1),true) \g /dev/null
select pg_temp.recusa('select pg_temp.digita(1,6116,pg_temp.hoje(),''55555'')','55000','não muda mais');
insert into contas_bloqueadas (usuario_id) values ('user_psC');
update perfis set nome='Nome Trocado' where id='user_psC';
select pg_temp.confere(pg_temp.linha(1)=:'antes'::jsonb and pg_temp.avisos('premiado_ganhador',1)='user_psC' and pg_temp.avisos('premiado_saiu',1)='user_psB' and pg_temp.registros(1)=:registros+1,'nada mudou e ninguém foi avisado de novo');
select pg_temp.confere(p->>'situacao'='confirmada' and p#>>'{ganhador,numero}'='20010' and p#>>'{ganhador,nome}'='Nome Trocado' and p#>>'{ganhador,cidade}'='Corrente' and p#>>'{ganhador,id}'='user_psC' and p->'vizinhos'='["20010","19990","10000"]'
  and (p->>'total_pessoas')::int=3 and p->>'confirmado_por'='Administradora de teste' and p#>'{ganhador,whatsapp_depois}'='false','prévia de confirmado vem do gravado, com o nome inteiro lido da conta e sem o aviso do WhatsApp: '||p::text) from pg_temp.previa(1) p;
delete from contas_bloqueadas where usuario_id='user_psC';

-- 11. O público: primeiro nome, cidade, números e vizinhos; o período mais antigo sem confirmar continua esperando
select pg_temp.confere(r->'ultimo'=jsonb_build_object('sabado',:'sabado'::date,'status','confirmada','extracao_em',:'hoje'::date,'numero_loteria','20000','numero_ganhador','20010','nome','Caio','cidade','Corrente',
  'foto_url',null,'vizinhos',array['20010','19990','10000']),'último sorteio: '||r::text) from premiado_resumo(pg_temp.regiao()) r;
select pg_temp.confere(premiado_resumo(pg_temp.regiao())->>'esperando'=(pg_temp.hoje()-26)::text,'esperando: o mais novo que teve número, mesmo cancelado, e sem confirmação');
savepoint sem_numero;
delete from premiado_numeros where edicao_id=pg_temp.ed(6);
select pg_temp.confere(premiado_resumo(pg_temp.regiao())->>'esperando'=(pg_temp.hoje()-46)::text,'a lista que nunca teve número não aparece');
rollback to sem_numero;
select pg_temp.confere(pg_temp.como('user_psC','select premiado_meus_numeros()->''esperando''')::jsonb=jsonb_build_object('fechou_em',pg_temp.hoje()-46,'numeros',array['99999']),'meus números da outra lista');
update perfis set whatsapp_verificado_em=null where id='user_psC';
select pg_temp.confere(pg_temp.como('user_psC','select premiado_meus_numeros()->''esperando''')='null','quem não concorre não espera');
update perfis set whatsapp_verificado_em=now() where id='user_psC';

-- 12. Entrega: só depois de confirmado, foto só com autorização
select pg_temp.recusa('select pg_temp.entrega(2,true,null,false)','55000','confirmado'), pg_temp.recusa('select pg_temp.entrega(99,true,null,false)','P0002','Período não encontrado') \g /dev/null
select pg_temp.recusa(format('select pg_temp.entrega(1,true,%L,true)',u),'22023','link da foto') from unnest(array['http://exemplo.test/a.webp','javascript:alert(1)','https://exemplo.test/a b.webp','https://e.test/'||repeat('a',500)]) u;
select pg_temp.confere(pg_temp.entrega(1,true,null,false)='{"foto_no_site":false,"foto_retirada":null}','entrega sem foto não fala de foto');
select pg_temp.confere(entregue_em is not null and foto_ganhador_url is null and not foto_autorizada,'entregue sem foto') from premiado_edicoes where id=pg_temp.ed(1);
update premiado_edicoes set entregue_em='2026-01-01 12:00-03' where id=pg_temp.ed(1);
select pg_temp.confere(pg_temp.entrega(1,true,pg_temp.foto('user_psC',1),true)='{"foto_no_site":true,"foto_retirada":null}','foto no site');
select pg_temp.confere(entregue_em='2026-01-01 12:00-03' and foto_autorizada and pg_temp.foto_no_site()=pg_temp.foto('user_psC',1),'foto autorizada vai para o site, e a data da entrega fica') from premiado_edicoes where id=pg_temp.ed(1);
select pg_temp.confere(urls_sem_uso(array[pg_temp.foto('user_psC',1)])='{}','foto em uso não sai do armazenamento');
select pg_temp.confere(pg_temp.entrega(1,true,pg_temp.foto('user_psC',1),true)->'foto_retirada'='null' and not pg_temp.na_fila(pg_temp.foto('user_psC',1)),'salvar de novo com a mesma foto não tira o arquivo');
-- Conta na lixeira: a foto some do site e volta se a conta for restaurada
insert into lixeira_contas (usuario_id,apagar_apos,origem) values ('user_psC',now()+interval '30 days','usuario');
select pg_temp.confere(pg_temp.foto_no_site() is null and premiado_resumo(pg_temp.regiao())#>>'{ultimo,nome}'='Caio' and pg_temp.entrega(1,true,pg_temp.foto('user_psC',1),true)='{"foto_no_site":false,"foto_retirada":null}','na lixeira a foto não aparece');
delete from lixeira_contas where usuario_id='user_psC';
select pg_temp.confere(pg_temp.foto_no_site()=pg_temp.foto('user_psC',1),'restaurada, a foto volta');
-- Trocar e retirar a autorização põem o arquivo antigo na fila de limpeza
select pg_temp.confere(pg_temp.entrega(1,true,pg_temp.foto('user_psC',2),true)->>'foto_retirada'=pg_temp.foto('user_psC',1) and pg_temp.na_fila(pg_temp.foto('user_psC',1)),'trocada, a antiga vai para a fila');
select pg_temp.confere(pg_temp.entrega(1,true,pg_temp.foto('user_psC',2),false)=jsonb_build_object('foto_no_site',false,'foto_retirada',pg_temp.foto('user_psC',2)) and pg_temp.na_fila(pg_temp.foto('user_psC',2)),'sem autorização, também');
select pg_temp.confere(foto_ganhador_url is null and not foto_autorizada and pg_temp.foto_no_site() is null,'sem autorização a foto sai e não volta') from premiado_edicoes where id=pg_temp.ed(1);
-- Só sai arquivo nosso e da pasta do programa: link de fora, foto de perfil, foto do prêmio e pasta disfarçada ficam
select pg_temp.confere(pg_temp.entrega(1,true,u,true)->>'foto_no_site'='true' and pg_temp.entrega(1,true,null,false)->'foto_retirada'='null' and not pg_temp.na_fila(u),'não é para apagar: '||u)
  from unnest(array['https://exemplo.test/foto.webp','https://exemplo.test/storage/v1/object/public/anuncios/user_psC/premiado/admin-1.webp','https://abc.supabase.co/storage/v1/object/public/anuncios/user_psC/perfil/admin-1.webp',
    'https://abc.supabase.co/storage/v1/object/public/anuncios/premiado/'||pg_temp.regiao()||'/admin-1.webp','https://abc.supabase.co/storage/v1/object/public/anuncios/user_psC/premiado/../perfil/admin-1.webp']) u;
-- A mesma foto em outro sorteio continua em uso
update premiado_edicoes set foto_ganhador_url=pg_temp.foto('user_psC',3) where id=pg_temp.ed(2);
select pg_temp.entrega(1,true,pg_temp.foto('user_psC',3),true) \g /dev/null
select pg_temp.confere(pg_temp.entrega(1,true,null,true)->'foto_retirada'='null' and not pg_temp.na_fila(pg_temp.foto('user_psC',3)),'foto usada em outro sorteio fica');
update premiado_edicoes set foto_ganhador_url=null where id=pg_temp.ed(2);
select pg_temp.entrega(1,false,null,null) \g /dev/null
select pg_temp.confere(pg_temp.linha(1)=:'antes'::jsonb,'a entrega não mexe no resto do sorteio');
select pg_temp.confere(count(*)>=8 and bool_and(usuario_id='user_psAdmin'),'entregas registradas') from logs_atividade where registro_id=pg_temp.ed(1)::text and dados_depois ? 'entregue_em';

-- 13. Ninguém concorrendo: encerra sem ganhador, só com o resultado na mão. Desligado: só o ganhador é avisado.
select pg_temp.confere(pg_temp.guarda(5,6101,pg_temp.hoje()-20,'12345') and pg_temp.previa(5)->'ganhador'='null' and (pg_temp.previa(5)->>'total_numeros')::int=0,'ninguém concorre');
select pg_temp.recusa('select pg_temp.confirma(5,''12345'',''12345'')','40001','O resultado mudou');
select pg_temp.confere(pg_temp.confirma(5,null,'12345')='sem_ganhador' and pg_temp.confirma(5,'00001','12345')='sem_ganhador','encerrou sem ganhador');
select pg_temp.confere(numero_ganhador is null and ganhador_id is null and ganhador_nome is null and total_numeros=0 and total_pessoas=0 and vizinhos='{}' and confirmado_em is not null,'retrato sem ganhador') from premiado_edicoes where id=pg_temp.ed(5);
select pg_temp.recusa('select pg_temp.entrega(5,true,null,false)','55000','confirmado');
select pg_temp.confere(not exists(select 1 from notificacoes where chave like 'premiado:%'||pg_temp.ed(5)::text and tipo<>'premiado_resultado'),'ninguém para avisar');
select pg_temp.ajuste('ligado','false') \g /dev/null
update perfis set nome='   ', cidade='' where id='user_psC';
select pg_temp.confere(pg_temp.confirma(2,'99999','99990')='confirmada' and pg_temp.avisos('premiado_ganhador',2)='user_psC' and pg_temp.avisos('premiado_saiu',2)='','desligado avisa só o ganhador: '||pg_temp.avisos('premiado_saiu',2));
select pg_temp.confere(link is null,'desligado, o aviso não leva a uma tela sem o programa: '||coalesce(link,'nulo')) from notificacoes where tipo='premiado_ganhador' and chave like '%'||pg_temp.ed(2);
select pg_temp.confere(ganhador_nome is null and ganhador_cidade is null,'nome em branco fica vazio, e não "cliente"') from premiado_edicoes where id=pg_temp.ed(2);
select pg_temp.confere(premiado_resumo(pg_temp.regiao())='{"ligado":false,"fecha_em":null,"premio":null,"ultimo":null,"esperando":null}'::jsonb,'desligado não mostra nada');

-- 14. Indicação de período fechado não muda mais quem concorre
insert into premiado_indicacoes (id,indicador_id,indicado_id,estado) values (pg_temp.ed(80),'user_psB','user_psA','em_analise');
update premiado_numeros set origem=pg_temp.ed(80)::text where edicao_id=pg_temp.ed(1) and numero='20000';
update premiado_edicoes set status='aberta' where id=pg_temp.ed(1);
select pg_temp.recusa(format('select pg_temp.como(''user_psAdmin'',%L)',format('select admin_premiado_decidir(%L,%L,null)',pg_temp.ed(80),s)),'55000','já fechou') from unnest(array[true,false]) s;
update premiado_edicoes set status='confirmada' where id=pg_temp.ed(1);

-- 15. A foto e o nome inteiro não sobrevivem à conta: nem apagada, nem anonimizada (premiado_apagar_conta solta o ganhador)
select pg_temp.ajuste('ligado','true') \g /dev/null
select pg_temp.entrega(1,true,pg_temp.foto('user_psC',4),true) \g /dev/null
select pg_temp.confere(pg_temp.foto_no_site()=pg_temp.foto('user_psC',4),'foto antes de a conta sair');
savepoint antes_da_conta_sair;
set local role service_role;
select premiado_apagar_conta('user_psC') \g /dev/null
set local role postgres;
select pg_temp.linha(1) as anonimizada \gset
rollback to antes_da_conta_sair;
delete from vitrines_lojas where dono_id='user_psC';
delete from perfis where id='user_psC';
select pg_temp.confere(pg_temp.linha(1)=:'anonimizada'::jsonb and ganhador_id is null and foto_ganhador_url is null and not foto_autorizada and ganhador_nome='Caio' and numero_ganhador='20010' and entregue_em is not null,'sem a conta, só o primeiro nome e o número')
  from premiado_edicoes where id=pg_temp.ed(1);
select pg_temp.confere(pg_temp.foto_no_site() is null and urls_sem_uso(array[pg_temp.foto('user_psC',4)])=array[pg_temp.foto('user_psC',4)],'a foto sai do site e o arquivo pode ser apagado');
select pg_temp.confere(p#>'{ganhador,id}'='null' and p#>>'{ganhador,numero}'='20010' and p#>>'{ganhador,nome}'='Caio' and position('Trocado' in p::text)=0,'painel sem a conta: '||p::text) from pg_temp.previa(1) p;
select pg_temp.recusa('select pg_temp.entrega(1,true,pg_temp.foto(''user_psC'',5),true)','55000','conta de quem ganhou foi apagada');
select pg_temp.confere(pg_temp.entrega(1,true,null,false)->>'foto_no_site'='false','sem foto, a entrega ainda pode ser marcada');

-- 16. O prazo dos avisos conta desde o pedido: o que a espera e a conta gastaram não sobra para avisar
select pg_temp.periodo(9,15), pg_temp.da(9,'user_psA','10000'), pg_temp.da(9,'user_psB','30000') \g /dev/null
select pg_temp.confere(pg_temp.guarda(9,6102,pg_temp.hoje()-15,'10001'),'resultado do período 9');
select pg_temp.confere(pg_temp.como('user_psAdmin',format('select admin_premiado_confirmar(%L,''10000'',%L) from pg_sleep(5.1)',pg_temp.ed(9),pg_temp.visto(9)))='confirmada','confirmou depois de 5 segundos');
select pg_temp.confere(pg_temp.avisos('premiado_ganhador',9)='user_psA' and pg_temp.avisos('premiado_saiu',9)='','passou do prazo: só o ganhador é avisado: '||pg_temp.avisos('premiado_saiu',9));
select pg_temp.ajuste('ligado','false') \g /dev/null

-- 17. Rotina: só pede à rota com período esperando, pelo endereço e segredo do cofre
do $$ begin
  create schema if not exists vault;
  create schema if not exists net;
  if to_regclass('vault.decrypted_secrets') is null then create table vault.decrypted_secrets (name text primary key, decrypted_secret text); end if;
end $$;
create table public.ps_pedidos (url text, headers jsonb, body jsonb, prazo integer);
create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb, headers jsonb default '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds integer default 5000)
returns bigint language plpgsql as $$ begin insert into public.ps_pedidos values (url,headers,body,timeout_milliseconds); return 7; end $$;
delete from vault.decrypted_secrets where name in ('olaki_loja_ia_endpoint','olaki_moderacao_ia_token');
create or replace function pg_temp.dispara(p_endereco text, p_segredo text) returns bigint language plpgsql as $$
begin
  insert into vault.decrypted_secrets values ('olaki_loja_ia_endpoint',p_endereco),('olaki_moderacao_ia_token',p_segredo)
    on conflict (name) do update set decrypted_secret=excluded.decrypted_secret;
  return premiado_disparar();
end $$;
select pg_temp.confere(pg_temp.esperando()='6:26','só a lista de número cancelado ainda espera');
delete from premiado_numeros where edicao_id=pg_temp.ed(6);
select pg_temp.ajuste('ligado','true') \g /dev/null
select pg_temp.confere(not exists(select 1 from premiado_esperando_resultado()),'ninguém esperando: lista sem número não conta, nem ligado');
select pg_temp.confere(pg_temp.dispara('https://site.example.test/api/interno/loja-ia',repeat('m',32)) is null,'ninguém esperando, nenhum pedido');
select pg_temp.ajuste('ligado','false') \g /dev/null
select pg_temp.periodo(8,7), pg_temp.da(8,'user_psA','10000') \g /dev/null
select pg_temp.confere(pg_temp.dispara('https://site.example.test/api/interno/loja-ia',repeat('m',31)) is null,'segredo curto não dispara');
select pg_temp.confere(pg_temp.dispara(e,repeat('m',32)) is null,'endereço recusado: '||e) from unnest(array['http://site.example.test/api/interno/loja-ia','https://site.example.test/api/interno/outra','https://a@b.test/api/interno/loja-ia','']) e;
select pg_temp.confere(not exists(select 1 from public.ps_pedidos),'nenhum pedido até aqui');
select pg_temp.confere(pg_temp.dispara('https://site.example.test/api/interno/loja-ia',repeat('m',32))=7,'dispara com lista esperando');
select pg_temp.confere(count(*)=1 and min(url)='https://site.example.test/api/interno/premiado' and bool_and(body='{}' and prazo=60000
  and headers=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||repeat('m',32))),'um pedido, no endereço certo') from public.ps_pedidos;
rollback;

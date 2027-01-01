\set ON_ERROR_STOP on
\set QUIET on
-- Regulamento do Mercado Premiado: publica como os outros documentos, mas não pede aceite a ninguém. E as dúvidas.
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text) returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo or position(trecho in sqlerrm)=0 then raise; end if; end $$;
-- Troca a pessoa logada (mesmo acesso do navegador)
create or replace function pg_temp.entrar(p_pessoa text) returns void language sql as $$
  select set_config('request.jwt.claim.sub',p_pessoa,true), set_config('request.jwt.claim.role','authenticated',true) $$;

select id as reg from microrregioes where slug='corrente-pi' \gset
insert into perfis (id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,cidade,e_admin) values
  ('user_pgAdmin',:'reg','Equipe de teste','5589999943001',now(),'Corrente',true),
  ('user_pgEmDia',:'reg','Em dia de teste','5589999943002',now(),'Corrente',false),
  ('user_pgNova',:'reg','Nova de teste','5589999943003',now(),'Corrente',false);
select repeat('Regra de teste do regulamento. ',4) as texto \gset

-- 1. Quem está em dia com os termos continua em dia depois do regulamento publicado
select pg_temp.confere((select count(*)=2 from documentos_legais where ativo and tipo in ('termos','privacidade')),'os dois documentos no ar');
select pg_temp.entrar('user_pgEmDia') \g /dev/null
select aceitar_documentos_legais((select array_agg(id) from documentos_legais where ativo)) as aceitos \gset
select pg_temp.confere(:aceitos=2 and not exists (select 1 from termos_pendentes()),'em dia antes do regulamento');
select versao_termos as resumo_antes from perfis where id='user_pgEmDia' \gset

select pg_temp.entrar('user_pgAdmin') \g /dev/null
set local role authenticated;
select id as v1 from publicar_documento_legal('premiado','Regulamento do Mercado Premiado',:'texto') \gset
select id as v2, versao as numero_v2 from publicar_documento_legal('premiado','Regulamento do Mercado Premiado',:'texto'||'Mudou.','Mudança de teste') \gset
reset role;
select pg_temp.confere(:numero_v2=2 and (select array_agg(id)=array[:'v2'::uuid] from documentos_legais where tipo='premiado' and ativo),'a versão nova substitui a anterior');
select pg_temp.confere((select count(*)=2 from documentos_legais where ativo and tipo in ('termos','privacidade')),'termos e privacidade seguem no ar');

select pg_temp.entrar('user_pgEmDia') \g /dev/null
set local role authenticated;
select pg_temp.confere(not exists (select 1 from termos_pendentes()),'o regulamento não pede aceite a quem está em dia');
select pg_temp.recusa(format('select aceitar_documentos_legais(array[%L]::uuid[])',:'v2'),'22023','não pede aceite');
reset role;
select pg_temp.confere(not exists (select 1 from aceites where tipo='premiado') and (select versao_termos=:'resumo_antes' from perfis where id='user_pgEmDia'),'nada gravado para o regulamento');
-- Conta nova: continua devendo os dois de sempre, na mesma ordem, e só eles
select pg_temp.entrar('user_pgNova') \g /dev/null
set local role authenticated;
select pg_temp.confere((select array_agg(tipo)=array['termos','privacidade'] and bool_and(primeira_vez) from termos_pendentes()),'conta nova deve termos e privacidade, só');
-- Junto com os termos também recusa, e não aceita metade
select pg_temp.recusa(format('select aceitar_documentos_legais((select array_agg(id) from termos_pendentes())||%L::uuid)',:'v2'),'22023','não pede aceite');
select pg_temp.confere((select count(*)=2 from termos_pendentes()),'recusou tudo junto');
-- Visitante lê a versão no ar
select set_config('request.jwt.claim.sub','',true), set_config('request.jwt.claim.role','anon',true) \g /dev/null
set local role anon;
select pg_temp.confere((select conteudo like '%Mudou.' from documentos_legais where tipo='premiado' and ativo),'visitante lê o regulamento');
select pg_temp.recusa('select * from termos_pendentes()','42501','permission denied');
reset role;

-- 2. As guardas da publicação continuam
select pg_temp.entrar('user_pgAdmin') \g /dev/null
set local role authenticated;
select pg_temp.recusa(format('select publicar_documento_legal(%L,%L,%L)','premiado','Regulamento',:'texto'||'[a preencher: nome]'),'22023','Complete os trechos pendentes');
select pg_temp.recusa(format('select publicar_documento_legal(%L,%L,%L)','premiado','Regulamento [a preencher]',:'texto'),'22023','Complete os trechos pendentes');
select pg_temp.recusa(format('select publicar_documento_legal(%L,%L,%L)','contrato','Contrato',:'texto'),'22023','Tipo de documento inválido');
select pg_temp.entrar('user_pgNova') \g /dev/null
select pg_temp.recusa(format('select publicar_documento_legal(%L,%L,%L)','premiado','Regulamento',:'texto'),'42501','Só a equipe');
reset role;
select pg_temp.recusa(format('insert into documentos_legais(tipo,versao,titulo,conteudo) values (%L,1,%L,%L)','contrato','Contrato',:'texto'),'23514','documentos_legais_tipo_check');
select pg_temp.confere((select bool_and(p.prosecdef and p.proconfig @> array['search_path=public, extensions']
    and has_function_privilege('authenticated',p.oid,'execute') and not has_function_privilege('anon',p.oid,'execute')) and count(*)=3
  from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('publicar_documento_legal','termos_pendentes','aceitar_documentos_legais')),'acesso das três funções como antes');

-- 3. Dúvidas: um assunto e dez perguntas, sem quantidade, prazo ou valor que muda no painel
select pg_temp.confere((select nome='Mercado Premiado' and ativa from ajuda_categorias where slug='premiado'),'assunto na Ajuda');
select pg_temp.confere((select array_agg(pergunta order by ordem)=array['Como ganho números?','Quando posso pegar o número do dia?','Quando a lista fecha?','Como sai o ganhador?',
  'E se dois números ficarem à mesma distância?','Por que meu número está em análise?','Meu amigo entrou e não ganhei. Por quê?','Apaguei um anúncio. Perco os números?',
  'Os números passam para o próximo mês?','Como recebo o prêmio?'] and bool_and(ativo) from ajuda_perguntas where categoria='premiado'),'as dez perguntas, em ordem');
select pg_temp.confere(not exists (select 1 from ajuda_perguntas where categoria='premiado' and concat_ws(' ',pergunta,resposta) ~* '\mpix\M|dinheiro'),'sem Pix nem dinheiro');
select pg_temp.confere(not exists (select 1 from ajuda_perguntas where categoria='premiado' and resposta ~ '\d+ (números?|dias|vezes|anúncios|indicações|amigos)'),'quantidade e prazo ficam na tabela da página');

-- 4. O que a tabela da página diz quando o primeiro anúncio vale zero: ninguém ganha pelos outros
insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo,plano,plano_expira_em)
  values ('user_pgNova',:'reg','pg-nova','Vitrine de teste','Corrente','5589999943003','pf','full',now()+interval '90 days');
update configuracoes set valor='true' where chave='premiado.ligado' and microrregiao_id is null;
update configuracoes set valor='0' where chave='premiado.numeros_anuncio_primeiro' and microrregiao_id is null;
update configuracoes set valor='1' where chave='premiado.numeros_anuncio_outros' and microrregiao_id is null;
select set_config('request.jwt.claim.sub','',true), set_config('request.jwt.claim.role','',true) \g /dev/null
insert into anuncios (vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,fotos,status)
  select v.id,c.id,'Sofá de teste '||n,'Corrente',10000,'{"estado":"novo"}',array['https://abc.supabase.co/storage/v1/object/public/anuncios/user_pgNova/x/1.webp'],'rascunho'
    from vitrines_lojas v, categorias c, generate_series(1,2) n where v.dono_id='user_pgNova' and c.slug='sofas-e-poltronas';
update anuncios a set status='ativo' from vitrines_lojas v where v.id=a.vitrine_id and v.dono_id='user_pgNova';
select pg_temp.confere((select count(*)=2 from anuncios a join vitrines_lojas v on v.id=a.vitrine_id where v.dono_id='user_pgNova' and a.status='ativo')
  and not exists (select 1 from premiado_numeros where usuario_id='user_pgNova' and acao='anuncio'),'primeiro anúncio em zero: o segundo também não rende');

-- 5. O que o regulamento diz do anúncio bloqueado: perde os números mesmo vendido e mesmo depois do tempo mínimo
update configuracoes set valor='5' where chave='premiado.numeros_anuncio_primeiro' and microrregiao_id is null;
insert into anuncios (vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,fotos,status)
  select v.id,c.id,'Sofá bloqueado de teste','Corrente',10000,'{"estado":"novo"}',array['https://abc.supabase.co/storage/v1/object/public/anuncios/user_pgNova/x/1.webp'],'rascunho'
    from vitrines_lojas v, categorias c where v.dono_id='user_pgNova' and c.slug='sofas-e-poltronas' returning id as bloqueado \gset
update anuncios set status='ativo' where id=:'bloqueado';
update anuncios set status='vendido' where id=:'bloqueado';
update premiado_numeros set criado_em=now()-interval '60 days' where acao='anuncio' and origem=:'bloqueado';
select pg_temp.confere((select count(*)=5 and bool_and(estado='valendo') from premiado_numeros where acao='anuncio' and origem=:'bloqueado'),'vendido mantém os números');
update anuncios set status='congelado' where id=:'bloqueado';
select pg_temp.confere((select count(*)=5 and bool_and(estado='cancelado') from premiado_numeros where acao='anuncio' and origem=:'bloqueado'),'bloqueado pela equipe perde os números que ganhou por ser publicado');
select pg_temp.confere((select count(*)=1 and bool_and(estado='valendo') from premiado_numeros where acao='vendido' and origem=:'bloqueado'),'e mantém o número ganho por marcar como vendido');
rollback;

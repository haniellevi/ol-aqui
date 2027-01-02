\set ON_ERROR_STOP on
\set QUIET on
-- Mercado Premiado, a jornada inteira, com as funções de verdade e o papel certo em cada passo (visitante, pessoa, equipe,
-- chave de serviço): A pega o número do dia e o link, B entra por ele, confirma o WhatsApp e anuncia; a lista fecha, sai o resultado, a
-- equipe confirma, A vê o ganhador; B baixa os dados e apaga a conta. Tudo numa transação só, em que now() não anda: por
-- isso as contas nascem com clock_timestamp(), e "a lista fechou" é o período empurrado para trás.
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text) returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo or position(trecho in sqlerrm)=0 then raise; end if; end $$;
-- Roda um comando de um valor só no papel pedido, e volta
create or replace function pg_temp.no_papel(p_papel text, p_pessoa text, comando text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub',coalesce(p_pessoa,''),true), set_config('request.jwt.claim.role',p_papel,true), set_config('role',p_papel,true);
  execute comando into r;
  perform set_config('role','postgres',true), set_config('request.jwt.claim.sub','',true), set_config('request.jwt.claim.role','',true);
  return r;
end $$;
create or replace function pg_temp.visitante(comando text) returns text language sql as $$ select pg_temp.no_papel('anon',null,comando) $$;
create or replace function pg_temp.pessoa(p_id text, comando text) returns text language sql as $$ select pg_temp.no_papel('authenticated',p_id,comando) $$;
create or replace function pg_temp.equipe(comando text) returns text language sql as $$ select pg_temp.no_papel('authenticated','user_pjEquipe',comando) $$;
create or replace function pg_temp.site(comando text) returns text language sql as $$ select pg_temp.no_papel('service_role',null,comando) $$;
-- Como o site cria a conta de quem acabou de entrar (lib/perfil.ts)
create or replace function pg_temp.entra(p_id text, p_nome text) returns text language sql as $$
  select pg_temp.site(format('insert into perfis (id,microrregiao_id,nome,cidade,criado_em) select %L,id,%L,''Corrente'',clock_timestamp() from microrregioes where slug=''corrente-pi'' returning id',p_id,p_nome)) $$;
create or replace function pg_temp.confirma_zap(p_id text, p_zap text) returns text language sql as $$
  select pg_temp.site(format('update perfis set whatsapp=%L,whatsapp_verificado_em=clock_timestamp() where id=%L returning id',p_zap,p_id)) $$;
-- Os números que a própria pessoa vê em Meus números: "ação:quantos"
create or replace function pg_temp.ve(p_id text) returns text language sql as $$
  select coalesce(string_agg(acao||':'||q,',' order by acao),'') from (
    select n->>'acao' as acao, count(*) as q from jsonb_array_elements(pg_temp.pessoa(p_id,'select premiado_meus_numeros()')::jsonb->'numeros') n where n->>'estado'='valendo' group by 1) x $$;

select id as reg from microrregioes where slug='corrente-pi' \gset
insert into perfis (id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,e_admin) values ('user_pjEquipe',:'reg','Equipe da jornada','Corrente','5589999946000',now(),true);
update configuracoes set valor='"https://abc.supabase.co"' where chave='fotos.origem' and microrregiao_id is null;

-- 1. Desligado, o visitante não vê nada. A equipe cadastra o prêmio e liga.
select pg_temp.confere(pg_temp.visitante(format('select premiado_resumo(%L)',:'reg'))::jsonb->>'ligado'='false','desligado para o visitante');
select pg_temp.equipe(format('select admin_premiado_salvar_premio(%L,%L,''Cesta da jornada'',''Um prêmio de teste'',null,null)',:'reg',(select sabado from premiado_calendario(now())))) as edicao \gset
select pg_temp.confere(pg_temp.equipe('update configuracoes set valor=''true'' where chave=''premiado.ligado'' and microrregiao_id is null returning 1')='1','a equipe ligou');
-- Hoje vira dia de pegar número, em qualquer dia da semana em que o teste rode
select pg_temp.confere(pg_temp.equipe('update configuracoes set valor=''[0,1,2,3,4,5,6]'' where chave=''premiado.dias_captura'' and microrregiao_id is null returning 1')='1','a equipe escolheu os dias');
select pg_temp.confere(r->>'ligado'='true' and r#>>'{premio,titulo}'='Cesta da jornada' and r->'ultimo'='null','o visitante vê o prêmio: '||r::text) from (select pg_temp.visitante(format('select premiado_resumo(%L)',:'reg'))::jsonb r) x;

-- 2. A entra. Sem o WhatsApp não pega número; confirmado, toca no botão e ganha 1, uma vez só no dia. Depois pega o link
select pg_temp.entra('user_pjA','Aurora Jornada') \g /dev/null
select pg_temp.confere(pg_temp.pessoa('user_pjA','select resultado from premiado_capturar()')='sem_whatsapp','sem o WhatsApp confirmado não pega');
select pg_temp.confirma_zap('user_pjA','5589999946001') \g /dev/null
select pg_temp.confere(pg_temp.pessoa('user_pjA','select resultado||'':''||(numero ~ ''^[0-9]{5}$'') from premiado_capturar()')='pegou:true','A pegou o número do dia');
select pg_temp.confere(pg_temp.pessoa('user_pjA','select resultado from premiado_capturar()')='ja_pegou' and pg_temp.ve('user_pjA')='captura:1','outro toque no mesmo dia não dá outro');
select pg_temp.site('select premiado_marcar_origem(''user_pjA'',''aparelho-de-a'',''198.51.100.10'')::text') \g /dev/null
select pg_temp.pessoa('user_pjA','select premiado_meu_codigo()') as codigo \gset
select pg_temp.confere(:'codigo' ~ '^[A-HJ-NP-Z2-9]{7}$' and pg_temp.ve('user_pjA')='captura:1','A tem link e o número do dia');

-- 3. B toca no link como visitante, entra e a indicação fica esperando o WhatsApp
select pg_temp.confere(pg_temp.site(format('select premiado_contar_clique(%L)',:'codigo'))='true','o toque no link conta');
select pg_temp.entra('user_pjB','Benedito Jornada') \g /dev/null
select pg_temp.confere(pg_temp.site(format('select premiado_registrar_indicacao(''user_pjB'',%L,''aparelho-de-b'',''203.0.113.20'')',:'codigo'))='registrada','indicação registrada');
select pg_temp.confere(pg_temp.ve('user_pjA')='captura:1' and pg_temp.ve('user_pjB')='','sem o WhatsApp ninguém ganha pela indicação');

-- 4. B confirma o WhatsApp: A ganha 5 e B ganha 2
select pg_temp.confirma_zap('user_pjB','5589999946002') \g /dev/null
select pg_temp.confere(pg_temp.ve('user_pjA')='captura:1,indicou:5' and pg_temp.ve('user_pjB')='indicado:2','A 5 e B 2: '||pg_temp.ve('user_pjA')||' / '||pg_temp.ve('user_pjB'));
select pg_temp.confere(jsonb_array_length(pg_temp.pessoa('user_pjB','select jsonb_agg(x) from premiado_numeros_novos() x')::jsonb)>0,'B é avisado dos números novos');

-- 5. B anuncia e ganha 5
select pg_temp.pessoa('user_pjB',format('insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,tipo) values (''user_pjB'',%L,''q946-b'',''Benedito Jornada'',''Corrente'',''pf'') returning id',:'reg')) as vitrine \gset
select pg_temp.pessoa('user_pjB',format('insert into anuncios (vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,fotos,status) select %L,id,''Sofá da jornada'',''Corrente'',10000,''{"estado":"novo"}'',array[''https://abc.supabase.co/storage/v1/object/public/anuncios/user_pjB/x/1.webp''],''rascunho'' from categorias where slug=''sofas-e-poltronas'' returning id',:'vitrine')) as anuncio \gset
select pg_temp.confere(pg_temp.ve('user_pjB')='indicado:2','rascunho não dá número');
select pg_temp.pessoa('user_pjB',format('select publicar_anuncio(%L)',:'anuncio')) \g /dev/null
select pg_temp.confere((select status='ativo' from anuncios where id=:'anuncio') and pg_temp.ve('user_pjB')='anuncio:5,indicado:2','B anunciou e tem mais 5: '||pg_temp.ve('user_pjB'));

-- 6. A lista fecha. O resultado simulado da Loteria Federal cai em cima de um número do anúncio de B
select pg_temp.confere(pg_temp.site('select count(*) from premiado_esperando_resultado()')='0','lista aberta não procura resultado');
update premiado_edicoes set sabado=(now() at time zone 'America/Fortaleza')::date-3,abre_em=now()-interval '31 days',fecha_em=now()-interval '3 days' where id=:'edicao';
select pg_temp.confere(pg_temp.site('select string_agg(edicao_id::text,'','') from premiado_esperando_resultado()')=:'edicao','agora o site procura o resultado desta lista');
select pg_temp.confere(pg_temp.pessoa('user_pjA','select premiado_meus_numeros()')::jsonb#>'{esperando,numeros}' is not null,'A vê que a lista fechou e espera o resultado');
select numero as sorteado from premiado_numeros where usuario_id='user_pjB' and acao='anuncio' order by numero limit 1 \gset
select pg_temp.confere(pg_temp.site(format('select premiado_guardar_resultado(%L,6200,(now() at time zone ''America/Fortaleza'')::date-3,%L)',:'edicao',:'sorteado'))='true','resultado guardado');
select pg_temp.confere(r->'ultimo'='null' and position(:'sorteado' in r::text)=0,'antes de confirmar, o visitante não sabe de nada') from (select pg_temp.visitante(format('select premiado_resumo(%L)',:'reg'))::jsonb r) x;

-- 7. A equipe vê a prévia e confirma; quem não é da equipe não consegue
select pg_temp.recusa(format('select pg_temp.pessoa(''user_pjB'',%L)',format('select admin_premiado_previa(%L)',:'edicao')),'42501','Acesso restrito');
select pg_temp.equipe(format('select admin_premiado_previa(%L)',:'edicao')) as previa \gset
select pg_temp.confere(:'previa'::jsonb#>>'{ganhador,id}'='user_pjB' and :'previa'::jsonb#>>'{ganhador,numero}'=:'sorteado' and (:'previa'::jsonb->>'total_numeros')::int=13 and (:'previa'::jsonb->>'total_pessoas')::int=2,'prévia: '||:'previa');
select pg_temp.confere(pg_temp.equipe(format('select admin_premiado_confirmar(%L,%L,jsonb_build_object(''numero'',%L,''concurso'',6200,''data'',(now() at time zone ''America/Fortaleza'')::date-3))',:'edicao',:'sorteado',:'sorteado'))='confirmada','confirmado');
select pg_temp.confere(pg_temp.equipe(format('select admin_premiado_entrega(%L,true,''https://abc.supabase.co/storage/v1/object/public/anuncios/user_pjB/premiado/admin-946.webp'',true)',:'edicao'))::jsonb->>'foto_no_site'='true','entregue, com foto autorizada');

-- 8. A vê o ganhador em Meus números, e as duas são avisadas
select pg_temp.confere(u->>'numero_ganhador'=:'sorteado' and u->>'nome'='Benedito' and u->>'cidade'='Corrente' and u->>'foto_url' like '%/user_pjB/premiado/%' and position('Jornada' in u::text)=0,'A vê o ganhador: '||u::text)
  from (select pg_temp.pessoa('user_pjA',format('select premiado_resumo(%L)',:'reg'))::jsonb->'ultimo' as u) x;
select pg_temp.confere(pg_temp.pessoa('user_pjA','select string_agg(tipo,'','') from notificacoes where tipo like ''premiado%''')='premiado_saiu'
  and pg_temp.pessoa('user_pjB','select string_agg(tipo,'','') from notificacoes where tipo like ''premiado%''')='premiado_ganhador','um aviso para cada');
select pg_temp.confere(pg_temp.pessoa('user_pjA','select premiado_meus_numeros()->''esperando''')='null','ninguém espera mais esta lista');

-- 9. B baixa os dados: tem o que é dele e nada de A
select pg_temp.site('select conta_premiado(''user_pjB'')') as dados \gset
select pg_temp.confere(jsonb_array_length(:'dados'::jsonb->'numeros')=7 and :'dados'::jsonb#>>'{entrou_por_indicacao,entrou}'='true' and :'dados'::jsonb->'indicacoes_feitas'='[]'
  and :'dados'::jsonb#>>'{sorteios_ganhos,0,numero}'=:'sorteado' and :'dados'::jsonb#>>'{sorteios_ganhos,0,entregue}'='true','o arquivo de B: '||:'dados');
select pg_temp.confere(position(t in :'dados')=0,'o arquivo de B mostra '||t) from unnest(array['user_pjA','Aurora','5589999946001',:'codigo','aparelho-de','user_pjEquipe']) t;

-- 10. B apaga a conta, como lib/conta-exclusao.ts faz. Ficam os números sem dono e o sorteio publicado
select pg_temp.site('select revogar_conta_definitivamente(''user_pjB'')::text'), pg_temp.site('select premiado_apagar_conta(''user_pjB'')::text'), pg_temp.site('delete from perfis where id=''user_pjB'' returning id') \g /dev/null
select pg_temp.confere(not exists(select 1 from perfis where id='user_pjB') and not exists(select 1 from anuncios where id=:'anuncio'),'perfil e anúncio saíram');
select pg_temp.confere(count(*)=13 and count(*) filter (where usuario_id is null)=7 and count(*) filter (where usuario_id='user_pjA')=6,'os 13 números ficam, 7 sem dono') from premiado_numeros where edicao_id=:'edicao';
select pg_temp.confere(u->>'numero_ganhador'=:'sorteado' and u->>'nome'='Benedito' and u->>'cidade'='Corrente' and u->'foto_url'='null','o sorteio fica com primeiro nome, cidade e número, sem foto: '||u::text)
  from (select pg_temp.visitante(format('select premiado_resumo(%L)',:'reg'))::jsonb->'ultimo' as u) x;
select pg_temp.confere(indicador_id='user_pjA' and indicado_id is null and estado='valendo','a indicação de A continua valendo, sem dizer de quem') from premiado_indicacoes where indicador_id='user_pjA';
select pg_temp.confere(d#>>'{indicacoes_feitas,0,numeros_ganhos}'='5' and position('user_pjB' in d::text)=0,'o arquivo de A: '||d::text) from (select pg_temp.site('select conta_premiado(''user_pjA'')')::jsonb d) x;

-- 11. Refazer a conta com o mesmo WhatsApp não rende de novo
select pg_temp.entra('user_pjB2','Benedito de volta') \g /dev/null
select pg_temp.site(format('select premiado_registrar_indicacao(''user_pjB2'',%L,''aparelho-de-c'',''192.0.2.30'')',:'codigo')) \g /dev/null
select pg_temp.confirma_zap('user_pjB2','5589999946002') \g /dev/null
select pg_temp.confere((select estado='recusada' and motivo='whatsapp_repetido' from premiado_indicacoes where indicado_id='user_pjB2') and not exists(select 1 from premiado_numeros where usuario_id='user_pjB2'),'mesmo WhatsApp, nenhum número novo');
-- Nada falhou no caminho
select pg_temp.confere(not exists(select 1 from premiado_falhas where usuario_id like 'user\_pj%'),'nenhuma falha anotada');
rollback;

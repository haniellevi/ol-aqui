\set ON_ERROR_STOP on
\set QUIET on
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text) returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo or position(trecho in sqlerrm)=0 then raise; end if; end $$;
-- Roda um comando como a pessoa logada no site (mesmo acesso do navegador)
create or replace function pg_temp.como(p_pessoa text, comando text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub',p_pessoa,true), set_config('request.jwt.claim.role','authenticated',true), set_config('role','authenticated',true);
  execute comando;
  perform set_config('role','postgres',true), set_config('request.jwt.claim.sub','',true), set_config('request.jwt.claim.role','',true);
end $$;
create or replace function pg_temp.anuncio(p_dono text, p_status text default 'rascunho', p_criado timestamptz default now()) returns uuid language sql as $$
  insert into anuncios (vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,fotos,status,criado_em)
  select v.id,c.id,'Sofá de teste','Corrente',10000,'{"estado":"novo"}',array['https://abc.supabase.co/storage/v1/object/public/anuncios/'||p_dono||'/x/1.webp'],p_status::status_anuncio,p_criado
    from vitrines_lojas v, categorias c where v.dono_id=p_dono and c.slug='sofas-e-poltronas' returning id $$;
create or replace function pg_temp.pedido(p_dono text, p_status text default 'aberto') returns uuid language sql as $$
  insert into radar_pedidos (comprador_id,microrregiao_id,titulo,cidade,status)
  select id,microrregiao_id,'Procuro sofá de teste','Corrente',p_status::status_pedido from perfis where id=p_dono returning id $$;
-- Números que contam (fora os cancelados) de uma pessoa em uma ação, ou de um anúncio
create or replace function pg_temp.tem(p_pessoa text, p_acao text) returns integer language sql as $$
  select count(*)::integer from premiado_numeros where usuario_id=p_pessoa and acao=p_acao and estado<>'cancelado' $$;
create or replace function pg_temp.vale(p_anuncio uuid) returns integer language sql as $$
  select count(*)::integer from premiado_numeros where acao='anuncio' and origem=p_anuncio::text and estado='valendo' $$;
create or replace function pg_temp.status(p_anuncio uuid) returns text language sql as $$ select status::text from anuncios where id=p_anuncio $$;
create or replace function pg_temp.ligar(p_valor text) returns void language sql as $$
  update configuracoes set valor=p_valor::jsonb where chave='premiado.ligado' and microrregiao_id is null $$;
create or replace function pg_temp.ajuste(p_chave text, p_valor text) returns void language sql as $$
  update configuracoes set valor=p_valor::jsonb where chave='premiado.'||p_chave and microrregiao_id is null $$;
create or replace function pg_temp.publicar(p_anuncio uuid) returns text language sql as $$ select format('select publicar_anuncio(%L)',p_anuncio) $$;
create or replace function pg_temp.apagar(p_anuncio uuid) returns text language sql as $$ select format('select mover_anuncio_lixeira(%L)',p_anuncio) $$;
create or replace function pg_temp.restaurar(p_anuncio uuid) returns text language sql as $$ select format('select restaurar_anuncio(%L)',p_anuncio) $$;
create or replace function pg_temp.vender(p_anuncio uuid) returns text language sql as $$ select format('select marcar_vendido(%L)',p_anuncio) $$;

-- Números que contam de uma pessoa em anúncios, e em quantos anúncios estão
create or replace function pg_temp.conta_anuncios(p_pessoa text, out numeros integer, out anuncios integer, out com_bonus integer) language sql as $$
  select coalesce(sum(q),0)::integer, count(*)::integer, (count(*) filter (where q>1))::integer
    from (select count(*) as q from premiado_numeros where usuario_id=p_pessoa and acao='anuncio' and estado<>'cancelado' group by origem) x $$;
-- A regra que vale em todo momento: um anúncio só com o bônus de primeiro (5) e os outros com 1
create or replace function pg_temp.um_bonus_so(p_pessoa text, caso text) returns void language plpgsql as $$
declare c record;
begin
  select * into c from pg_temp.conta_anuncios(p_pessoa);
  perform pg_temp.confere(c.com_bonus<=1 and c.numeros<=greatest(0,5+(c.anuncios-1)),
    format('%s: %s números em %s anúncios, %s com bônus',caso,c.numeros,c.anuncios,c.com_bonus));
end $$;
-- Falhas do Premiado anotadas para uma pessoa
create or replace function pg_temp.anotadas(p_pessoa text, p_acao text, p_origem text) returns integer language plpgsql as $$
begin return (select count(*)::integer from premiado_falhas where usuario_id=p_pessoa and acao=p_acao and origem=p_origem and erro like '%falha de teste%' and codigo='P0001'); end $$;

-- Dados fictícios (prefixo pa). Todos com vitrine de pessoa física, sem limite de anúncios; a L é loja.
select id as reg from microrregioes where slug='corrente-pi' \gset
insert into microrregioes (slug,nome) values ('premiado-acoes','Região de teste das ações') returning id as outra \gset
insert into perfis (id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,cidade,e_admin)
 select 'user_pa'||n,:'reg','Pessoa '||n||' de teste','55899999410'||lpad(o::text,2,'0'),now(),'Corrente',n='Admin'
   from unnest(array['A','B','C','D','E','F','G','H','I','J','K','L','M','N','P','Equipe','Ajuda','Admin','Cap','Q','R','S','T','U']) with ordinality x(n,o);
insert into perfis (id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,cidade) values ('user_paSemZap',:'reg','Conta sem WhatsApp','5589999941099',null,'Corrente');
insert into perfis (id,microrregiao_id,nome,cidade,e_admin)
 select 'user_pa'||n||'SemZap',:'reg',n||' sem WhatsApp','Corrente',n='Admin' from unnest(array['Equipe','ExEquipe','Admin']) n;
insert into equipe (usuario_id,papel,ativo) values ('user_paEquipe','moderador',true),('user_paEquipeSemZap','moderador',true),('user_paExEquipeSemZap','moderador',false);
insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo,plano,plano_expira_em)
 select p.id,:'reg','pa-'||lower(substr(p.id,8)),'Vitrine '||substr(p.id,8)||' premiado','Corrente',p.whatsapp,case when p.id='user_paL' then 'loja' else 'pf' end,'full',now()+interval '90 days'
   from perfis p where p.id like 'user\_pa%' and p.whatsapp_verificado_em is not null;
select premiado_edicao_atual(:'reg') \g /dev/null
delete from premiado_edicoes;

-- 1. Desligado: tudo funciona e nada é dado
select pg_temp.anuncio('user_paA') as a0 \gset
select pg_temp.como('user_paA',pg_temp.publicar(:'a0')), pg_temp.como('user_paA',pg_temp.vender(:'a0')), pg_temp.pedido('user_paA') \g /dev/null
select pg_temp.confere(pg_temp.status(:'a0')='vendido' and (select count(*)=0 from premiado_numeros) and (select count(*)=0 from premiado_edicoes),'desligado não dá número nem cria período');
select pg_temp.confere((select resultado='desligado' and numero is null from premiado_capturar_em('user_paA','2038-02-01 12:00-03')),'captura desligada');

select pg_temp.ligar('true');

-- 2. Anúncio: o primeiro do período dá 5, os outros dão 1, e quem recebe é o dono
select pg_temp.anuncio('user_paB') as b1, pg_temp.anuncio('user_paB') as b2, pg_temp.anuncio('user_paB') as b3 \gset
select pg_temp.confere(pg_temp.tem('user_paB','anuncio')=0,'rascunho não dá número');
select pg_temp.como('user_paB',pg_temp.publicar(:'b1')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'b1')='ativo' and pg_temp.vale(:'b1')=5,'primeiro anúncio dá 5');
select pg_temp.como('user_paB',pg_temp.publicar(:'b2')) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'b2')=1,'segundo anúncio dá 1');
select pg_temp.confere(pg_temp.vale(pg_temp.anuncio('user_paB','ativo'))=1,'anúncio que já entra no ar também vale');
-- Pausar e reativar não dá de novo; expirar e voltar também não
update anuncios set status='pausado' where id=:'b1'; update anuncios set status='ativo' where id=:'b1';
update anuncios set status='expirado' where id=:'b1'; update anuncios set status='ativo' where id=:'b1';
select pg_temp.confere(pg_temp.vale(:'b1')=5 and pg_temp.tem('user_paB','anuncio')=7,'pausar e reativar não dá de novo');
-- Conferência da equipe: quem aprova não recebe; aprovar de novo não repete
update anuncios set status='em_analise' where id=:'b3';
select pg_temp.confere(pg_temp.vale(:'b3')=0,'em análise ainda não dá');
select pg_temp.como('user_paEquipe',format('select moderar_anuncio(%L,%L)',:'b3','aprovar')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'b3')='ativo' and pg_temp.vale(:'b3')=1 and pg_temp.tem('user_paEquipe','anuncio')=0,'aprovado pela equipe: o dono recebe');
update anuncios set status='em_analise' where id=:'b3'; update anuncios set status='ativo' where id=:'b3';
select pg_temp.confere(pg_temp.vale(:'b3')=1,'aprovar de novo não repete');
-- Ajudante publica: recebe o dono da loja
select pg_temp.anuncio('user_paL') as l1, pg_temp.anuncio('user_paL') as l2, pg_temp.anuncio('user_paL') as l3, pg_temp.anuncio('user_paL') as l4 \gset
select id as loja from vitrines_lojas where dono_id='user_paL' \gset
insert into convites_gerente_loja(vitrine_id,token_hash,telefone_hash,final_telefone,aceito_por,aceito_em) values (:'loja','\x4101'::bytea,'\x4102'::bytea,'0017','user_paAjuda',now());
select pg_temp.como('user_paAjuda',pg_temp.publicar(:'l1')) \g /dev/null
select pg_temp.confere(pg_temp.tem('user_paL','anuncio')=5 and pg_temp.tem('user_paAjuda','anuncio')=0,'ajudante publica, dono recebe');
-- Equipe não concorre
select pg_temp.confere(pg_temp.status(pg_temp.anuncio('user_paEquipe','ativo'))='ativo' and pg_temp.tem('user_paEquipe','anuncio')=0,'equipe anuncia e não recebe');
-- Quantidade zero no painel não dá nada
select pg_temp.ajuste('numeros_anuncio_primeiro','0');
select pg_temp.confere(pg_temp.vale(pg_temp.anuncio('user_paC','ativo'))=0,'quantidade zero não dá');
select pg_temp.ajuste('numeros_anuncio_primeiro','5');

-- 3. Anúncio de antes do programa: só vale se nunca tinha ido ao ar
select pg_temp.anuncio('user_paD','pausado','2020-01-10') as d_pausado, pg_temp.anuncio('user_paD','ativo','2020-01-10') as d_ativo,
  pg_temp.anuncio('user_paD','em_analise','2020-01-10') as d_analise, pg_temp.anuncio('user_paD','rascunho','2020-01-10') as d_rascunho, pg_temp.anuncio('user_paD','rascunho','2020-01-10') as d_termo \gset
update anuncios set status='ativo' where id=:'d_pausado';
select pg_temp.confere(pg_temp.tem('user_paD','anuncio')=0,'anúncio antigo que volta ao ar não dá');
update anuncios set status='rascunho' where id=:'d_ativo'; update anuncios set status='ativo' where id=:'d_ativo';
select pg_temp.confere(pg_temp.vale(:'d_ativo')=0,'anúncio antigo que já foi ao ar não vira novo passando por rascunho');
update anuncios set status='em_analise' where id=:'d_ativo';
select pg_temp.como('user_paEquipe',format('select moderar_anuncio(%L,%L)',:'d_ativo','aprovar')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'d_ativo')='ativo' and pg_temp.vale(:'d_ativo')=0,'anúncio antigo que já foi ao ar não vira novo passando pela conferência');
-- Rascunho antigo que a conferência segura na primeira publicação vale igual ao que passa direto
update anuncios set titulo='Sofá com quadro de nudez' where id=:'d_termo';
select pg_temp.como('user_paD',pg_temp.publicar(:'d_termo')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'d_termo')='em_analise' and pg_temp.vale(:'d_termo')=0 and (select publicado_em is null from anuncios where id=:'d_termo'),'rascunho antigo segurado na conferência ainda não foi ao ar');
select pg_temp.como('user_paEquipe',format('select moderar_anuncio(%L,%L)',:'d_termo','aprovar')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'d_termo')='ativo' and pg_temp.vale(:'d_termo')=5,'rascunho antigo aprovado pela equipe dá');
select pg_temp.como('user_paD',pg_temp.publicar(:'d_rascunho')) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'d_rascunho')=1,'rascunho antigo publicado agora dá');
update anuncios set status='ativo' where id=:'d_analise';
select pg_temp.confere(pg_temp.vale(:'d_analise')=1,'anúncio que esperava a primeira conferência desde antes do programa dá');

-- 4. Apagar cedo tira; a venda e os dias mínimos protegem
select pg_temp.anuncio('user_paE','ativo') as e1, pg_temp.anuncio('user_paE','ativo') as e2, pg_temp.anuncio('user_paE','ativo') as e3 \gset
update premiado_numeros set criado_em=now()-interval '6 days' where origem=:'e1';
select pg_temp.como('user_paE',pg_temp.apagar(:'e1')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'e1')='excluido' and pg_temp.vale(:'e1')=0
  and (select count(*)=5 and bool_and(estado='cancelado' and motivo='anuncio_apagado') from premiado_numeros where origem=:'e1'),'apagar no sexto dia tira');
update premiado_numeros set criado_em=now()-interval '8 days' where origem=:'e2';
select pg_temp.como('user_paE',pg_temp.apagar(:'e2')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'e2')='excluido' and pg_temp.vale(:'e2')=1,'apagar no oitavo dia mantém');
select pg_temp.como('user_paE',pg_temp.vender(:'e3')), pg_temp.como('user_paE',pg_temp.apagar(:'e3')) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'e3')=1 and pg_temp.tem('user_paE','vendido')=1,'vendido e apagado mantém os dois');

-- 5. Restaurar devolve, sem dar dois bônus de primeiro
select pg_temp.anuncio('user_paF','ativo') as f1 \gset
select array_agg(numero order by ordem) as f1_numeros from premiado_numeros where origem=:'f1' \gset
select pg_temp.como('user_paF',pg_temp.apagar(:'f1')), pg_temp.como('user_paF',pg_temp.restaurar(:'f1')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'f1')='pausado' and (select array_agg(numero order by ordem)=:'f1_numeros' and bool_and(estado='valendo' and motivo is null) from premiado_numeros where origem=:'f1'),'restaurar devolve os mesmos cinco números');
select pg_temp.como('user_paF',pg_temp.apagar(:'f1')) \g /dev/null
select pg_temp.confere(pg_temp.vale(pg_temp.anuncio('user_paF','ativo'))=5,'sem nenhum valendo, o próximo é o primeiro');
select pg_temp.como('user_paF',pg_temp.restaurar(:'f1')) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'f1')=1 and pg_temp.tem('user_paF','anuncio')=6,'apagar, publicar outro e restaurar não dá dois bônus');
select pg_temp.como('user_paF',pg_temp.publicar(:'f1')) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'f1')=1,'voltar ao ar depois de restaurado não dá de novo');
-- Número cancelado por outro motivo nunca volta por aqui
select pg_temp.anuncio('user_paG','ativo') as g1 \gset
update premiado_numeros set estado='cancelado',motivo='recusada' where origem=:'g1' and ordem=1;
select pg_temp.como('user_paG',pg_temp.apagar(:'g1')), pg_temp.como('user_paG',pg_temp.restaurar(:'g1')) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'g1')=4 and (select estado='cancelado' and motivo='recusada' from premiado_numeros where origem=:'g1' and ordem=1),'cancelado por outro motivo não volta');
-- Desligar no meio do período não deixa o número de quem apaga cedo
select pg_temp.ligar('false');
select pg_temp.como('user_paG',pg_temp.apagar(:'g1')) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'g1')=0,'apagar cedo tira mesmo com o programa desligado');
select pg_temp.ligar('true');
-- O limite por pessoa também vale na volta
select pg_temp.ajuste('limite_periodo','3');
select pg_temp.como('user_paG',pg_temp.restaurar(:'g1')) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'g1')=3,'a volta respeita o limite por pessoa');
select pg_temp.ajuste('limite_periodo','0');

-- 6. Congelado: tira sem olhar os dias e devolve quando é liberado
select pg_temp.anuncio('user_paH','ativo') as h1 \gset
update premiado_numeros set criado_em=now()-interval '20 days' where origem=:'h1';
select pg_temp.como('user_paAdmin',format('select congelar_anuncio(%L,%L)',:'h1','Prova de teste')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'h1')='congelado' and pg_temp.vale(:'h1')=0 and (select bool_and(motivo='anuncio_congelado') from premiado_numeros where origem=:'h1'),'congelar tira mesmo depois dos dias mínimos');
update anuncios set status='ativo',congelado_motivo=null where id=:'h1';
select pg_temp.confere(pg_temp.vale(:'h1')=5,'descongelar devolve');
-- Liberado direto para pausado ou vendido também devolve, e a volta não conta como venda
update anuncios set status='congelado' where id=:'h1'; update anuncios set status='pausado' where id=:'h1';
select pg_temp.confere(pg_temp.vale(:'h1')=5,'de congelado para pausado devolve');
update anuncios set status='congelado' where id=:'h1'; update anuncios set status='vendido' where id=:'h1';
select pg_temp.confere(pg_temp.vale(:'h1')=5 and pg_temp.tem('user_paH','vendido')=0,'de congelado para vendido devolve e não conta venda');
-- Liberado, mas a equipe ainda confere: só volta com a aprovação
update anuncios set status='congelado' where id=:'h1'; update anuncios set status='em_analise' where id=:'h1';
select pg_temp.confere(pg_temp.vale(:'h1')=0,'liberado para análise ainda não devolve');
select pg_temp.como('user_paEquipe',format('select moderar_anuncio(%L,%L,%L)',:'h1','recusar','Foto ruim')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'h1')='pausado' and pg_temp.vale(:'h1')=0,'recusado depois de liberado não devolve');
select pg_temp.como('user_paH',pg_temp.publicar(:'h1')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'h1')='em_analise' and pg_temp.vale(:'h1')=0,'recusado que o dono publica de novo volta para a conferência');
select pg_temp.como('user_paEquipe',format('select moderar_anuncio(%L,%L)',:'h1','aprovar')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'h1')='ativo' and pg_temp.vale(:'h1')=5,'aprovado depois de liberado devolve');
-- Com outro valendo, volta só 1
update anuncios set status='congelado' where id=:'h1';
select pg_temp.confere(pg_temp.vale(pg_temp.anuncio('user_paH','ativo'))=5,'com o primeiro congelado, o próximo é o primeiro');
update anuncios set status='ativo' where id=:'h1';
select pg_temp.confere(pg_temp.vale(:'h1')=1 and pg_temp.tem('user_paH','anuncio')=6,'descongelar não dá dois bônus');
-- Congelado e depois apagado: restaurar volta para congelado e não devolve; liberar devolve
select pg_temp.anuncio('user_paI','ativo') as i1 \gset
update anuncios set status='congelado' where id=:'i1';
select set_config('olaki.lixeira','1',true) \g /dev/null
update anuncios set status='excluido',excluido_em=now(),status_antes_exclusao='congelado' where id=:'i1';
select pg_temp.confere(pg_temp.vale(:'i1')=0,'congelado e apagado segue sem números');
update anuncios set status='congelado',excluido_em=null,status_antes_exclusao=null where id=:'i1';
select set_config('olaki.lixeira','',true) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'i1')=0 and (select bool_and(motivo='anuncio_congelado') from premiado_numeros where origem=:'i1'),'restaurar um congelado não devolve');
update anuncios set status='ativo' where id=:'i1';
select pg_temp.confere(pg_temp.vale(:'i1')=5,'liberado depois de restaurado devolve');

-- 7. Período fechado: nada muda nos números
savepoint fechado;
select pg_temp.anuncio('user_paI','ativo') as i2, pg_temp.anuncio('user_paI','ativo') as i3 \gset
select pg_temp.como('user_paI',pg_temp.apagar(:'i2')) \g /dev/null
update premiado_edicoes set sabado='2020-02-01',abre_em='2020-01-04 00:00-03',fecha_em='2020-02-01 00:00-03' where microrregiao_id=:'reg';
select pg_temp.como('user_paI',pg_temp.restaurar(:'i2')), pg_temp.como('user_paI',pg_temp.apagar(:'i3')) \g /dev/null
update anuncios set status='congelado' where id=:'i1';
select pg_temp.confere(pg_temp.vale(:'i2')=0,'restaurar depois do fechamento não devolve');
select pg_temp.confere(pg_temp.vale(:'i3')=1 and pg_temp.vale(:'i1')=5,'apagar ou congelar depois do fechamento não tira');
select pg_temp.confere((select count(*)=0 from premiado_numeros n join premiado_edicoes e on e.id=n.edicao_id where n.usuario_id='user_paI' and e.sabado>'2020-02-01'),'a volta não rende no período novo');
-- No período seguinte, o primeiro anúncio volta a dar 5
select pg_temp.confere(pg_temp.vale(pg_temp.anuncio('user_paI','ativo'))=5,'período novo, primeiro anúncio de novo');
rollback to fechado;

-- 8. Loja: 3 anúncios aprovados, uma vez por loja
select pg_temp.como('user_paL',pg_temp.publicar(:'l2')) \g /dev/null
select pg_temp.confere(pg_temp.tem('user_paL','loja')=0,'loja com dois anúncios não dá');
select pg_temp.como('user_paL',pg_temp.vender(:'l1')), pg_temp.como('user_paL',pg_temp.publicar(:'l3')) \g /dev/null
select pg_temp.confere(pg_temp.tem('user_paL','loja')=5 and (select bool_and(origem=:'loja') from premiado_numeros where usuario_id='user_paL' and acao='loja'),'terceiro anúncio dá 5 da loja; vendido conta');
select pg_temp.como('user_paL',pg_temp.publicar(:'l4')) \g /dev/null
update vitrines_lojas set status='suspensa' where id=:'loja'; update vitrines_lojas set status='ativa' where id=:'loja';
select pg_temp.confere(pg_temp.tem('user_paL','loja')=5,'loja rende uma vez só');
-- Já tem 3 anúncios e vira loja; loja suspensa só rende quando volta ao ar
select pg_temp.confere(pg_temp.tem('user_paB','loja')=0,'pessoa física com três anúncios não é loja');
update vitrines_lojas set tipo='loja' where dono_id='user_paB';
select pg_temp.confere(pg_temp.tem('user_paB','loja')=5,'virar loja com três anúncios dá 5');
update vitrines_lojas set tipo='loja' where dono_id='user_paE';
select pg_temp.confere(pg_temp.tem('user_paE','loja')=0,'virar loja sem três anúncios não dá');
-- Mínimo estragado no painel vale 3, não zero
select pg_temp.ajuste('loja_anuncios_minimo','"abc"');
update vitrines_lojas set tipo='loja' where dono_id='user_paI';
select pg_temp.confere(pg_temp.tem('user_paI','loja')=0,'mínimo estragado vale três');
select pg_temp.ajuste('loja_anuncios_minimo','3');

-- 9. Troca de dono não dá número e a mesma loja e o mesmo anúncio não rendem para o dono novo
delete from vitrines_lojas where dono_id='user_paK';
select pg_temp.anuncio('user_paJ','ativo') as j1, pg_temp.anuncio('user_paJ','ativo') as j2, pg_temp.anuncio('user_paJ','ativo') as j3 \gset
select pg_temp.confere(pg_temp.tem('user_paJ','anuncio')=7,'dono antigo recebeu');
update vitrines_lojas set dono_id='user_paK',tipo='loja',whatsapp='5589999941011' where dono_id='user_paJ';
select pg_temp.confere((select count(*)=0 from premiado_numeros where usuario_id='user_paK'),'receber a loja de outra pessoa não dá número');
update anuncios set status='em_analise' where id=:'j1'; update anuncios set status='ativo' where id=:'j1';
select pg_temp.confere(pg_temp.tem('user_paK','anuncio')=0 and pg_temp.vale(:'j1')=5,'o mesmo anúncio não rende para o dono novo');

-- 10. Loja na lixeira e de volta: cada número volta como estava, sem depender da ordem
select sum(pg_temp.vale(a.id))::integer as l_total from anuncios a where a.vitrine_id=:'loja' \gset
select pg_temp.como('user_paL','select excluir_minha_loja(''EXCLUIR'')') \g /dev/null
select pg_temp.confere(pg_temp.vale(:'l1')=5 and pg_temp.tem('user_paL','anuncio')=5,'apagar a loja cedo tira os números dos anúncios; o do vendido fica');
select pg_temp.como('user_paL','select restaurar_minha_loja()') \g /dev/null
select pg_temp.confere(pg_temp.tem('user_paL','anuncio')=:l_total and pg_temp.tem('user_paL','loja')=5,'restaurar a loja devolve tudo');
select pg_temp.anuncio('user_paM','ativo') as m1, pg_temp.anuncio('user_paM','ativo') as m2, pg_temp.anuncio('user_paM','ativo') as m3 \gset
-- O anúncio de 5 fica por último na tabela: a ordem da volta não pode comer o bônus
update anuncios set titulo='Sofá de teste mexido' where id=:'m1';
select pg_temp.como('user_paM','select pedir_exclusao_conta(''EXCLUIR'')') \g /dev/null
select pg_temp.confere(pg_temp.tem('user_paM','anuncio')=0,'pedir exclusão da conta tira os números dos anúncios');
select pg_temp.como('user_paM','select cancelar_exclusao_conta()') \g /dev/null
select pg_temp.confere(pg_temp.vale(:'m1')=5 and pg_temp.vale(:'m2')=1 and pg_temp.vale(:'m3')=1,'cancelar a exclusão da conta devolve 5, 1 e 1');
-- Bônus já trocado por outro anúncio não reaparece na volta da loja
select pg_temp.como('user_paF','select pedir_exclusao_conta(''EXCLUIR'')'), pg_temp.como('user_paF','select cancelar_exclusao_conta()') \g /dev/null
select pg_temp.confere(pg_temp.vale(:'f1')=1 and pg_temp.tem('user_paF','anuncio')=6,'volta da conta não recria o segundo bônus');

-- 10b. Apagar a loja não abre espaço para outro bônus: o que saiu com ela conta como "já tem outro"
select pg_temp.anuncio('user_paQ') as q1, pg_temp.anuncio('user_paQ') as q2, pg_temp.anuncio('user_paQ') as q3, pg_temp.anuncio('user_paQ') as q4 \gset
select pg_temp.como('user_paQ',pg_temp.publicar(q)), pg_temp.confere(pg_temp.vale(q)=5,'sozinho, cada um é o primeiro'), pg_temp.como('user_paQ',pg_temp.apagar(q))
  from unnest(array[:'q1',:'q2',:'q3']::uuid[]) q \g /dev/null
select pg_temp.como('user_paQ',pg_temp.publicar(:'q4')) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'q4')=5 and pg_temp.tem('user_paQ','anuncio')=5,'três apagados e um valendo');
select pg_temp.como('user_paQ','select excluir_minha_loja(''EXCLUIR'')') \g /dev/null
select pg_temp.confere(pg_temp.tem('user_paQ','anuncio')=0,'a loja saiu com o número do quarto');
select pg_temp.como('user_paQ',pg_temp.restaurar(:'q1')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'q1')='pausado' and pg_temp.vale(:'q1')=1,'restaurado com a loja na lixeira: o bônus está guardado com a loja');
select pg_temp.como('user_paQ','select restaurar_minha_loja()') \g /dev/null
select pg_temp.confere(pg_temp.vale(:'q4')=5 and pg_temp.tem('user_paQ','anuncio')=6,'a loja volta com o bônus dela');
select pg_temp.como('user_paQ','select excluir_minha_loja(''EXCLUIR'')'), pg_temp.como('user_paQ',pg_temp.restaurar(q)), pg_temp.como('user_paQ','select restaurar_minha_loja()')
  from unnest(array[:'q2',:'q3']::uuid[]) q \g /dev/null
select pg_temp.confere(pg_temp.vale(:'q4')=5 and pg_temp.vale(:'q1')=1 and pg_temp.vale(:'q2')=1 and pg_temp.vale(:'q3')=1 and pg_temp.tem('user_paQ','anuncio')=8,'repetir com os outros: 5+1+1+1');
-- O mesmo para o congelado que é liberado, com a conta na lixeira
select pg_temp.anuncio('user_paS','ativo') as s1 \gset
update anuncios set status='congelado' where id=:'s1';
select pg_temp.anuncio('user_paS','ativo') as s2 \gset
select pg_temp.confere(pg_temp.vale(:'s2')=5,'primeiro congelado: o bônus passa para o segundo');
select pg_temp.como('user_paS','select pedir_exclusao_conta(''EXCLUIR'')') \g /dev/null
update anuncios set status='pausado' where id=:'s1';
select pg_temp.confere(pg_temp.vale(:'s1')=1,'liberado com a conta na lixeira volta com 1');
select pg_temp.como('user_paS','select cancelar_exclusao_conta()') \g /dev/null
select pg_temp.confere(pg_temp.vale(:'s2')=5 and pg_temp.tem('user_paS','anuncio')=6,'a conta volta com o bônus dela');
-- Loja que trocou de dono: os números ficam com quem anunciou, e a vitrine nova dele não ganha outro bônus
delete from vitrines_lojas where dono_id='user_paU';
select pg_temp.anuncio('user_paT','ativo') as t1, pg_temp.anuncio('user_paT','ativo') as t2 \gset
update vitrines_lojas set dono_id='user_paU',whatsapp=(select whatsapp from perfis where id='user_paU') where dono_id='user_paT';
insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo,plano,plano_expira_em)
 select id,:'reg','pa-t2','Vitrine T2 premiado','Corrente',whatsapp,'pf','full',now()+interval '90 days' from perfis where id='user_paT';
select pg_temp.como('user_paU','select excluir_minha_loja(''EXCLUIR'')') \g /dev/null
select pg_temp.confere(pg_temp.tem('user_paT','anuncio')=0,'a loja saiu com os números do dono antigo');
select pg_temp.confere(pg_temp.vale(pg_temp.anuncio('user_paT','ativo'))=1,'anúncio novo em outra vitrine, com a loja na lixeira, dá 1');
select pg_temp.como('user_paU','select restaurar_minha_loja()') \g /dev/null
select pg_temp.confere(pg_temp.vale(:'t1')=5 and pg_temp.vale(:'t2')=1 and pg_temp.tem('user_paT','anuncio')=7,'a loja volta e o dono antigo fica com 5+1+1');

-- 10c. Passos ao acaso, sempre iguais (semente fixa): publicar, apagar, restaurar, vender, congelar, liberar, conferir,
-- loja e conta na lixeira e de volta, e o tempo passando. Depois de cada passo, um bônus só.
savepoint acaso;
do $$
declare
  ids uuid[]; alvos uuid[]; quem uuid; op text; sorte float; feitos jsonb := '{}'; maior integer := 0;
  -- Em que situação o anúncio precisa estar para o passo valer
  serve jsonb := '{"publicar":["rascunho","pausado"],"apagar":["rascunho","ativo","pausado","em_analise","vendido","congelado"],"restaurar":["excluido"],"vender":["ativo"],
    "congelar":["ativo","pausado","em_analise"],"liberar":["congelado"],"analisar":["ativo","rascunho"],"aprovar":["em_analise"],"recusar":["em_analise"]}';
  ops text[] := array['publicar','publicar','publicar','publicar','apagar','apagar','apagar','restaurar','restaurar','restaurar','congelar','liberar','analisar','aprovar','aprovar','recusar','recusar',
    'loja_sai','loja_sai','loja_volta','loja_volta','conta_sai','conta_volta','conta_volta','vender','tempo','novo'];
begin
  perform setseed(0.93);
  for rodada in 1..20 loop
    delete from premiado_numeros where usuario_id='user_paR';
    select array_agg(pg_temp.anuncio('user_paR')) into ids from generate_series(1,3);
    for passo in 1..60 loop
      op := ops[1+floor(random()*array_length(ops,1))::integer];
      select array_agg(x.i order by x.o) into alvos from unnest(ids) with ordinality x(i,o) join anuncios a on a.id=x.i where not serve ? op or serve->op ? a.status::text;
      sorte := random();
      -- Vender, passar dos dias e anunciar mais deixam número que não sai mais, e aí quase não há disputa
      -- pelo bônus: só em uma rodada de cada quatro.
      continue when alvos is null or (op in ('vender','tempo','novo') and rodada%4<>0);
      quem := alvos[1+floor(sorte*array_length(alvos,1))::integer];
      begin
        case op
          when 'publicar' then perform pg_temp.como('user_paR',pg_temp.publicar(quem));
          when 'apagar' then perform pg_temp.como('user_paR',pg_temp.apagar(quem));
          when 'restaurar' then perform pg_temp.como('user_paR',pg_temp.restaurar(quem));
          when 'vender' then perform pg_temp.como('user_paR',pg_temp.vender(quem));
          when 'congelar' then perform pg_temp.como('user_paAdmin',format('select congelar_anuncio(%L,%L)',quem,'Prova de teste'));
          when 'liberar' then update anuncios set status=(array['ativo','pausado','em_analise'])[1+floor(random()*3)::integer]::status_anuncio,congelado_motivo=null where id=quem and status='congelado';
          when 'analisar' then update anuncios set status='em_analise' where id=quem and status='ativo';
          when 'aprovar' then perform pg_temp.como('user_paEquipe',format('select moderar_anuncio(%L,%L)',quem,'aprovar'));
          when 'recusar' then perform pg_temp.como('user_paEquipe',format('select moderar_anuncio(%L,%L)',quem,'recusar'));
          when 'loja_sai' then perform pg_temp.como('user_paR','select excluir_minha_loja(''EXCLUIR'')');
          when 'loja_volta' then perform pg_temp.como('user_paR','select restaurar_minha_loja()');
          when 'conta_sai' then perform pg_temp.como('user_paR','select pedir_exclusao_conta(''EXCLUIR'')');
          when 'conta_volta' then perform pg_temp.como('user_paR','select cancelar_exclusao_conta()');
          when 'tempo' then update premiado_numeros set criado_em=criado_em-interval '8 days' where acao='anuncio' and origem=quem::text;
          when 'novo' then if array_length(ids,1)<6 then ids := ids || pg_temp.anuncio('user_paR','ativo'); end if;
        end case;
        feitos := jsonb_set(feitos,array[op],to_jsonb(coalesce((feitos->>op)::integer,0)+1));
      exception when others then null;   -- o site não deixa dar esse passo agora
      end;
      perform pg_temp.um_bonus_so('user_paR',format('rodada %s, passo %s (%s)',rodada,passo,op));
      maior := greatest(maior,(select numeros from pg_temp.conta_anuncios('user_paR')));
    end loop;
    -- Devolve a conta e a loja para a próxima rodada
    begin perform pg_temp.como('user_paR','select cancelar_exclusao_conta()'); exception when others then null; end;
    begin perform pg_temp.como('user_paR','select restaurar_minha_loja()'); exception when others then null; end;
    perform pg_temp.um_bonus_so('user_paR',format('rodada %s, fim',rodada));
  end loop;
  perform pg_temp.confere((select bool_and(coalesce((feitos->>o)::integer,0)>=2) from unnest(ops) o),'todo tipo de passo aconteceu: '||feitos::text);
  perform pg_temp.confere(maior>=7,'chegou a ter vários anúncios valendo juntos: '||maior);
end $$;
rollback to acaso;

-- 11. Radar: 3 números, uma vez por período
select pg_temp.confere(pg_temp.pedido('user_paN','em_analise') is not null and pg_temp.tem('user_paN','radar')=0,'pedido em análise não dá');
update radar_pedidos set status='aberto' where comprador_id='user_paN';
select pg_temp.confere(pg_temp.tem('user_paN','radar')=3 and (select bool_and(origem=(premiado_calendario(now())).sabado::text) from premiado_numeros where usuario_id='user_paN' and acao='radar'),'pedido aprovado dá 3');
select pg_temp.confere(pg_temp.pedido('user_paN') is not null and pg_temp.tem('user_paN','radar')=3,'segundo pedido não dá');

-- 12. Trocar de região não repete Radar nem primeiro anúncio
select pg_temp.anuncio('user_paN','ativo') as n1 \gset
update perfis set microrregiao_id=:'outra',cidade=null where id='user_paN';
select pg_temp.confere(pg_temp.pedido('user_paN') is not null and pg_temp.tem('user_paN','radar')=3,'outra região não repete o Radar');
select pg_temp.anuncio('user_paN','ativo') as n2 \gset
select pg_temp.confere(pg_temp.vale(:'n1')=5 and pg_temp.vale(:'n2')=1 and (select e.microrregiao_id=:'outra' from premiado_numeros n join premiado_edicoes e on e.id=n.edicao_id where n.origem=:'n2'),'outra região não repete o primeiro anúncio, e o número é da região nova');

-- 13. Vendido: 1 número, até 5 por período
select array_agg(pg_temp.anuncio('user_paP','ativo')) as vendas from generate_series(1,6) \gset
select pg_temp.como('user_paP',pg_temp.vender(v)) from unnest(:'vendas'::uuid[]) with ordinality u(v,o) where o<=5 \g /dev/null
select pg_temp.confere(pg_temp.tem('user_paP','vendido')=5,'cinco vendidos dão cinco');
select pg_temp.como('user_paP',pg_temp.vender((:'vendas'::uuid[])[6])) \g /dev/null
select pg_temp.confere(pg_temp.status((:'vendas'::uuid[])[6])='vendido' and pg_temp.tem('user_paP','vendido')=5,'sexto vendido não dá');
-- Voltar à venda e vender de novo não repete; venda antiga restaurada da lixeira não é venda nova
select pg_temp.anuncio('user_paC','ativo') as c1, pg_temp.anuncio('user_paC','vendido','2020-01-10') as c2 \gset
select pg_temp.como('user_paC',pg_temp.vender(:'c1')) \g /dev/null
update anuncios set status='ativo' where id=:'c1';
select pg_temp.como('user_paC',pg_temp.vender(:'c1')), pg_temp.como('user_paC',pg_temp.apagar(:'c2')), pg_temp.como('user_paC',pg_temp.restaurar(:'c2')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'c2')='vendido' and pg_temp.tem('user_paC','vendido')=1,'cada anúncio vendido rende uma vez e restaurar não é vender');
-- Vender é tirar do ar um anúncio que estava no ar, como marcar_vendido exige: por fora, nenhum outro caminho rende
savepoint por_fora;
select pg_temp.anuncio('user_paC') as f1, pg_temp.anuncio('user_paC','pausado') as f2, pg_temp.anuncio('user_paC','em_analise') as f3, pg_temp.anuncio('user_paC','expirado') as f4, pg_temp.anuncio('user_paC','ativo') as f5 \gset
update anuncios set status='vendido' where id in (:'f1',:'f2',:'f3',:'f4');
select pg_temp.confere((select count(*)=4 from anuncios where id in (:'f1',:'f2',:'f3',:'f4') and status='vendido') and pg_temp.tem('user_paC','vendido')=1,'vendido sem ter estado no ar não rende');
select pg_temp.como('user_paC',pg_temp.vender(:'f5')) \g /dev/null
select pg_temp.confere(pg_temp.tem('user_paC','vendido')=2,'a venda de verdade rende');
rollback to por_fora;
-- Apagar e restaurar o anúncio de origem não mexe no número da venda
select pg_temp.como('user_paC',pg_temp.apagar(:'c1')) \g /dev/null
select pg_temp.confere(pg_temp.tem('user_paC','vendido')=1,'apagar depois de vender mantém o número da venda');

-- 14. Pegar o número (datas longe de hoje; fevereiro de 2038: dia 1 é segunda, dia 5 é sexta, dia 6 fecha)
select pg_temp.confere((select resultado='fora_do_dia' and numero is null from premiado_capturar_em('user_paCap','2038-02-02 12:00-03')),'terça: fora do dia');
select pg_temp.confere((select resultado='pegou' and numero ~ '^[0-9]{5}$' from premiado_capturar_em('user_paCap','2038-02-01 00:00-03')),'segunda: pegou');
select pg_temp.confere((select resultado='ja_pegou' and numero=(select numero from premiado_numeros where usuario_id='user_paCap') from premiado_capturar_em('user_paCap','2038-02-01 23:59-03')),'segunda de novo: já pegou, e mostra o número');
select pg_temp.confere((select resultado='fora_do_dia' from premiado_capturar_em('user_paCap','2038-02-02 00:00-03')),'meia-noite já é terça');
select pg_temp.confere((select resultado='pegou' from premiado_capturar_em('user_paCap','2038-02-05 23:59:59-03')),'sexta no último segundo: pegou');
select pg_temp.confere((select resultado='pegou' from premiado_capturar_em('user_paCap','2038-02-08 12:00-03')),'segunda seguinte: pegou');
select pg_temp.confere((select string_agg(n.origem||' '||e.sabado,',' order by n.origem)='2038-02-01 2038-02-06,2038-02-05 2038-02-06,2038-02-08 2038-03-06' from premiado_numeros n join premiado_edicoes e on e.id=n.edicao_id where n.usuario_id='user_paCap' and n.acao='captura'),'cada captura no seu dia e no seu período');
update perfis set microrregiao_id=:'outra',cidade=null where id='user_paCap';
select pg_temp.confere((select resultado='ja_pegou' from premiado_capturar_em('user_paCap','2038-02-08 13:00-03')),'outra região no mesmo dia: já pegou');
update perfis set microrregiao_id=:'reg',cidade='Corrente' where id='user_paCap';
select pg_temp.confere((select resultado='sem_whatsapp' from premiado_capturar_em('user_paSemZap','2038-02-01 12:00-03')),'sem WhatsApp confirmado');
select pg_temp.confere((select resultado='sem_whatsapp' from premiado_capturar_em('user_paNinguem','2038-02-01 12:00-03')),'sem cadastro completo');
select pg_temp.confere((select resultado='nao_participa' from premiado_capturar_em('user_paEquipe','2038-02-01 12:00-03')),'equipe não participa');
select pg_temp.confere((select resultado='nao_participa' from premiado_capturar_em(null,'2038-02-01 12:00-03')),'conta sem acesso não participa');
select pg_temp.ajuste('numeros_captura','0');
select pg_temp.confere((select resultado='desligado' from premiado_capturar_em('user_paA','2038-02-01 12:00-03')),'quantidade zero desliga o botão');
select pg_temp.ajuste('numeros_captura','2');
select pg_temp.confere((select count(*)=1 and bool_and(resultado='pegou' and numero ~ '^[0-9]{5}, [0-9]{5}$') from premiado_capturar_em('user_paA','2038-02-01 12:00-03')),'dois por dia vêm numa linha só');
select pg_temp.ajuste('numeros_captura','1');
insert into premiado_numeros (edicao_id,numero,acao,origem,ordem)
 select (select id from premiado_edicao_atual(:'reg','2038-08-02 12:00-03')), lpad(g::text,5,'0'),'captura','cheio',g from generate_series(0,99999) g;
select pg_temp.confere((select resultado='esgotado' and numero is null from premiado_capturar_em('user_paA','2038-08-02 12:00-03')),'acabaram os números');
-- Números esgotados não atrapalham a publicação
update premiado_edicoes set sabado='2031-01-04' where microrregiao_id=:'reg' and sabado=(premiado_calendario(now())).sabado;
update premiado_edicoes set sabado=(premiado_calendario(now())).sabado,abre_em=(premiado_calendario(now())).abre_em,fecha_em=(premiado_calendario(now())).fecha_em where microrregiao_id=:'reg' and sabado='2038-08-07';
select pg_temp.anuncio('user_paA') as a1 \gset
select pg_temp.como('user_paA',pg_temp.publicar(:'a1')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'a1')='ativo' and pg_temp.vale(:'a1')=0,'esgotado: o anúncio publica sem número');
delete from premiado_numeros where origem='cheio';

-- 15. O que a pessoa vê e faz no site
select pg_temp.ajuste('dias_captura','[0,1,2,3,4,5,6]');
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='user_paA';
select pg_temp.confere(m->>'edicao_id' is not null and (m->>'fecha_em')::timestamptz>now() and m->'pode_pegar_hoje'='true' and m->'ja_pegou_hoje'='false'
  and (m->>'proximo_dia')::date=(now() at time zone 'America/Fortaleza')::date+1 and m->'numeros'='[]' and m->>'situacao_hoje'='pode','antes de pegar: '||m::text) from premiado_meus_numeros() m;
select pg_temp.confere(premiado_numeros_novos()=0,'antes de pegar, nenhum número novo: os da captura de fevereiro de 2038 são de outro período');
select pg_temp.confere((select resultado='pegou' from premiado_capturar()),'pega pelo site');
select pg_temp.confere((select resultado='ja_pegou' from premiado_capturar()),'segundo toque');
select pg_temp.confere(m->'pode_pegar_hoje'='false' and m->'ja_pegou_hoje'='true' and jsonb_array_length(m->'numeros')=1
  and m#>>'{numeros,0,acao}'='captura' and m#>>'{numeros,0,estado}'='valendo' and m#>>'{numeros,0,numero}' ~ '^[0-9]{5}$' and (m#>>'{numeros,0,criado_em}')::timestamptz=now()
  and (select count(*)=4 from jsonb_object_keys(m#>'{numeros,0}')) and m->>'situacao_hoje'='ja_pegou','depois de pegar: '||m::text) from premiado_meus_numeros() m;
select pg_temp.confere(premiado_numeros_novos()=1 and premiado_numeros_novos()=1,'um número novo, e contar não marca como visto');
-- Quem já chegou ao limite por pessoa não vê o botão
reset role; select pg_temp.ajuste('limite_periodo','5'), pg_temp.anuncio('user_paM','ativo'); set local role authenticated;
set local request.jwt.claim.sub='user_paM';
select pg_temp.confere(m->'pode_pegar_hoje'='false' and m->'ja_pegou_hoje'='false' and m->>'situacao_hoje'='limite','no limite não pode pegar: '||m::text) from premiado_meus_numeros() m;
select pg_temp.confere((select resultado='esgotado' from premiado_capturar()),'e o toque diz que acabou');
reset role; select pg_temp.ajuste('limite_periodo','6'); set local role authenticated;
select pg_temp.confere(m->'pode_pegar_hoje'='true' and m->>'situacao_hoje'='pode','abaixo do limite pode pegar: '||m::text) from premiado_meus_numeros() m;
reset role; select pg_temp.ajuste('limite_periodo','0'); set local role authenticated;
set local request.jwt.claim.sub='user_paA';
-- Dois da captura de fevereiro e um de hoje; só os meus
select pg_temp.confere(premiado_marcar_vistos()=3 and premiado_marcar_vistos()=0,'marca os próprios como vistos uma vez');
select pg_temp.confere(premiado_numeros_novos()=0,'visto não é novo');
-- Em análise não é novidade e continua sem visto: aprovado depois, ainda avisa. Cancelado nunca avisa.
reset role;
insert into premiado_numeros (edicao_id,numero,usuario_id,acao,origem,ordem,estado)
 select e.id,(select lpad(g::text,5,'0') from generate_series(0,99999) g where not exists (select 1 from premiado_numeros n where n.edicao_id=e.id and n.numero=lpad(g::text,5,'0')) offset x.o limit 1),'user_paA','indicou','novo-'||x.estado,1,x.estado
   from premiado_edicao_atual(:'reg') e, (values (0,'em_analise'),(1,'cancelado')) x(o,estado);
set local role authenticated;
select pg_temp.confere(premiado_numeros_novos()=0,'em análise e cancelado não são números ganhos');
select pg_temp.confere(premiado_marcar_vistos()=1,'marca o cancelado e pula o que está em análise');
reset role;
select pg_temp.confere((select visto_em is null from premiado_numeros where usuario_id='user_paA' and origem='novo-em_analise'),'em análise segue sem visto');
update premiado_numeros set estado='valendo' where usuario_id='user_paA' and origem='novo-em_analise';
set local role authenticated;
select pg_temp.confere(premiado_numeros_novos()=1 and premiado_marcar_vistos()=1,'aprovado: avisa');
select pg_temp.confere(premiado_numeros_novos()=0,'uma vez só');
select pg_temp.recusa($q$select premiado_capturar_em('user_paB',now())$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_dar_loja('user_paA',gen_random_uuid())$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_pessoa_regiao('user_paA')$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_tirar_anuncio(gen_random_uuid(),'x')$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_devolver_anuncio(gen_random_uuid(),'x')$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_tem_outro_anuncio('user_paA',current_date,'x')$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_travar_pessoa('user_paA')$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_falhou('user_paA','anuncio','x','x','x')$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_dia_de_captura(current_date,gen_random_uuid())$q$,'42501','permission denied');
select pg_temp.recusa($q$insert into premiado_falhas (usuario_id,acao,origem,erro,codigo) values ('user_paA','anuncio','x','x','x')$q$,'42501','permission denied');
reset role;
select pg_temp.confere((select count(*)>0 and bool_and(visto_em is null) from premiado_numeros where usuario_id='user_paB'),'não marca os de outra pessoa');
-- Só o dia da semana de hoje fora da lista: não pode pegar; próximo é o dia certo da semana
select pg_temp.ajuste('dias_captura',format('[%s]',(extract(dow from now() at time zone 'America/Fortaleza')::integer+2)%7));
set local role authenticated;
set local request.jwt.claim.sub='user_paB';
select pg_temp.confere(m->'pode_pegar_hoje'='false' and m->'ja_pegou_hoje'='false' and (m->>'proximo_dia')::date=(now() at time zone 'America/Fortaleza')::date+2 and m->>'situacao_hoje'='fora_do_dia','próximo dia da lista: '||m::text) from premiado_meus_numeros() m;
-- Sem captura: nenhum dia marcado ou quantidade zero
reset role; select pg_temp.ajuste('dias_captura','[]'); set local role authenticated;
select pg_temp.confere(m->>'situacao_hoje'='sem_captura' and m->'pode_pegar_hoje'='false' and m->>'proximo_dia' is null,'nenhum dia marcado: '||m::text) from premiado_meus_numeros() m;
reset role; select pg_temp.ajuste('dias_captura','[0,1,2,3,4,5,6]'), pg_temp.ajuste('numeros_captura','0'); set local role authenticated;
select pg_temp.confere(m->>'situacao_hoje'='sem_captura' and m->'pode_pegar_hoje'='false','quantidade zero: '||m::text) from premiado_meus_numeros() m;
-- Equipe não participa nem quando não há captura: a tela não oferece o link de indicação
set local request.jwt.claim.sub='user_paEquipe';
select pg_temp.confere(premiado_meus_numeros()->>'situacao_hoje'='nao_participa','equipe, sem captura');
reset role; select pg_temp.ajuste('numeros_captura','1'), pg_temp.ajuste('dias_captura',format('[%s]',(extract(dow from now() at time zone 'America/Fortaleza')::integer+2)%7)); set local role authenticated;
-- Números de outra cidade no mesmo período continuam na lista
set local request.jwt.claim.sub='user_paN';
select pg_temp.confere(exists(select 1 from jsonb_array_elements(premiado_meus_numeros()->'numeros') n where n->>'acao'='anuncio'),'lista os números da pessoa');
-- Quem não participa não pode pegar
set local request.jwt.claim.sub='user_paEquipe';
select pg_temp.confere(m->'pode_pegar_hoje'='false' and m->>'situacao_hoje'='nao_participa','equipe não pode pegar, e não lê "volte na sexta"') from premiado_meus_numeros() m;
-- Sem WhatsApp confirmado é convite, não recusa: só a equipe continua lendo que não participa
set local request.jwt.claim.sub='user_paSemZap';
select pg_temp.confere(m->>'situacao_hoje'='sem_whatsapp' and m->'pode_pegar_hoje'='false' and m->'ja_pegou_hoje'='false' and m->>'fecha_em' is not null,'sem WhatsApp, fora do dia: '||m::text) from premiado_meus_numeros() m;
reset role; select pg_temp.ajuste('numeros_captura','0'); update perfis set whatsapp=null where id='user_paSemZap'; set local role authenticated;
select pg_temp.confere(premiado_meus_numeros()->>'situacao_hoje'='sem_whatsapp','sem WhatsApp, sem captura');
reset role; select pg_temp.ajuste('numeros_captura','1'); set local role authenticated;
set local request.jwt.claim.sub='user_paEquipeSemZap';
select pg_temp.confere(premiado_meus_numeros()->>'situacao_hoje'='nao_participa','equipe sem WhatsApp');
set local request.jwt.claim.sub='user_paAdminSemZap';
select pg_temp.confere(premiado_meus_numeros()->>'situacao_hoje'='nao_participa','administrador sem WhatsApp');
set local request.jwt.claim.sub='user_paExEquipeSemZap';
select pg_temp.confere(premiado_meus_numeros()->>'situacao_hoje'='sem_whatsapp','quem saiu da equipe, sem WhatsApp');
-- Bloqueada ou na lixeira, a conta nem chega a ser lida
set local request.jwt.claim.sub='user_paSemZap';
reset role; insert into contas_bloqueadas (usuario_id) values ('user_paSemZap'); set local role authenticated;
select pg_temp.confere(m->>'situacao_hoje' is null and m->>'fecha_em' is null,'bloqueada sem WhatsApp: '||m::text) from premiado_meus_numeros() m;
reset role; delete from contas_bloqueadas where usuario_id='user_paSemZap';
insert into lixeira_contas (usuario_id,apagar_apos,origem) values ('user_paSemZap',now()+interval '30 days','usuario'); set local role authenticated;
select pg_temp.confere(m->>'situacao_hoje' is null and m->>'fecha_em' is null,'na lixeira sem WhatsApp: '||m::text) from premiado_meus_numeros() m;
-- Desligado: nem com número novo guardado há aviso
set local request.jwt.claim.sub='user_paN';
select pg_temp.confere(premiado_numeros_novos()>0,'ligado: os números do anúncio são novos');
reset role;
select pg_temp.ligar('false');
set local role authenticated;
select pg_temp.confere(premiado_numeros_novos()=0,'desligado: sem aviso');
set local request.jwt.claim.sub='user_paB';
select pg_temp.confere(premiado_meus_numeros()='{"edicao_id":null,"fecha_em":null,"pode_pegar_hoje":false,"ja_pegou_hoje":false,"situacao_hoje":null,"proximo_dia":null,"numeros":[],"esperando":null}'::jsonb,'desligado não mostra nada');
set local role anon;
set local request.jwt.claim.role='anon';
set local request.jwt.claim.sub='';
select pg_temp.recusa('select premiado_capturar()','42501','permission denied');
select pg_temp.recusa('select premiado_meus_numeros()','42501','permission denied');
select pg_temp.recusa('select premiado_marcar_vistos()','42501','permission denied');
select pg_temp.recusa('select premiado_numeros_novos()','42501','permission denied');
select pg_temp.recusa('select * from premiado_falhas','42501','permission denied');
reset role;
select set_config('request.jwt.claim.role','',true) \g /dev/null
select pg_temp.ligar('true');

-- 16. Falha no Premiado não derruba a ação principal
select pg_temp.anuncio('user_paA') as a2, pg_temp.anuncio('user_paA','ativo') as a3, pg_temp.anuncio('user_paA','ativo') as a4 \gset
select pg_temp.como('user_paA',pg_temp.apagar(:'a4')) \g /dev/null
select pg_temp.confere(pg_temp.vale(:'a3')>0 and pg_temp.vale(:'a4')=0,'antes da falha, dá e tira');
create or replace function premiado_dar_numeros(p_usuario text, p_acao text, p_origem text, p_quantos integer, p_estado text default 'valendo', p_quando timestamptz default now())
returns text[] language plpgsql security definer set search_path = public, extensions as $$ begin raise exception 'falha de teste'; end $$;
create function pg_temp.quebra() returns trigger language plpgsql as $$ begin raise exception 'falha de teste'; end $$;
create trigger quebra before update on premiado_numeros for each row execute function pg_temp.quebra();
select pg_temp.como('user_paA',pg_temp.publicar(:'a2')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'a2')='ativo' and pg_temp.vale(:'a2')=0,'com falha, o anúncio publica');
select pg_temp.como('user_paA',pg_temp.vender(:'a2')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'a2')='vendido','com falha, o vendido grava');
select pg_temp.confere(pg_temp.pedido('user_paB') is not null and pg_temp.tem('user_paB','radar')=0,'com falha, o pedido entra');
update vitrines_lojas set tipo='loja' where dono_id='user_paP';
select pg_temp.confere((select tipo::text='loja' from vitrines_lojas where dono_id='user_paP') and pg_temp.tem('user_paP','loja')=0,'com falha, a vitrine vira loja');
select pg_temp.como('user_paA',pg_temp.apagar(:'a3')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'a3')='excluido','com falha, o anúncio vai para a lixeira');
select pg_temp.como('user_paA',pg_temp.restaurar(:'a4')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'a4')='pausado' and pg_temp.vale(:'a4')=0,'com falha, o anúncio volta da lixeira');
-- Cada falha fica anotada: quem, o quê, de onde e o erro; e o cartão da tela Hoje conta
select pg_temp.confere(pg_temp.anotadas('user_paA','anuncio',:'a2')=1,'anotou o anúncio');
select pg_temp.confere(pg_temp.anotadas('user_paA','vendido',:'a2')=1,'anotou a venda');
select pg_temp.confere((select count(*)=1 from premiado_falhas f join radar_pedidos r on r.id::text=f.origem where f.acao='radar' and f.usuario_id='user_paB' and r.comprador_id='user_paB'),'anotou o pedido');
select pg_temp.confere((select pg_temp.anotadas('user_paP','loja',id::text)=1 from vitrines_lojas where dono_id='user_paP'),'anotou a loja');
select pg_temp.confere(pg_temp.anotadas('user_paA','tirar',:'a3')=1 and pg_temp.anotadas('user_paA','devolver',:'a4')=1,'anotou o que era para tirar e para devolver');
select pg_temp.confere((select count(*)=6 from premiado_falhas) and (select contagem=6 and resolvida_em is null from falhas_sistema where tipo='premiado_numero' and dia=(now() at time zone 'America/Fortaleza')::date),'seis falhas anotadas e contadas');
select pg_temp.como('user_paAdmin',$q$select pg_temp.confere((select contagem=6 from admin_falhas_abertas() where tipo='premiado_numero') and (select count(*)=6 from premiado_falhas),'o administrador vê o cartão e os detalhes')$q$) \g /dev/null
select pg_temp.como('user_paA',$q$select pg_temp.confere((select count(*)=0 from premiado_falhas),'a pessoa não vê as falhas')$q$) \g /dev/null
-- Nem a própria anotação derruba a ação: primeiro o cartão quebra, depois a lista também
create or replace function registrar_falha(p_tipo text, p_quantidade integer default 1, p_estado boolean default false) returns void language plpgsql security definer set search_path = public as $$ begin raise exception 'cartão quebrado'; end $$;
select pg_temp.anuncio('user_paA') as a5, pg_temp.anuncio('user_paA') as a6 \gset
select pg_temp.como('user_paA',pg_temp.publicar(:'a5')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'a5')='ativo' and pg_temp.anotadas('user_paA','anuncio',:'a5')=1,'cartão quebrado: o anúncio publica e a lista anota');
create trigger quebra before insert on premiado_falhas for each row execute function pg_temp.quebra();
select pg_temp.como('user_paA',pg_temp.publicar(:'a6')) \g /dev/null
select pg_temp.confere(pg_temp.status(:'a6')='ativo' and (select count(*)=7 from premiado_falhas),'sem cartão e sem lista, o anúncio publica');
rollback;

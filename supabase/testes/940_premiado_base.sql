\set ON_ERROR_STOP on
\set QUIET on
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text) returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo or position(trecho in sqlerrm)=0 then raise; end if; end $$;

-- Dados fictícios (prefixo pr): duas pessoas que participam e uma de cada caso que não participa.
select id as reg from microrregioes where slug='corrente-pi' \gset
insert into microrregioes (slug,nome) values ('premiado-teste','Região de teste do Premiado') returning id as outra \gset
insert into perfis (id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,cidade,e_admin) values
 ('user_prA',:'reg','Pessoa A de teste','5589999940001',now(),'Corrente',false),
 ('user_prB',:'reg','Pessoa B de teste','5589999940002',now(),'Corrente',false),
 ('user_prFora',:'outra','Pessoa de outra região','5589999940003',now(),null,false),
 ('user_prSemZap',:'reg','Conta sem WhatsApp confirmado','5589999940004',null,'Corrente',false),
 ('user_prEquipe',:'reg','Pessoa da equipe','5589999940005',now(),'Corrente',false),
 ('user_prExEquipe',:'reg','Pessoa que saiu da equipe','5589999940006',now(),'Corrente',false),
 ('user_prAdmin',:'reg','Administrador de teste','5589999940007',now(),'Corrente',true),
 ('user_prBloq',:'reg','Conta bloqueada','5589999940008',now(),'Corrente',false),
 ('user_prLixo',:'reg','Conta na lixeira','5589999940009',now(),'Corrente',false);
insert into equipe (usuario_id,papel,ativo) values ('user_prEquipe','moderador',true),('user_prExEquipe','moderador',false);
insert into contas_bloqueadas (usuario_id) values ('user_prBloq');
insert into lixeira_contas (usuario_id,apagar_apos,origem) values ('user_prLixo',now()+interval '30 days','usuario');

-- 1. Configurações: nascem no grupo certo, públicas (menos a régua antifraude) e com o programa desligado
select pg_temp.confere((select count(*)=16 and count(*) filter (where publico)=15 from configuracoes where grupo='premiado' and chave like 'premiado.%' and microrregiao_id is null),'dezesseis ajustes, quinze públicos');
select pg_temp.confere((select not publico from configuracoes where chave='premiado.indicacoes_dia_alerta' and microrregiao_id is null),'régua antifraude não é pública');
select pg_temp.confere((select jsonb_object_agg(replace(chave,'premiado.',''),valor) from configuracoes where chave like 'premiado.%' and microrregiao_id is null) =
 '{"ligado":false,"numeros_captura":1,"numeros_indicou":5,"numeros_indicado":2,"numeros_anuncio_primeiro":5,"numeros_anuncio_outros":1,"numeros_loja":5,"loja_anuncios_minimo":3,"numeros_radar":3,"numeros_vendido":1,"vendidos_maximo":5,"anuncio_dias_minimo":7,"dias_captura":[1,5],"limite_periodo":0,"exigir_acao_real":false,"indicacoes_dia_alerta":10}'::jsonb,'valores iniciais dos ajustes');

-- 2. Desligado: nada é dado, nenhum período nasce e o resumo público não conta nada
select pg_temp.confere(premiado_ligado(:'reg') = false,'nasce desligado');
select pg_temp.confere(premiado_dar_numeros('user_prA','captura','t0',1) = '{}','desligado não dá número');
select pg_temp.confere((select count(*) from premiado_edicoes)=0,'desligado não cria período');
select pg_temp.confere(premiado_resumo(:'reg') = '{"ligado":false,"fecha_em":null,"premio":null,"ultimo":null,"esperando":null}'::jsonb,'resumo desligado vem vazio');

-- 3. Período pela hora de Fortaleza (fevereiro de 2027: primeiro sábado = dia 6)
select pg_temp.confere((premiado_edicao_atual(:'reg','2027-02-05 23:59:59-03')).sabado = '2027-02-06','sexta 23:59:59 fecha em fevereiro');
select pg_temp.confere((premiado_edicao_atual(:'reg','2027-02-05 23:59:59.999999-03')).sabado = '2027-02-06','último instante da sexta ainda é fevereiro');
select pg_temp.confere((premiado_edicao_atual(:'reg','2027-02-06 00:00:00-03')).sabado = '2027-03-06','sábado 00:00 já é março');
select pg_temp.confere((premiado_edicao_atual(:'reg','2027-04-30 12:00-03')).sabado = '2027-05-01','dia 1 no sábado fecha em 30/04');
select pg_temp.confere((premiado_edicao_atual(:'reg','2027-05-01 00:00-03')).sabado = '2027-06-05','dia 1 no sábado já abre o período de junho');
select pg_temp.confere((premiado_edicao_atual(:'reg','2027-12-31 23:00-03')).sabado = '2028-01-01','virada do ano');
select pg_temp.confere((select abre_em='2027-02-06 00:00-03' and fecha_em='2027-03-06 00:00-03' and status='aberta' from premiado_edicao_atual(:'reg','2027-02-20 12:00-03')),'março abre quando fevereiro fecha');
select pg_temp.confere((premiado_edicao_atual(:'reg','2027-02-20 12:00-03')).id = (premiado_edicao_atual(:'reg','2027-03-01 12:00-03')).id,'mesmo período, mesma linha');
select pg_temp.confere((premiado_edicao_atual(:'reg','2027-02-20 12:00-03')).id <> (premiado_edicao_atual(:'outra','2027-02-20 12:00-03')).id,'cada região tem o seu período');

-- 4. Liga só em uma região (exceção regional): a outra segue desligada
insert into configuracoes (chave,microrregiao_id,valor,grupo,publico) values ('premiado.ligado',:'reg','true','premiado',true);
select pg_temp.confere(premiado_ligado(:'reg') and not premiado_ligado(:'outra'),'ligado só na região escolhida');
select pg_temp.confere(premiado_dar_numeros('user_prFora','captura','t1',1) = '{}','região desligada não dá número');

-- 5. Quem participa
select pg_temp.confere(premiado_participa('user_prA'),'WhatsApp confirmado participa');
select pg_temp.confere(premiado_participa('user_prExEquipe'),'quem saiu da equipe participa');
select pg_temp.confere(not premiado_participa('user_prSemZap'),'sem WhatsApp confirmado não participa');
select pg_temp.confere(not premiado_participa('user_prEquipe'),'equipe ativa não participa');
select pg_temp.confere(not premiado_participa('user_prAdmin'),'administrador não participa');
select pg_temp.confere(not premiado_participa('user_prBloq'),'conta bloqueada não participa');
select pg_temp.confere(not premiado_participa('user_prLixo'),'conta na lixeira não participa');
insert into contas_revogadas (usuario_id) values ('user_prA');
select pg_temp.confere(not premiado_participa('user_prA') and premiado_dar_numeros('user_prA','captura','revogada',1)='{}','conta revogada não participa nem recebe');
delete from contas_revogadas where usuario_id='user_prA';
select pg_temp.confere(premiado_participa('user_prNinguem') = false and premiado_participa(null) = false,'conta que não existe não participa');
select pg_temp.confere(premiado_dar_numeros('user_prSemZap','captura','t1',1) = '{}','sem WhatsApp não recebe');
select pg_temp.confere(premiado_dar_numeros('user_prEquipe','captura','t1',1) = '{}','equipe não recebe');

-- 6. Entrega: quantidade certa, 5 dígitos, no período da hora pedida; mesma origem não repete
select pg_temp.confere(cardinality(premiado_dar_numeros('user_prA','anuncio','a1',5)) = 5,'dá cinco');
select pg_temp.confere((select count(distinct numero)=5 and bool_and(numero ~ '^[0-9]{5}$' and estado='valendo') and array_agg(ordem order by ordem)='{1,2,3,4,5}'
  and bool_and(edicao_id=(premiado_edicao_atual(:'reg')).id) from premiado_numeros where usuario_id='user_prA'),'cinco números diferentes no período atual');
select pg_temp.confere(premiado_dar_numeros('user_prA','anuncio','a1',5) = '{}','mesma origem não repete');
select pg_temp.confere(premiado_dar_numeros('user_prA','anuncio','a1',5,'valendo',now()+interval '2 months') = '{}','mesma origem não repete em outro período');
select pg_temp.confere(premiado_dar_numeros('user_prA','anuncio','zero',0) = '{}','quantidade zero não dá nada');
select pg_temp.confere(cardinality(premiado_dar_numeros('user_prB','indicou','i1',2,'em_analise')) = 2,'dá dois em análise');
select pg_temp.confere((select count(*) from premiado_numeros where usuario_id='user_prB' and estado='em_analise')=2,'número pode nascer em análise');

-- 7. Limite por pessoa, com exceção regional: quem tem 5 recebe só 1; cancelado não conta
insert into configuracoes (chave,microrregiao_id,valor,grupo,publico) values ('premiado.limite_periodo',:'reg','6','premiado',true);
select pg_temp.confere(cardinality(premiado_dar_numeros('user_prA','anuncio','a2',5)) = 1,'limite corta o excedente');
select pg_temp.confere(premiado_dar_numeros('user_prA','anuncio','a3',5) = '{}','limite cheio não dá mais');
update premiado_numeros set estado='cancelado' where usuario_id='user_prA' and origem='a1' and ordem<=2;
select pg_temp.confere(cardinality(premiado_dar_numeros('user_prA','anuncio','a4',5)) = 2,'número cancelado abre espaço no limite');
-- Trocar de região não zera o limite do período
insert into configuracoes (chave,microrregiao_id,valor,grupo,publico) values
 ('premiado.ligado',:'outra','true','premiado',true),('premiado.limite_periodo',:'outra','7','premiado',true);
update perfis set microrregiao_id=:'outra', cidade=null where id='user_prA';
select pg_temp.confere(cardinality(premiado_dar_numeros('user_prA','anuncio','a5',5)) = 1,'limite conta os números das outras regiões no mesmo período');
update perfis set microrregiao_id=:'reg', cidade='Corrente' where id='user_prA';
delete from configuracoes where chave='premiado.limite_periodo' and microrregiao_id is not null;

-- 7b. Ajuste estragado no banco: quantidade não dá nada; régua volta ao padrão de quem pergunta, nunca a zero
select pg_temp.confere(premiado_config_inteiro('premiado.loja_anuncios_minimo',:'reg',9)=3 and premiado_config_inteiro('premiado.numeros_loja',:'reg')=5,'valor bom vale, com ou sem padrão');
select pg_temp.confere(premiado_config_inteiro('premiado.nao_existe',:'reg',7)=7 and premiado_config_inteiro('premiado.nao_existe',:'reg')=0,'ajuste ausente usa o padrão');
select pg_temp.confere(premiado_config_inteiro('premiado.limite_periodo',:'reg',7)=0,'zero gravado de propósito continua zero');
insert into configuracoes (chave,microrregiao_id,valor,grupo,publico)
 select c, :'reg', 'null', 'premiado', true from unnest(array['premiado.numeros_loja','premiado.loja_anuncios_minimo']) c;
create function pg_temp.estragado(p_valor jsonb) returns boolean language plpgsql as $$
declare r uuid := (select id from microrregioes where slug='corrente-pi');
begin
  update configuracoes set valor=p_valor where chave in ('premiado.numeros_loja','premiado.loja_anuncios_minimo') and microrregiao_id=r;
  return premiado_config_inteiro('premiado.numeros_loja',r)=0 and premiado_config_inteiro('premiado.loja_anuncios_minimo',r,3)=3;
end $$;
select pg_temp.confere(pg_temp.estragado(v), 'valor estragado: '||v::text) from unnest(array['null','"abc"','"NaN"','-1','0.5','[3]','{"a":3}','true']::jsonb[]) v;
delete from configuracoes where chave in ('premiado.numeros_loja','premiado.loja_anuncios_minimo') and microrregiao_id is not null;

-- 8. Esgotado: só um número livre (00000). Entrega o último, não repete e avisa cada administrador uma vez
insert into premiado_numeros (edicao_id,numero,acao,origem,ordem)
 select (select id from premiado_edicao_atual(:'reg','2027-08-20 12:00-03')), lpad(g::text,5,'0'),'captura','cheio',g from generate_series(1,99999) g;
select pg_temp.confere(premiado_dar_numeros('user_prB','captura','t2',2,'valendo','2027-08-20 12:00-03') = '{00000}','entrega só o último livre, sem repetir');
select pg_temp.confere(premiado_dar_numeros('user_prA','captura','t3',1,'valendo','2027-08-20 12:00-03') = '{}','sem número livre devolve vazio');
select pg_temp.confere((select count(*) from notificacoes where usuario_id='user_prAdmin' and chave='premiado:esgotado:'||(premiado_edicao_atual(:'reg','2027-08-20 12:00-03')).id)=1,'administrador avisado uma vez');
select pg_temp.confere((select count(*) from notificacoes where usuario_id in ('user_prA','user_prB') and chave like 'premiado:esgotado:%')=0,'quem não é administrador não recebe o aviso');
select pg_temp.recusa(format($q$insert into premiado_numeros (edicao_id,numero,acao,origem,ordem) values (%L,'00000','captura','repetido',1)$q$,(premiado_edicao_atual(:'reg','2027-08-20 12:00-03')).id),'23505','numero');

-- 9. Pessoa logada: lê só os próprios números, não grava e não chama as funções internas
select count(*) as meus from premiado_numeros where usuario_id='user_prA' \gset
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='user_prA';
select pg_temp.confere((select count(*)=:meus and bool_and(usuario_id='user_prA') from premiado_numeros),'lê só os próprios números');
select pg_temp.recusa($q$select motivo from premiado_numeros$q$,'42501','permission denied');
select pg_temp.recusa($q$insert into premiado_numeros (edicao_id,numero,usuario_id,acao,origem) values (gen_random_uuid(),'12345','user_prA','captura','x')$q$,'42501','permission denied');
select pg_temp.recusa($q$update premiado_numeros set numero='12345'$q$,'42501','permission denied');
select pg_temp.recusa($q$delete from premiado_numeros$q$,'42501','permission denied');
select pg_temp.recusa($q$select id from premiado_edicoes$q$,'42501','permission denied');
select pg_temp.recusa($q$update premiado_edicoes set premio_titulo='x'$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_dar_numeros('user_prA','captura','x',1)$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_edicao_atual(gen_random_uuid())$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_participa('user_prB')$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_ligado(gen_random_uuid())$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_config_inteiro('premiado.indicacoes_dia_alerta',null,0)$q$,'42501','permission denied');
-- A régua antifraude: quem não é administrador recebe só o padrão que mandou
select pg_temp.confere(config_publica('premiado.indicacoes_dia_alerta',:'reg','99')='99' and config_publica('premiado.indicacoes_dia_alerta') is null,'pessoa logada não lê a régua antifraude');
select pg_temp.confere((select count(*) from configuracoes where chave='premiado.indicacoes_dia_alerta')=0,'nem direto na tabela');
select pg_temp.confere(config_publica('premiado.numeros_captura',:'reg','99')='1','ajuste público segue visível');
-- O administrador lê e grava no painel
set local request.jwt.claim.sub='user_prAdmin';
select pg_temp.confere(config_publica('premiado.indicacoes_dia_alerta',:'reg','99')='10','administrador lê a régua antifraude');
update configuracoes set valor='12' where chave='premiado.indicacoes_dia_alerta' and microrregiao_id is null;
select pg_temp.confere((select valor='12' and not publico from configuracoes where chave='premiado.indicacoes_dia_alerta'),'administrador grava a régua, que segue privada');
reset role;

-- 10. Visitante: só o resumo, com o prêmio e o último resultado; foto do ganhador só com autorização
insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo) values
 ('user_prB',:'reg','pr-loja-teste','Loja do prêmio teste','Corrente','5589999940002','loja') returning id as loja \gset
select id as atual from premiado_edicao_atual(:'reg') \gset
update premiado_edicoes set premio_titulo='Ventilador de teste',premio_texto='De mesa',premio_loja_id=:'loja' where id=:'atual';
insert into premiado_edicoes (microrregiao_id,sabado,abre_em,fecha_em,status,concurso,extracao_em,numero_loteria,numero_ganhador,ganhador_id,ganhador_nome,ganhador_cidade,foto_ganhador_url)
 values (:'reg','2020-02-01','2020-01-04 00:00-03','2020-02-01 00:00-03','confirmada',1,'2020-02-01','33701','33700','user_prA','Pessoa A de teste','Corrente','https://exemplo.test/foto.webp');
set local role anon;
set local request.jwt.claim.role='anon';
set local request.jwt.claim.sub='';
select pg_temp.recusa($q$select numero from premiado_numeros$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_dar_numeros('user_prA','captura','x',1)$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_ligado(gen_random_uuid())$q$,'42501','permission denied');
select pg_temp.recusa($q$select premiado_config_inteiro('premiado.indicacoes_dia_alerta',null,0)$q$,'42501','permission denied');
select pg_temp.confere(config_publica('premiado.indicacoes_dia_alerta',:'reg','99')='99' and config_publica('premiado.indicacoes_dia_alerta') is null,'visitante não lê a régua antifraude');
select pg_temp.confere((select count(*) from configuracoes where chave='premiado.indicacoes_dia_alerta')=0,'visitante não lê a régua na tabela');
select pg_temp.confere((r->>'ligado')::boolean and (r->>'fecha_em')::timestamptz > now()
  and r->'premio' = '{"titulo":"Ventilador de teste","texto":"De mesa","foto_url":null,"loja":{"nome":"Loja do prêmio teste","slug":"pr-loja-teste"}}'::jsonb
  and r->'ultimo' = '{"sabado":"2020-02-01","status":"confirmada","extracao_em":"2020-02-01","numero_loteria":"33701","numero_ganhador":"33700","nome":"Pessoa","cidade":"Corrente","foto_url":null,"vizinhos":null}'::jsonb and r->'esperando'='null',
  'resumo público: '||r::text) from premiado_resumo(:'reg') r;
reset role;
update premiado_edicoes set foto_autorizada=true where microrregiao_id=:'reg' and sabado='2020-02-01';
select pg_temp.confere(premiado_resumo(:'reg')#>>'{ultimo,foto_url}'='https://exemplo.test/foto.webp','foto autorizada aparece');
rollback;

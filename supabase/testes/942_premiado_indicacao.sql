\set ON_ERROR_STOP on
\set QUIET on
-- Mercado Premiado, indicação: código, registro, crédito na confirmação do WhatsApp, suspeitos e decisão do painel.
-- Tudo roda numa transação só, em que now() não anda: por isso as contas nascem com clock_timestamp().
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
create or replace function pg_temp.conta(p_id text, p_zap text default null, p_criado timestamptz default clock_timestamp(), p_regiao text default 'corrente-pi') returns void language sql as $$
  insert into perfis (id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,criado_em)
  select p_id,m.id,'Pessoa '||p_id,'Corrente',p_zap,case when p_zap is not null then clock_timestamp() end,p_criado from microrregioes m where m.slug=p_regiao $$;
create or replace function pg_temp.confirma(p_id text, p_zap text) returns void language sql as $$
  update perfis set whatsapp=p_zap,whatsapp_verificado_em=clock_timestamp(),whatsapp_origem='evolution' where id=p_id $$;
-- O caminho do site: grava o aparelho (só se ainda não houver um) e depois pede o código
create or replace function pg_temp.codigo(p_pessoa text) returns text language plpgsql as $$
begin
  if not exists(select 1 from premiado_codigos where usuario_id=p_pessoa and aparelho is not null) then perform premiado_marcar_origem(p_pessoa,'aparelho-de-'||p_pessoa,null); end if;
  return pg_temp.como(p_pessoa,'select premiado_meu_codigo()');
end $$;
-- Quando o número foi visto pela primeira vez; nulo se não está guardado
create or replace function pg_temp.visto(p_zap text) returns timestamptz language sql as $$ select visto_em from premiado_telefones where resumo=encode(sha256(p_zap::bytea),'hex') $$;
-- O administrador logado muda o ajuste de ligar, como o painel faz. Região nula é o valor geral.
create or replace function pg_temp.painel_liga(p_regiao uuid, p_valor text) returns void language sql as $$
  select pg_temp.como('user_piAdmin',format('update configuracoes set valor=%L where chave=''premiado.ligado'' and microrregiao_id is not distinct from %L returning 1',p_valor,p_regiao)) $$;
create or replace function pg_temp.indica(p_quem text, p_amigo text, p_aparelho text default null, p_ip inet default null) returns text language plpgsql as $$
declare c text := pg_temp.codigo(p_quem);
begin return premiado_registrar_indicacao(p_amigo,c,p_aparelho,p_ip); end $$;
create or replace function pg_temp.situacao(p_amigo text) returns text language sql as $$
  select estado||coalesce(':'||motivo,'') from premiado_indicacoes where indicado_id=p_amigo $$;
create or replace function pg_temp.suspeitas(p_amigo text) returns text language sql as $$ select array_to_string(suspeitas,',') from premiado_indicacoes where indicado_id=p_amigo $$;
-- Números de uma indicação, de quem quer que sejam
create or replace function pg_temp.dados(p_amigo text, p_onde text) returns integer language plpgsql as $$
declare n integer;
begin execute format('select count(*) from premiado_numeros n join premiado_edicoes e on e.id=n.edicao_id where n.origem=%L and %s',pg_temp.ind(p_amigo),p_onde) into n; return n; end $$;
create or replace function pg_temp.ind(p_amigo text) returns uuid language sql as $$ select id from premiado_indicacoes where indicado_id=p_amigo $$;
create or replace function pg_temp.tem(p_pessoa text, p_acao text, p_estado text default 'valendo') returns integer language sql as $$
  select count(*)::integer from premiado_numeros where usuario_id=p_pessoa and acao=p_acao and estado=p_estado $$;
-- A resposta da decisão: estado e quantos números valendo cada um tem por ela
create or replace function pg_temp.decisao(p_amigo text, p_aprovar boolean, p_motivo text default null) returns jsonb language sql as $$
  select pg_temp.como('user_piAdmin',format('select admin_premiado_decidir(%L,%L,%L)',pg_temp.ind(p_amigo),p_aprovar,p_motivo))::jsonb $$;
create or replace function pg_temp.decide(p_amigo text, p_aprovar boolean, p_motivo text default null) returns text language sql as $$
  select pg_temp.decisao(p_amigo,p_aprovar,p_motivo)->>'estado' $$;
create or replace function pg_temp.zap_usado(p_zap text) returns boolean language sql as $$
  select exists(select 1 from premiado_telefones where resumo=encode(sha256(p_zap::bytea),'hex') and usado_em is not null) $$;
create or replace function pg_temp.recusa_decisao(p_amigo text, p_aprovar boolean, codigo text, trecho text) returns void language sql as $$
  select pg_temp.recusa(format('select pg_temp.decide(%L,%L)',p_amigo,p_aprovar),codigo,trecho) $$;
create or replace function pg_temp.pagina(p_regiao uuid, p_estado text, p_pagina integer default 1) returns jsonb language sql as $$
  select pg_temp.como('user_piAdmin',format('select admin_premiado_indicacoes(%L,%L,%s)',p_regiao,p_estado,p_pagina))::jsonb $$;
-- Todas as páginas juntas
create or replace function pg_temp.lista(p_regiao uuid default null, p_estado text default null) returns jsonb language plpgsql as $$
declare r jsonb := '[]'; p jsonb; n integer := 1;
begin
  loop
    p := pg_temp.pagina(p_regiao,p_estado,n);
    exit when jsonb_array_length(p->'itens')=0;
    r := r||(p->'itens'); n := n+1;
  end loop;
  if jsonb_array_length(r)<>(p->>'total')::int then raise exception 'FALHOU: total % e % itens',p->>'total',jsonb_array_length(r); end if;
  return r;
end $$;
-- O mesmo, como a lista do painel mostra depois de recarregar
create or replace function pg_temp.na_lista(p_amigo text) returns jsonb language sql as $$
  select jsonb_build_object('estado',x->'estado','numeros_indicador',x->'numeros_indicador','numeros_indicado',x->'numeros_indicado')
    from jsonb_array_elements(pg_temp.lista()) x where x->>'id'=pg_temp.ind(p_amigo)::text $$;
create or replace function pg_temp.resumo(p_regiao uuid, p_edicao uuid default null) returns jsonb language sql as $$
  select pg_temp.como('user_piAdmin',format('select admin_premiado_resumo(%L,%L)',p_regiao,p_edicao))::jsonb $$;
create or replace function pg_temp.sabado() returns date language sql as $$ select sabado from premiado_calendario(now()) $$;
create or replace function pg_temp.premio(p_regiao uuid, p_sabado date, p_titulo text, p_texto text default null, p_foto text default null, p_loja uuid default null) returns text language sql as $$
  select pg_temp.como('user_piAdmin',format('select admin_premiado_salvar_premio(%L,%L,%L,%L,%L,%L)',p_regiao,p_sabado,p_titulo,p_texto,p_foto,p_loja)) $$;
create or replace function pg_temp.recusa_premio(p_regiao uuid, p_sabado date, p_titulo text, p_foto text, p_loja uuid, codigo text, trecho text) returns void language sql as $$
  select pg_temp.recusa(format('select pg_temp.premio(%L,%L,%L,null,%L,%L)',p_regiao,p_sabado,p_titulo,p_foto,p_loja),codigo,trecho) $$;

select id as reg from microrregioes where slug='corrente-pi' \gset
insert into microrregioes (slug,nome) values ('premiado-indica','Região de teste da indicação') returning id as outra \gset
select pg_temp.conta('user_pi'||n,'55899999430'||lpad(o::text,2,'0'),now()-interval '40 days')
  from unnest(array['Ana','Bia','Cida','Duda','Eva','Fabi','Gil','Admin','Equipe','Rita','Sol','Téo']) with ordinality x(n,o) where n<>'Téo' \g /dev/null
update perfis set e_admin=true where id='user_piAdmin';
insert into equipe (usuario_id,papel,ativo) values ('user_piEquipe','moderador',true);
select pg_temp.conta('user_piSemZap',null,now()-interval '40 days') \g /dev/null

-- 0. Desligado, nenhum número de WhatsApp é guardado, e uma falha ao guardar não pode virar alerta do Premiado.
-- (automatizados.py confere que a migração também não guardou nada; outros testes já ligaram e desligaram o programa)
delete from premiado_telefones;
create function pg_temp.quebra_tudo() returns trigger language plpgsql as $$ begin raise exception 'falha de teste'; end $$;
create trigger quebra before insert on premiado_telefones for each row execute function pg_temp.quebra_tudo();
select count(*) as falhas from premiado_falhas \gset
select pg_temp.conta('user_piX1') \g /dev/null
select pg_temp.confirma('user_piX1','5589999943101') \g /dev/null
select pg_temp.confere((select count(*)=0 from premiado_telefones),'desligado, nenhum número confirmado é guardado');
select pg_temp.confere((select whatsapp_verificado_em is not null from perfis where id='user_piX1') and (select count(*)=:falhas from premiado_falhas)
  and not exists(select 1 from falhas_sistema where tipo='premiado_numero' and ultima_vez=now()),'desligado, o registro de telefone não gera alerta');
-- Sem a carga, a regra contra repetir número fica furada: se ela falha, ligar também falha, com o motivo
select pg_temp.recusa($q$select pg_temp.ajuste('ligado','true')$q$,'P0001','O Mercado Premiado não foi ligado') \g /dev/null
select pg_temp.recusa(format('insert into configuracoes (chave,microrregiao_id,valor,grupo,publico) values (''premiado.ligado'',%L,''true'',''premiado'',true)',:'outra'),'P0001','O Mercado Premiado não foi ligado') \g /dev/null
select pg_temp.confere(not exists(select 1 from configuracoes where chave='premiado.ligado' and valor='true'),'a carga falhou: continua desligado');
-- Outros ajustes e a exceção desligada não carregam nada
select pg_temp.ajuste('limite_periodo','0') \g /dev/null
insert into configuracoes (chave,microrregiao_id,valor,grupo,publico) values ('premiado.ligado',:'outra','false','premiado',true);
drop trigger quebra on premiado_telefones;
select pg_temp.confere((select count(*)=0 from premiado_telefones),'exceção desligada não carrega');

-- 0b. Ligar guarda, sozinho, os já confirmados, com a data da confirmação (três contas criadas antes da migração em
-- automatizados.py: confirmada, digitada sem confirmar e confirmada um instante antes de o perfil nascer).
-- Cada caminho: valor geral, exceção criada, exceção mudada e exceção desligada apagada com o geral ligado
savepoint caminhos;
update configuracoes set valor='true' where chave='premiado.ligado' and microrregiao_id=:'outra';
select pg_temp.confere(pg_temp.visto('5589999942901')=timestamptz '2026-03-04 05:06:07-03','exceção mudada para ligada carrega tudo, de todas as regiões');
select pg_temp.conta('user_piX1b'), pg_temp.confirma('user_piX1b','5589999943109') \g /dev/null
select pg_temp.confere(pg_temp.visto('5589999943109') is not null,'ligado em uma região só: número confirmado em qualquer região é guardado');
rollback to caminhos;
delete from configuracoes where chave='premiado.ligado' and microrregiao_id=:'outra';
select pg_temp.confere((select count(*)=0 from premiado_telefones),'apagar a exceção com o geral desligado não carrega');
insert into configuracoes (chave,microrregiao_id,valor,grupo,publico) values ('premiado.ligado',:'outra','true','premiado',true);
select pg_temp.confere(pg_temp.visto('5589999942901')=timestamptz '2026-03-04 05:06:07-03','exceção ligada criada carrega');
rollback to caminhos;
select pg_temp.painel_liga(null,'true') \g /dev/null
select pg_temp.confere(pg_temp.visto('5589999942901') is not null,'o painel liga o geral: carrega');
delete from premiado_telefones;
delete from configuracoes where chave='premiado.ligado' and microrregiao_id=:'outra';
select pg_temp.confere(pg_temp.visto('5589999942901') is not null,'apagar a exceção desligada com o geral ligado liga a região: carrega');
rollback to caminhos;
delete from configuracoes where chave='premiado.ligado' and microrregiao_id=:'outra';

-- 0c. Ligar, desligar e ligar de novo: a data mais antiga fica, e o que foi confirmado no meio entra
savepoint vai_e_volta;
select pg_temp.painel_liga(null,'true') \g /dev/null
select pg_temp.conta('user_piY1','5589999943171',now()-interval '20 days'), pg_temp.conta('user_piY2','5589999943172',now()-interval '20 days') \g /dev/null
update premiado_telefones set visto_em='2026-01-02 03:04-03',usado_em='2026-01-03 03:04-03' where resumo=encode(sha256('5589999943171'),'hex');
select pg_temp.visto('5589999943172') as y2 \gset
delete from perfis where id='user_piY2';
select pg_temp.painel_liga(null,'false'), count(*) as guardados from premiado_telefones \gset
select pg_temp.confere((select count(*)=:guardados and count(*)>0 from premiado_telefones),'desligar não apaga nada');
select pg_temp.conta('user_piY2b'), pg_temp.conta('user_piY3'), pg_temp.confirma('user_piY2b','5589999943172'), pg_temp.confirma('user_piY3','558999943173') \g /dev/null
select pg_temp.confere((select count(*)=:guardados from premiado_telefones),'desligado de novo: nada novo é guardado');
select pg_temp.painel_liga(null,'true') \g /dev/null
select pg_temp.confere(pg_temp.visto('5589999943171')='2026-01-02 03:04-03' and (select usado_em='2026-01-03 03:04-03' from premiado_telefones where resumo=encode(sha256('5589999943171'),'hex')) and pg_temp.visto('5589999943172')=:'y2','ligar de novo mantém a data mais antiga e o uso');
select pg_temp.confere(pg_temp.visto('5589999943173')=(select whatsapp_verificado_em from perfis where id='user_piY3') and (select count(*)=:guardados+1 from premiado_telefones),'confirmado com o programa desligado entra ao ligar, na forma única do número');
-- A conta apagada com o programa ligado e refeita com ele desligado continua sem render; a de número novo rende
select pg_temp.confere(pg_temp.indica('user_piGil','user_piY2b')='registrada' and pg_temp.situacao('user_piY2b')='recusada:whatsapp_repetido','apagada e refeita no meio: recusada');
select pg_temp.confere(pg_temp.indica('user_piGil','user_piY3')='registrada' and pg_temp.situacao('user_piY3')='valendo','a primeira confirmação do amigo, feita com o programa desligado, não recusa ele mesmo');
rollback to vai_e_volta;
-- A data guardada depois de uma falha no registro volta a ser a da confirmação
select pg_temp.ajuste('ligado','true') \g /dev/null
update premiado_telefones set visto_em=now() where resumo=encode(sha256('5589999942901'),'hex');
select pg_temp.ajuste('ligado','false'), pg_temp.ajuste('ligado','true') \g /dev/null
select pg_temp.confere((select count(*)=1 from premiado_telefones t, perfis p where p.id='user_pre942a' and t.visto_em=p.whatsapp_verificado_em and t.visto_em=timestamptz '2026-03-04 05:06:07-03' and t.usado_em is null),'número confirmado antes ficou registrado com a data dele');
select pg_temp.confere((select count(*)=2 from premiado_telefones where visto_em<'2026-06-01'),'número digitado sem confirmar não foi registrado');
select pg_temp.confere((select count(*)=1 from premiado_telefones where visto_em=timestamptz '2026-03-04 06:00-03'),'confirmado um instante antes do perfil: a conta não é estranha ao próprio número');

select pg_temp.confere(pg_temp.visto('5589999943101')=(select whatsapp_verificado_em from perfis where id='user_piX1'),'só o resumo do número, com a data da confirmação');
select pg_temp.ajuste('ligado','false') \g /dev/null

-- 1. Desligado: nenhum código, clique ou indicação
select pg_temp.confere(pg_temp.codigo('user_piAna') is null and (select count(*)=0 from premiado_codigos),'desligado não cria código');
select pg_temp.confere(not premiado_contar_clique('ABCDEFG'),'desligado não conta clique');
select pg_temp.confere(premiado_registrar_indicacao('user_piX1','ABCDEFG',null,null)='desligado','desligado não registra');
select pg_temp.ajuste('ligado','true') \g /dev/null

-- 2. Código: 7 letras e números fáceis de ler, sempre o mesmo, um por pessoa
-- Chamado direto, sem o site gravar o aparelho antes, não sai: a pessoa fugiria da comparação com o amigo
select pg_temp.confere(pg_temp.como('user_piAna','select premiado_meu_codigo()') is null and (select count(*)=0 from premiado_codigos),'sem aparelho gravado não há código');
select premiado_marcar_origem('user_piAna',null,'203.0.113.20') \g /dev/null
select pg_temp.confere(pg_temp.como('user_piAna','select premiado_meu_codigo()') is null,'só com a internet também não');
select pg_temp.codigo('user_piAna') as ana, pg_temp.codigo('user_piBia') as bia \gset
select pg_temp.confere(:'ana' ~ '^[A-HJ-NP-Z2-9]{7}$' and :'ana'<>:'bia' and pg_temp.codigo('user_piAna')=:'ana' and (select count(*)=2 from premiado_codigos),'um código por pessoa');
select pg_temp.confere(pg_temp.codigo('user_piSemZap') is null and pg_temp.codigo('user_piEquipe') is null and pg_temp.codigo('user_piAdmin') is null,'quem não participa não recebe link: perderia os números dos amigos');
select pg_temp.confere(premiado_contar_clique(:'ana') and premiado_contar_clique(lower(:'ana')) and not premiado_contar_clique('ZZZZZZZ') and not premiado_contar_clique(null),'clique conta, código estranho não');
select pg_temp.confere((select cliques=2 from premiado_codigos where usuario_id='user_piAna') and (select cliques=0 from premiado_codigos where usuario_id='user_piBia'),'dois cliques no código certo');
select pg_temp.confere((select cliques=2 from premiado_edicoes where microrregiao_id=:'reg' and sabado=pg_temp.sabado()) and (pg_temp.resumo(:'reg')->>'cliques')::int=2,'os toques contam no período da região de quem indicou');

-- 3. Registro: cada resposta
select pg_temp.conta('user_piX2'), pg_temp.conta('user_piVelha',null,now()-interval '25 hours'), pg_temp.conta('user_piQuase',null,now()-interval '23 hours 59 minutes') \g /dev/null
select pg_temp.confere(premiado_registrar_indicacao('user_piX2','ZZZZZZZ',null,null)='invalida' and premiado_registrar_indicacao('user_piX2',null,null,null)='invalida'
  and premiado_registrar_indicacao('user_piNaoExiste',:'ana',null,null)='invalida' and premiado_registrar_indicacao(null,:'ana',null,null)='invalida','código ou conta que não existe');
select pg_temp.conta('user_piNova','5589999943102') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piNova','user_piNova')='propria','indicar a si mesmo');
select pg_temp.confere(pg_temp.indica('user_piAna','user_piVelha')='conta_antiga' and pg_temp.situacao('user_piVelha') is null,'conta de 25 horas');
select pg_temp.confere(pg_temp.indica('user_piAna','user_piQuase')='registrada','conta de 23h59 ainda é nova');
select pg_temp.confere(premiado_registrar_indicacao('user_piX2',' '||lower(:'ana')||' ',null,null)='registrada' and pg_temp.situacao('user_piX2')='aguardando_whatsapp','registrada, esperando o WhatsApp');
select pg_temp.confere(pg_temp.indica('user_piBia','user_piX2')='ja_tinha' and (select indicador_id='user_piAna' from premiado_indicacoes where indicado_id='user_piX2'),'uma indicação por pessoa: vale a primeira');
select pg_temp.confere((select count(*)=0 from premiado_numeros),'registrar sem WhatsApp não dá número');

-- 4. Confirmar o WhatsApp, pela função do site, dá 5 para quem indicou e 2 para o amigo
insert into whatsapp_desafios (id,usuario_id,numero,resumo,envio) values ('94200000-0000-4000-a000-000000000001','user_piX2','5589999943103',repeat('a',64),'enviado');
select pg_temp.confere(confirmar_codigo_whatsapp('user_piX2','94200000-0000-4000-a000-000000000001',repeat('a',64))='confirmado','confirmou');
select pg_temp.confere(pg_temp.tem('user_piAna','indicou')=5 and pg_temp.tem('user_piX2','indicado')=2 and pg_temp.situacao('user_piX2')='valendo','5 e 2');
select pg_temp.confere((select confirmado_em is not null and suspeitas='{}' from premiado_indicacoes where indicado_id='user_piX2')
  and (select usado_em is not null from premiado_telefones where resumo=encode(sha256('5589999943103'),'hex')),'marcou a confirmação e o número como usado');
-- Trocar de WhatsApp, tirar e confirmar de novo não dá outra vez; registrar de novo também não
select pg_temp.confirma('user_piX2','5589999943104') \g /dev/null
update perfis set whatsapp=null,whatsapp_verificado_em=null where id='user_piX2';
select pg_temp.confirma('user_piX2','5589999943103') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piAna','user_piX2')='ja_tinha' and pg_temp.tem('user_piAna','indicou')=5 and pg_temp.tem('user_piX2','indicado')=2,'trocar de WhatsApp não dá de novo');

-- 5. Quem confirma antes de a indicação ser registrada ganha; perfil que já nasce confirmado também
select pg_temp.conta('user_piX3') \g /dev/null
select pg_temp.confirma('user_piX3','5589999943105') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piBia','user_piX3')='registrada' and pg_temp.situacao('user_piX3')='valendo' and pg_temp.tem('user_piBia','indicou')=5 and pg_temp.tem('user_piX3','indicado')=2,'confirmou antes do registro');
-- O site grava a hora do servidor dele, um pouco antes de o perfil nascer no banco
insert into perfis (id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,criado_em) values ('user_piX4',:'reg','Nasce confirmada','5589999943106',now()-interval '1 minute',now());
select pg_temp.confere(pg_temp.indica('user_piBia','user_piX4')='registrada' and pg_temp.situacao('user_piX4')='valendo' and pg_temp.tem('user_piBia','indicou')=10,'nasce confirmada: o próprio número não a recusa');

-- 6. Conta apagada e refeita com o mesmo número
delete from perfis where id='user_piX3';
select pg_temp.confere((select indicado_id is null and indicador_id='user_piBia' and estado='valendo' from premiado_indicacoes where indicador_id='user_piBia' order by indicado_id nulls first limit 1)
  and pg_temp.tem('user_piBia','indicou')=10,'apagar a conta do amigo não tira de quem indicou');
select pg_temp.conta('user_piX3b') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piCida','user_piX3b')='registrada','refeita: registra');
select pg_temp.confirma('user_piX3b','5589999943105') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piX3b')='recusada:whatsapp_repetido' and pg_temp.tem('user_piCida','indicou')=0 and pg_temp.tem('user_piX3b','indicado')=0,'refeita com o número que já rendeu: recusada');
-- Recusada é para sempre, mesmo com outro número
select pg_temp.confirma('user_piX3b','5589999943107') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piX3b')='recusada:whatsapp_repetido' and pg_temp.tem('user_piCida','indicou')=0,'recusada não volta com outro número');
-- A conta antiga nunca veio de indicação: o número já era dela
select pg_temp.conta('user_piX5','5589999943108',now()-interval '10 days') \g /dev/null
delete from perfis where id='user_piX5';
select pg_temp.conta('user_piX5b') \g /dev/null
select pg_temp.confirma('user_piX5b','5589999943108') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piCida','user_piX5b')='registrada' and pg_temp.situacao('user_piX5b')='recusada:whatsapp_repetido','refeita sem ter vindo de indicação: recusada');
-- Conta apagada depois que o programa foi ligado: o registro feito ao ligar vale
delete from perfis where id='user_pre942a';
select pg_temp.conta('user_piX6') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piCida','user_piX6')='registrada','registra');
select pg_temp.confirma('user_piX6','5589999942901') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piX6')='recusada:whatsapp_repetido','número confirmado antes do programa: recusada');
-- O mesmo celular escrito sem o 9 é o mesmo número
select pg_temp.conta('user_piX7') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piCida','user_piX7')='registrada','registra');
select pg_temp.confirma('user_piX7','558999943103') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piX7')='recusada:whatsapp_repetido' and (select count(*)=0 from premiado_telefones where resumo=encode(sha256('558999943103'),'hex')),'sem o 9 é o mesmo número');

-- 7. Um número passado por três contas criadas antes de ele aparecer rende uma vez só
select pg_temp.conta('user_piR1'), pg_temp.conta('user_piR2'), pg_temp.conta('user_piR3') \g /dev/null
select pg_temp.indica('user_piDuda','user_piR1'), pg_temp.indica('user_piDuda','user_piR2'), pg_temp.indica('user_piDuda','user_piR3') \g /dev/null
select pg_temp.confirma('user_piR1','5589999943110') \g /dev/null
update perfis set whatsapp=null,whatsapp_verificado_em=null where id='user_piR1';
select pg_temp.confirma('user_piR2','5589999943110') \g /dev/null
select pg_temp.confirma('user_piR2','5589999943111') \g /dev/null
select pg_temp.confirma('user_piR3','5589999943110') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piR1')='valendo' and pg_temp.situacao('user_piR2')='recusada:whatsapp_repetido' and pg_temp.situacao('user_piR3')='recusada:whatsapp_repetido'
  and pg_temp.tem('user_piDuda','indicou')=5,'rodízio de um número: rende uma vez');
-- Nem passando primeiro pela conta de quem indica
select pg_temp.confirma('user_piDuda','5589999943112') \g /dev/null
select pg_temp.confirma('user_piDuda','5589999943004') \g /dev/null
select pg_temp.conta('user_piR4') \g /dev/null
select pg_temp.indica('user_piDuda','user_piR4') \g /dev/null
select pg_temp.confirma('user_piR4','5589999943112') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piR4')='recusada:whatsapp_repetido' and pg_temp.tem('user_piDuda','indicou')=5,'número que já foi de quem indicou: recusada');
-- Duas contas novas não podem indicar uma à outra: quem indica tem de ser mais antigo que o amigo
select pg_temp.conta('user_piV1','5589999943113') \g /dev/null
select pg_temp.conta('user_piV2','5589999943114') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piV1','user_piV2')='registrada' and pg_temp.indica('user_piV2','user_piV1')='conta_antiga' and pg_temp.tem('user_piV2','indicou')=0 and pg_temp.tem('user_piV1','indicado')=0,'indicação de volta não vale');

-- 8. Suspeitas: aparelho e internet de quem indicou
select pg_temp.codigo('user_piEva') as eva \gset
select premiado_marcar_origem('user_piEva','aparelho-eva','203.0.113.7') \g /dev/null
select premiado_marcar_origem('user_piEva',null,null) \g /dev/null
select pg_temp.confere((select aparelho='aparelho-eva' and ip='203.0.113.7' and codigo=:'eva' from premiado_codigos where usuario_id='user_piEva'),'marcar sem dado não apaga o que havia');
select pg_temp.conta('user_piS'||n) from generate_series(1,9) n \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piEva','user_piS1','aparelho-eva','198.51.100.1')='registrada' and pg_temp.suspeitas('user_piS1')='mesmo_aparelho' and pg_temp.situacao('user_piS1')='aguardando_whatsapp','mesmo aparelho');
select pg_temp.confere(pg_temp.indica('user_piEva','user_piS2','outro','203.0.113.7')='registrada' and pg_temp.suspeitas('user_piS2')='mesma_internet','mesma internet');
update perfis set criado_ip='192.0.2.55' where id='user_piEva';
select pg_temp.confere(pg_temp.indica('user_piEva','user_piS3','outro','192.0.2.55')='registrada' and pg_temp.suspeitas('user_piS3')='mesma_internet','internet do cadastro de quem indicou');
-- Sem dado de um lado ou dos dois, nunca é suspeito
select pg_temp.codigo('user_piRita') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piRita','user_piS4',null,null)='registrada' and pg_temp.indica('user_piRita','user_piS5','x','203.0.113.7')='registrada' and pg_temp.indica('user_piEva','user_piS6',null,null)='registrada'
  and pg_temp.suspeitas('user_piS4')='' and pg_temp.suspeitas('user_piS5')='' and pg_temp.suspeitas('user_piS6')='','sem dado não é suspeito');
update premiado_codigos set aparelho='' where usuario_id='user_piRita';
select pg_temp.confere(pg_temp.indica('user_piRita','user_piS7','','203.0.113.8')='registrada' and pg_temp.suspeitas('user_piS7')='','aparelho vazio não é igual a vazio');
-- IPv6: a mesma casa muda o final do endereço; vale o começo (/64)
select premiado_marcar_origem('user_piRita',null,'2001:db8:1:2::aaaa') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piRita','user_piS8',null,'2001:db8:1:2:9:9:9:9')='registrada' and pg_temp.indica('user_piRita','user_piS9',null,'2001:db8:1:3::aaaa')='registrada'
  and pg_temp.suspeitas('user_piS8')='mesma_internet' and pg_temp.suspeitas('user_piS9')='','mesma rede em IPv6');
-- Confirmou: os números dos dois ficam em análise
select pg_temp.confirma('user_piS1','5589999943121'), pg_temp.confirma('user_piS2','5589999943122'), pg_temp.confirma('user_piS3','5589999943123'), pg_temp.confirma('user_piS6','5589999943126') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piS1')='em_analise' and pg_temp.tem('user_piS1','indicado','em_analise')=2 and pg_temp.tem('user_piS1','indicado')=0
  and pg_temp.tem('user_piEva','indicou','em_analise')=15 and pg_temp.tem('user_piEva','indicou')=5 and pg_temp.situacao('user_piS6')='valendo','suspeitas em análise, a limpa valendo');

-- 9. Muitas no dia: acima do limite do painel, a seguinte vai para análise
select pg_temp.ajuste('indicacoes_dia_alerta','2') \g /dev/null
select pg_temp.conta('user_piM'||n) from generate_series(1,6) n \g /dev/null
select pg_temp.indica('user_piFabi','user_piM'||n) from generate_series(1,6) n \g /dev/null
select pg_temp.confirma('user_piM1','5589999943131'), pg_temp.confirma('user_piM2','5589999943132'), pg_temp.confirma('user_piM3','5589999943133') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piM1')='valendo' and pg_temp.situacao('user_piM2')='valendo' and pg_temp.situacao('user_piM3')='em_analise'
  and (select suspeitas=array['muitas_no_dia'] from premiado_indicacoes where indicado_id='user_piM3'),'a terceira passa de duas');
-- Recusada não conta; dia seguinte começa do zero
update premiado_indicacoes set confirmado_em=confirmado_em-interval '1 day' where indicador_id='user_piFabi' and confirmado_em is not null;
select pg_temp.confirma('user_piM4','5589999943105') \g /dev/null
select pg_temp.confirma('user_piM5','5589999943135'), pg_temp.confirma('user_piM6','5589999943136') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piM4')='recusada:whatsapp_repetido' and pg_temp.situacao('user_piM5')='valendo' and pg_temp.situacao('user_piM6')='valendo','outro dia, e a recusada não conta');
-- Limite estragado no painel vale 10
select pg_temp.ajuste('indicacoes_dia_alerta','"abc"'), pg_temp.conta('user_piM7'), pg_temp.indica('user_piFabi','user_piM7'), pg_temp.confirma('user_piM7','5589999943137') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piM7')='valendo','limite estragado vale 10');
select pg_temp.ajuste('indicacoes_dia_alerta','10') \g /dev/null

-- 10. Decisão no painel
select pg_temp.confere(pg_temp.decide('user_piS1',true)='valendo' and pg_temp.tem('user_piS1','indicado')=2 and pg_temp.tem('user_piEva','indicou')=10 and pg_temp.tem('user_piEva','indicou','em_analise')=10,'aprovar põe os números dos dois para valer');
select pg_temp.confere(pg_temp.decide('user_piS2',false,'  Mesma pessoa  ')='recusada' and pg_temp.situacao('user_piS2')='recusada:Mesma pessoa' and pg_temp.tem('user_piS2','indicado','cancelado')=2 and pg_temp.tem('user_piEva','indicou','cancelado')=5
  and pg_temp.dados('user_piS2','n.motivo=''indicacao_recusada''')=7 and pg_temp.dados('user_piS2','true')=7,'recusar cancela os números dos dois');
select pg_temp.confere((select bool_and(decidido_por='user_piAdmin' and decidido_em is not null) and count(*)=2 from premiado_indicacoes where indicado_id in ('user_piS1','user_piS2')),'guarda quem decidiu e quando');
select pg_temp.confere((select count(*)=2 and bool_and(usuario_id='user_piAdmin' and acao='UPDATE' and dados_antes->>'estado'='em_analise') and bool_or(dados_depois->>'estado'='recusada' and dados_depois->>'motivo'='Mesma pessoa') and bool_or(dados_depois->>'estado'='valendo')
  from logs_atividade where tabela='premiado_indicacoes' and registro_id in (pg_temp.ind('user_piS1')::text,pg_temp.ind('user_piS2')::text)),'decisão no registro de atividade');
select pg_temp.recusa_decisao('user_piS1',false,'22023','já foi decidida'), pg_temp.recusa_decisao('user_piS2',true,'22023','já foi decidida'), pg_temp.recusa_decisao('user_piR2',true,'22023','já foi decidida'), pg_temp.recusa_decisao('user_piQuase',true,'22023','ainda não confirmou') \g /dev/null
select pg_temp.recusa($q$select pg_temp.como('user_piAdmin','select admin_premiado_decidir(gen_random_uuid(),true,null)')$q$,'P0002','não encontrada') \g /dev/null
select pg_temp.recusa($q$select pg_temp.como('user_piAdmin','select admin_premiado_decidir('''||pg_temp.ind('user_piS3')||''',null,null)')$q$,'22023','Escolha') \g /dev/null
-- Recusada no painel: refazer a conta com o mesmo número não rende
delete from perfis where id='user_piS2';
select pg_temp.conta('user_piS2b') \g /dev/null
select pg_temp.indica('user_piBia','user_piS2b'), pg_temp.confirma('user_piS2b','5589999943122') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piS2b')='recusada:whatsapp_repetido','número de indicação recusada não rende de novo');
-- Período fechado: nem aprova, nem recusa; quem ficou em análise não concorre
savepoint fechado;
update premiado_edicoes set sabado='2020-02-01',abre_em='2020-01-04 00:00-03',fecha_em='2020-02-01 00:00-03' where microrregiao_id=:'reg';
select pg_temp.recusa_decisao('user_piS3',true,'55000','Este período já fechou.'), pg_temp.recusa_decisao('user_piS3',false,'55000','Este período já fechou.') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piS3')='em_analise' and pg_temp.tem('user_piS3','indicado','em_analise')=2 and pg_temp.tem('user_piS3','indicado')=0,'continua em análise, fora do sorteio');
select pg_temp.confere((select (x->>'aberta')='false' from jsonb_array_elements(pg_temp.lista()) x where x->>'id'=pg_temp.ind('user_piS3')::text),'a lista diz que não dá mais para decidir');
rollback to fechado;
update premiado_edicoes set status='confirmada' where microrregiao_id=:'reg';
select pg_temp.recusa_decisao('user_piS3',true,'55000','Este período já fechou.') \g /dev/null
rollback to fechado;
-- Lista: o que o painel precisa, sem IP, aparelho, telefone nem ID de conta
select pg_temp.lista(:'reg','em_analise') as l \gset
select pg_temp.confere(jsonb_array_length(:'l'::jsonb)=2 and (select bool_and(x->>'estado'='em_analise') from jsonb_array_elements(:'l'::jsonb) x),'só as em análise: '||:'l');
select pg_temp.confere((select x->>'indicador'='Pessoa user_piEva' and x->>'indicado'='Pessoa user_piS3' and x->'suspeitas'='["mesma_internet"]' and (x->>'numeros_indicador')::int=5 and (x->>'numeros_indicado')::int=2 and (x->>'aberta')::boolean and (x->>'fecha_em')::timestamptz>now()
   and (select array_agg(k order by k)=array['aberta','confirmado_em','criado_em','decidido_em','decidido_por','estado','fecha_em','id','indicado','indicador','motivo','numeros_indicado','numeros_indicador','suspeitas'] from jsonb_object_keys(x) k)
  from jsonb_array_elements(:'l'::jsonb) x where x->>'id'=pg_temp.ind('user_piS3')::text),'campos da lista: '||:'l');
select pg_temp.confere(pg_temp.lista()::text !~ '203\.0|aparelho-|2001:db8|5589999|[0-9a-f]{64}','nada de IP, aparelho, telefone ou resumo');
select pg_temp.confere(jsonb_array_length(pg_temp.lista(:'outra'))=0 and jsonb_array_length(pg_temp.lista())=(select count(*) from premiado_indicacoes),'região e estado vazios trazem tudo');
select pg_temp.confere((select bool_or(x->>'indicado' is null) from jsonb_array_elements(pg_temp.lista(:'reg')) x),'conta apagada continua na lista, sem nome');
select pg_temp.confere((select (x->>'numeros_indicador')::int=0 and (x->>'numeros_indicado')::int=0 from jsonb_array_elements(pg_temp.lista(:'reg','recusada')) x where x->>'motivo'='Mesma pessoa'),'recusada: os números cancelados não contam');
-- 'para_decidir' é em análise com o período aberto. Com o período fechado sai da fila e continua em 'em_analise'
select pg_temp.confere((pg_temp.pagina(:'reg','para_decidir')->>'total')::int=2,'as duas esperam decisão');
savepoint fila;
update premiado_edicoes set sabado='2020-02-01',abre_em='2020-01-04 00:00-03',fecha_em='2020-02-01 00:00-03' where microrregiao_id=:'reg';
select pg_temp.confere((pg_temp.pagina(:'reg','para_decidir')->>'total')::int=0 and (pg_temp.pagina(:'reg','em_analise')->>'total')::int=2,'período fechado: fora da fila, não da lista');
rollback to fila;
-- Páginas de 30, da mais nova para a mais antiga, sem repetir nem pular
insert into premiado_indicacoes (estado,criado_em) select 'aguardando_whatsapp',now()-make_interval(days=>100+n) from generate_series(1,65) n;
select pg_temp.confere(jsonb_array_length(pg_temp.pagina(null,null)->'itens')=30 and jsonb_array_length(pg_temp.pagina(null,null,2)->'itens')=30
  and (pg_temp.pagina(null,null)->>'total')::int=(select count(*) from premiado_indicacoes),'30 por página, com o total');
select pg_temp.confere((select count(distinct x->>'id')=(select count(*) from premiado_indicacoes) from jsonb_array_elements(pg_temp.lista()) x),'todas as páginas juntas: cada uma, uma vez');
select pg_temp.confere((select bool_and(quando<=antes) from (select (x->>'criado_em')::timestamptz as quando,lag((x->>'criado_em')::timestamptz) over (order by o) as antes from jsonb_array_elements(pg_temp.lista()) with ordinality l(x,o)) y),'da mais nova para a mais antiga');
select pg_temp.confere(pg_temp.pagina(null,null,0)=pg_temp.pagina(null,null,1) and pg_temp.pagina(null,null,999)->'itens'='[]','página inválida ou além do fim');
rollback to fila;
-- Quem indicou pode terminar sem número (limite do período): o painel mostra
select pg_temp.ajuste('limite_periodo','2'), pg_temp.conta('user_piZ1') \g /dev/null
select pg_temp.indica('user_piEva','user_piZ1'), pg_temp.confirma('user_piZ1','5589999943140') \g /dev/null
select pg_temp.confere((select (x->>'numeros_indicador')::int=0 and (x->>'numeros_indicado')::int=2 from jsonb_array_elements(pg_temp.lista(:'reg')) x where x->>'id'=pg_temp.ind('user_piZ1')::text),'quem indicou ficou com zero');
rollback to fila;

-- 10b. Resumo do período
select pg_temp.resumo(:'reg') as r \gset
select pg_temp.confere((select array_agg(k order by k)=array['cliques','confirmados','edicao','em_analise','numeros','ocupados','participantes','periodos','por_acao','por_participante'] from jsonb_object_keys(:'r'::jsonb) k),'campos do resumo: '||:'r');
select pg_temp.confere((:'r'::jsonb->>'numeros')::int=(select count(*) from premiado_numeros where estado<>'cancelado') and (:'r'::jsonb->>'em_analise')::int=(select count(*) from premiado_numeros where estado='em_analise')
  and (:'r'::jsonb->>'ocupados')::int=(select count(*) from premiado_numeros) and (:'r'::jsonb->>'ocupados')::int>(:'r'::jsonb->>'numeros')::int,'cancelado não conta como entregue, mas ocupa o número');
select pg_temp.confere((:'r'::jsonb->>'participantes')::int=(select count(distinct usuario_id) from premiado_numeros where estado<>'cancelado'),'pessoas participando');
select pg_temp.confere((:'r'::jsonb->>'confirmados')::int=(select count(*) from premiado_indicacoes where estado='valendo') and (:'r'::jsonb->>'confirmados')::int>0,'amigos confirmados são os que valem');
select pg_temp.confere((:'r'::jsonb->>'por_participante')::numeric=round((:'r'::jsonb->>'confirmados')::numeric/(:'r'::jsonb->>'participantes')::numeric,2),'amigos por participante');
select pg_temp.confere((select sum((a->>'numeros')::int)=(:'r'::jsonb->>'numeros')::int and bool_or(a->>'acao'='indicou' and (a->>'pessoas')::int>0) from jsonb_array_elements(:'r'::jsonb->'por_acao') a),'por ação soma o total');
select pg_temp.confere(:'r'::jsonb->'edicao'->>'sabado'=pg_temp.sabado()::text and (:'r'::jsonb->'edicao'->>'aberta')::boolean and :'r'::jsonb->'edicao'->>'id' is not null and jsonb_array_length(:'r'::jsonb->'periodos')=1,'o período atual');
-- Região que ainda não tem período: mostra as datas, tudo zero, e não grava nada
select pg_temp.resumo(:'outra') as r \gset
select pg_temp.confere(:'r'::jsonb->'edicao'->>'id' is null and :'r'::jsonb->'edicao'->>'sabado'=pg_temp.sabado()::text and (:'r'::jsonb->'edicao'->>'aberta')::boolean and (:'r'::jsonb->>'numeros')::int=0 and (:'r'::jsonb->>'cliques')::int=0
  and :'r'::jsonb->>'por_participante' is null and :'r'::jsonb->'por_acao'='[]' and :'r'::jsonb->'periodos'='[]','sem período criado: '||:'r');
select pg_temp.confere((select count(*)=0 from premiado_edicoes where microrregiao_id=:'outra'),'consultar não cria período');
-- Período anterior: só o que é dele
insert into premiado_edicoes (microrregiao_id,sabado,abre_em,fecha_em,cliques) values (:'reg','2020-02-01','2020-01-04 00:00-03','2020-02-01 00:00-03',9) returning id as velho \gset
insert into premiado_numeros (edicao_id,numero,usuario_id,acao,origem) values (:'velho','00042','user_piAna','captura','2020-01-06');
select pg_temp.resumo(:'reg',:'velho') as r \gset
select pg_temp.confere((:'r'::jsonb->>'numeros')::int=1 and (:'r'::jsonb->>'participantes')::int=1 and (:'r'::jsonb->>'cliques')::int=9 and (:'r'::jsonb->>'confirmados')::int=0 and (:'r'::jsonb->>'por_participante')::numeric=0
  and not (:'r'::jsonb->'edicao'->>'aberta')::boolean and jsonb_array_length(:'r'::jsonb->'periodos')=2,'período anterior: '||:'r');
-- Amigos confirmados: conta no período que tem os números da indicação, não no da data da confirmação
select (pg_temp.resumo(:'reg')->>'confirmados')::int as antes \gset
update premiado_indicacoes set confirmado_em='2020-01-10 12:00-03' where estado='valendo';
select pg_temp.confere((pg_temp.resumo(:'reg')->>'confirmados')::int=:antes and (pg_temp.resumo(:'reg',:'velho')->>'confirmados')::int=0,'confirmou num período e os números saíram no outro: conta no dos números');
-- Quem indicou trocou de região depois: o período em que ele participou não muda
update perfis set microrregiao_id=:'outra' where id='user_piAna';
select pg_temp.confere((pg_temp.resumo(:'reg')->>'confirmados')::int=:antes and (pg_temp.resumo(:'outra')->>'confirmados')::int=0,'trocar de região não muda o que já contou');
-- Os números de quem indicou mandam; só os do amigo valem quando ele ficou sem
update premiado_numeros set edicao_id=:'velho' where origem=pg_temp.ind('user_piX2')::text and acao='indicado';
select pg_temp.confere((pg_temp.resumo(:'reg')->>'confirmados')::int=:antes and (pg_temp.resumo(:'reg',:'velho')->>'confirmados')::int=0,'cada indicação conta uma vez, onde quem indicou participa');
delete from premiado_numeros where origem=pg_temp.ind('user_piX2')::text and acao='indicou';
select pg_temp.confere((pg_temp.resumo(:'reg')->>'confirmados')::int=:antes-1 and (pg_temp.resumo(:'reg',:'velho')->>'confirmados')::int=1,'quem indicou sem número: conta onde o amigo participa');
-- Ninguém com número: vale a data
insert into premiado_indicacoes (indicador_id,estado,confirmado_em) values ('user_piGil','valendo',now()),('user_piGil','valendo','2020-01-10 12:00-03'),('user_piGil','valendo','2019-12-10 12:00-03');
select pg_temp.confere((pg_temp.resumo(:'reg')->>'confirmados')::int=:antes and (pg_temp.resumo(:'reg',:'velho')->>'confirmados')::int=2,'sem números: conta pela data da confirmação');
select pg_temp.recusa(format('select pg_temp.resumo(%L,%L)',:'outra',:'velho'),'P0002','Período não encontrado'), pg_temp.recusa('select pg_temp.resumo(gen_random_uuid())','P0002','Região não encontrada') \g /dev/null
rollback to fila;

-- 10c. Prêmio: só o do período aberto, com registro; o período nasce se faltar
insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,tipo,plano,plano_expira_em) select id,microrregiao_id,'pi-premio','Loja do prêmio','Corrente','loja','full',now()+interval '90 days' from perfis where id='user_piSol' returning id as loja_premio \gset
select pg_temp.premio(:'outra',pg_temp.sabado(),'  Bicicleta  ',' Aro 29 ','https://fotos.test/bici.webp',:'loja_premio') as periodo \gset
select pg_temp.confere(:'periodo'::uuid=(select id from premiado_edicoes where microrregiao_id=:'outra'),'cria o período e devolve o ID');
select pg_temp.confere((select premio_titulo='Bicicleta' and premio_texto='Aro 29' and premio_foto_url='https://fotos.test/bici.webp' and premio_loja_id=:'loja_premio' and sabado=pg_temp.sabado() from premiado_edicoes where microrregiao_id=:'outra'),'prêmio gravado, sem espaços sobrando');
select pg_temp.resumo(:'outra')->'edicao' as e \gset
select pg_temp.confere(:'e'::jsonb->>'premio_titulo'='Bicicleta' and :'e'::jsonb->'loja'->>'nome'='Loja do prêmio' and (:'e'::jsonb->'loja'->>'ativa')::boolean,'o painel lê o prêmio de volta: '||:'e');
select pg_temp.confere((select count(*)=1 and bool_and(usuario_id='user_piAdmin' and acao='UPDATE' and dados_antes->>'premio_titulo' is null and dados_depois->>'premio_titulo'='Bicicleta') from logs_atividade where tabela='premiado_edicoes'),'fica no registro de atividade');
select pg_temp.premio(:'outra',pg_temp.sabado(),'Fogão') \g /dev/null
select pg_temp.confere((select premio_titulo='Fogão' and premio_texto is null and premio_foto_url is null and premio_loja_id is null from premiado_edicoes where microrregiao_id=:'outra'),'trocar e esvaziar');
select pg_temp.recusa_premio(:'outra',pg_temp.sabado(),t,null,null,'22023','Escreva o nome do prêmio') from unnest(array[null,'','   ']) t \g /dev/null
select pg_temp.recusa_premio(:'outra',pg_temp.sabado(),repeat('a',81),null,null,'22023','80 letras'), pg_temp.recusa_premio(:'outra',pg_temp.sabado(),'Fogão','http://fotos.test/a.webp',null,'22023','https'),
  pg_temp.recusa_premio(:'outra',pg_temp.sabado(),'Fogão',null,gen_random_uuid(),'22023','não está no ar'), pg_temp.recusa_premio(gen_random_uuid(),pg_temp.sabado(),'Fogão',null,null,'P0002','Região não encontrada') \g /dev/null
-- A loja saiu do ar depois: dá para mudar o resto sem trocar a loja
select pg_temp.premio(:'outra',pg_temp.sabado(),'Fogão',null,null,:'loja_premio') \g /dev/null
update vitrines_lojas set status='suspensa' where id=:'loja_premio';
select pg_temp.premio(:'outra',pg_temp.sabado(),'Fogão novo',null,null,:'loja_premio') \g /dev/null
select pg_temp.confere((select premio_titulo='Fogão novo' from premiado_edicoes where microrregiao_id=:'outra') and not (pg_temp.resumo(:'outra')->'edicao'->'loja'->>'ativa')::boolean,'loja fora do ar: continua, com o aviso para o painel');
-- Tela aberta antes da virada, outro período, ou sorteio já confirmado: nada muda
select pg_temp.recusa_premio(:'outra',(pg_temp.sabado()-28)::date,'Geladeira',null,null,'55000','Este período já fechou.'), pg_temp.recusa_premio(:'outra',null,'Geladeira',null,null,'55000','Este período já fechou.') \g /dev/null
update premiado_edicoes set status='confirmada' where microrregiao_id=:'outra';
select pg_temp.recusa_premio(:'outra',pg_temp.sabado(),'Geladeira',null,null,'55000','Este período já fechou.') \g /dev/null
select pg_temp.confere((select premio_titulo='Fogão novo' from premiado_edicoes where microrregiao_id=:'outra'),'o prêmio do período fechado não muda');
rollback to fila;

-- 11. Programa desligado na hora de confirmar: recusada, mesmo que religue depois
select pg_temp.conta('user_piD1'), pg_temp.indica('user_piGil','user_piD1'), pg_temp.ajuste('ligado','false') \g /dev/null
select pg_temp.confirma('user_piD1','5589999943141') \g /dev/null
select pg_temp.ajuste('ligado','true') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piD1')='recusada:programa_desligado' and pg_temp.indica('user_piGil','user_piD1')='ja_tinha' and pg_temp.tem('user_piGil','indicou')=0 and pg_temp.tem('user_piD1','indicado')=0,'desligado na confirmação: recusada');
-- Cada um na sua região: só quem tem o programa ligado ganha, no período da própria região
select pg_temp.conta('user_piO1',null,clock_timestamp(),'premiado-indica'), pg_temp.conta('user_piO2',null,clock_timestamp(),'premiado-indica'), pg_temp.conta('user_piO3',null,clock_timestamp(),'premiado-indica'), pg_temp.conta('user_piO4') \g /dev/null
select pg_temp.indica('user_piGil','user_piO1'), pg_temp.confirma('user_piO1','5589999943142') \g /dev/null
select pg_temp.confere(pg_temp.tem('user_piGil','indicou')=5 and pg_temp.tem('user_piO1','indicado')=2
  and (select count(distinct e.microrregiao_id)=2 and bool_and(e.microrregiao_id=p.microrregiao_id) from premiado_numeros n join premiado_edicoes e on e.id=n.edicao_id join perfis p on p.id=n.usuario_id where n.origem=pg_temp.ind('user_piO1')::text),'cada um no período da sua região');
insert into configuracoes (chave,microrregiao_id,valor,grupo,publico,descricao) values ('premiado.ligado',:'outra','false','premiado',true,'Desligado só nesta região'),
  ('premiado.numeros_indicado',:'outra','4','premiado',true,'Quantidade só desta região');
select pg_temp.confere(pg_temp.indica('user_piGil','user_piO2')='registrada','programa ligado para quem indicou: registra');
select pg_temp.confirma('user_piO2','5589999943143') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piO2')='valendo' and pg_temp.tem('user_piGil','indicou')=10 and pg_temp.tem('user_piO2','indicado')=0,'desligado só na região do amigo: ganha só quem indicou');
-- Quem indica está na região desligada: o código não conta clique nem sai, mas a indicação que chegar vale para o amigo
update perfis set microrregiao_id=:'outra' where id='user_piSol';
select pg_temp.confere(pg_temp.codigo('user_piSol') is null,'região desligada não recebe código');
update configuracoes set valor='true' where chave='premiado.ligado' and microrregiao_id=:'outra';
select pg_temp.codigo('user_piSol') as sol \gset
update configuracoes set valor='false' where chave='premiado.ligado' and microrregiao_id=:'outra';
select pg_temp.confere(not premiado_contar_clique(:'sol') and premiado_registrar_indicacao('user_piO3',:'sol',null,null)='desligado' and premiado_registrar_indicacao('user_piO4',:'sol',null,null)='registrada','desligado nas duas regiões não registra; em uma, registra');
select pg_temp.confirma('user_piO4','5589999943144') \g /dev/null
select pg_temp.confere(pg_temp.tem('user_piSol','indicou')=0 and pg_temp.tem('user_piO4','indicado')=2 and pg_temp.situacao('user_piO4')='valendo','desligado só para quem indicou: ganha só o amigo');
update configuracoes set valor='true' where chave='premiado.ligado' and microrregiao_id=:'outra';
select pg_temp.confere(premiado_registrar_indicacao('user_piO3',:'sol',null,null)='registrada','ligou: registra');
select pg_temp.confirma('user_piO3','5589999943145') \g /dev/null
select pg_temp.confere(pg_temp.tem('user_piO3','indicado')=4 and pg_temp.tem('user_piSol','indicou')=5,'quantidade da região de cada um');
-- Quantidade zero não dá número e não recusa; quem indicou e deixou de participar não ganha, o amigo sim
select pg_temp.ajuste('numeros_indicou','0'), pg_temp.conta('user_piZ1'), pg_temp.indica('user_piRita','user_piZ1'), pg_temp.confirma('user_piZ1','5589999943146'), pg_temp.ajuste('numeros_indicou','5') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piZ1')='valendo' and pg_temp.tem('user_piRita','indicou')=0 and pg_temp.tem('user_piZ1','indicado')=2,'quantidade zero');
select pg_temp.conta('user_piZ2'), pg_temp.indica('user_piRita','user_piZ2') \g /dev/null
insert into equipe (usuario_id,papel,ativo) values ('user_piRita','suporte',true);
select pg_temp.confirma('user_piZ2','5589999943147') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piZ2')='valendo' and pg_temp.tem('user_piRita','indicou')=0 and pg_temp.tem('user_piZ2','indicado')=2,'quem indicou virou equipe');
delete from equipe where usuario_id='user_piRita';
-- Amigo que é da equipe não rende para ninguém
select pg_temp.conta('user_piZ3'), pg_temp.indica('user_piRita','user_piZ3') \g /dev/null
insert into equipe (usuario_id,papel,ativo) values ('user_piZ3','suporte',true);
select pg_temp.confirma('user_piZ3','5589999943148') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piZ3')='recusada:amigo_nao_participa' and pg_temp.tem('user_piRita','indicou')=0,'amigo da equipe');
-- Quem indicou apagou a conta: o amigo ganha, e o código some
select pg_temp.conta('user_piQ1','5589999943149'), pg_temp.conta('user_piQ2') \g /dev/null
select pg_temp.codigo('user_piQ1') as q1 \gset
select pg_temp.indica('user_piQ1','user_piQ2') \g /dev/null
delete from perfis where id='user_piQ1';
select pg_temp.confirma('user_piQ2','5589999943150') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piQ2')='valendo' and pg_temp.tem('user_piQ2','indicado')=2 and not premiado_contar_clique(:'q1') and premiado_registrar_indicacao('user_piO2',:'q1',null,null)='invalida','quem indicou apagou a conta');
-- Quem indicou está só bloqueado: o bloqueio também põe a conta em contas_revogadas, mas ela não foi excluída. A indicação
-- entra, o amigo ganha os dele e quem indicou não ganha. Código novo não sai. Desbloqueada, volta a render
select pg_temp.conta('user_piB1','5589999943991'), pg_temp.conta('user_piB2'), pg_temp.conta('user_piB3','5589999943993'), pg_temp.conta('user_piB4'), pg_temp.conta('user_piB5','5589999943995'), pg_temp.conta('user_piB6') \g /dev/null
select pg_temp.codigo('user_piB1') as b1 \gset
create or replace function pg_temp.bloqueia(p_id text, p_sim boolean) returns void language sql as $$
  select pg_temp.como('user_piAdmin',format('select admin_bloquear_usuario(%L,%L,''teste'')::text',p_id,p_sim)) $$;
select pg_temp.bloqueia('user_piB1',true), pg_temp.bloqueia('user_piB5',true) \g /dev/null
select pg_temp.confere(exists(select 1 from contas_revogadas where usuario_id='user_piB1') and exists(select 1 from contas_bloqueadas where usuario_id='user_piB1'),'bloquear grava nas duas listas');
select pg_temp.confere(premiado_codigo_de('user_piB1') is null and premiado_codigo_de('user_piB5') is null and not exists(select 1 from premiado_codigos where usuario_id='user_piB5'),'bloqueada não recebe código');
select pg_temp.confere(premiado_registrar_indicacao('user_piB2',:'b1',null,null)='registrada' and pg_temp.situacao('user_piB2')='aguardando_whatsapp','quem indicou está bloqueado: registra');
select pg_temp.confirma('user_piB2','5589999943992') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piB2')='valendo' and pg_temp.tem('user_piB2','indicado')=2 and pg_temp.tem('user_piB1','indicou')=0,'quem indicou está bloqueado: só o amigo ganha');
select pg_temp.confere(premiado_registrar_indicacao('user_piB3',:'b1',null,null)='registrada' and pg_temp.situacao('user_piB3')='valendo' and pg_temp.tem('user_piB3','indicado')=2 and pg_temp.tem('user_piB1','indicou')=0,'bloqueado, com o amigo já confirmado: o mesmo');
select pg_temp.confere(pg_temp.indica('user_piGil','user_piB5')='registrada' and pg_temp.situacao('user_piB5')='recusada:amigo_nao_participa','o amigo é que está bloqueado: registra e recusa');
select pg_temp.bloqueia('user_piB1',false) \g /dev/null
select pg_temp.confere(premiado_codigo_de('user_piB1')=:'b1' and premiado_registrar_indicacao('user_piB4',:'b1',null,null)='registrada','desbloqueada: o mesmo código e a indicação entra');
select pg_temp.confirma('user_piB4','5589999943994') \g /dev/null
select pg_temp.confere(pg_temp.tem('user_piB1','indicou')=5 and pg_temp.tem('user_piB4','indicado')=2,'desbloqueada: os dois ganham');
-- Bloqueada e depois excluída, com o código ainda ali (o site antigo não o tira): não há indicação
select pg_temp.bloqueia('user_piB1',true), revogar_conta_definitivamente('user_piB1') \g /dev/null
select pg_temp.confere(premiado_registrar_indicacao('user_piB6',:'b1',null,null)='invalida' and pg_temp.situacao('user_piB6') is null,'bloqueada e depois excluída: não registra');

-- 12. Exigência de ação real do amigo
select pg_temp.ajuste('exigir_acao_real','true') \g /dev/null
insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,tipo,plano,plano_expira_em) select id,microrregiao_id,'pi-ana','Vitrine pi Ana','Corrente','pf','full',now()+interval '90 days' from perfis where id='user_piAna';
create or replace function pg_temp.anuncio(p_dono text, p_status text default 'rascunho') returns uuid language sql as $$
  insert into anuncios (vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,fotos,status)
  select v.id,c.id,'Sofá de teste','Corrente',10000,'{"estado":"novo"}',array['https://abc.supabase.co/storage/v1/object/public/anuncios/'||p_dono||'/x/1.webp'],p_status::status_anuncio
    from vitrines_lojas v, categorias c where v.dono_id=p_dono and c.slug='sofas-e-poltronas' returning id $$;
select pg_temp.anuncio('user_piAna','ativo') as a_ana \gset
select pg_temp.conta('user_piE'||n) from generate_series(1,7) n \g /dev/null
select pg_temp.indica('user_piCida','user_piE'||n), pg_temp.confirma('user_piE'||n,'558999994316'||n) from generate_series(1,5) n \g /dev/null
select pg_temp.confere((select count(*)=5 and bool_and(estado='aguardando_acao' and motivo is null and confirmado_em is not null) from premiado_indicacoes where indicado_id like 'user\_piE_') and pg_temp.tem('user_piCida','indicou')=0 and pg_temp.tem('user_piE1','indicado')=0,'espera a ação');
-- Favorito
insert into favoritos (usuario_id,anuncio_id) values ('user_piE1',:'a_ana');
select pg_temp.confere(pg_temp.situacao('user_piE1')='valendo' and pg_temp.tem('user_piCida','indicou')=5 and pg_temp.tem('user_piE1','indicado')=2,'favoritar completa');
delete from favoritos where usuario_id='user_piE1';
insert into favoritos (usuario_id,anuncio_id) values ('user_piE1',:'a_ana');
select pg_temp.confere(pg_temp.tem('user_piCida','indicou')=5,'favoritar de novo não repete');
-- Pedido no Radar: em análise não conta, aberto conta
insert into radar_pedidos (comprador_id,microrregiao_id,titulo,cidade,status) values ('user_piE2',:'reg','Procuro sofá de teste','Corrente','em_analise');
select pg_temp.confere(pg_temp.situacao('user_piE2')='aguardando_acao','pedido em conferência ainda não é ação');
update radar_pedidos set status='aberto' where comprador_id='user_piE2';
select pg_temp.confere(pg_temp.situacao('user_piE2')='valendo' and pg_temp.tem('user_piE2','indicado')=2,'pedido aprovado completa');
-- Anúncio: rascunho não conta, no ar conta
insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,tipo,plano,plano_expira_em) select id,microrregiao_id,'pi-e3','Vitrine pi E3','Corrente','pf','full',now()+interval '90 days' from perfis where id='user_piE3';
select pg_temp.anuncio('user_piE3') as a_e3 \gset
select pg_temp.confere(pg_temp.situacao('user_piE3')='aguardando_acao','rascunho não é ação');
select pg_temp.como('user_piE3',format('select publicar_anuncio(%L)',:'a_e3')) \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piE3')='valendo' and pg_temp.tem('user_piE3','indicado')=2 and pg_temp.tem('user_piE3','anuncio')=5,'publicar completa e o anúncio rende como sempre');
-- Desligado na hora da ação: continua esperando, e a próxima ação completa
select pg_temp.ajuste('ligado','false') \g /dev/null
insert into favoritos (usuario_id,anuncio_id) values ('user_piE4',:'a_ana');
select pg_temp.confere(pg_temp.situacao('user_piE4')='aguardando_acao','desligado: continua esperando');
select pg_temp.ajuste('ligado','true') \g /dev/null
insert into favoritos (usuario_id,anuncio_id) values ('user_piE4',:'a_e3');
select pg_temp.confere(pg_temp.situacao('user_piE4')='valendo','religado: a próxima ação completa');
-- Quem está esperando a ação pode ser aprovado ou recusado no painel
select pg_temp.confere(pg_temp.decide('user_piE5',true)='valendo' and pg_temp.tem('user_piE5','indicado')=2 and pg_temp.tem('user_piCida','indicou')=25,'aprovado sem a ação');
-- Já favoritou antes de confirmar: completa na confirmação. Suspeito e número repetido seguem as mesmas regras
insert into favoritos (usuario_id,anuncio_id) values ('user_piE6',:'a_ana');
select premiado_marcar_origem('user_piCida','aparelho-cida',null), pg_temp.indica('user_piCida','user_piE6','aparelho-cida'), pg_temp.confirma('user_piE6','5589999943166') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piE6')='em_analise' and pg_temp.tem('user_piE6','indicado','em_analise')=2,'ação feita antes de confirmar, com suspeita');
select pg_temp.indica('user_piCida','user_piE7'), pg_temp.confirma('user_piE7','5589999943104') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piE7')='recusada:whatsapp_repetido','número repetido é recusado sem esperar a ação');
-- Dois amigos esperando com o mesmo número, um depois do outro: só um rende
select pg_temp.conta('user_piF1'), pg_temp.conta('user_piF2') \g /dev/null
select pg_temp.indica('user_piGil','user_piF1'), pg_temp.indica('user_piGil','user_piF2'), pg_temp.confirma('user_piF1','5589999943167') \g /dev/null
update perfis set whatsapp=null,whatsapp_verificado_em=null where id='user_piF1';
insert into favoritos (usuario_id,anuncio_id) values ('user_piF1',:'a_ana');
select pg_temp.confere(pg_temp.situacao('user_piF1')='aguardando_acao','sem WhatsApp na hora da ação: espera');
select pg_temp.confirma('user_piF2','5589999943167') \g /dev/null
insert into favoritos (usuario_id,anuncio_id) values ('user_piF2',:'a_ana');
update perfis set whatsapp=null,whatsapp_verificado_em=null where id='user_piF2';
select pg_temp.confirma('user_piF1','5589999943167') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piF2')='valendo' and pg_temp.situacao('user_piF1')='recusada:whatsapp_repetido' and pg_temp.tem('user_piGil','indicou')=15,'o mesmo número nas duas contas: uma rende');
select pg_temp.ajuste('exigir_acao_real','false') \g /dev/null

-- 13. Acesso: o site usa só o próprio código; ninguém descobre quem indicou
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='user_piX2';
select pg_temp.recusa(format('select %s',f),'42501','permission denied') from unnest(array[
  $q$premiado_marcar_origem('user_piX2','x',null)$q$, $q$premiado_contar_clique('ABCDEFG')$q$, $q$premiado_registrar_indicacao('user_piX2','ABCDEFG',null,null)$q$,
  $q$premiado_codigo_de('user_piAna')$q$, $q$premiado_resumo_telefone('5589999943103')$q$, $q$premiado_registrar_telefone('5589999943103')$q$, $q$premiado_mesma_internet('203.0.113.7','203.0.113.7')$q$,
  $q$premiado_tem_acao_real('user_piAna')$q$, $q$premiado_travar_indicacao(gen_random_uuid())$q$, $q$premiado_creditar_indicacao(gen_random_uuid())$q$, $q$premiado_tentar_indicacao('user_piX2')$q$]) f \g /dev/null
select pg_temp.recusa(format('select * from %s',t),'42501','permission denied'), pg_temp.recusa(format('delete from %s',t),'42501','permission denied'), pg_temp.recusa(format('update %s set %s',t,c),'42501','permission denied')
  from (values ('premiado_codigos','cliques=0'),('premiado_indicacoes','motivo=null'),('premiado_telefones','usado_em=null')) x(t,c) \g /dev/null
select pg_temp.recusa('select origem from premiado_numeros','42501','permission denied'), pg_temp.recusa('select motivo from premiado_numeros','42501','permission denied') \g /dev/null
select pg_temp.recusa('select admin_premiado_decidir(gen_random_uuid(),true,null)','42501','Acesso restrito'), pg_temp.recusa('select admin_premiado_indicacoes(null,null)','42501','Acesso restrito'),
  pg_temp.recusa('select admin_premiado_resumo(null)','42501','Acesso restrito'), pg_temp.recusa('select admin_premiado_salvar_premio(null,null,null,null,null,null)','42501','Acesso restrito') \g /dev/null
set local request.jwt.claim.sub='user_piEquipe';
select pg_temp.recusa('select admin_premiado_decidir(gen_random_uuid(),true,null)','42501','Acesso restrito'), pg_temp.recusa('select admin_premiado_indicacoes(null,null)','42501','Acesso restrito'),
  pg_temp.recusa('select admin_premiado_resumo(null)','42501','Acesso restrito'), pg_temp.recusa('select admin_premiado_salvar_premio(null,null,null,null,null,null)','42501','Acesso restrito') \g /dev/null
set local role anon;
set local request.jwt.claim.role='anon';
set local request.jwt.claim.sub='';
select pg_temp.recusa(format('select %s',f),'42501','permission denied') from unnest(array['premiado_meu_codigo()','admin_premiado_decidir(gen_random_uuid(),true,null)','admin_premiado_indicacoes(null,null)','admin_premiado_resumo(null)','admin_premiado_salvar_premio(null,null,null,null,null,null)',
  $q$premiado_contar_clique('ABCDEFG')$q$,$q$premiado_registrar_indicacao('user_piX2','ABCDEFG',null,null)$q$]) f \g /dev/null
-- O servidor do site chama as três dele e não lê o registro de números de telefone
set local role service_role;
set local request.jwt.claim.role='service_role';
select pg_temp.confere(premiado_contar_clique(:'ana') and premiado_registrar_indicacao('user_piX2',:'ana','x','203.0.113.7')='ja_tinha','servidor do site');
select premiado_marcar_origem('user_piAna','aparelho-ana','203.0.113.9') \g /dev/null
select pg_temp.recusa('select * from premiado_telefones','42501','permission denied') \g /dev/null
reset role;
select set_config('request.jwt.claim.role','',true) \g /dev/null
select pg_temp.confere((select relrowsecurity from pg_class where oid='premiado_codigos'::regclass) and (select relrowsecurity from pg_class where oid='premiado_indicacoes'::regclass) and (select relrowsecurity from pg_class where oid='premiado_telefones'::regclass),'RLS ligada');

-- 14. Troca do ID da conta no Clerk: código, indicação e decisão vão junto, e nada rende de novo
select admin_trocar_id_usuario('user_piX2','user_piX2novo'), admin_trocar_id_usuario('user_piAna','user_piAnaNova'), admin_trocar_id_usuario('user_piAdmin','user_piAdminNovo') \g /dev/null
select pg_temp.confere((select indicador_id='user_piAnaNova' and estado='valendo' from premiado_indicacoes where indicado_id='user_piX2novo') and pg_temp.codigo('user_piAnaNova')=:'ana' and pg_temp.tem('user_piAnaNova','indicou')=5
  and (select bool_and(decidido_por='user_piAdminNovo') from premiado_indicacoes where decidido_por is not null),'troca de ID');
select admin_trocar_id_usuario('user_piAdminNovo','user_piAdmin') \g /dev/null

-- 15. Falha no crédito: a confirmação do WhatsApp vale, e a indicação fica em análise até dar certo
create function pg_temp.quebra() returns trigger language plpgsql as $$ begin if new.acao=tg_argv[0] then raise exception 'falha de teste'; end if; return new; end $$;
create trigger quebra before insert on premiado_numeros for each row execute function pg_temp.quebra('indicou');
select count(*) as falhas from premiado_falhas \gset
select pg_temp.conta('user_piK'||n) from generate_series(1,6) n \g /dev/null
select pg_temp.codigo('user_piBia') \g /dev/null
select count(*) as bia_tinha from premiado_numeros where usuario_id='user_piBia' and acao='indicou' \gset
select pg_temp.indica('user_piBia','user_piK'||n), pg_temp.confirma('user_piK'||n,'558999994317'||n) from generate_series(1,4) n \g /dev/null
select pg_temp.confere((select count(*)=4 from perfis where id like 'user\_piK_' and whatsapp_verificado_em is not null),'com falha, o WhatsApp é confirmado');
select pg_temp.confere((select count(*)=4 and bool_and(estado='em_analise' and motivo='falha_no_credito' and confirmado_em is not null) from premiado_indicacoes where indicado_id in ('user_piK1','user_piK2','user_piK3','user_piK4'))
  and (select count(*)=0 from premiado_numeros where usuario_id like 'user\_piK_') and pg_temp.tem('user_piBia','indicou')=:bia_tinha,'nenhum dos dois recebe pela metade');
select pg_temp.confere((select count(*)=:falhas+4 and count(*) filter (where acao='indicacao' and erro like '%falha de teste%' and codigo='P0001')=4 from premiado_falhas)
  and exists(select 1 from premiado_falhas where usuario_id='user_piK1' and origem=pg_temp.ind('user_piK1')::text),'a falha fica anotada');
select pg_temp.confere((select x->>'motivo'='falha_no_credito' and (x->>'aberta')::boolean and (x->>'numeros_indicador')::int=0 and (x->>'numeros_indicado')::int=0 from jsonb_array_elements(pg_temp.lista(:'reg','para_decidir')) x where x->>'id'=pg_temp.ind('user_piK1')::text),'aparece na lista de análise do painel');
-- Falhou de novo na decisão: o painel recebe o erro e nada muda
select pg_temp.recusa_decisao('user_piK1',true,'P0001','falha de teste') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piK1')='em_analise:falha_no_credito','continua esperando');
-- Registrar também sobrevive à falha
select pg_temp.confirma('user_piK5','5589999943175') \g /dev/null
select pg_temp.confere(pg_temp.indica('user_piBia','user_piK5')='registrada' and pg_temp.situacao('user_piK5')='em_analise:falha_no_credito','registro com falha no crédito');
drop trigger quebra on premiado_numeros;
-- Quatro saídas: o painel aprova, o site registra de novo, o amigo age no site, o amigo confirma outro número
select pg_temp.confere(pg_temp.decide('user_piK1',true)='valendo' and pg_temp.tem('user_piK1','indicado')=2 and pg_temp.tem('user_piBia','indicou')=:bia_tinha+5,'o painel aprova e dá os números');
select pg_temp.confere(pg_temp.indica('user_piBia','user_piK2')='ja_tinha' and pg_temp.situacao('user_piK2')='valendo' and pg_temp.tem('user_piK2','indicado')=2,'o registro de novo completa');
insert into favoritos (usuario_id,anuncio_id) values ('user_piK3',:'a_ana');
select pg_temp.confere(pg_temp.situacao('user_piK3')='valendo' and pg_temp.tem('user_piK3','indicado')=2,'favoritar completa');
select pg_temp.confirma('user_piK4','5589999943181') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piK4')='valendo' and pg_temp.tem('user_piK4','indicado')=2 and pg_temp.tem('user_piBia','indicou')=:bia_tinha+20,'confirmar outro número completa');
-- Nenhuma das saídas, nem todas juntas, dá duas vezes
select pg_temp.recusa_decisao('user_piK2',true,'22023','já foi decidida'), pg_temp.indica('user_piBia','user_piK1'), pg_temp.confirma('user_piK3','5589999943182') \g /dev/null
insert into favoritos (usuario_id,anuncio_id) values ('user_piK1',:'a_ana'),('user_piK2',:'a_ana'),('user_piK4',:'a_ana');
select pg_temp.confere((select bool_and(pg_temp.tem('user_piK'||n,'indicado')=2) from generate_series(1,4) n) and pg_temp.tem('user_piBia','indicou')=:bia_tinha+20,'só uma vez');
-- O período fechou no meio: a falha não tem número, então a aprovação dá no período aberto
savepoint virada;
update premiado_edicoes set sabado='2020-02-01',abre_em='2020-01-04 00:00-03',fecha_em='2020-02-01 00:00-03' where microrregiao_id=:'reg';
select pg_temp.confere(pg_temp.decide('user_piK5',true)='valendo' and pg_temp.dados('user_piK5','e.fecha_em>now()')=7 and pg_temp.dados('user_piK5','true')=7,'aprovada depois da virada: vale no período aberto');
rollback to virada;
-- O amigo passou o número adiante antes da aprovação: o número só rende uma vez
update perfis set whatsapp=null,whatsapp_verificado_em=null where id='user_piK5';
select pg_temp.recusa_decisao('user_piK5',true,'22023','ainda não confirmou') \g /dev/null
select pg_temp.indica('user_piBia','user_piK6'), pg_temp.confirma('user_piK6','5589999943175') \g /dev/null
update perfis set whatsapp=null,whatsapp_verificado_em=null where id='user_piK6';
select pg_temp.confirma('user_piK5','5589999943175') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piK6')='valendo' and pg_temp.situacao('user_piK5')='recusada:whatsapp_repetido' and pg_temp.tem('user_piK5','indicado')=0,'número passado adiante rende uma vez');
-- Recusar uma falha não deixa número para trás; aprovar com o programa desligado avisa
create trigger quebra before insert on premiado_numeros for each row execute function pg_temp.quebra('indicado');
select pg_temp.conta('user_piL1'), pg_temp.conta('user_piL2') \g /dev/null
select pg_temp.indica('user_piBia','user_piL1'), pg_temp.confirma('user_piL1','5589999943191'), pg_temp.indica('user_piBia','user_piL2'), pg_temp.confirma('user_piL2','5589999943192') \g /dev/null
drop trigger quebra on premiado_numeros;
select pg_temp.confere(pg_temp.decide('user_piL1',false)='recusada' and pg_temp.situacao('user_piL1')='recusada:recusada_no_painel' and pg_temp.dados('user_piL1','true')=0,'recusar a falha');
select pg_temp.ajuste('ligado','false') \g /dev/null
select pg_temp.recusa_decisao('user_piL2',true,'22023','desligado') \g /dev/null
select pg_temp.ajuste('ligado','true') \g /dev/null
-- Nem o registro do número, nem tudo quebrado ao mesmo tempo, impede a confirmação
create trigger quebra before insert on premiado_falhas for each row execute function pg_temp.quebra_tudo();
create trigger quebra before insert on premiado_telefones for each row execute function pg_temp.quebra_tudo();
create trigger quebra before update on premiado_indicacoes for each row execute function pg_temp.quebra_tudo();
select pg_temp.conta('user_piL3') \g /dev/null
select pg_temp.indica('user_piBia','user_piL3'), pg_temp.confirma('user_piL3','5589999943193') \g /dev/null
select pg_temp.confere((select whatsapp_verificado_em is not null from perfis where id='user_piL3') and pg_temp.situacao('user_piL3')='aguardando_whatsapp','tudo quebrado: o WhatsApp é confirmado e a indicação continua esperando');
insert into favoritos (usuario_id,anuncio_id) values ('user_piL3',:'a_ana');
drop trigger quebra on premiado_falhas; drop trigger quebra on premiado_telefones; drop trigger quebra on premiado_indicacoes;
select pg_temp.confere(pg_temp.decide('user_piL3',true)='valendo' and pg_temp.tem('user_piL3','indicado')=2,'e o painel ainda consegue aprovar');

-- 15b. A decisão diz quantos números cada um ganhou, e a lista recarregada diz o mesmo
savepoint contas;
-- Bia já trouxe mais de dez amigos hoje: sem isto, as próximas iriam para análise por outro motivo
select pg_temp.ajuste('indicacoes_dia_alerta','100') \g /dev/null
select pg_temp.ajuste('exigir_acao_real','true'), pg_temp.conta('user_piN'||n) from generate_series(1,6) n \g /dev/null
select pg_temp.indica('user_piBia','user_piN'||n), pg_temp.confirma('user_piN'||n,'558999994320'||n) from generate_series(1,5) n \g /dev/null
select pg_temp.confere((select count(*)=5 from premiado_indicacoes where indicado_id like 'user\_piN_' and estado='aguardando_acao'),'cinco esperando a ação');
select pg_temp.decisao('user_piN1',true) as d \gset
select pg_temp.confere(:'d'::jsonb='{"estado":"valendo","numeros_indicador":5,"numeros_indicado":2}' and pg_temp.na_lista('user_piN1')=:'d'::jsonb,'os dois ganham: '||:'d');
select pg_temp.decisao('user_piN5',false) as d \gset
select pg_temp.confere(:'d'::jsonb='{"estado":"recusada","numeros_indicador":0,"numeros_indicado":0}' and pg_temp.na_lista('user_piN5')=:'d'::jsonb,'recusada: ninguém tem número: '||:'d');
-- Cada um no próprio limite simplesmente não ganha: a indicação vale do mesmo jeito e o WhatsApp fica usado
savepoint limite;
select pg_temp.ajuste('limite_periodo','2') \g /dev/null
select pg_temp.decisao('user_piN2',true) as d \gset
select pg_temp.confere(:'d'::jsonb='{"estado":"valendo","numeros_indicador":0,"numeros_indicado":2}' and pg_temp.na_lista('user_piN2')=:'d'::jsonb,'quem indicou no limite: '||:'d');
select premiado_dar_numeros('user_piN3','captura','2027-01-01',2) \g /dev/null
select pg_temp.decisao('user_piN3',true) as d \gset
select pg_temp.confere(:'d'::jsonb='{"estado":"valendo","numeros_indicador":0,"numeros_indicado":0}' and pg_temp.na_lista('user_piN3')=:'d'::jsonb and pg_temp.zap_usado('5589999943203'),'os dois no limite: '||:'d');
-- Só o amigo sem número
select pg_temp.ajuste('limite_periodo','0'), pg_temp.ajuste('numeros_indicado','0') \g /dev/null
select pg_temp.decisao('user_piN4',true) as d \gset
select pg_temp.confere(:'d'::jsonb='{"estado":"valendo","numeros_indicador":5,"numeros_indicado":0}' and pg_temp.na_lista('user_piN4')=:'d'::jsonb,'o amigo sem número: '||:'d');
rollback to limite;
-- Em análise com números: aprovar conta os que passaram a valer
select premiado_marcar_origem('user_piBia','aparelho-bia',null), pg_temp.ajuste('exigir_acao_real','false') \g /dev/null
select pg_temp.indica('user_piBia','user_piN6','aparelho-bia'), pg_temp.confirma('user_piN6','5589999943206') \g /dev/null
select pg_temp.confere(pg_temp.decisao('user_piN6',true)='{"estado":"valendo","numeros_indicador":5,"numeros_indicado":2}','a suspeita aprovada também diz as contas');

-- 15c. Acabaram os 100 mil números do período: ninguém ganharia nada, então a indicação espera e o WhatsApp não é gasto
select id as cheio from premiado_edicoes where microrregiao_id=:'reg' and sabado=pg_temp.sabado() \gset
insert into premiado_numeros (edicao_id,numero,acao,origem,ordem)
  select :'cheio',lpad(g::text,5,'0'),'captura','cheio',g from generate_series(0,99999) g on conflict do nothing;
select pg_temp.recusa_decisao('user_piN2',true,'55000','Acabaram os números deste período') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piN2')='aguardando_acao' and not pg_temp.zap_usado('5589999943202') and (select decidido_em is null from premiado_indicacoes where indicado_id='user_piN2'),'aprovar sem número nenhum: continua sem decisão');
-- No crédito automático também: vai para a lista do painel, sem contar como falha
select count(*) as falhas from premiado_falhas \gset
select pg_temp.conta('user_piP'||n), pg_temp.indica('user_piBia','user_piP'||n), pg_temp.confirma('user_piP'||n,'558999994321'||n) from generate_series(1,3) n \g /dev/null
select pg_temp.confere((select count(*)=3 and bool_and(i.estado='em_analise' and i.motivo='numeros_acabaram' and i.confirmado_em is not null and p.whatsapp_verificado_em is not null) from premiado_indicacoes i join perfis p on p.id=i.indicado_id where p.id like 'user\_piP_')
  and not pg_temp.zap_usado('5589999943211') and (select count(*)=0 from premiado_numeros where usuario_id like 'user\_piP_') and (select count(*)=:falhas from premiado_falhas),'automático: espera na lista, WhatsApp guardado');
select pg_temp.confere(exists(select 1 from notificacoes where usuario_id='user_piAdmin' and chave='premiado:esgotado:'||:'cheio'),'e o administrador é avisado de que acabou');
select pg_temp.confere((select (x->>'aberta')::boolean and x->>'motivo'='numeros_acabaram' from jsonb_array_elements(pg_temp.lista(:'reg','para_decidir')) x where x->>'id'=pg_temp.ind('user_piP1')::text),'dá para decidir no painel');
select pg_temp.recusa_decisao('user_piP1',true,'55000','Acabaram os números deste período') \g /dev/null
insert into favoritos (usuario_id,anuncio_id) values ('user_piP1',:'a_ana');
select pg_temp.confere(pg_temp.situacao('user_piP1')='em_analise:numeros_acabaram' and not pg_temp.zap_usado('5589999943211'),'tentar de novo com tudo acabado não muda nada');
select pg_temp.confere(pg_temp.decide('user_piP3',false)='recusada' and pg_temp.situacao('user_piP3')='recusada:recusada_no_painel','recusar continua possível');
-- Programa desligado depois: o aviso é o de desligado, não o de números acabados
select pg_temp.ajuste('ligado','false') \g /dev/null
select pg_temp.recusa_decisao('user_piP1',true,'22023','desligado') \g /dev/null
select pg_temp.ajuste('ligado','true') \g /dev/null
-- Quem está no próprio limite não receberia nem se houvesse número: vale a regra de sempre
savepoint limite;
select pg_temp.ajuste('limite_periodo','1') \g /dev/null
update premiado_numeros set usuario_id='user_piN3' where edicao_id=:'cheio' and origem='cheio' and ordem=(select min(ordem) from premiado_numeros where edicao_id=:'cheio' and origem='cheio');
select pg_temp.confere(pg_temp.decisao('user_piN3',true)='{"estado":"valendo","numeros_indicador":0,"numeros_indicado":0}' and pg_temp.zap_usado('5589999943203'),'os dois no limite, com os números acabados');
rollback to limite;
-- Sobrou um número só: um dos dois ganha, e a indicação vale
savepoint sobra;
delete from premiado_numeros where id=(select id from premiado_numeros where edicao_id=:'cheio' and origem='cheio' limit 1);
select pg_temp.decisao('user_piN3',true) as d \gset
select pg_temp.confere(:'d'::jsonb->>'estado'='valendo' and (:'d'::jsonb->>'numeros_indicador')::int+(:'d'::jsonb->>'numeros_indicado')::int=1 and pg_temp.zap_usado('5589999943203'),'o último número: '||:'d');
rollback to sobra;
-- Com suspeita também espera; quando houver números, a nova tentativa sozinha não pode fazer valer
select pg_temp.conta('user_piP4'), pg_temp.indica('user_piBia','user_piP4','aparelho-bia'), pg_temp.confirma('user_piP4','5589999943214') \g /dev/null
select pg_temp.confere(pg_temp.situacao('user_piP4')='em_analise:numeros_acabaram' and pg_temp.suspeitas('user_piP4')='mesmo_aparelho' and pg_temp.dados('user_piP4','true')=0,'suspeita, e os números acabaram');
-- Abriu o período seguinte: o painel aprova, ou a próxima ação do amigo completa
update premiado_edicoes set sabado='2020-02-01',abre_em='2020-01-04 00:00-03',fecha_em='2020-02-01 00:00-03' where id=:'cheio';
select pg_temp.confere(pg_temp.decisao('user_piP1',true)='{"estado":"valendo","numeros_indicador":5,"numeros_indicado":2}' and pg_temp.zap_usado('5589999943211'),'no período seguinte, aprovar dá os números');
insert into favoritos (usuario_id,anuncio_id) values ('user_piP2',:'a_ana');
select pg_temp.confere(pg_temp.na_lista('user_piP2')='{"estado":"valendo","numeros_indicador":5,"numeros_indicado":2}' and pg_temp.dados('user_piP2','e.fecha_em>now()')=7,'ou a próxima ação do amigo');
insert into favoritos (usuario_id,anuncio_id) values ('user_piP4',:'a_ana');
select pg_temp.confere(pg_temp.situacao('user_piP4')='em_analise' and pg_temp.suspeitas('user_piP4')='mesmo_aparelho' and pg_temp.zap_usado('5589999943214')
  and pg_temp.dados('user_piP4','n.estado=''em_analise''')=7 and pg_temp.dados('user_piP4','true')=7,'a suspeita volta para análise com os números em análise');
select pg_temp.confere(pg_temp.decisao('user_piP4',true)='{"estado":"valendo","numeros_indicador":5,"numeros_indicado":2}','e só o painel faz valer');
rollback to contas;

-- 16. Conta final: cada número confirmado rendeu no máximo uma indicação
select pg_temp.confere((select max(c)=1 from (select count(*) as c from premiado_numeros where acao='indicado' and ordem=1 group by origem) x)
  and (select count(*) from premiado_indicacoes where estado='valendo' or (estado='em_analise' and motivo is null) or exists(select 1 from premiado_numeros n where n.origem=premiado_indicacoes.id::text))
    <=(select count(*) from premiado_telefones where usado_em is not null),'um número, no máximo uma indicação');
rollback;

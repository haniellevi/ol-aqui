\set ON_ERROR_STOP on
\set QUIET on
-- Mercado Premiado, dados da pessoa: o que sai em "Baixar meus dados", o que sobra de uma conta apagada e a faxina das falhas.
-- O que não pode acontecer: o arquivo contar quem é o amigo, a conta apagada continuar ligada a um número ou a um sorteio,
-- e a conta que só perde os dados (tem pagamento ou conteúdo congelado) guardar mais do que a que é apagada inteira.
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text) returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo or position(trecho in sqlerrm)=0 then raise; end if; end $$;
-- Roda uma consulta de um valor só como a administradora logada no painel
create or replace function pg_temp.painel(comando text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub','user_pzEquipe',true), set_config('request.jwt.claim.role','authenticated',true), set_config('role','authenticated',true);
  execute comando into r;
  perform set_config('role','postgres',true), set_config('request.jwt.claim.sub','',true), set_config('request.jwt.claim.role','',true);
  return r;
end $$;
create or replace function pg_temp.id(n integer) returns uuid language sql as $$ select ('94700000-0000-4000-a000-'||lpad(n::text,12,'0'))::uuid $$;
create or replace function pg_temp.foto(p_conta text, n integer) returns text language sql as $$
  select 'https://abc.supabase.co/storage/v1/object/public/anuncios/'||p_conta||'/premiado/admin-'||n||'.webp' $$;
-- Tudo o que o Premiado guarda, para comparar os caminhos da exclusão
create or replace function pg_temp.retrato() returns jsonb language sql as $$
  select jsonb_build_object(
    'codigos',(select jsonb_agg(to_jsonb(x) order by x.usuario_id) from premiado_codigos x),
    'numeros',(select jsonb_agg(to_jsonb(x) order by x.id) from premiado_numeros x),
    'indicacoes',(select jsonb_agg(to_jsonb(x) order by x.id) from premiado_indicacoes x),
    'edicoes',(select jsonb_agg(to_jsonb(x) order by x.id) from premiado_edicoes x),
    'falhas',(select jsonb_agg(to_jsonb(x) order by x.id) from premiado_falhas x),
    'aparelhos',(select jsonb_agg(to_jsonb(x) order by x.id) from premiado_aparelhos x),
    'telefones',(select jsonb_agg(to_jsonb(x) order by x.resumo) from premiado_telefones x)) $$;

-- Uma pessoa com tudo: código, aparelhos, números em dois períodos, três amigos indicados, entrou por indicação, ganhou
-- duas vezes e teve uma falha. As outras contas têm nome, telefone, código e aparelho fáceis de achar num texto.
select id as reg from microrregioes where slug='corrente-pi' \gset
insert into perfis (id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,e_admin) values
 ('user_pzEu',:'reg','Eunice Própria','Corrente','5589999947001',now(),false),
 ('user_pzQuem',:'reg','Quintino Segredo','Gilbués','5589999947002',now(),false),
 ('user_pzAmigo1',:'reg','Amarildo Segredo','Bom Jesus','5589999947003',now(),false),
 ('user_pzAmigo2',:'reg','Amanda Segredo','Parnaguá','5589999947004',now(),false),
 ('user_pzAmigo3',:'reg','Américo Segredo','Curimatá','5589999947005',null,false),
 ('user_pzEquipe',:'reg','Equipe Segredo','Corrente','5589999947006',now(),true),
 ('user_pzNunca',:'reg','Nunca participou','Corrente','5589999947007',now(),false);
insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,tipo,plano,status,teste_expira_em)
 values ('user_pzEu',:'reg','q947-loja','Loja 947','Corrente','loja','teste','ativa',now()+interval '10 days') returning id as loja \gset
delete from premiado_falhas; delete from premiado_telefones;
insert into premiado_codigos (usuario_id,codigo,cliques,aparelho,ip,criado_em) values
 ('user_pzEu','EUABC23',7,'aparelho-proprio','203.0.113.7','2027-01-10 12:00-03'),
 ('user_pzQuem','QUEM234',3,'aparelho-do-quem','203.0.113.8','2027-01-09 12:00-03'),
 ('user_pzAmigo1','AMGA234',1,'aparelho-do-amigo','203.0.113.9','2027-01-11 12:00-03');
insert into premiado_aparelhos (usuario_id,endpoint,criado_em) values
 ('user_pzEu','https://fcm.googleapis.com/fcm/send/segredo-eu-1','2027-01-12 09:00-03'),
 ('user_pzEu','https://fcm.googleapis.com/fcm/send/segredo-eu-2','2027-01-13 09:00-03'),
 ('user_pzAmigo1','https://fcm.googleapis.com/fcm/send/segredo-amigo','2027-01-12 09:00-03');
insert into premiado_edicoes (id,microrregiao_id,sabado,abre_em,fecha_em,status,premio_titulo,concurso,extracao_em,numero_loteria,numero_ganhador,
   ganhador_id,ganhador_nome,ganhador_cidade,total_numeros,total_pessoas,vizinhos,foto_ganhador_url,foto_autorizada,entregue_em,confirmado_por,confirmado_em) values
 (pg_temp.id(1),:'reg','2027-02-06','2027-01-02 00:00-03','2027-02-06 00:00-03','confirmada','Cesta de teste',6101,'2027-02-06','10000','10001',
   'user_pzEu','Eunice','Corrente',5,3,array['10001','20002'],pg_temp.foto('user_pzEu',1),true,'2027-02-08 10:00-03','user_pzEquipe','2027-02-07 10:00-03'),
 (pg_temp.id(2),:'reg','2027-03-06','2027-02-06 00:00-03','2027-03-06 00:00-03','confirmada','Panela de teste',6102,'2027-03-06','30000','30001',
   'user_pzEu','Eunice','Corrente',2,2,array['30001'],pg_temp.foto('user_pzEu',2),false,null,'user_pzEquipe','2027-03-07 10:00-03'),
 (pg_temp.id(3),:'reg','2027-04-03','2027-03-06 00:00-03','2027-04-03 00:00-03','confirmada','Rádio de teste',6103,'2027-04-03','40000','40001',
   'user_pzAmigo1','Amarildo','Bom Jesus',2,2,array['40001','40002'],pg_temp.foto('user_pzAmigo1',3),true,null,'user_pzEquipe','2027-04-04 10:00-03');
insert into premiado_indicacoes (id,indicador_id,indicado_id,suspeitas,estado,motivo,decidido_por,decidido_em,criado_em,confirmado_em) values
 (pg_temp.id(11),'user_pzEu','user_pzAmigo1','{mesmo_aparelho}','valendo',null,'user_pzEquipe','2027-01-15 12:00-03','2027-01-14 12:00-03','2027-01-14 13:00-03'),
 (pg_temp.id(12),'user_pzEu','user_pzAmigo2','{mesma_internet}','recusada','whatsapp_repetido','user_pzEquipe','2027-01-16 12:00-03','2027-01-15 12:00-03','2027-01-15 13:00-03'),
 (pg_temp.id(13),'user_pzEu','user_pzAmigo3','{}','aguardando_whatsapp',null,null,null,'2027-01-16 12:00-03',null),
 (pg_temp.id(14),'user_pzQuem','user_pzEu','{muitas_no_dia}','valendo',null,null,null,'2027-01-10 11:00-03','2027-01-10 11:30-03');
insert into premiado_numeros (edicao_id,numero,usuario_id,acao,origem,ordem,estado,motivo,criado_em) values
 (pg_temp.id(1),'10001','user_pzEu','captura','2027-01-11',1,'valendo',null,'2027-01-11 09:00-03'),
 (pg_temp.id(1),'10002','user_pzEu','indicou',pg_temp.id(11)::text,1,'valendo',null,'2027-01-14 13:00-03'),
 (pg_temp.id(1),'10003','user_pzEu','indicou',pg_temp.id(11)::text,2,'valendo',null,'2027-01-14 13:00-03'),
 (pg_temp.id(1),'10004','user_pzEu','indicou',pg_temp.id(12)::text,1,'cancelado','indicacao_recusada','2027-01-15 13:00-03'),
 (pg_temp.id(1),'10005','user_pzAmigo1','indicado',pg_temp.id(11)::text,1,'valendo',null,'2027-01-14 13:00-03'),
 (pg_temp.id(1),'10006','user_pzQuem','indicou',pg_temp.id(14)::text,1,'valendo',null,'2027-01-10 11:30-03'),
 (pg_temp.id(1),'10007','user_pzEu','indicado',pg_temp.id(14)::text,1,'em_analise','nota interna','2027-01-10 11:30-03'),
 (pg_temp.id(2),'30001','user_pzEu','captura','2027-02-08',1,'valendo',null,'2027-02-08 09:00-03'),
 (pg_temp.id(3),'40001','user_pzAmigo1','captura','2027-03-08',1,'valendo',null,'2027-03-08 09:00-03');
insert into premiado_falhas (usuario_id,acao,origem,erro,codigo) values
 ('user_pzEu','anuncio','x','erro interno secreto','P0001'),('user_pzAmigo1','anuncio','y','erro interno secreto','P0001');
insert into premiado_telefones (resumo,visto_em,usado_em) values (premiado_resumo_telefone('5589999947001'),now(),now());

-- 1. Acesso: só a chave de serviço
select pg_temp.confere(count(*)=2 and bool_and(p.prosecdef and p.proconfig @> array['search_path=public, extensions'] and not has_function_privilege('anon',p.oid,'execute')
    and not has_function_privilege('authenticated',p.oid,'execute') and has_function_privilege('service_role',p.oid,'execute')),'guarda das funções: '||coalesce(string_agg(p.proname,','),'nenhuma'))
  from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('conta_premiado','premiado_apagar_conta');
set local role anon;
select pg_temp.recusa($q$select conta_premiado('user_pzEu')$q$,'42501','permission denied'), pg_temp.recusa($q$select premiado_apagar_conta('user_pzEu')$q$,'42501','permission denied') \g /dev/null
set local role authenticated; set local request.jwt.claim.role='authenticated'; set local request.jwt.claim.sub='user_pzEu';
select pg_temp.recusa($q$select conta_premiado('user_pzEu')$q$,'42501','permission denied'), pg_temp.recusa($q$select premiado_apagar_conta('user_pzEu')$q$,'42501','permission denied') \g /dev/null
reset role; set local request.jwt.claim.role=''; set local request.jwt.claim.sub='';
-- O endereço do aparelho é segredo até para a chave de serviço, que só mexe nos aparelhos pelas funções
select pg_temp.confere(not has_table_privilege('service_role','premiado_aparelhos','delete') and not has_any_column_privilege('service_role','premiado_aparelhos','select'),'aparelhos só pelas funções');

-- 2. Baixar meus dados: tudo que é da pessoa, com o programa desligado
select pg_temp.confere(not premiado_ligado(:'reg'),'o programa está desligado neste teste');
set local role service_role;
select conta_premiado('user_pzEu') as eu, conta_premiado('user_pzNunca') as nunca, conta_premiado('user_pzNaoExiste') as ninguem \gset
reset role;
select pg_temp.confere((select array_agg(k order by k) from jsonb_object_keys(:'eu'::jsonb) k)
  =array['aparelhos_com_lembrete','codigo_de_indicacao','entrou_por_indicacao','indicacoes_feitas','numeros','sorteios_ganhos'],'partes do arquivo');
select pg_temp.confere(:'eu'::jsonb->'codigo_de_indicacao'=jsonb_build_object('codigo','EUABC23','toques_no_link',7,'criado_em','2027-01-10 12:00-03'::timestamptz),'código: '||(:'eu'::jsonb->>'codigo_de_indicacao'));
select pg_temp.confere(jsonb_array_length(:'eu'::jsonb->'numeros')=6
  and :'eu'::jsonb->'numeros' @> jsonb_build_array(
    jsonb_build_object('periodo','2027-02-06','numero','10001','acao','captura','estado','valendo','motivo_do_cancelamento',null,'criado_em','2027-01-11 09:00-03'::timestamptz),
    jsonb_build_object('periodo','2027-02-06','numero','10004','acao','indicou','estado','cancelado','motivo_do_cancelamento','indicacao_recusada'),
    jsonb_build_object('periodo','2027-02-06','numero','10007','acao','indicado','estado','em_analise','motivo_do_cancelamento',null),
    jsonb_build_object('periodo','2027-03-06','numero','30001')),'números: '||(:'eu'::jsonb->>'numeros'));
select pg_temp.confere(:'eu'::jsonb->'indicacoes_feitas'=jsonb_build_array(
    jsonb_build_object('estado','valendo','registrada_em','2027-01-14 12:00-03'::timestamptz,'confirmada_em','2027-01-14 13:00-03'::timestamptz,'numeros_ganhos',2),
    jsonb_build_object('estado','recusada','registrada_em','2027-01-15 12:00-03'::timestamptz,'confirmada_em','2027-01-15 13:00-03'::timestamptz,'numeros_ganhos',0),
    jsonb_build_object('estado','aguardando_whatsapp','registrada_em','2027-01-16 12:00-03'::timestamptz,'confirmada_em',null,'numeros_ganhos',0)),'indicações feitas: '||(:'eu'::jsonb->>'indicacoes_feitas'));
select pg_temp.confere(:'eu'::jsonb->'entrou_por_indicacao'=jsonb_build_object('entrou',true,'estado','valendo','registrada_em','2027-01-10 11:00-03'::timestamptz),'entrou por indicação: '||(:'eu'::jsonb->>'entrou_por_indicacao'));
select pg_temp.confere(:'eu'::jsonb->'sorteios_ganhos'=jsonb_build_array(
    jsonb_build_object('periodo','2027-02-06','numero','10001','premio','Cesta de teste','nome','Eunice','cidade','Corrente','foto_url',pg_temp.foto('user_pzEu',1),'entregue',true,'entregue_em','2027-02-08 10:00-03'::timestamptz),
    jsonb_build_object('periodo','2027-03-06','numero','30001','premio','Panela de teste','nome','Eunice','cidade','Corrente','foto_url',null,'entregue',false,'entregue_em',null)),'sorteios ganhos: '||(:'eu'::jsonb->>'sorteios_ganhos'));
select pg_temp.confere(:'eu'::jsonb->'aparelhos_com_lembrete'=jsonb_build_object('quantos',2,'ligados_em',array['2027-01-12 09:00-03'::timestamptz,'2027-01-13 09:00-03']),'aparelhos: '||(:'eu'::jsonb->>'aparelhos_com_lembrete'));
-- Nada de outra pessoa nem de registro interno, em lugar nenhum do arquivo
select pg_temp.confere(position(lower(t) in lower(:'eu'))=0,'o arquivo mostra: '||t)
  from unnest(array['Quintino','Amarildo','Amanda','Américo','Segredo','Gilbués','Bom Jesus','Parnaguá','Curimatá','user_pzQuem','user_pzAmigo','user_pzEquipe','55899999470','QUEM234','AMGA234',
    'endpoint','https://fcm','aparelho-','203.0.113','mesmo_aparelho','mesma_internet','muitas_no_dia','suspeita','whatsapp_repetido','decidido','confirmado_por','erro interno','nota interna',
    '10005','10006','40001',pg_temp.id(11)::text,pg_temp.id(12)::text,pg_temp.id(13)::text,pg_temp.id(14)::text]) t;
select pg_temp.confere(position('admin-2.webp' in :'eu')=0,'foto sem autorização não sai como publicada');
select pg_temp.confere(:'nunca'::jsonb='{"codigo_de_indicacao":null,"numeros":[],"indicacoes_feitas":[],"entrou_por_indicacao":{"entrou":false,"estado":null,"registrada_em":null},"sorteios_ganhos":[],"aparelhos_com_lembrete":{"quantos":0,"ligados_em":[]}}'::jsonb
  and :'ninguem'::jsonb=:'nunca'::jsonb,'quem nunca participou recebe as listas vazias: '||:'nunca');
-- Ligado, na lixeira e bloqueada: o mesmo arquivo
savepoint ligado;
update configuracoes set valor='true' where chave='premiado.ligado' and microrregiao_id is null;
insert into lixeira_contas (usuario_id,apagar_apos,origem) values ('user_pzEu',now()+interval '30 days','usuario');
insert into contas_bloqueadas (usuario_id) values ('user_pzEu');
select pg_temp.confere(conta_premiado('user_pzEu')=:'eu'::jsonb,'ligado, na lixeira e bloqueada: o mesmo arquivo');
rollback to ligado;

-- 3. Conta apagada. Os três caminhos do site deixam o mesmo: perfil apagado, e perfil que só perde os dados por pagamento ou
--    por conteúdo congelado. E a chave do banco, sozinha, chega ao mesmo lugar.
-- Como lib/conta-exclusao.ts deixa o perfil que não pode sair
create or replace function pg_temp.tira_dados() returns void language sql as $$
  update perfis set nome='Conta excluída',whatsapp=null,whatsapp_verificado_em=null,whatsapp_origem='clerk',avatar_url=null,cidade=null,bairro=null,criado_ip=null,
    selo_negociador_certificado=false,e_admin=false where id='user_pzEu' $$;
savepoint inteira;
-- a) o perfil sai, como lib/conta-exclusao.ts faz
set local role service_role;
select revogar_conta_definitivamente('user_pzEu'), premiado_apagar_conta('user_pzEu') \g /dev/null
delete from perfis where id='user_pzEu';
reset role;
select pg_temp.confere(not exists(select 1 from perfis where id='user_pzEu'),'perfil apagado');
select pg_temp.retrato() as apagada \gset
rollback to inteira;
-- b) há pagamento: o banco recusa apagar e o perfil fica sem dados. A função pode rodar de novo.
insert into pagamentos (vitrine_id,microrregiao_id,tipo,plano_codigo,valor_centavos,status) values (:'loja',:'reg','assinatura','full',990,'pago');
set local role service_role;
select revogar_conta_definitivamente('user_pzEu'), premiado_apagar_conta('user_pzEu') \g /dev/null
select pg_temp.recusa($q$delete from perfis where id='user_pzEu'$q$,'23503','pagamentos_vitrine_id_fkey');
select pg_temp.tira_dados() \g /dev/null
select premiado_apagar_conta('user_pzEu') \g /dev/null
reset role;
select pg_temp.confere(exists(select 1 from perfis where id='user_pzEu'),'perfil ficou, sem dados');
select pg_temp.retrato() as anonimizada \gset
select pg_temp.confere(conta_premiado('user_pzEu')=:'nunca'::jsonb,'nada mais é achado por ela: '||conta_premiado('user_pzEu')::text);
rollback to inteira;
-- c) há conteúdo congelado, que é prova: o banco recusa apagar com outro código, e o perfil fica sem dados
insert into anuncios (id,vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,fotos,status)
select pg_temp.id(90),:'loja',id,'Sofá congelado','Corrente',10000,'{"estado":"novo"}',array['https://abc.supabase.co/storage/v1/object/public/anuncios/user_pzEu/x/1.webp'],'rascunho' from categorias where slug='sofas-e-poltronas';
update anuncios set status='congelado' where id=pg_temp.id(90);
set local role service_role;
select revogar_conta_definitivamente('user_pzEu'), premiado_apagar_conta('user_pzEu') \g /dev/null
select pg_temp.recusa($q$delete from perfis where id='user_pzEu'$q$,'55000','congelado');
select pg_temp.tira_dados() \g /dev/null
reset role;
select pg_temp.confere((select nome='Conta excluída' from perfis where id='user_pzEu') and (select status='congelado' from anuncios where id=pg_temp.id(90)),'perfil e prova ficaram, sem os dados da pessoa');
select pg_temp.retrato() as congelada \gset
select pg_temp.confere(conta_premiado('user_pzEu')=:'nunca'::jsonb,'congelado: nada mais é achado por ela: '||conta_premiado('user_pzEu')::text);
rollback to inteira;
-- d) só a chave estrangeira, sem a função: a única diferença é o ID na lista de falhas, que não tem chave
delete from perfis where id='user_pzEu';
select pg_temp.retrato() as chave \gset
rollback to inteira;
select pg_temp.confere(:'apagada'::jsonb=:'anonimizada'::jsonb,'apagada e anonimizada por pagamento deixam o mesmo');
select pg_temp.confere(:'apagada'::jsonb=:'congelada'::jsonb,'apagada e anonimizada por conteúdo congelado deixam o mesmo');
select pg_temp.confere(:'apagada'::jsonb-'falhas'=:'chave'::jsonb-'falhas','a função faz o que a chave estrangeira faria');
-- e) Volta de versão: o site antigo apaga a conta sem chamar premiado_apagar_conta. Com a versão nova de volta, o comando de
--    docs/auditoria/mercado-premiado-2027-01.md (o mesmo texto: tests/premiado-dados-pessoa.test.cjs confere) deixa igual.
--    Bloquear também põe a conta em contas_revogadas: quem está só bloqueado não pode perder nada; quem foi bloqueado e
--    depois excluído, sim (excluir tira o bloqueio).
insert into perfis (id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em) values
 ('user_pzBloq',:'reg','Bloqueada de teste','Corrente','5589999947011',now()),('user_pzBloqFim',:'reg','Bloqueada e excluída','Corrente','5589999947012',now());
insert into premiado_codigos (usuario_id,codigo,cliques,aparelho,ip) values ('user_pzBloq','BLQA234',2,'aparelho-bloq','203.0.113.11'),('user_pzBloqFim','BLQF234',2,'aparelho-bloqfim','203.0.113.12');
insert into premiado_aparelhos (usuario_id,endpoint) values ('user_pzBloq','https://fcm.googleapis.com/fcm/send/segredo-bloq'),('user_pzBloqFim','https://fcm.googleapis.com/fcm/send/segredo-bloqfim');
insert into premiado_edicoes (id,microrregiao_id,sabado,abre_em,fecha_em,status,concurso,extracao_em,numero_loteria,numero_ganhador,ganhador_id,ganhador_nome,ganhador_cidade,
   total_numeros,total_pessoas,vizinhos,foto_ganhador_url,foto_autorizada,confirmado_por,confirmado_em) values
 (pg_temp.id(4),:'reg','2027-05-01','2027-04-03 00:00-03','2027-05-01 00:00-03','confirmada',6104,'2027-05-01','50000','50001','user_pzBloq','Bloqueada','Corrente',1,1,array['50001'],pg_temp.foto('user_pzBloq',4),true,'user_pzEquipe','2027-05-02 10:00-03'),
 (pg_temp.id(5),:'reg','2027-06-05','2027-05-01 00:00-03','2027-06-05 00:00-03','confirmada',6105,'2027-06-05','60000','60001','user_pzBloqFim','Bloqueada','Corrente',1,1,array['60001'],pg_temp.foto('user_pzBloqFim',5),true,'user_pzEquipe','2027-06-06 10:00-03');
insert into premiado_indicacoes (id,indicador_id,indicado_id,estado,confirmado_em) values (pg_temp.id(15),'user_pzBloq','user_pzNunca','valendo',now()),(pg_temp.id(16),'user_pzBloqFim','user_pzEquipe','valendo',now());
insert into premiado_numeros (edicao_id,numero,usuario_id,acao,origem,ordem,estado) values
 (pg_temp.id(4),'50001','user_pzBloq','captura','2027-04-05',1,'valendo'),(pg_temp.id(4),'50002','user_pzBloq','indicou',pg_temp.id(15)::text,1,'valendo'),
 (pg_temp.id(5),'60001','user_pzBloqFim','captura','2027-05-03',1,'valendo');
insert into premiado_falhas (usuario_id,acao,origem,erro,codigo) values ('user_pzBloq','anuncio','z','erro','P0001'),('user_pzBloqFim','anuncio','w','erro','P0001');
-- As linhas ligadas a uma pessoa
create or replace function pg_temp.dela(p_id text) returns jsonb language sql as $f$
  select jsonb_object_agg(k,(select coalesce(jsonb_agg(l),'[]') from jsonb_array_elements(r->k) l
      where p_id in (l->>'usuario_id',l->>'ganhador_id',l->>'indicador_id',l->>'indicado_id')))
    from (select pg_temp.retrato() r) x, jsonb_object_keys(r) k where k<>'telefones' $f$;
select pg_temp.painel('select admin_bloquear_usuario(''user_pzBloq'',true,''teste'')::text'), pg_temp.painel('select admin_bloquear_usuario(''user_pzBloqFim'',true,''teste'')::text') \g /dev/null
select revogar_conta_definitivamente('user_pzEu'), revogar_conta_definitivamente('user_pzJaSaiu'), revogar_conta_definitivamente('user_pzBloqFim'), pg_temp.tira_dados() \g /dev/null
select pg_temp.confere((select array_agg(usuario_id order by usuario_id) @> array['user_pzBloq','user_pzBloqFim','user_pzEu','user_pzJaSaiu'] from contas_revogadas)
  and (select array_agg(usuario_id)=array['user_pzBloq'] from contas_bloqueadas),'as quatro estão revogadas, e só uma está bloqueada');
select pg_temp.dela('user_pzBloq') as bloqueada \gset
select pg_temp.confere((select bool_and(jsonb_array_length(v)>0) from jsonb_each(:'bloqueada'::jsonb) e(k,v)),'a bloqueada tem de tudo: '||:'bloqueada');
-- A referência: as mesmas contas, excluídas pelo site novo
savepoint referencia;
select premiado_apagar_conta('user_pzEu'), premiado_apagar_conta('user_pzJaSaiu'), premiado_apagar_conta('user_pzBloqFim') \g /dev/null
select pg_temp.retrato() as referencia \gset
rollback to referencia;
select pg_temp.confere(pg_temp.retrato()<>:'referencia'::jsonb,'o site antigo deixou dados para trás');
-- limpeza: começo
do $$
declare
  r       record;
  v_fotos text[];
begin
  -- Excluída é a revogada que não está bloqueada: bloquear também põe a conta em contas_revogadas
  for r in select c.usuario_id from public.contas_revogadas c
            where not exists (select 1 from public.contas_bloqueadas b where b.usuario_id = c.usuario_id)
            order by c.usuario_id loop
    select array_agg(e.foto_ganhador_url) into v_fotos from public.premiado_edicoes e where e.ganhador_id = r.usuario_id;
    perform public.premiado_apagar_conta(r.usuario_id);
    perform public.limpeza_enfileirar(v_fotos);
  end loop;
end $$;
-- limpeza: fim
select pg_temp.confere(pg_temp.dela('user_pzBloq')=:'bloqueada'::jsonb,'quem está só bloqueado não perde nada');
select pg_temp.confere((select bool_and(v='[]') from jsonb_each(pg_temp.dela('user_pzEu')) e(k,v)) and (select bool_and(v='[]') from jsonb_each(pg_temp.dela('user_pzBloqFim')) e(k,v)),'não sobrou nada das excluídas, nem da que foi bloqueada antes');
select pg_temp.confere(pg_temp.retrato()=:'referencia'::jsonb,'a limpeza deixa o mesmo que a exclusão pelo site novo');
select pg_temp.confere((select array_agg(url order by url)=array[pg_temp.foto('user_pzBloqFim',5),pg_temp.foto('user_pzEu',1),pg_temp.foto('user_pzEu',2)] from limpeza_arquivos where url like '%/premiado/%'),'vão para a fila só as fotos das excluídas');
-- Desbloquear devolve a conta como estava
select pg_temp.painel('select admin_bloquear_usuario(''user_pzBloq'',false,''teste'')::text') \g /dev/null
select pg_temp.confere(premiado_participa('user_pzBloq') and pg_temp.dela('user_pzBloq')=:'bloqueada'::jsonb,'desbloqueada, volta a participar com tudo o que tinha');
rollback to inteira;
-- O que sobra: nenhum vínculo com ela, as linhas dos outros intactas, o sorteio só com primeiro nome, cidade e número
select pg_temp.confere(position(t in :'apagada')=0,'sobrou: '||t) from unnest(array['user_pzEu','EUABC23','segredo-eu','Própria','aparelho-proprio','203.0.113.7']) t;
select pg_temp.confere(jsonb_array_length(:'apagada'::jsonb->'numeros')=9 and (select count(*)=6 from jsonb_array_elements(:'apagada'::jsonb->'numeros') n where n->'usuario_id'='null'),'os números ficam, sem dono');
select pg_temp.confere(count(*)=4 and count(*) filter (where i->'indicador_id'='null' and i->>'indicado_id' like 'user_pzAmigo%')=3
    and count(*) filter (where i->'indicado_id'='null' and i->>'indicador_id'='user_pzQuem')=1,'as indicações ficam, sem ela') from jsonb_array_elements(:'apagada'::jsonb->'indicacoes') i;
select pg_temp.confere(count(*) filter (where e->'ganhador_id'='null' and e->'foto_ganhador_url'='null' and e->'foto_autorizada'='false' and e->>'ganhador_nome'='Eunice'
      and e->>'ganhador_cidade'='Corrente' and e->>'confirmado_por'='user_pzEquipe')=2
    and count(*) filter (where e->>'ganhador_id'='user_pzAmigo1' and e->>'foto_ganhador_url'=pg_temp.foto('user_pzAmigo1',3))=1,
  'o sorteio publicado fica com primeiro nome, cidade e número, sem foto, e o do amigo não muda') from jsonb_array_elements(:'apagada'::jsonb->'edicoes') e;
select pg_temp.confere(jsonb_array_length(:'apagada'::jsonb->'codigos')=2 and jsonb_array_length(:'apagada'::jsonb->'aparelhos')=1,'código e aparelho dos outros ficam');
select pg_temp.confere(:'apagada'::jsonb#>>'{telefones,0,resumo}'=premiado_resumo_telefone('5589999947001'),'o resumo do WhatsApp fica, para a conta refeita não ganhar de novo');
select pg_temp.confere(count(*)=2 and count(*) filter (where f->'usuario_id'='null')=1,'a falha fica, sem dizer de quem') from jsonb_array_elements(:'apagada'::jsonb->'falhas') f;

-- 4. Número sem dono não concorre: com o sorteio ainda só na prévia, a conta apagada não pode ser escolhida
select (now() at time zone 'America/Fortaleza')::date-9 as sabado \gset
update premiado_edicoes set status='aberta',numero_ganhador=null,ganhador_id=null,ganhador_nome=null,ganhador_cidade=null,vizinhos=null,total_numeros=null,total_pessoas=null,
  entregue_em=null,confirmado_por=null,confirmado_em=null,sabado=:'sabado',abre_em=now()-interval '40 days',fecha_em=now()-interval '9 days',extracao_em=:'sabado' where id=pg_temp.id(1);
create or replace function pg_temp.confirma(p_numero text) returns text language sql as $$
  select pg_temp.painel(format('select admin_premiado_confirmar(%L,%L,%L)',e.id,p_numero,jsonb_build_object('numero',e.numero_loteria,'concurso',e.concurso,'data',e.extracao_em)))
    from premiado_edicoes e where e.id=pg_temp.id(1) $$;
create or replace function pg_temp.previsto() returns text language sql as $$
  select pg_temp.painel(format('select admin_premiado_previa(%L)',pg_temp.id(1)))::jsonb#>>'{ganhador,id}' $$;
select pg_temp.confere(pg_temp.previsto()='user_pzEu','antes, a prévia mostra a pessoa: '||pg_temp.previsto());
set local role service_role;
select revogar_conta_definitivamente('user_pzEu'), premiado_apagar_conta('user_pzEu') \g /dev/null
reset role;
select pg_temp.confere(pg_temp.previsto()='user_pzAmigo1','depois, a prévia mostra outra: '||pg_temp.previsto());
select pg_temp.recusa('select pg_temp.confirma(''10001'')','40001','O resultado mudou');
select pg_temp.confere(pg_temp.confirma('10005')='confirmada','confirma quem ainda tem conta');
-- A conta revogada não recebe mais nada, nem se alguma ação dela terminar depois
update configuracoes set valor='true' where chave='premiado.ligado' and microrregiao_id is null;
select pg_temp.confere(premiado_dar_numeros('user_pzEu','captura','depois',1)='{}' and not premiado_participa('user_pzEu'),'conta revogada não recebe número');

-- 5. Falhas: a limpeza diária que já existe apaga as de mais de 90 dias
update premiado_falhas set criado_em=now()-case when origem='x' then interval '89 days' else interval '91 days' end;
select falhas_limpar_diario_cron() \g /dev/null
select pg_temp.confere((select array_agg(origem)=array['x'] from premiado_falhas),'91 dias sai, 89 fica');
-- Falha ao guardar o WhatsApp: a linha diz de quem é num lugar só, que a exclusão e a troca de ID alcançam
create function public.pz_derruba() returns trigger language plpgsql as $$ begin raise exception 'falha sintética do telefone'; end $$;
create trigger pz_derruba before insert on premiado_telefones for each row execute function public.pz_derruba();
update perfis set whatsapp='5589999947099',whatsapp_verificado_em=now() where id='user_pzNunca';
select pg_temp.confere(count(*)=1 and bool_and(origem not like 'user\_%'),'a falha do telefone não repete o ID da pessoa') from premiado_falhas where usuario_id='user_pzNunca' and acao='telefone';
rollback;

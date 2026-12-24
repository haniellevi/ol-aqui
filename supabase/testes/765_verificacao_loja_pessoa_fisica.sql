\set ON_ERROR_STOP on
\set QUIET on
-- Loja verificada como pessoa física: exigências do envio, documento fora da IA, fila e decisão da equipe,
-- dados pessoais apagados em toda saída, prazo de 7 dias, exclusão da conta e permissões.
begin;
reset role;
select id as reg from microrregioes where slug='corrente-pi' \gset

create function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'Falhou: %', caso; end if;
end $$;
create function pg_temp.png(texto text) returns text language sql as $$ select encode(decode('89504e470d0a1a0a','hex')||convert_to(texto,'UTF8'),'base64') $$;
create function pg_temp.vid(n integer) returns uuid language sql as $$ select ('76500000-0000-4000-a000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.req(n integer) returns uuid language sql security definer as $$
  select id from verificacoes_loja where vitrine_id = pg_temp.vid(n) order by criado_em desc, id desc limit 1 $$;
create function pg_temp.loja(n integer, p_confirmado boolean default true) returns void language plpgsql security definer as $$
begin
  -- A loja só nasce com WhatsApp confirmado; o caso "sem WhatsApp" perde a confirmação depois.
  insert into perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
  values ('user_765x'||n, (select id from microrregioes where slug='corrente-pi'), 'Dono '||n, 'Corrente', '5589974'||lpad(n::text,6,'0'), now());
  insert into vitrines_lojas(id,dono_id,microrregiao_id,slug,nome,cidade,bairro,endereco,whatsapp,tipo)
  values (pg_temp.vid(n), 'user_765x'||n, (select id from microrregioes where slug='corrente-pi'), 'loja-765-'||n, 'Loja 765 '||n,
          'Corrente', 'Centro', 'Rua '||n, '5589974'||lpad(n::text,6,'0'), 'loja');
  if not p_confirmado then update perfis set whatsapp_verificado_em = null where id = 'user_765x'||n; end if;
end $$;
create function pg_temp.envia(n integer, p_verso boolean default true) returns text language sql security definer as $$
  select enviar_verificacao_loja_pf('user_765x'||n, 'Maria  das Dores Silva ', date '1980-05-10', pg_temp.png('frente '||n),
    case when p_verso then pg_temp.png('verso '||n) end, true) $$;
create function pg_temp.sem_dados(p_id uuid) returns boolean language sql security definer as $$
  select comprovante is null and tipo_comprovante is null and fachada is null and tipo_fachada is null
     and nome_completo is null and nascimento is null
    from verificacoes_loja where id = p_id $$;

insert into perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,e_admin) values
  ('user_765sup', :'reg', 'Suporte 765', 'Corrente', '5589979765001', now(), false),
  ('user_765mod', :'reg', 'Moderador 765', 'Corrente', '5589979765002', now(), false),
  ('user_765adm', :'reg', 'Admin 765', 'Corrente', '5589979765003', now(), true);
insert into equipe(usuario_id,papel,microrregiao_id,ativo) values
  ('user_765sup','suporte',null,true), ('user_765mod','moderador',null,true);

-- [1] Exigências do envio, uma por uma.
select pg_temp.loja(1);
select pg_temp.loja(2, false);
select pg_temp.confere(enviar_verificacao_loja_pf('user_765nada','Maria Silva','1980-05-10',pg_temp.png('a'),null,true)='conta', 'conta sem loja');
select pg_temp.confere(pg_temp.envia(2)='whatsapp', 'sem WhatsApp confirmado não envia');
select pg_temp.confere(enviar_verificacao_loja_pf('user_765x1','Maria Silva','1980-05-10',pg_temp.png('a'),null,false)='email', 'sem e-mail confirmado não envia');
select pg_temp.confere(enviar_verificacao_loja_pf('user_765x1','Maria Silva','1980-05-10',pg_temp.png('a'),null,null)='email', 'e-mail sem resposta não envia');
select pg_temp.confere(enviar_verificacao_loja_pf('user_765x1',x,'1980-05-10',pg_temp.png('a'),null,true)='nome', 'nome inválido: '||coalesce(x,'nulo'))
  from unnest(array[null,'','Maria','Maria 123','M S','Maria <b>Silva', repeat('Ana ',40)]) x;
select pg_temp.confere(enviar_verificacao_loja_pf('user_765x1','Maria Silva',x,pg_temp.png('a'),null,true)='nascimento', 'nascimento inválido')
  from unnest(array[null, date '1899-12-31', current_date+2]) x;
select pg_temp.confere(enviar_verificacao_loja_pf('user_765x1','Maria Silva',((now() at time zone 'America/Fortaleza')::date - interval '18 years' + interval '1 day')::date,pg_temp.png('a'),null,true)='idade', 'faz 18 amanhã: ainda não');
select pg_temp.confere(enviar_verificacao_loja_pf('user_765x1','Maria Silva','1980-05-10',a,b,true)='invalido', 'arquivo inválido')
  from (values (null::text,null::text), ('',null), ('@@@',null), (encode('texto puro','base64'),null), (pg_temp.png('a'),''), (pg_temp.png('a'),pg_temp.png('a'))) t(a,b);
select pg_temp.confere(not exists(select 1 from verificacoes_loja where vitrine_id in (pg_temp.vid(1),pg_temp.vid(2))), 'nada gravado nas recusas');

-- [2] Quem faz 18 hoje pode; o pedido vai direto para a equipe, com nome arrumado e sem CNPJ.
select pg_temp.loja(3);
select pg_temp.confere(enviar_verificacao_loja_pf('user_765x3','Ana Sá',((now() at time zone 'America/Fortaleza')::date - interval '18 years')::date,pg_temp.png('a'),null,true)='enviada', 'faz 18 hoje: pode');
select pg_temp.confere(pg_temp.envia(1)='enviada', 'envio certo');
select pg_temp.confere((select titular='pf' and status='equipe' and cnpj is null and nome_completo='Maria das Dores Silva' and nascimento='1980-05-10'
    and comprovante is not null and fachada is not null and prazo_em > now() and motivos_equipe='{pessoa_fisica}'
  from verificacoes_loja where id=pg_temp.req(1)), 'pedido gravado');
select pg_temp.confere((select verificacao_estado='pendente' and not selo_loja_verificada and cnpj is null from vitrines_lojas where id=pg_temp.vid(1)), 'loja segue sem selo');
select pg_temp.confere(pg_temp.envia(1)='pendente', 'um pedido aberto por vez');
select pg_temp.confere(enviar_verificacao_loja('user_765x1','11222333000181',pg_temp.png('c'),null)='pendente', 'os dois caminhos dividem o mesmo pedido aberto');

-- [3] O documento nunca entra na fila da IA: o banco recusa os status dela.
do $$ declare s text; begin
  foreach s in array array['enviada','analisando','revisao_amostra'] loop
    begin update verificacoes_loja set status=s where id=pg_temp.req(1); raise exception 'pf não podia ir para %', s;
    exception when check_violation then null; end;
  end loop;
end $$;

-- [4] O dono vê a situação e o caminho usado.
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='user_765x1';
do $$ declare r record; begin
  select * into r from minha_verificacao_loja_envio();
  assert r.status='equipe' and r.titular='pf' and not r.tem_cnpj and r.whatsapp_ok, 'situação do dono';
  begin perform enviar_verificacao_loja_pf('user_765x1','Maria Silva','1980-05-10','x',null,true); raise exception 'dono não chama direto';
  exception when insufficient_privilege then null; end;
  begin perform 1 from verificacoes_loja; raise exception 'dono não lê a tabela';
  exception when insufficient_privilege then null; end;
  begin perform * from admin_fila_verificacao_loja(); raise exception 'dono não lê a fila';
  exception when insufficient_privilege then null; end;
  begin perform verificacao_loja_expirar_pf(); raise exception 'dono não roda a limpeza';
  exception when insufficient_privilege then null; end;
  begin perform verificacao_loja_apagar_conta('user_765x1'); raise exception 'dono não apaga por aqui';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='user_765mod';
do $$ begin
  begin perform * from admin_fila_verificacao_loja(); raise exception 'moderador não lê a fila';
  exception when insufficient_privilege then null; end;
end $$;

-- [5] A equipe vê nome, nascimento e se o WhatsApp da loja é o confirmado; aprova sem mexer em CNPJ.
set local request.jwt.claim.sub='user_765sup';
do $$ declare r record; f record; begin
  select * into r from admin_fila_verificacao_loja() x where x.vitrine_id='76500000-0000-4000-a000-000000000001';
  assert r.titular='pf' and r.cnpj is null and r.nome_completo='Maria das Dores Silva' and r.nascimento='1980-05-10' and r.whatsapp_da_loja_confirmado and r.tem_fachada, 'dados na fila';
  select * into f from admin_arquivo_verificacao_loja(r.id,'comprovante');
  assert f.mime='image/png', 'frente do documento';
  begin perform admin_decidir_verificacao_loja(r.id,'aprovar',null,false); raise exception 'exige conferência';
  exception when check_violation then null; end;
  begin perform admin_decidir_verificacao_loja(r.id,'correcao','cnpj_inativo',false); raise exception 'motivo de CNPJ não vale para pf';
  exception when check_violation then null; end;
  perform admin_decidir_verificacao_loja(r.id,'aprovar',null,true);
end $$;
reset role;
select pg_temp.confere(pg_temp.sem_dados(pg_temp.req(1)), 'aprovar apaga documento, nome e nascimento');
select pg_temp.confere((select status='aprovada' and titular='pf' and decidido_por='user_765sup' and decidido_em is not null from verificacoes_loja where id=pg_temp.req(1)), 'fica só o resultado');
select pg_temp.confere((select selo_loja_verificada and verificacao_estado='aprovada' and cnpj is null and cnpj_conferido_em is null from vitrines_lojas where id=pg_temp.vid(1)), 'selo sem CNPJ');
select pg_temp.confere(pg_temp.envia(1)='verificada', 'já verificada não reenvia');
select pg_temp.confere((select count(*)=1 from notificacoes where usuario_id='user_765x1' and tipo='verificacao_aprovada'), 'dono avisado uma vez');
select pg_temp.confere(not exists(select 1 from vitrines_acoes_admin where vitrine_id=pg_temp.vid(1) and (motivo||coalesce(detalhes::text,'')) ~* 'maria|1980'), 'histórico sem dado pessoal');

-- [6] Correção e recusa também apagam; o motivo novo chega à loja; quem corrige pode enviar de novo.
select pg_temp.loja(4);
select pg_temp.confere(pg_temp.envia(4,false)='enviada', 'só a frente também vale');
set local role authenticated;
set local request.jwt.claim.sub='user_765sup';
do $$ declare v uuid; begin
  select id into v from admin_fila_verificacao_loja() where vitrine_id='76500000-0000-4000-a000-000000000004';
  perform admin_decidir_verificacao_loja(v,'correcao','dados_nao_batem',false);
end $$;
reset role;
select pg_temp.confere(pg_temp.sem_dados(pg_temp.req(4)), 'correção apaga');
select pg_temp.confere((select verificacao_motivo='dados_nao_batem' from vitrines_lojas where id=pg_temp.vid(4)), 'motivo na loja');
select pg_temp.confere((select texto ~ 'documento' from notificacoes where usuario_id='user_765x4' order by criado_em desc limit 1), 'aviso fala do documento');
select pg_temp.confere(pg_temp.envia(4)='enviada', 'reenvio depois da correção');

-- [7] Cadastro que mudou no meio: não aprova; recusar continua possível.
update vitrines_lojas set endereco='Rua nova' where id=pg_temp.vid(4);
set local role authenticated;
set local request.jwt.claim.sub='user_765sup';
do $$ declare v uuid; begin
  select id into v from admin_fila_verificacao_loja() where vitrine_id='76500000-0000-4000-a000-000000000004';
  begin perform admin_decidir_verificacao_loja(v,'aprovar',null,true); raise exception 'não podia aprovar cadastro mudado';
  exception when raise_exception then if sqlerrm !~ 'mudaram' then raise; end if; end;
  perform admin_decidir_verificacao_loja(v,'recusar','documento_invalido',false);
end $$;
reset role;
select pg_temp.confere(pg_temp.sem_dados(pg_temp.req(4)), 'recusa apaga');

-- [8] WhatsApp da loja diferente do confirmado aparece para a equipe; loja com CNPJ usa o outro caminho.
update vitrines_lojas set whatsapp='5589974999999' where id=pg_temp.vid(3);
select pg_temp.confere((select not (v.id is null) from verificacoes_loja v where v.id=pg_temp.req(3)), 'pedido 3 existe');
set local role authenticated;
set local request.jwt.claim.sub='user_765sup';
do $$ begin
  assert (select not whatsapp_da_loja_confirmado from admin_fila_verificacao_loja() where vitrine_id='76500000-0000-4000-a000-000000000003'), 'número diferente sinalizado';
end $$;
reset role;
select pg_temp.loja(5);
update vitrines_lojas set cnpj='11222333000765' where id=pg_temp.vid(5);
select pg_temp.confere(pg_temp.envia(5)='tem_cnpj', 'loja com CNPJ não usa o caminho pf');

-- [9] Prazo de 7 dias: apaga tudo, avisa e deixa reenviar. Antes do prazo não mexe. Loja fora do ar também sai.
select pg_temp.loja(6); select pg_temp.loja(7); select pg_temp.loja(8);
select pg_temp.confere(pg_temp.envia(n)='enviada', 'envio '||n) from generate_series(6,8) n;
update verificacoes_loja set criado_em=now()-interval '6 days 23 hours 30 minutes' where id=pg_temp.req(6);
update verificacoes_loja set criado_em=now()-interval '6 days 20 hours' where id=pg_temp.req(7);
update vitrines_lojas set status='suspensa' where id=pg_temp.vid(8);
update verificacoes_loja set criado_em=now()-interval '8 days' where id=pg_temp.req(8);
select pg_temp.confere(verificacao_loja_expirar_pf()=2, 'expira o 6 e o 8');
select pg_temp.confere(pg_temp.sem_dados(pg_temp.req(6)) and pg_temp.sem_dados(pg_temp.req(8)), 'prazo apaga');
select pg_temp.confere((select status='correcao' and motivo='prazo_esgotado' from verificacoes_loja where id=pg_temp.req(6)), 'pedido vencido');
select pg_temp.confere((select verificacao_estado='correcao' and verificacao_motivo='prazo_esgotado' from vitrines_lojas where id=pg_temp.vid(6)), 'loja pode reenviar');
select pg_temp.confere((select status='obsoleta' from verificacoes_loja where id=pg_temp.req(8)), 'loja fora do ar: fecha sem pedir correção');
select pg_temp.confere(not exists(select 1 from notificacoes where usuario_id='user_765x8' and tipo='verificacao_falta_algo'), 'loja fora do ar não recebe pedido de novo envio');
select pg_temp.confere(not pg_temp.sem_dados(pg_temp.req(7)), 'dentro do prazo continua');
select pg_temp.confere((select count(*)=1 from notificacoes where usuario_id='user_765x6' and tipo='verificacao_falta_algo'), 'um aviso do prazo');
select pg_temp.confere(verificacao_loja_expirar_pf()=0, 'rodar de novo não muda nada');
select pg_temp.confere(pg_temp.envia(6)='enviada', 'reenvio depois do prazo');

-- [10] Revisão manual antiga não dá o selo com documento esperando; recusar fecha o pedido e apaga os dados.
select set_config('teste.rev765', (select verificacao_revisao::text from vitrines_lojas where id=pg_temp.vid(7)), true);
set local role authenticated;
set local request.jwt.claim.sub='user_765sup';
do $$ begin
  begin perform admin_revisar_loja('76500000-0000-4000-a000-000000000007', current_setting('teste.rev765')::integer, 'aprovar', null, true, true, true);
    raise exception 'o atalho não pode dar o selo sem o documento';
  exception when check_violation then assert sqlerrm ~ 'só pela fila', sqlerrm; end;
end $$;
reset role;
select pg_temp.confere(not pg_temp.sem_dados(pg_temp.req(7)) and (select not selo_loja_verificada from vitrines_lojas where id=pg_temp.vid(7)), 'atalho barrado: sem selo e documento no lugar');
set local role authenticated;
select admin_revisar_loja('76500000-0000-4000-a000-000000000007', current_setting('teste.rev765')::integer, 'recusar', 'titularidade', false, false, false);
reset role;
select pg_temp.confere(pg_temp.sem_dados(pg_temp.req(7)), 'revisão manual apaga');
-- Sem pedido aberto o atalho continua fechado: 7 recusada, 3 volta como correção, 1 já teve selo e mudou o cadastro,
-- 2 e 20 não têm CNPJ e nunca tiveram pedido aceito.
set local role authenticated;
do $$ declare v uuid; begin
  select id into v from admin_fila_verificacao_loja() where vitrine_id='76500000-0000-4000-a000-000000000003';
  perform admin_decidir_verificacao_loja(v,'correcao','arquivo_ilegivel',false);
end $$;
reset role;
update vitrines_lojas set endereco='Outra rua' where id=pg_temp.vid(1);
create function pg_temp.atalho(n integer) returns text language plpgsql as $$
declare rev integer; begin
  reset role;
  select verificacao_revisao into rev from vitrines_lojas where id=pg_temp.vid(n);
  set local role authenticated;
  begin perform admin_revisar_loja(pg_temp.vid(n), rev, 'aprovar', null, true, true, true); reset role; return 'aprovou';
  exception when check_violation then reset role; return sqlerrm; end;
end $$;
select pg_temp.loja(20);
select pg_temp.confere(pg_temp.atalho(n) ~ 'só pela fila' and (select not selo_loja_verificada from vitrines_lojas where id=pg_temp.vid(n)), 'sem documento não há selo, loja '||n)
  from unnest(array[1,2,3,7,20]) n;
select pg_temp.confere(not exists(select 1 from verificacoes_loja where vitrine_id in (pg_temp.vid(2), pg_temp.vid(20))), 'lojas 2 e 20 nunca pediram');
-- A ação antiga "dar selo", só do administrador, também não serve de atalho.
set local request.jwt.claim.sub='user_765adm';
set local role authenticated;
do $$ declare n integer; begin
  foreach n in array array[1,2,3,7,20] loop
    begin perform admin_acao_loja(pg_temp.vid(n), 'dar_selo', 'tentando dar o selo'); raise exception 'deu o selo à loja %', n;
    exception when check_violation then assert sqlerrm ~ 'Use a revisão da loja', sqlerrm; end;
  end loop;
end $$;
reset role;
set local request.jwt.claim.sub='user_765sup';
-- Loja com CNPJ guardado segue na revisão manual de sempre (WhatsApp confirmado continua obrigatório).
update vitrines_lojas set cnpj='11222333000766' where id=pg_temp.vid(7);
update vitrines_lojas set cnpj='11222333000500' where id=pg_temp.vid(2);
-- O painel recebe a mesma regra; o dono da loja não consulta nada disso.
set local role authenticated;
select pg_temp.confere((select array_agg(so_pela_fila order by id) = array[true,false,true,false,false,true]
  from admin_verificacoes_lojas(array[pg_temp.vid(1),pg_temp.vid(2),pg_temp.vid(3),pg_temp.vid(5),pg_temp.vid(7),pg_temp.vid(20)])), 'painel sabe quem só aprova pela fila');
set local request.jwt.claim.sub='user_765x1';
do $$ begin
  begin perform verificacao_loja_so_pela_fila(pg_temp.vid(3)); raise exception 'dono não consulta a regra';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='user_765sup';
reset role;
select pg_temp.confere(pg_temp.atalho(7)='aprovou' and pg_temp.atalho(2) ~ 'WhatsApp', 'revisão manual de loja com CNPJ não muda');
-- Loja que ganhou CNPJ com o documento ainda esperando: continua só pela fila, e o painel sabe do documento.
select pg_temp.loja(21);
select pg_temp.confere(pg_temp.envia(21)='enviada', 'envio 21');
update vitrines_lojas set cnpj='11222333000521' where id=pg_temp.vid(21);
select pg_temp.confere(pg_temp.atalho(21) ~ 'só pela fila' and (select not selo_loja_verificada from vitrines_lojas where id=pg_temp.vid(21)), 'CNPJ não libera o atalho com documento esperando');
set local role authenticated;
select pg_temp.confere((select array_agg(documento_na_fila order by id) = array[false,true]
  from admin_verificacoes_lojas(array[pg_temp.vid(20),pg_temp.vid(21)])), 'painel sabe quem tem documento esperando');
reset role;
-- Quem já tinha o selo sem CNPJ não perde com a regra nova.
select verificacao_loja_definir(pg_temp.vid(20),'aprovada',null,'verificacao_aprovada','user_765sup',null);
select pg_temp.confere(verificacao_loja_so_pela_fila(pg_temp.vid(20)) and (select selo_loja_verificada from vitrines_lojas where id=pg_temp.vid(20)), 'selo antigo fica');

-- [11] Conta excluída: o pedido some, mesmo quando o perfil é só anonimizado.
set local role service_role;
set local request.jwt.claim.role='service_role';
select verificacao_loja_apagar_conta('user_765x6');
reset role;
select pg_temp.confere(not exists(select 1 from verificacoes_loja where perfil_id='user_765x6'), 'conta excluída sem pedidos');
select pg_temp.confere(exists(select 1 from verificacoes_loja where perfil_id='user_765x3'), 'pedidos dos outros ficam');

-- [12] CNPJ continua obrigatório no caminho da empresa, e a CHECK separa os dois.
do $$ begin
  begin insert into verificacoes_loja(vitrine_id,perfil_id,cnpj,identidade,revisao_loja,comprovante,tipo_comprovante)
    values (pg_temp.vid(5),'user_765x5',null,'x',1,'\x01','image/png'); raise exception 'empresa sem CNPJ';
  exception when check_violation then null; end;
end $$;

-- [13] Pedir para excluir a conta, excluir só a loja ou a equipe arquivar: documento, nome e nascimento saem na hora, sem aviso.
select pg_temp.loja(n) from generate_series(9,12) n;
select pg_temp.confere(pg_temp.envia(n)='enviada', 'envio '||n) from generate_series(9,12) n;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='user_765x9';
select pedir_exclusao_conta('EXCLUIR');
set local request.jwt.claim.sub='user_765x10';
select excluir_minha_loja('EXCLUIR');
reset role;
update vitrines_lojas set status='suspensa', arquivada_em=now() where id=pg_temp.vid(11);
select pg_temp.confere(pg_temp.sem_dados(pg_temp.req(n)) and (select status='obsoleta' from verificacoes_loja where id=pg_temp.req(n)), 'saiu do ar: dados apagados na hora, loja '||n) from generate_series(9,11) n;
select pg_temp.confere(not exists(select 1 from notificacoes where usuario_id in ('user_765x9','user_765x10','user_765x11') and tipo='verificacao_falta_algo'), 'sem aviso de envie de novo');
select pg_temp.confere(not pg_temp.sem_dados(pg_temp.req(12)), 'pedido das outras lojas continua');
-- Quem volta atrás na exclusão da loja pode enviar de novo.
set local role authenticated;
set local request.jwt.claim.sub='user_765x10';
select restaurar_minha_loja();
do $$ declare r record; begin
  select * into r from minha_verificacao_loja_envio();
  assert r.status='obsoleta', 'loja restaurada volta sem pedido aberto';
end $$;
reset role;
select pg_temp.confere(pg_temp.envia(10)='enviada', 'loja restaurada envia de novo');

-- [14] "Baixar meus dados": só os pedidos da própria pessoa, sem arquivo, parecer nem nome da equipe.
set local role authenticated;
set local request.jwt.claim.sub='user_765x12';
do $$ declare j jsonb := meus_pedidos_verificacao_loja(); begin
  assert jsonb_array_length(j)=1 and j->0->>'caminho'='pessoa_fisica' and j->0->>'status'='equipe', 'pedido aberto na exportação';
  assert j->0->>'nome_completo'='Maria das Dores Silva' and j->0->>'nascimento'='1980-05-10' and (j->0->>'documentos_guardados')::integer=2, 'dados enviados';
  assert (select array_agg(k order by k) from jsonb_object_keys(j->0) k)
    = array['caminho','cnpj','criado_em','decidido_em','documentos_guardados','id','motivo','nascimento','nome_completo','status'], 'só os campos da pessoa';
end $$;
set local request.jwt.claim.sub='user_765mod';
select pg_temp.confere(meus_pedidos_verificacao_loja()='[]'::jsonb, 'quem não enviou recebe lista vazia');
set local role anon;
do $$ begin
  begin perform meus_pedidos_verificacao_loja(); raise exception 'anônimo não chama';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;

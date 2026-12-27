\set ON_ERROR_STOP on
\set QUIET on
-- Etapa 1 · Tarefa 7: travas e funções do banco (N3, Q37, Q38, S36, S43).
-- Dados fictícios com prefixo t7. Cada bloco confere o comportamento certo, não a brecha.
begin;
reset role;
set local request.jwt.claim.role='';
set local request.jwt.claim.sub='';
select id as reg from microrregioes where slug='corrente-pi' \gset
select id as cat from categorias where slug='sofas-e-poltronas' \gset
select set_config('t7.reg', :'reg', false), set_config('t7.cat', :'cat', false) \g /dev/null

-- Confere um erro esperado (sqlstate e, se pedido, parte da mensagem). Se a operação passar, falha.
create function pg_temp.recusa(sql text, esperado text, mensagem text default '%') returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'Operação indevidamente permitida: %', sql;
exception when others then
  if sqlstate <> esperado or sqlerrm not like mensagem then raise; end if;
end $$;

-- Edita o anúncio ativo de teste, pela conta que estiver logada (passa pelo gatilho de WhatsApp).
-- O título muda a cada chamada: edição sem mudança de conteúdo não passa pela trava.
create function pg_temp.edita_anuncio() returns void language plpgsql as $$
begin
  update anuncios set titulo = 'Sofá t7 '||gen_random_uuid()::text where id = '92000000-0000-4000-c000-000000000001';
end $$;

-- Troca o valor da chave da trava (como administrador). Confere que a linha existe.
create function pg_temp.trava(v jsonb) returns void language plpgsql as $$
declare n integer;
begin
  update configuracoes set valor = v where chave = 'whatsapp.exigir_confirmacao' and microrregiao_id is null;
  get diagnostics n = row_count;
  assert n = 1, 'a chave whatsapp.exigir_confirmacao não existe para trocar o valor';
end $$;

-- ===== N3 · palavra do painel como texto literal =====
\echo '[N3-1] palavras com caractere especial no painel'
update configuracoes set valor='["c++","(teste","sofa.","preço?","a|b"]'::jsonb
 where chave='moderacao.palavras_bloqueadas' and microrregiao_id is null;
do $$
begin
  assert position('palavra_bloqueada(' in pg_get_functiondef('public.texto_bloqueado(text,uuid)'::regprocedure)) > 0,
    'texto_bloqueado voltou a montar expressão regular com a palavra do painel';
  assert position('palavra_bloqueada(' in pg_get_functiondef('public.filtro_moderacao()'::regprocedure)) > 0,
    'filtro_moderacao voltou a montar expressão regular com a palavra do painel';
  assert position('palavra_bloqueada(' in pg_get_functiondef('public.enviar_mensagem(uuid,text)'::regprocedure)) > 0,
    'enviar_mensagem voltou a montar expressão regular com a palavra do painel';
  assert position('palavra_bloqueada(' in pg_get_functiondef('public.radar_propor(uuid,uuid,text,bigint,text,boolean)'::regprocedure)) > 0,
    'radar_propor voltou a montar expressão regular com a palavra do painel';
  assert public.texto_bloqueado('Vendo C++ novo', null) = 'bloqueado', 'c++ da lista não bloqueia texto com C++';
  assert public.texto_bloqueado('um (teste) x', null) = 'bloqueado', '(teste da lista não bloqueia texto com (teste)';
  assert public.texto_bloqueado('sofa. bonito', null) = 'bloqueado', 'sofa. da lista não bloqueia texto com sofa.';
  assert public.texto_bloqueado('Preço? sim', null) = 'bloqueado', 'preço? da lista não bloqueia texto com preço?';
  assert public.texto_bloqueado('vendo a|b', null) = 'bloqueado', 'a|b da lista não bloqueia texto com a|b';
  assert public.texto_bloqueado('um a ou b', null) is null, 'a|b bloqueou texto que não tem a|b';
  assert public.texto_bloqueado('sofas bonitos', null) is null, 'sofa. bloqueou sofas (o ponto virou coringa)';
  assert public.texto_bloqueado('bom dia, tudo bem', null) is null, 'texto limpo foi bloqueado';
end $$;

\echo '[N3-2] borda da palavra e palavra vazia'
do $$
begin
  assert public.palavra_bloqueada('vendo arma', 'arma'), 'arma não bloqueia vendo arma';
  assert not public.palavra_bloqueada('armario', 'arma'), 'arma bloqueou armario';
  assert not public.palavra_bloqueada('qualquer texto', ''), 'palavra vazia bloqueou';
  assert not public.palavra_bloqueada('qualquer texto', '   '), 'palavra só com espaço bloqueou';
  assert not public.palavra_bloqueada(null, 'arma'), 'texto nulo bloqueou';
end $$;

-- ===== Q37 · chave da trava de WhatsApp =====
\echo '[Q37-0] a chave existe e nasce ligada'
do $$
begin
  assert (select valor = 'true'::jsonb from configuracoes where chave='whatsapp.exigir_confirmacao' and microrregiao_id is null),
    'a chave whatsapp.exigir_confirmacao não existe ou não nasce ligada';
  assert position('whatsapp.exigir_confirmacao' in pg_get_functiondef('public.exigir_whatsapp_operacao()'::regprocedure)) > 0,
    'exigir_whatsapp_operacao não lê a chave whatsapp.exigir_confirmacao';
end $$;

\echo '[Q37-1] perfis de teste'
insert into perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em) values
  ('user_t7ok', :'reg', 'Ana Maria Lima', 'Corrente', '5589999970001', now()),
  ('user_t7sem', :'reg', 'Bruno Sem Cadastro', 'Corrente', '5589999970002', null),
  ('user_t7dono', :'reg', 'Carla Maria Lima', 'Corrente', '5589999970003', now());
-- Loja de Carla (verificada) com um anúncio ativo, usado nos testes de WhatsApp e de propostas.
insert into vitrines_lojas(id,dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo,plano,plano_expira_em,status)
values ('92000000-0000-4000-b000-000000000001','user_t7dono',:'reg','loja-t7','Loja T7','Corrente','5589999970009','loja','full',now()+interval '30 days','ativa');
update vitrines_lojas set verificacao_estado='aprovada', selo_loja_verificada=true where dono_id='user_t7dono';
insert into anuncios(id,vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,status)
values ('92000000-0000-4000-c000-000000000001','92000000-0000-4000-b000-000000000001',:'cat','Sofá t7','Corrente',50000,'{"estado":"usado"}','ativo');
insert into radar_pedidos(id,comprador_id,microrregiao_id,titulo,cidade)
values ('92000000-0000-4000-a000-000000000001','user_t7ok',:'reg','Procuro sofá t7','Corrente');

reset role;
update perfis set whatsapp_verificado_em = null where id = 'user_t7dono';
set role authenticated;
select set_config('request.jwt.claim.role','authenticated',false), set_config('request.jwt.claim.sub','user_t7dono',false) \g /dev/null

\echo '[Q37-2] chave ligada: a dona da loja sem WhatsApp confirmado não edita anúncio ativo'
select pg_temp.recusa('select pg_temp.edita_anuncio()', '42501', '%Confirme seu WhatsApp%');

reset role;
select pg_temp.trava('false'::jsonb);
set role authenticated;
\echo '[Q37-3] chave desligada ("false"): a mesma edição passa'
select pg_temp.edita_anuncio();
reset role;
select pg_temp.trava('"talvez"'::jsonb);
set role authenticated;
\echo '[Q37-4] valor que não é "false" (talvez): a trava exige'
select pg_temp.recusa('select pg_temp.edita_anuncio()', '42501', '%Confirme seu WhatsApp%');
reset role;
select pg_temp.trava('true'::jsonb);
set role authenticated;
\echo '[Q37-5] valor "true": a trava exige'
select pg_temp.recusa('select pg_temp.edita_anuncio()', '42501', '%Confirme seu WhatsApp%');
reset role;
delete from configuracoes where chave='whatsapp.exigir_confirmacao' and microrregiao_id is null;
set role authenticated;
\echo '[Q37-6] sem a linha da chave: a trava exige (fail-closed)'
select pg_temp.recusa('select pg_temp.edita_anuncio()', '42501', '%Confirme seu WhatsApp%');
reset role;
insert into configuracoes (chave, microrregiao_id, valor, grupo, publico)
values ('whatsapp.exigir_confirmacao', null, 'true', 'whatsapp', false);
set role authenticated;

-- ===== Q38 · trava de proposta só no conteúdo =====
reset role;
\echo '[Q38-0] a dona da loja volta a ter WhatsApp confirmado para propor'
reset role;
update perfis set whatsapp_verificado_em = now() where id = 'user_t7dono';
update vitrines_lojas set verificacao_estado='aprovada', selo_loja_verificada=true where dono_id='user_t7dono';

set role authenticated;
select set_config('request.jwt.claim.sub','user_t7dono',false) \g /dev/null
select aceitar_documentos_legais(array(select id from termos_pendentes())) \g /dev/null
select proposta_id as prop from propor_radar('92000000-0000-4000-a000-000000000001','92000000-0000-4000-c000-000000000001',null,50000,'Oferta t7') \gset
reset role;
select set_config('t7.prop', :'prop', false) \g /dev/null
update perfis set whatsapp_verificado_em = null where id = 'user_t7dono';
-- Tirar o WhatsApp tira o selo da loja; o selo volta para que só a trava de WhatsApp da proposta decida.
update vitrines_lojas set verificacao_estado='aprovada', selo_loja_verificada=true where dono_id='user_t7dono';
set role authenticated;
select set_config('request.jwt.claim.sub','user_t7dono',false) \g /dev/null

\echo '[Q38-1] editar a mensagem da proposta sem WhatsApp confirmado: recusa'
select pg_temp.recusa($q$select * from propor_radar('92000000-0000-4000-a000-000000000001','92000000-0000-4000-c000-000000000001',null,50000,'Nova oferta t7')$q$, '42501', '%WhatsApp%');

\echo '[Q38-2] retirar a própria proposta sem WhatsApp confirmado: passa'
select retirar_proposta_radar(:'prop');

reset role;
\echo '[Q38-3] a proposta ficou retirada no banco'
do $$ begin
  assert (select status::text from radar_propostas where id = current_setting('t7.prop')::uuid) = 'retirada',
    'a proposta não ficou retirada';
end $$;

\echo '[Q38-4] proposta nova (inserção) sem WhatsApp confirmado: recusa'
insert into radar_pedidos(id,comprador_id,microrregiao_id,titulo,cidade)
values ('92000000-0000-4000-a000-000000000002','user_t7ok',:'reg','Procuro sofá t7 dois','Corrente');
set role authenticated;
select set_config('request.jwt.claim.sub','user_t7dono',false) \g /dev/null
select pg_temp.recusa($q$select * from propor_radar('92000000-0000-4000-a000-000000000002','92000000-0000-4000-c000-000000000001',null,50000,'Oferta nova t7')$q$, '42501', '%WhatsApp%');
reset role;

-- ===== S36a · config() fechada a quem está logado =====
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','user_t7ok',false) \g /dev/null
\echo '[S36a-1] conta logada não chama config(): recusa'
select pg_temp.recusa($q$select public.config('moderacao.palavras_bloqueadas', null, null)$q$, '42501');
\echo '[S36a-2] conta logada lê a versão pública'
do $$ begin
  assert public.config_publica('moderacao.palavras_bloqueadas', null, '[]'::jsonb) is not null, 'config_publica falhou para conta logada';
end $$;

-- ===== S36b · funções de categoria fora do visitante anônimo =====
reset role;
set role anon;
\echo '[S36b-1] visitante não chama as funções internas de categoria'
do $$
declare f text;
begin
  foreach f in array array['categoria_altura','categoria_caminho','categoria_disponivel','categoria_e_descendentes',
                           'categoria_nivel','categoria_nome_caminho','categoria_raiz'] loop
    perform pg_temp.recusa(format('select public.%I(%L::uuid)', f, '00000000-0000-4000-a000-000000000000'), '42501', '%' || f || '%');
  end loop;
end $$;
\echo '[S36b-2] visitante continua lendo o que o site usa'
do $$ begin
  perform public.contagem_categorias_regiao(current_setting('t7.reg')::uuid); -- se fechar para visitante, falha aqui
  assert public.categoria_escondida('slug-que-nao-existe') is not null, 'categoria_escondida fechou para visitante';
end $$;

-- ===== S36c · relatório de receita com checagem de administrador =====
reset role;
-- Preparação (como o sistema): criar administrador não é coisa de uma sessão de usuário.
select set_config('request.jwt.claim.role','',false), set_config('request.jwt.claim.sub','',false) \g /dev/null
insert into perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,e_admin) values
  ('user_t7adm', :'reg', 'Admin Teste', 'Corrente', '5589999970004', now(), true);
set role authenticated;
select set_config('request.jwt.claim.role','authenticated',false) \g /dev/null
select set_config('request.jwt.claim.sub','user_t7ok',false) \g /dev/null
\echo '[S36c-1] conta comum não lê o relatório de receita'
select pg_temp.recusa($q$select * from public.relatorio_receita(null,null,null)$q$, '42501', '%Só a equipe OLAKI%');
select set_config('request.jwt.claim.sub','user_t7adm',false) \g /dev/null
\echo '[S36c-2] administrador lê o relatório de receita'
do $$ begin perform count(*) from public.relatorio_receita(null,null,null); end $$;

-- ===== S36d · gerente vê só o primeiro nome do dono =====
reset role;
insert into convites_gerente_loja(vitrine_id,token_hash,telefone_hash,final_telefone,aceito_por,aceito_em)
values ('92000000-0000-4000-b000-000000000001','t7-hash-convite','t7-hash-telefone','0001','user_t7ok',now());
set role authenticated;
select set_config('request.jwt.claim.sub','user_t7ok',false) \g /dev/null
\echo '[S36d-1] gerente vê só o primeiro nome do dono'
do $$ begin
  assert (select responsavel from public.responsaveis_das_minhas_lojas() where loja_id = '92000000-0000-4000-b000-000000000001') = 'Carla',
    'o gerente vê mais que o primeiro nome do dono';
end $$;
select set_config('request.jwt.claim.sub','user_t7sem',false) \g /dev/null
\echo '[S36d-2] quem não é gerente não vê nada'
do $$ begin assert not exists (select 1 from public.responsaveis_das_minhas_lojas()), 'conta sem vínculo viu responsável'; end $$;
reset role;

-- ===== S43 · regra de privacidade da medição continua na definição =====
\echo '[S43] definições da medição mantêm a regra de privacidade'
create function pg_temp.definicao(nome text) returns text language plpgsql as $$
declare d text;
begin
  select pg_get_functiondef(p.oid) into strict d from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = nome;
  return d;
end $$;
do $$
begin
  assert position('coalesce(uid, '''')' in pg_temp.definicao('registrar_evento')) = 0, 'registrar_evento voltou a guardar o hash com o id da conta';
  assert position('t := null;' in pg_temp.definicao('registrar_evento')) > 0, 'registrar_evento deixou de apagar o termo livre';
  assert position('coalesce(uid, '''')' in pg_temp.definicao('registrar_evento_loja')) = 0, 'registrar_evento_loja voltou a guardar o hash com o id da conta';
  assert position('jsonb_build_object(''termo''' in pg_temp.definicao('metricas_produtos_periodo')) = 0, 'metricas_produtos_periodo voltou a devolver termos';
  assert position('jsonb_set(to_jsonb(f), ''{termo}'', to_jsonb(f.categoria_nome))' in pg_temp.definicao('meu_marketing_loja')) > 0, 'meu_marketing_loja deixou de trocar o termo pela categoria';
  assert position('Categoria não informada' in pg_temp.definicao('robo_painel')) > 0, 'robo_painel deixou de esconder o termo';
  assert not has_table_privilege('authenticated','public.buscas_termos','SELECT'), 'conta logada lê buscas_termos';
  assert not has_table_privilege('authenticated','public.visitas','SELECT'), 'conta logada lê visitas';
  assert not has_table_privilege('authenticated','public.anuncios_termos_dia','SELECT'), 'conta logada lê anuncios_termos_dia';
end $$;

select 'T7 ok' as resultado;
commit;

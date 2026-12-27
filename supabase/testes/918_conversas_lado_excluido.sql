\set ON_ERROR_STOP on
\set QUIET on
-- Conversas: quem sai deixa a conversa de pé com aviso (Q11); a loja sem plano do Radar lê mas não
-- responde na conversa de proposta (S13); a equipe só lê denúncia decidida dentro da janela (S28).
-- Fixtures descartáveis: perfis e lojas user_q918*, ids 91800000-...
begin;
reset role;
set local request.jwt.claim.role='';
set local request.jwt.claim.sub='';

create function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FALHOU: %', caso; end if;
end $$;
create function pg_temp.recusa(comando text, codigo text, trecho text default null) returns void language plpgsql as $$
begin
  begin execute comando;
  exception when others then
    if sqlstate = codigo and (trecho is null or sqlerrm like '%' || trecho || '%') then return; end if;
    raise exception 'Estado inesperado: % (%), esperado %: %', sqlstate, sqlerrm, codigo, comando;
  end;
  raise exception 'Comando aceito indevidamente: %', comando;
end $$;
-- devolve a mensagem de erro; falha se a mensagem trouxer um id (uuid)
create function pg_temp.mensagem_sem_id(comando text) returns text language plpgsql as $$
begin
  begin execute comando;
  exception when others then
    if sqlerrm ~ '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' then
      raise exception 'Mensagem traz id: %', sqlerrm;
    end if;
    return sqlerrm;
  end;
  raise exception 'Comando aceito indevidamente: %', comando;
end $$;

select id as regiao from microrregioes where slug='corrente-pi' \gset
insert into microrregioes(slug, nome, cidade_sede) values ('q918-outra', 'Região 918', 'Cidade 918') returning id as outra \gset
select id as moveis from categorias where slug = 'sofas-e-poltronas' \gset
update configuracoes set valor = '100' where chave in ('radar.pedidos_por_dia', 'radar.pedidos_abertos_max') and microrregiao_id is null;
update configuracoes set valor = 'true' where chave = 'conversas.ativa' and microrregiao_id is null;

insert into perfis(id, microrregiao_id, nome, whatsapp, whatsapp_verificado_em, cidade, tipo_pessoa) values
  ('user_q918cli',   :'regiao', 'Cliente 918',   '5589999918001', now(), 'Corrente', 'pf'),
  ('user_q918dono',  :'regiao', 'Dono 918',      '5589999918002', now(), 'Corrente', 'pj'),
  ('user_q918adm',   :'regiao', 'Admin 918',     '5589999918003', now(), 'Corrente', 'pf'),
  ('user_q918cli2',  :'regiao', 'Cliente2 918',  '5589999918004', now(), 'Corrente', 'pf'),
  ('user_q918cli3',  :'regiao', 'Cliente3 918',  '5589999918005', now(), 'Corrente', 'pf'),
  ('user_q918cli4',  :'regiao', 'Cliente4 918',  '5589999918006', now(), 'Corrente', 'pf'),
  ('user_q918cli5',  :'regiao', 'Cliente5 918',  '5589999918007', now(), 'Corrente', 'pf'),
  ('user_q918cli6',  :'regiao', 'Cliente6 918',  '5589999918008', now(), 'Corrente', 'pf'),
  ('user_q918cli7',  :'regiao', 'Cliente7 918',  '5589999918009', now(), 'Corrente', 'pf'),
  ('user_q918cli8',  :'regiao', 'Cliente8 918',  '5589999918010', now(), 'Corrente', 'pf'),
  ('user_q918dono2', :'regiao', 'Dono2 918',     '5589999918011', now(), 'Corrente', 'pj'),
  ('user_q918dono3', :'regiao', 'Dono3 918',     '5589999918012', now(), 'Corrente', 'pj');
update perfis set e_admin = true where id = 'user_q918adm';

-- loja A: plano em dia (o teste põe e tira a validade); loja vazia: vai ser apagada
insert into vitrines_lojas(dono_id, microrregiao_id, slug, nome, cidade, tipo, plano, plano_expira_em, teste_expira_em) values
  ('user_q918dono', :'regiao', 'q918-loja', 'Loja 918', 'Corrente', 'loja', 'full', now() + interval '10 days', now() - interval '1 day'),
  ('user_q918dono2', :'regiao', 'q918-vazia', 'Loja Vazia 918', 'Corrente', 'loja', 'full', now() + interval '10 days', now() - interval '1 day');
select id as vit from vitrines_lojas where slug = 'q918-loja' \gset
select id as vazia from vitrines_lojas where slug = 'q918-vazia' \gset
insert into anuncios(id, vitrine_id, categoria_id, titulo, cidade, preco_centavos, atributos, status) values
  ('91800000-0000-4000-b000-000000000001', :'vit', :'moveis', 'Sofá 918', 'Corrente', 40000, '{"estado":"usado"}', 'ativo');
insert into radar_pedidos(id, comprador_id, microrregiao_id, titulo, cidade, modo_contato, visibilidade, categoria_id) values
  ('91800000-0000-4000-a000-000000000001', 'user_q918cli',  :'regiao', 'Procuro sofá 918', 'Corrente', 'whatsapp_direto', 'lojas', :'moveis'),
  ('91800000-0000-4000-a000-000000000002', 'user_q918cli5', :'regiao', 'Procuro mesa 918',  'Corrente', 'whatsapp_direto', 'lojas', :'moveis');

-- ===== Q11: quem saiu =====
insert into conversas(cliente_id, vitrine_id, origem) values ('user_q918cli4', :'vit', 'anuncio');
select id as c_cli4 from conversas where cliente_id = 'user_q918cli4' \gset
insert into conversas(cliente_id, vitrine_id, origem) values ('user_q918cli2', :'vazia', 'anuncio');
select id as c_cli2 from conversas where cliente_id = 'user_q918cli2' \gset
insert into conversas(cliente_id, vitrine_id, origem) values ('user_q918cli6', :'vazia', 'anuncio');
select id as c_cli6 from conversas where cliente_id = 'user_q918cli6' \gset
insert into conversas(cliente_id, vitrine_id, origem) values ('user_q918cli7', :'vazia', 'anuncio');
select id as c_cli7 from conversas where cliente_id = 'user_q918cli7' \gset

set local role authenticated;
set local request.jwt.claim.sub='user_q918cli4';
select enviar_mensagem(:'c_cli4', 'oi, tem sofá?') \g /dev/null
set local request.jwt.claim.sub='user_q918cli2';
select enviar_mensagem(:'c_cli2', 'quero o sofá') \g /dev/null
set local request.jwt.claim.sub='user_q918cli6';
select enviar_mensagem(:'c_cli6', 'oi') \g /dev/null
set local request.jwt.claim.sub='user_q918cli7';
select enviar_mensagem(:'c_cli7', 'oi de novo') \g /dev/null
-- a loja denuncia a conversa do cliente 7 enquanto os dois lados estão presentes
set local request.jwt.claim.sub='user_q918dono2';
select denunciar_conversa(:'c_cli7', 'golpe', 'teste 918') as den_cli7 \gset
reset role;

delete from perfis where id = 'user_q918cli4';
delete from perfis where id = 'user_q918cli6';
delete from perfis where id = 'user_q918cli7';
delete from vitrines_lojas where id = :'vazia';

select pg_temp.confere((select count(*) = 1 from conversas where id = :'c_cli4') and (select count(*) = 1 from conversa_mensagens where conversa_id = :'c_cli4'),
  'apagar a conta do cliente mantém a conversa e as mensagens');
select pg_temp.confere((select cliente_id is null and vitrine_id = :'vit' from conversas where id = :'c_cli4'), 'o lado que saiu fica vazio');
select pg_temp.confere((select count(*) = 1 from conversas where id = :'c_cli7') and (select count(*) = 1 from denuncias where id = :'den_cli7' and status = 'aberta'),
  'denúncia aberta sobrevive à saída do cliente');

set local role authenticated;
set local request.jwt.claim.sub='user_q918dono';
select pg_temp.confere((select outro_nome = 'Usuário excluído' and nao_lidas = 1 from minhas_conversas() where id = :'c_cli4'),
  'loja vê Usuário excluído e a mensagem não lida');
select pg_temp.confere((select outro_nome = 'Usuário excluído' and loja_slug = 'q918-loja' from conversa_detalhe(:'c_cli4')),
  'detalhe da loja mostra Usuário excluído');
select pg_temp.confere(conversa_aviso(:'c_cli4') = 'saiu', 'loja vê o aviso de conversa acabou');
select pg_temp.recusa(format('select enviar_mensagem(%L, %L)', :'c_cli4', 'oi'), '42501', 'acabou');
select pg_temp.recusa(format('select bloquear_conversa(%L, true)', :'c_cli4'), '42501', 'acabou');
select pg_temp.confere(conversas_nao_lidas() = (select least(count(*), 99) from minhas_conversas() where nao_lidas > 0),
  'bolinha da loja bate com a lista quando há conversa de quem saiu');
select pg_temp.confere(conversas_nao_lidas() >= 1, 'bolinha conta a conversa de quem saiu');

set local request.jwt.claim.sub='user_q918cli2';
select pg_temp.confere((select outro_nome = 'Loja excluída' and loja_slug is null from conversa_detalhe(:'c_cli2')), 'cliente vê Loja excluída no detalhe');
select pg_temp.confere((select outro_nome = 'Loja excluída' and nao_lidas = 0 from minhas_conversas() where id = :'c_cli2'), 'cliente vê Loja excluída na lista');
select pg_temp.confere(conversa_aviso(:'c_cli2') = 'saiu', 'cliente vê o aviso de conversa acabou');
select pg_temp.recusa(format('select enviar_mensagem(%L, %L)', :'c_cli2', 'oi'), '42501', 'acabou');
select pg_temp.recusa(format('select mostrar_meu_whatsapp(%L)', :'c_cli2'), '42501', 'acabou');
-- quem ficou pode denunciar mesmo com a outra parte fora; a denúncia fica e não há bloqueio
select pg_temp.confere(denunciar_conversa(:'c_cli2', 'outro', 'teste 918') is not null, 'denúncia com a outra parte fora é gravada');
reset role;
select pg_temp.confere(not exists (select 1 from conversa_bloqueios where cliente_id = 'user_q918cli2'), 'denúncia com a outra parte fora não bloqueia');

-- a equipe lê a conversa de quem saiu enquanto a denúncia estiver aberta; o autor apagado aparece sem nome
set local role authenticated;
set local request.jwt.claim.sub='user_q918adm';
select pg_temp.confere((select count(*) >= 1 from admin_ler_conversa(:'c_cli7')), 'equipe lê conversa denunciada de par incompleto');
select pg_temp.confere((select bool_or(autor_nome is null) from admin_ler_conversa(:'c_cli7')), 'autor apagado chega sem nome para a equipe');
reset role;

-- limpeza: par vazio sem denúncia some; par vazio com denúncia aberta fica; par com um lado fica
set local role service_role;
select pg_temp.confere(conversas_limpar() = 1, 'limpeza apaga só o par vazio sem denúncia');
reset role;
select pg_temp.confere(not exists (select 1 from conversas where id = :'c_cli6'), 'par vazio sem denúncia é apagado');
select pg_temp.confere(exists (select 1 from conversas where id = :'c_cli7') and exists (select 1 from conversas where id = :'c_cli4')
  and exists (select 1 from conversas where id = :'c_cli2'), 'limpeza mantém par vazio com denúncia e pares com um lado');

-- ===== S28: leitura da equipe depois da decisão =====
insert into conversas(cliente_id, vitrine_id, origem) values ('user_q918cli3', :'vit', 'anuncio');
select id as c_cli3 from conversas where cliente_id = 'user_q918cli3' \gset
set local role authenticated;
set local request.jwt.claim.sub='user_q918cli3';
select enviar_mensagem(:'c_cli3', 'oi') \g /dev/null
set local request.jwt.claim.sub='user_q918dono';
select denunciar_conversa(:'c_cli3', 'golpe', 'teste 918') as den_cli3 \gset
set local request.jwt.claim.sub='user_q918adm';
select pg_temp.confere((select count(*) >= 1 from admin_ler_conversa(:'c_cli3')), 'denúncia aberta: equipe lê');
reset role;
select pg_temp.confere((select count(*) = 1 from conversa_leituras_admin where conversa_id = :'c_cli3'), 'leitura registrada');
update denuncias set status = 'improcedente' where id = :'den_cli3';
set local role authenticated;
set local request.jwt.claim.sub='user_q918adm';
select pg_temp.recusa(format('select count(*) from admin_ler_conversa(%L)', :'c_cli3'), '42501', 'denunciada');
reset role;
select pg_temp.confere((select count(*) = 1 from conversa_leituras_admin where conversa_id = :'c_cli3'), 'denúncia decidida sem janela: nenhuma leitura nova');
update configuracoes set valor = '30' where chave = 'conversas.leitura_apos_decisao_dias' and microrregiao_id is null;
update denuncias set resolvido_em = now() - interval '1 day' where id = :'den_cli3';
set local role authenticated;
set local request.jwt.claim.sub='user_q918adm';
select pg_temp.confere((select count(*) >= 1 from admin_ler_conversa(:'c_cli3')), 'decidida há 1 dia com janela de 30: equipe lê');
reset role;
select pg_temp.confere((select count(*) = 2 from conversa_leituras_admin where conversa_id = :'c_cli3'), 'segunda leitura registrada');
update denuncias set resolvido_em = now() - interval '60 days' where id = :'den_cli3';
set local role authenticated;
set local request.jwt.claim.sub='user_q918adm';
select pg_temp.recusa(format('select count(*) from admin_ler_conversa(%L)', :'c_cli3'), '42501', 'denunciada');
reset role;
update configuracoes set valor = '0' where chave = 'conversas.leitura_apos_decisao_dias' and microrregiao_id is null;

-- ===== S13: plano do Radar na conversa de proposta =====
set local request.jwt.claim.sub='';
-- chave desligada (padrão): a loja com plano vencido continua respondendo, como hoje
update vitrines_lojas set plano_expira_em = now() - interval '1 day' where id = :'vit';
select pg_temp.confere((select valor = 'false'::jsonb from configuracoes where chave = 'conversas.radar_exige_plano' and microrregiao_id is null),
  'chave nova nasce desligada');
insert into radar_propostas(id, pedido_id, vitrine_id, anuncio_id, mensagem, preco_centavos) values
  ('91800000-0000-4000-c000-000000000001', '91800000-0000-4000-a000-000000000001', :'vit', '91800000-0000-4000-b000-000000000001', 'Tenho esse sofá', 39000);
select id as c_radar from conversas where cliente_id = 'user_q918cli' and vitrine_id = :'vit' \gset
set local role authenticated;
set local request.jwt.claim.sub='user_q918dono';
select pg_temp.confere(enviar_mensagem(:'c_radar', 'ainda respondo') is not null, 'chave desligada: loja vencida ainda responde');
reset role;

update configuracoes set valor = 'true' where chave = 'conversas.radar_exige_plano' and microrregiao_id is null;
set local role authenticated;
set local request.jwt.claim.sub='user_q918dono';
select pg_temp.confere(pg_temp.mensagem_sem_id(format('select enviar_mensagem(%L, %L)', :'c_radar', 'oi')) like '%plano do Radar%',
  'chave ligada: loja vencida não envia, com aviso de plano e sem id');
select pg_temp.confere((select conversa_aviso(:'c_radar') = 'plano'), 'loja vê o aviso de plano');
select pg_temp.confere((select count(*) >= 1 from conversa_mensagens_de(:'c_radar', null)), 'loja vencida continua lendo o histórico');
select pg_temp.confere((select whatsapp_cliente is null from conversa_detalhe(:'c_radar')), 'loja vencida não vê o número (antes de mostrar)');
set local request.jwt.claim.sub='user_q918cli';
select pg_temp.confere(enviar_mensagem(:'c_radar', 'pode continuar?') is not null, 'cliente não é barrado na conversa do Radar');
select mostrar_meu_whatsapp(:'c_radar');
set local request.jwt.claim.sub='user_q918dono';
select pg_temp.confere((select whatsapp_cliente is null and whatsapp_liberado from conversa_detalhe(:'c_radar')),
  'loja vencida: número liberado pelo cliente continua escondido');
reset role;

-- loja com plano em dia e selo verificado responde e vê o número (a oferta exige o selo, e a conversa também)
update vitrines_lojas set plano_expira_em = now() + interval '10 days', verificacao_estado = 'aprovada', selo_loja_verificada = true where id = :'vit';
set local role authenticated;
set local request.jwt.claim.sub='user_q918dono';
select pg_temp.confere(enviar_mensagem(:'c_radar', 'agora sim') is not null, 'loja em dia responde na conversa do Radar');
select pg_temp.confere((select whatsapp_cliente = '5589999918001' and conversa_aviso(:'c_radar') is null from conversa_detalhe(:'c_radar')),
  'loja em dia vê o número depois de mostrado');
reset role;

-- cortesia do Radar conta como plano em dia (como na oferta)
update vitrines_lojas set plano_expira_em = now() - interval '1 day' where id = :'vit';
insert into radar_cortesias(vitrine_id, ate, motivo, criado_por) values (:'vit', now() + interval '1 day', 'teste 918', 'user_q918adm');
set local role authenticated;
set local request.jwt.claim.sub='user_q918dono';
select pg_temp.confere(enviar_mensagem(:'c_radar', 'com cortesia') is not null, 'cortesia do Radar: loja responde');
reset role;
delete from radar_cortesias where vitrine_id = :'vit';

-- oferta do Radar (pode_atender_radar) e conversa de proposta (conversa_loja_pode_responder) dizem o mesmo,
-- nos casos: plano em dia com selo, plano em dia sem selo, cortesia sem selo e plano vencido
create function pg_temp.regra_igual(dono text, conv uuid, esperado boolean, caso text) returns void language plpgsql as $$
begin
  if public.pode_atender_radar(dono) is distinct from esperado then raise exception 'FALHOU: % (oferta do Radar)', caso; end if;
  if public.conversa_loja_pode_responder(conv) is distinct from esperado then raise exception 'FALHOU: % (conversa de proposta)', caso; end if;
end $$;
update vitrines_lojas set plano_expira_em = now() + interval '10 days', verificacao_estado = 'aprovada', selo_loja_verificada = true where id = :'vit';
select pg_temp.regra_igual('user_q918dono', :'c_radar', true, 'plano em dia com selo');
update vitrines_lojas set selo_loja_verificada = false where id = :'vit';
select pg_temp.regra_igual('user_q918dono', :'c_radar', false, 'plano em dia sem selo');
set local role authenticated;
set local request.jwt.claim.sub='user_q918dono';
select pg_temp.confere(pg_temp.mensagem_sem_id(format('select enviar_mensagem(%L, %L)', :'c_radar', 'sem selo')) like '%plano do Radar%',
  'plano em dia sem selo: loja não envia na conversa do Radar');
reset role;
update vitrines_lojas set plano_expira_em = now() - interval '1 day' where id = :'vit';
insert into radar_cortesias(vitrine_id, ate, motivo, criado_por) values (:'vit', now() + interval '1 day', 'teste 918 matriz', 'user_q918adm');
select pg_temp.regra_igual('user_q918dono', :'c_radar', true, 'cortesia sem selo, plano vencido');
delete from radar_cortesias where vitrine_id = :'vit';
select pg_temp.regra_igual('user_q918dono', :'c_radar', false, 'plano vencido, sem cortesia, sem selo');
update vitrines_lojas set verificacao_estado = 'aprovada', selo_loja_verificada = true where id = :'vit';
select pg_temp.regra_igual('user_q918dono', :'c_radar', false, 'plano vencido, sem cortesia, com selo');
update vitrines_lojas set selo_loja_verificada = false where id = :'vit';

-- conversa que começou no anúncio (sem proposta do Radar) não muda com o plano vencido
insert into conversas(cliente_id, vitrine_id, origem) values ('user_q918cli8', :'vit', 'anuncio');
select id as c_anuncio from conversas where cliente_id = 'user_q918cli8' \gset
set local role authenticated;
set local request.jwt.claim.sub='user_q918cli8';
select enviar_mensagem(:'c_anuncio', 'oi, tem sofá?') \g /dev/null
set local request.jwt.claim.sub='user_q918dono';
select pg_temp.confere(enviar_mensagem(:'c_anuncio', 'tem sim') is not null, 'conversa só de anúncio: loja vencida responde');
select pg_temp.confere((select conversa_aviso(:'c_anuncio') is null), 'conversa só de anúncio não tem aviso de plano');
reset role;
set local request.jwt.claim.sub='';

-- conversa de anúncio que recebeu proposta do Radar: vale a regra do Radar
insert into radar_pedidos(id, comprador_id, microrregiao_id, titulo, cidade, modo_contato, visibilidade, categoria_id) values
  ('91800000-0000-4000-a000-000000000003', 'user_q918cli8', :'regiao', 'Procuro estante 918', 'Corrente', 'whatsapp_direto', 'lojas', :'moveis');
insert into radar_propostas(id, pedido_id, vitrine_id, anuncio_id, mensagem, preco_centavos) values
  ('91800000-0000-4000-c000-000000000003', '91800000-0000-4000-a000-000000000003', :'vit', '91800000-0000-4000-b000-000000000001', 'Tenho estante', 20000);
set local role authenticated;
set local request.jwt.claim.sub='user_q918dono';
select pg_temp.confere(pg_temp.mensagem_sem_id(format('select enviar_mensagem(%L, %L)', :'c_anuncio', 'oi de novo')) like '%plano do Radar%',
  'anúncio que virou conversa do Radar: loja vencida não envia');
reset role;

set local request.jwt.claim.sub='';
-- loja que mudou de região: a proposta veio de outro pedido de outra região, então ela não responde
insert into vitrines_lojas(dono_id, microrregiao_id, slug, nome, cidade, tipo, plano, plano_expira_em, teste_expira_em) values
  ('user_q918dono3', :'regiao', 'q918-troca2', 'Loja Troca2 918', 'Corrente', 'loja', 'full', now() + interval '10 days', now() - interval '1 day');
select id as troca2 from vitrines_lojas where slug = 'q918-troca2' \gset
update vitrines_lojas set verificacao_estado = 'aprovada', selo_loja_verificada = true where id = :'troca2';
insert into radar_pedidos(id, comprador_id, microrregiao_id, titulo, cidade, modo_contato, visibilidade, categoria_id) values
  ('91800000-0000-4000-a000-000000000004', 'user_q918cli5', :'regiao', 'Procuro cadeira 918', 'Corrente', 'whatsapp_direto', 'lojas', :'moveis');
insert into radar_propostas(id, pedido_id, vitrine_id, mensagem, preco_centavos) values
  ('91800000-0000-4000-c000-000000000004', '91800000-0000-4000-a000-000000000004', :'troca2', 'Tenho cadeira', 15000);
select id as c_troca from conversas where cliente_id = 'user_q918cli5' and vitrine_id = :'troca2' \gset
update vitrines_lojas set microrregiao_id = :'outra' where id = :'troca2';
set local role authenticated;
set local request.jwt.claim.sub='user_q918dono3';
select pg_temp.confere(pg_temp.mensagem_sem_id(format('select enviar_mensagem(%L, %L)', :'c_troca', 'oi')) like '%plano do Radar%',
  'loja de outra região na conversa do Radar não envia');
reset role;

-- ===== janela da equipe x limpeza: par vazio com denúncia decidida dentro da janela fica (S28) =====
reset role;
insert into conversas(cliente_id, vitrine_id, origem) values ('user_q918cli3', :'troca2', 'anuncio');
select id as c_janela from conversas where cliente_id = 'user_q918cli3' and vitrine_id = :'troca2' \gset
insert into denuncias(alvo_tipo, alvo_id, denunciante_id, motivo, status, resolvido_em)
  values ('conversa', :'c_janela', 'user_q918dono3', 'golpe', 'improcedente', now() - interval '1 day');
update conversas set cliente_id = null, vitrine_id = null where id = :'c_janela';
update configuracoes set valor = '30' where chave = 'conversas.leitura_apos_decisao_dias' and microrregiao_id is null;
set local role service_role;
select conversas_limpar() \g /dev/null
reset role;
select pg_temp.confere(exists (select 1 from conversas where id = :'c_janela'), 'limpeza mantém par vazio com denúncia decidida dentro da janela');
update denuncias set resolvido_em = now() - interval '60 days' where alvo_id = :'c_janela';
set local role service_role;
select conversas_limpar() \g /dev/null
reset role;
select pg_temp.confere(not exists (select 1 from conversas where id = :'c_janela'), 'fora da janela, par vazio com denúncia decidida é apagado');
update configuracoes set valor = '0' where chave = 'conversas.leitura_apos_decisao_dias' and microrregiao_id is null;

commit;

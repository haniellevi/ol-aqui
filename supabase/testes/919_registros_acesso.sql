\set ON_ERROR_STOP on
-- Registros de acesso e proteção (migração 20261227050000). Só dados sintéticos, em transação local.
-- Cada afirmação levanta erro quando falha: se um bloco passa sem erro, o teste passou.
begin;
select set_config('olaki.sistema', '1', true);

-- Contas fictícias: administrador principal, administrador comum, pessoa comum e uma conta marcada.
insert into public.perfis (id, nome, cidade, microrregiao_id, e_admin, e_super_admin)
select v.id, v.nome, 'Corrente', r.id, v.e_admin, v.e_super_admin
  from (values ('user_s6super', 'Principal 919', true, true),
               ('user_s6admin', 'Admin 919', true, false),
               ('user_s6comum', 'Comum 919', false, false),
               ('user_s6alvo', 'Alvo 919', false, false)) as v(id, nome, e_admin, e_super_admin)
  cross join (select id from public.microrregioes where slug = 'corrente-pi') r;

-- 1. Chave nova nasce desligada
do $$
begin
  if (select valor from public.configuracoes where chave = 'documentos.acesso_restrito' and microrregiao_id is null) is distinct from 'false'::jsonb
     or (select publico from public.configuracoes where chave = 'documentos.acesso_restrito' and microrregiao_id is null) then
    raise exception 'FALHOU 1: a chave documentos.acesso_restrito deveria nascer desligada e fechada ao público';
  end if;
  raise notice 'PASS 1: chave documentos.acesso_restrito nasce desligada e não é pública';
end $$;

-- 2. Permissão por pessoa só muda pela função própria
do $$
declare
  v_ok boolean := false;
begin
  if (select ver_documentos from public.perfis where id = 'user_s6alvo') is distinct from false then
    raise exception 'FALHOU 2a: ver_documentos deveria começar falso';
  end if;
  begin
    update public.perfis set ver_documentos = true where id = 'user_s6alvo';
  exception when sqlstate '42501' then
    v_ok := true;
  end;
  if not v_ok then raise exception 'FALHOU 2b: update direto de ver_documentos não foi barrado'; end if;
  raise notice 'PASS 2: update direto de ver_documentos é barrado pelo gatilho';
end $$;

-- 2c. Pessoa comum não consegue marcar a si mesma, nem pela conta própria
set local role authenticated;
select set_config('request.jwt.claim.sub', 'user_s6comum', true);
do $$
declare
  v_ok boolean := false;
begin
  begin
    perform public.equipe_definir_documentos('user_s6comum', true);
  exception when sqlstate '42501' then
    v_ok := true;
  end;
  if not v_ok then raise exception 'FALHOU 2c: pessoa comum conseguiu marcar ver_documentos'; end if;
  raise notice 'PASS 2c: pessoa comum não marca a própria permissão';
end $$;

-- 2d. Administrador comum não marca ninguém (só o principal)
select set_config('request.jwt.claim.sub', 'user_s6admin', true);
do $$
declare
  v_ok boolean := false;
begin
  begin
    perform public.equipe_definir_documentos('user_s6alvo', true);
  exception when sqlstate '42501' then
    v_ok := true;
  end;
  if not v_ok then raise exception 'FALHOU 2d: administrador comum conseguiu marcar'; end if;
  raise notice 'PASS 2d: administrador comum não marca permissão de documentos';
end $$;

-- 2e. Administrador principal marca e desmarca
select set_config('request.jwt.claim.sub', 'user_s6super', true);
select public.equipe_definir_documentos('user_s6alvo', true);
reset role;
do $$
begin
  if (select ver_documentos from public.perfis where id = 'user_s6alvo') is distinct from true then
    raise exception 'FALHOU 2e: o principal não conseguiu marcar';
  end if;
  raise notice 'PASS 2e: o administrador principal marca a permissão pela função própria';
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'user_s6super', true);
select public.equipe_definir_documentos('user_s6alvo', false);
reset role;

-- 3. Gate desligado (padrão): é o mesmo de antes, tem_papel('suporte') (administrador entra)
do $$
begin
  perform set_config('request.jwt.claim.sub', 'user_s6admin', true);
  if not public.pode_ver_documentos() then
    raise exception 'FALHOU 3a: com a chave desligada, administrador comum deveria continuar vendo documentos';
  end if;
  raise notice 'PASS 3a: chave desligada mantém o acesso de antes';
end $$;

-- 4. Gate ligado: só o principal e quem foi marcado
update public.configuracoes set valor = 'true'::jsonb where chave = 'documentos.acesso_restrito' and microrregiao_id is null;
do $$
begin
  perform set_config('request.jwt.claim.sub', 'user_s6admin', true);
  if public.pode_ver_documentos() then
    raise exception 'FALHOU 4a: com a chave ligada, administrador comum NÃO marcado não deveria ver documentos';
  end if;
  perform set_config('request.jwt.claim.sub', 'user_s6super', true);
  if not public.pode_ver_documentos() then
    raise exception 'FALHOU 4b: o principal deveria ver documentos com a chave ligada';
  end if;
  perform set_config('request.jwt.claim.sub', 'user_s6alvo', true);
  if public.pode_ver_documentos() then
    raise exception 'FALHOU 4c: conta sem papel nenhum não deveria ver documentos';
  end if;
  raise notice 'PASS 4: com a chave ligada, só o principal e quem foi marcado (com papel) veem';
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'user_s6super', true);
select public.equipe_definir_documentos('user_s6admin', true);
reset role;
do $$
begin
  perform set_config('request.jwt.claim.sub', 'user_s6admin', true);
  if not public.pode_ver_documentos() then
    raise exception 'FALHOU 4d: administrador marcado deveria ver documentos com a chave ligada';
  end if;
  raise notice 'PASS 4d: administrador marcado vê documentos com a chave ligada';
end $$;

-- 5. Abrir documento grava o registro ANTES de entregar; sem permissão não entrega nem grava
insert into public.verificacoes_vendedor_pf (id, perfil_id, identidade, status, documento, tipo_documento, comprovante, tipo_comprovante)
values ('00000000-0000-4000-8000-000000000919', 'user_s6alvo', 'id-919', 'pendente', '\x0102'::bytea, 'image/png',
        '\x0304'::bytea, 'image/png');
do $$
declare
  v_antes bigint;
  v_depois bigint;
  v_quem text;
  v_bytes int;
begin
  perform set_config('request.jwt.claim.sub', 'user_s6comum', true);
  select count(*) into v_antes from public.acessos_documentos;
  begin
    perform 1 from public.admin_arquivo_verificacao_pf('00000000-0000-4000-8000-000000000919', 'documento');
    raise exception 'FALHOU 5a: pessoa comum abriu documento';
  exception when sqlstate '42501' then null;
  end;
  select count(*) into v_depois from public.acessos_documentos;
  if v_depois <> v_antes then raise exception 'FALHOU 5b: acesso recusado foi registrado'; end if;

  perform set_config('request.jwt.claim.sub', 'user_s6admin', true);
  select count(*) into v_antes from public.acessos_documentos;
  select count(*) into v_bytes from public.admin_arquivo_verificacao_pf('00000000-0000-4000-8000-000000000919', 'documento');
  select count(*) into v_depois from public.acessos_documentos;
  if v_bytes <> 1 then raise exception 'FALHOU 5c: documento não saiu para quem pode ver'; end if;
  if v_depois <> v_antes + 1 then raise exception 'FALHOU 5d: a abertura não gravou exatamente um registro'; end if;
  select quem into v_quem from public.acessos_documentos order by criado_em desc limit 1;
  if v_quem <> 'user_s6admin' then raise exception 'FALHOU 5e: o registro não guardou quem abriu'; end if;
  raise notice 'PASS 5: abrir documento grava quem abriu antes de entregar; recusado não grava';
end $$;

-- 6. O registro só aceita o que definimos e não leva IP nem dado da pessoa
do $$
declare
  v_ok boolean := false;
begin
  begin
    insert into public.acessos_documentos (quem, acao) values ('user_s6admin', 'qualquer_coisa');
  exception when check_violation then v_ok := true;
  end;
  if not v_ok then raise exception 'FALHOU 6: ação fora da lista foi aceita'; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'acessos_documentos'
             and column_name in ('ip', 'alvo_usuario', 'nome', 'nascimento', 'user_agent')) then
    raise exception 'FALHOU 6b: a tabela de registro tem coluna de dado da pessoa ou IP';
  end if;
  raise notice 'PASS 6: registro só aceita ações da lista e não tem IP nem dado da pessoa';
end $$;

-- 7. Registro é imutável: não muda nem apaga
do $$
declare
  v_ok_up boolean := false;
  v_ok_del boolean := false;
begin
  begin
    update public.acessos_documentos set acao = 'documento';
  exception when sqlstate '42501' then v_ok_up := true;
  end;
  begin
    delete from public.acessos_documentos;
  exception when sqlstate '42501' then v_ok_del := true;
  end;
  if not v_ok_up or not v_ok_del then raise exception 'FALHOU 7: registro de acesso pôde ser mudado ou apagado'; end if;
  raise notice 'PASS 7: registro de acesso não muda nem apaga';
end $$;

-- 8. Fila de lojas: nome completo e nascimento só para quem pode ver documentos (chave ligada)
select set_config('request.jwt.claim.sub', 'user_s6super', true);
select public.equipe_definir_documentos('user_s6admin', false);
insert into public.vitrines_lojas (dono_id, microrregiao_id, nome, cidade, slug, tipo, plano)
select 'user_s6alvo', r.id, 'Loja 919', 'Corrente', 'loja-919', 'loja', 'loja_gratis'
  from public.microrregioes r where r.slug = 'corrente-pi';
insert into public.verificacoes_loja (id, vitrine_id, perfil_id, status, titular, nome_completo, nascimento, cnpj, identidade, revisao_loja, comprovante, tipo_comprovante)
select '00000000-0000-4000-8000-000000000920', l.id, 'user_s6alvo', 'equipe', 'pf', 'Nome Fictício 919', date '1990-01-02', null, 'id-919', 1,'\x05'::bytea, 'image/png'
  from public.vitrines_lojas l where l.slug = 'loja-919';
do $$
declare
  v_nome text;
  v_nasc date;
begin
  perform set_config('request.jwt.claim.sub', 'user_s6admin', true);
  select nome_completo, nascimento into v_nome, v_nasc from public.admin_fila_verificacao_loja() where id = '00000000-0000-4000-8000-000000000920';
  if v_nome is not null or v_nasc is not null then
    raise exception 'FALHOU 8a: administrador comum não marcado viu nome e nascimento na fila';
  end if;
  perform set_config('request.jwt.claim.sub', 'user_s6super', true);
  select nome_completo, nascimento into v_nome, v_nasc from public.admin_fila_verificacao_loja() where id = '00000000-0000-4000-8000-000000000920';
  if v_nome is distinct from 'Nome Fictício 919' or v_nasc is distinct from date '1990-01-02' then
    raise exception 'FALHOU 8b: o principal não viu nome e nascimento na fila';
  end if;
  raise notice 'PASS 8: fila esconde nome e nascimento de quem não pode ver documentos';
end $$;

-- 9. Chave desligada de novo: a fila volta a mostrar para a equipe (comportamento de antes)
update public.configuracoes set valor = 'false'::jsonb where chave = 'documentos.acesso_restrito' and microrregiao_id is null;
do $$
declare
  v_nome text;
begin
  perform set_config('request.jwt.claim.sub', 'user_s6admin', true);
  select nome_completo into v_nome from public.admin_fila_verificacao_loja() where id = '00000000-0000-4000-8000-000000000920';
  if v_nome is distinct from 'Nome Fictício 919' then
    raise exception 'FALHOU 9: com a chave desligada, a fila deveria mostrar o que mostrava antes';
  end if;
  raise notice 'PASS 9: chave desligada devolve a fila como antes';
end $$;

-- 10. Contagem sem o limite de 50
insert into public.perfis (id, nome, cidade, microrregiao_id)
select 'user_s6pf' || lpad(g::text, 2, '0'), 'Pessoa ' || g, 'Corrente', r.id
  from generate_series(1, 51) g cross join (select id from public.microrregioes where slug = 'corrente-pi') r;
insert into public.verificacoes_vendedor_pf (id, perfil_id, identidade, status, documento, tipo_documento, comprovante, tipo_comprovante)
select gen_random_uuid(), 'user_s6pf' || lpad(g::text, 2, '0'), 'id-919', 'pendente', '\x01'::bytea, 'image/png', '\x02'::bytea, 'image/png'
  from generate_series(1, 51) g;
do $$
declare
  v_total bigint;
  v_funcao jsonb;
begin
  perform set_config('request.jwt.claim.sub', 'user_s6admin', true);
  select count(*) into v_total from public.verificacoes_vendedor_pf v join public.perfis p on p.id = v.perfil_id
   where v.status = 'pendente' and not exists (select 1 from public.contas_revogadas r where r.usuario_id = p.id);
  v_funcao := public.admin_contagem_verificacoes();
  if (v_funcao->>'pessoa_fisica')::bigint <> v_total or v_total < 52 then
    raise exception 'FALHOU 10a: contagem diferente do total real (%, %)', v_funcao, v_total;
  end if;
  if (v_funcao->>'loja')::bigint <> 1 then
    raise exception 'FALHOU 10b: contagem de lojas errada (%)', v_funcao;
  end if;
  perform set_config('request.jwt.claim.sub', 'user_s6comum', true);
  begin
    perform public.admin_contagem_verificacoes();
    raise exception 'FALHOU 10c: pessoa comum viu a contagem';
  exception when sqlstate '42501' then null;
  end;
  raise notice 'PASS 10: contagem real acima de 50 e só para a equipe';
end $$;

-- 11. Trilha de gestão: barra alteração e apagamento; a troca de ID ainda funciona e a trilha segue ligada
insert into public.admin_gestao_eventos (tipo, alvo, autor, acao, motivo, detalhes)
values ('usuario', 'user_s6alvo', 'user_s6super', 'teste_919', 'Evento de teste', '{}'::jsonb);
do $$
declare
  v_ok_up boolean := false;
  v_ok_del boolean := false;
begin
  begin
    update public.admin_gestao_eventos set motivo = 'mudou' where acao = 'teste_919';
  exception when sqlstate '42501' then v_ok_up := true;
  end;
  begin
    delete from public.admin_gestao_eventos where acao = 'teste_919';
  exception when sqlstate '42501' then v_ok_del := true;
  end;
  if not v_ok_up or not v_ok_del then raise exception 'FALHOU 11a: trilha de gestão pôde ser mudada ou apagada'; end if;
  raise notice 'PASS 11a: trilha de gestão barra update e delete';
end $$;

insert into public.perfis (id, nome, cidade, microrregiao_id)
select 'user_s6old', 'Antiga 919', 'Corrente', r.id from public.microrregioes r where r.slug = 'corrente-pi';
insert into public.admin_gestao_eventos (tipo, alvo, autor, acao, motivo, detalhes)
values ('usuario', 'user_s6old', 'user_s6old', 'teste_919', 'Evento antigo', '{"id":"user_s6old"}'::jsonb);
select public.admin_trocar_id_usuario('user_s6old', 'user_s6new', false);
do $$
declare
  v_def text;
begin
  if not exists (select 1 from public.admin_gestao_eventos where acao = 'teste_919' and autor = 'user_s6new' and alvo = 'user_s6new') then
    raise exception 'FALHOU 11b: a troca não atualizou o autor do evento comum';
  end if;
  if not exists (select 1 from public.admin_gestao_eventos where acao = 'troca_id_clerk' and alvo = 'user_s6new') then
    raise exception 'FALHOU 11c: a troca não gravou a prova';
  end if;
  if (select tgenabled from pg_trigger where tgname = 'admin_gestao_eventos_imutavel') is distinct from 'O' then
    raise exception 'FALHOU 11d: o gatilho da trilha ficou desligado depois da troca';
  end if;
  select pg_get_functiondef('public.admin_trocar_id_usuario(text,text,boolean)'::regprocedure) into v_def;
  if position('''admin_gestao_eventos'', ''logs_atividade''' in v_def) > 0 then
    raise exception 'FALHOU 11e: a troca ainda desliga os gatilhos da trilha de gestão';
  end if;
  raise notice 'PASS 11b-e: troca de ID reescreve eventos comuns, grava a prova e não desliga a trilha';
end $$;

-- 12. A bandeira da troca fica só na transação da troca
do $$
declare
  v_ok boolean := false;
begin
  if coalesce(current_setting('olaki.troca_clerk', true), '') = 'permitida' then
    raise exception 'FALHOU 12a: bandeira da troca ficou aberta fora da troca';
  end if;
  begin
    update public.admin_gestao_eventos set motivo = 'depois' where acao = 'teste_919';
  exception when sqlstate '42501' then v_ok := true;
  end;
  if not v_ok then raise exception 'FALHOU 12b: trilha aceitou mudança depois da troca'; end if;
  raise notice 'PASS 12: depois da troca a trilha volta a barrar mudanças';
end $$;

-- 13. Grants: função de registro e de permissão não são públicas
do $$
begin
  if has_function_privilege('anon', 'public.registrar_acesso_documento(text,uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public.equipe_definir_documentos(text,boolean)', 'EXECUTE')
     or has_function_privilege('anon', 'public.admin_contagem_verificacoes()', 'EXECUTE')
     or has_function_privilege('anon', 'public.pode_ver_documentos()', 'EXECUTE') then
    raise exception 'FALHOU 13a: função nova liberada para anon';
  end if;
  if not has_function_privilege('authenticated', 'public.registrar_acesso_documento(text,uuid)', 'EXECUTE') then
    raise exception 'FALHOU 13b: registro não liberado para a sessão de quem entra';
  end if;
  raise notice 'PASS 13: funções novas não estão abertas para anon';
end $$;

-- 14. Exportação CSV grava quem exportou; pessoa de fora não grava
do $$
declare
  v_ok boolean := false;
  v_antes bigint;
begin
  perform set_config('request.jwt.claim.sub', 'user_s6comum', true);
  begin
    perform public.registrar_exportacao('relatorio_csv');
  exception when sqlstate '42501' then v_ok := true;
  end;
  if not v_ok then raise exception 'FALHOU 14a: pessoa de fora registrou exportação'; end if;
  perform set_config('request.jwt.claim.sub', 'user_s6admin', true);
  select count(*) into v_antes from public.acessos_documentos where acao = 'relatorio_csv';
  perform public.registrar_exportacao('relatorio_csv');
  if (select count(*) from public.acessos_documentos where acao = 'relatorio_csv') <> v_antes + 1 then
    raise exception 'FALHOU 14b: exportação não foi registrada';
  end if;
  raise notice 'PASS 14: exportação CSV grava quem exportou e recusa quem está fora da equipe';
end $$;

-- 15. Baixar dados (chave de serviço): só metadados de documento PF; o selo sai por função sem bytes
do $$
begin
  if not has_column_privilege('service_role', 'public.verificacoes_vendedor_pf', 'status', 'SELECT')
     or not has_column_privilege('service_role', 'public.verificacoes_vendedor_pf', 'tipo_documento', 'SELECT') then
    raise exception 'FALHOU 15a: chave de serviço sem os metadados de documento PF';
  end if;
  if has_column_privilege('service_role', 'public.verificacoes_vendedor_pf', 'documento', 'SELECT')
     or has_column_privilege('service_role', 'public.verificacoes_vendedor_pf', 'comprovante', 'SELECT')
     or has_column_privilege('service_role', 'public.verificacoes_vendedor_pf', 'identidade', 'SELECT') then
    raise exception 'FALHOU 15b: chave de serviço lê bytes ou identidade de documento PF';
  end if;
  if has_table_privilege('service_role', 'public.verificacoes_loja', 'SELECT') then
    raise exception 'FALHOU 15c: chave de serviço lê a tabela de documentos de loja (a exportação ficaria sem permissão)';
  end if;
  if not has_function_privilege('service_role', 'public.conta_pedidos_selo(text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.conta_pedidos_selo(text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.conta_pedidos_selo(text)', 'EXECUTE') then
    raise exception 'FALHOU 15d: função do selo fora da chave de serviço';
  end if;
  raise notice 'PASS 15: chave de serviço lê só metadados e o selo sai por função sem bytes';
end $$;

-- 16. Salvar a pessoa de novo pela equipe (equipe_salvar) não desfaz a permissão de documentos
reset role;
select set_config('request.jwt.claim.sub', 'user_s6super', true);
select public.equipe_definir_documentos('user_s6alvo', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', 'user_s6super', true);
select public.equipe_salvar('user_s6alvo', 'suporte', null, 'Troca de papel no teste');
select public.equipe_salvar('user_s6alvo', 'moderador', null, null);
reset role;
do $$
begin
  if (select papel from public.equipe where usuario_id = 'user_s6alvo' and ativo) is distinct from 'moderador' then
    raise exception 'FALHOU 16a: equipe_salvar não gravou o novo papel (o teste ficaria sem sentido)';
  end if;
  if (select ver_documentos from public.perfis where id = 'user_s6alvo') is distinct from true then
    raise exception 'FALHOU 16b: salvar a pessoa pela equipe desfez a permissão de documentos';
  end if;
  raise notice 'PASS 16: salvar a pessoa de novo pela equipe não desfaz a permissão de documentos';
end $$;

rollback;

\set ON_ERROR_STOP on
-- Etapa 1 · consertos do banco apontados pela revisão independente (27/12/2026).
-- Cobre: chave de documentos só do administrador principal e falha fechada (banco-01 e S14),
-- conta da equipe na lixeira (banco-02), cadastro da equipe (banco-04) e colunas sensíveis
-- das verificações (banco-05). Só dados sintéticos, com prefixo 926, em transação local.
begin;
select set_config('olaki.sistema','1',true);
reset role;
insert into public.perfis(id,nome,microrregiao_id,e_admin,e_super_admin)
select 'user_'||chave||'926','Conta '||chave,r.id,chave in ('super','adm'),chave='super'
from unnest(array['super','adm','eq','sup','cli']) chave
join public.microrregioes r on r.slug='corrente-pi';
insert into public.equipe(usuario_id,papel,microrregiao_id,ativo,adicionado_por)
select 'user_'||chave||'926','suporte',null,true,'user_super926'
from unnest(array['eq','sup']) chave;
insert into public.perfis_verificacoes(perfil_id,tipo,status,arquivo_path,valor_hash)
values ('user_cli926','documento','pendente','user_cli926/926/doc.jpg','hash-926');
-- Versões do cadastro lidas como dono (a sessão de administrador não lê atualizado_em).
select set_config('t926.v_eq', (select atualizado_em::text from public.perfis where id='user_eq926'), true),
       set_config('t926.v_cli', (select atualizado_em::text from public.perfis where id='user_cli926'), true),
       set_config('t926.v_adm', (select atualizado_em::text from public.perfis where id='user_adm926'), true);

-- [banco-01] Administrador comum não muda, cria nem apaga a chave que decide quem vê documentos.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_adm926',true);
do $$
declare apanhou boolean;
begin
  apanhou := false;
  begin update public.configuracoes set valor='true' where chave='documentos.acesso_restrito' and microrregiao_id is null;
  exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: administrador comum ligou ou desligou documentos.acesso_restrito'; end if;
  apanhou := false;
  begin delete from public.configuracoes where chave='documentos.acesso_restrito' and microrregiao_id is null;
  exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: administrador comum apagou documentos.acesso_restrito'; end if;
  apanhou := false;
  begin insert into public.configuracoes(chave,valor,grupo,microrregiao_id) values ('documentos.acesso_restrito','false','privacidade',(select id from microrregioes where slug='corrente-pi'));
  exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: administrador comum criou linha regional de documentos.acesso_restrito'; end if;
end $$;
reset role;
do $$
begin
  if (select valor from public.configuracoes where chave='documentos.acesso_restrito' and microrregiao_id is null) <> 'false'::jsonb
    then raise exception 'FALHA: valor de documentos.acesso_restrito mudou apesar da recusa'; end if;
  if (select count(*) from public.configuracoes where chave='documentos.acesso_restrito') <> 1
    then raise exception 'FALHA: linha de documentos.acesso_restrito foi apagada ou duplicada'; end if;
end $$;

-- [S14 e falha fechada] Com a chave ligada, o suporte não abre documento; com a linha apagada ou com valor estranho, também não.
-- O administrador principal liga e desliga.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_super926',true);
update public.configuracoes set valor='true' where chave='documentos.acesso_restrito' and microrregiao_id is null;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_sup926',true);
do $$
begin
  if public.pode_ver_documentos() then raise exception 'FALHA: suporte sem permissão viu documentos com a chave ligada'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_super926',true);
delete from public.configuracoes where chave='documentos.acesso_restrito' and microrregiao_id is null;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_sup926',true);
do $$
begin
  if public.pode_ver_documentos() then raise exception 'FALHA: chave apagada deixou o suporte ver documentos (falha aberta)'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_super926',true);
insert into public.configuracoes(chave,valor,grupo,publico,descricao) values ('documentos.acesso_restrito','"talvez"','privacidade',false,'teste 926');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_sup926',true);
do $$
begin
  if public.pode_ver_documentos() then raise exception 'FALHA: valor que não é false deixou o suporte ver documentos'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_super926',true);
delete from public.configuracoes where chave='documentos.acesso_restrito';
insert into public.configuracoes(chave,valor,grupo,publico,descricao) values ('documentos.acesso_restrito','false','privacidade',false,'Quando ligada, só o administrador principal e quem ele marcar abrem documentos e comprovantes de verificação.');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_sup926',true);
do $$
begin
  if not public.pode_ver_documentos() then raise exception 'FALHA: com a chave desligada o suporte perdeu o acesso que já tinha'; end if;
end $$;
reset role;

-- [banco-02] Administrador comum não manda conta da equipe para a lixeira nem a restaura. O principal pode.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_adm926',true);
do $$
declare apanhou boolean := false;
begin
  begin perform public.admin_lixeira_conta('user_eq926', false, 'teste 926 restaurar');
  exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: administrador comum mexeu (restaurar) em conta da equipe'; end if;
  apanhou := false;
  begin perform public.admin_lixeira_conta('user_eq926', true, 'teste 926 excluir');
  exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: administrador comum mandou conta da equipe para a lixeira'; end if;
  perform public.admin_lixeira_conta('user_cli926', true, 'teste 926 cliente');
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.lixeira_contas where usuario_id='user_eq926')
    then raise exception 'FALHA: conta da equipe foi para a lixeira por administrador comum'; end if;
  if not exists (select 1 from public.lixeira_contas where usuario_id='user_cli926')
    then raise exception 'FALHA: conta de cliente deixou de poder ir para a lixeira'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_super926',true);
select public.admin_lixeira_conta('user_eq926', true, 'teste 926 principal');
reset role;
do $$
begin
  if not exists (select 1 from public.lixeira_contas where usuario_id='user_eq926')
    then raise exception 'FALHA: o administrador principal não conseguiu mandar a conta da equipe para a lixeira'; end if;
end $$;

-- [banco-04] Administrador comum não muda nome nem cadastro de quem é da equipe, nem pela função nem por UPDATE direto.
-- A própria pessoa muda o próprio nome, e o principal muda o de qualquer um (conta da equipe que não foi para a lixeira).
-- A conta de cliente segue aberta.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_adm926',true);
do $$
declare apanhou boolean := false;
begin
  begin perform public.admin_salvar_usuario('user_eq926', current_setting('t926.v_eq')::timestamptz, '{"nome":"Trocado 926"}'::jsonb, 'teste 926 função');
  exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: administrador comum mudou o cadastro de conta da equipe pela função'; end if;
  apanhou := false;
  begin update public.perfis set nome='Trocado 926 direto' where id='user_eq926';
  exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: administrador comum mudou o nome de conta da equipe por UPDATE'; end if;
  apanhou := false;
  begin update public.perfis set nome='Trocado 926 cidade' where id='user_sup926';
  exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: administrador comum mudou o nome de outro membro da equipe'; end if;
  perform public.admin_salvar_usuario('user_cli926', current_setting('t926.v_cli')::timestamptz, '{"nome":"Cliente 926"}'::jsonb, 'teste 926 cliente');
  perform public.admin_salvar_usuario('user_adm926', current_setting('t926.v_adm')::timestamptz, '{"nome":"Admin 926 si"}'::jsonb, 'teste 926 si mesmo');
end $$;
reset role;
do $$
begin
  if (select nome from public.perfis where id='user_eq926') <> 'Conta eq'
    then raise exception 'FALHA: nome da conta da equipe mudou apesar da recusa'; end if;
  if (select nome from public.perfis where id='user_cli926') <> 'Cliente 926'
    then raise exception 'FALHA: administrador comum perdeu a edição de conta de cliente'; end if;
  if (select nome from public.perfis where id='user_adm926') <> 'Admin 926 si'
    then raise exception 'FALHA: administrador não editou o próprio cadastro'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_sup926',true);
update public.perfis set nome='Eu mesmo 926' where id='user_sup926';
reset role;
do $$
begin
  if (select nome from public.perfis where id='user_sup926') <> 'Eu mesmo 926'
    then raise exception 'FALHA: a pessoa da equipe não conseguiu editar o próprio nome'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_super926',true);
update public.perfis set nome='Pela principal 926' where id='user_sup926';
reset role;
do $$
begin
  if (select nome from public.perfis where id='user_sup926') <> 'Pela principal 926'
    then raise exception 'FALHA: o administrador principal não mudou o nome da conta da equipe'; end if;
end $$;

-- [banco-05] Suporte sem permissão de documentos não lê IP, hash nem caminho do arquivo; lê o resto e saber se há arquivo.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_sup926',true);
do $$
declare apanhou boolean := false; n integer;
begin
  begin perform criado_ip from public.perfis_verificacoes; exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: suporte leu criado_ip das verificações'; end if;
  apanhou := false;
  begin perform valor_hash from public.perfis_verificacoes; exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: suporte leu valor_hash das verificações'; end if;
  apanhou := false;
  begin perform arquivo_path from public.perfis_verificacoes; exception when insufficient_privilege then apanhou := true; end;
  if not apanhou then raise exception 'FALHA: suporte leu arquivo_path das verificações'; end if;
  select count(*) into n from public.perfis_verificacoes where arquivo_presente and status = 'pendente';
  if n < 1 then raise exception 'FALHA: suporte não vê se a verificação tem arquivo'; end if;
end $$;
reset role;

select 'PASS revisao_banco: chave de documentos só do principal e falha fechada, conta da equipe na lixeira, cadastro da equipe e colunas das verificações' as resultado;
rollback;

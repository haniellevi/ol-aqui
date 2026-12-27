\set ON_ERROR_STOP on
-- Etapa 1 · Tarefa 1 (S14): só o administrador principal troca o ambiente de pagamento.
-- Só dados sintéticos, em transação local.
begin;
select set_config('olaki.sistema','1',true);
reset role;
insert into public.perfis(id,nome,cidade,microrregiao_id,e_admin,e_super_admin)
select 'user_'||chave||'915','Conta '||chave,'Corrente',r.id,true,chave='super'
from unnest(array['super','comum']) chave
join public.microrregioes r on r.slug='corrente-pi';

-- Um administrador comum não cria, altera nem apaga o ambiente de pagamento.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_comum915',true);
do $$
declare apanhou boolean := false;
begin
  begin
    update public.configuracoes set valor='"producao"' where chave='asaas.ambiente' and microrregiao_id is null;
  exception when insufficient_privilege then apanhou := true;
  end;
  if not apanhou then raise exception 'FALHA: administrador comum conseguiu trocar asaas.ambiente'; end if;
  apanhou := false;
  begin
    delete from public.configuracoes where chave='asaas.ambiente' and microrregiao_id is null;
  exception when insufficient_privilege then apanhou := true;
  end;
  if not apanhou then raise exception 'FALHA: administrador comum conseguiu apagar asaas.ambiente'; end if;
  apanhou := false;
  begin
    insert into public.configuracoes(chave,valor,grupo) values ('asaas.ambiente','"producao"','cobranca');
  exception when insufficient_privilege then apanhou := true;
  end;
  if not apanhou then raise exception 'FALHA: administrador comum conseguiu criar asaas.ambiente'; end if;
end $$;

-- Nada mudou no banco depois das tentativas recusadas.
reset role;
do $$
begin
  if (select valor from public.configuracoes where chave='asaas.ambiente' and microrregiao_id is null) <> '"sandbox"'::jsonb
    then raise exception 'FALHA: valor de asaas.ambiente mudou apesar da recusa'; end if;
  if (select count(*) from public.configuracoes where chave='asaas.ambiente') <> 1
    then raise exception 'FALHA: linha de asaas.ambiente foi duplicada ou apagada'; end if;
end $$;

-- Um administrador comum continua editando as outras chaves (o gatilho só olha esta).
set local role authenticated;
select set_config('request.jwt.claim.sub','user_comum915',true);
update public.configuracoes set valor='7' where chave='hoje.max_tarefas' and microrregiao_id is null;
reset role;
do $$
begin
  if (select valor from public.configuracoes where chave='hoje.max_tarefas' and microrregiao_id is null) <> '7'::jsonb
    then raise exception 'FALHA: administrador comum perdeu a edição de outras chaves'; end if;
end $$;

-- O super admin troca o ambiente.
set local role authenticated;
select set_config('request.jwt.claim.sub','user_super915',true);
update public.configuracoes set valor='"producao"' where chave='asaas.ambiente' and microrregiao_id is null;
reset role;
do $$
begin
  if (select valor from public.configuracoes where chave='asaas.ambiente' and microrregiao_id is null) <> '"producao"'::jsonb
    then raise exception 'FALHA: super admin não conseguiu trocar asaas.ambiente'; end if;
end $$;

select 'PASS config_protecao: só o administrador principal troca asaas.ambiente' as resultado;
rollback;

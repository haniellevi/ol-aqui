-- Etapa 1 · Tarefa 1 (S14): só o administrador principal cria, altera ou apaga o ambiente de pagamento (asaas.ambiente)
-- e a chave que decide quem vê documentos de verificação (documentos.acesso_restrito), em qualquer região.
-- Ordem de subida: depois de 20261224010000 (e_super_admin e configuracoes). Não depende de outra migração desta etapa.
-- Gatilho em configuracoes. Não usa security definer de propósito: com security definer, current_user
-- viraria o dono da função e a trava nunca valeria. Por isso a checagem usa current_user (quem fala pelo site),
-- igual a proteger_config_beneficio_promocional.
-- Idempotente: create or replace, drop trigger if exists.

do $$
begin
  if to_regprocedure('public.e_super_admin(text)') is null then
    raise exception 'Falta public.e_super_admin(text): aplique as migrações anteriores antes.';
  end if;
  if to_regclass('public.configuracoes') is null then
    raise exception 'Falta a tabela public.configuracoes.';
  end if;
end $$;

create or replace function public.proteger_config_ambiente()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  -- Quem fala pelo site (anon ou authenticated) só passa se for o administrador principal. Na dúvida, recusa.
  -- Vale para qualquer linha da chave, inclusive a de uma região.
  if current_user in ('anon', 'authenticated') and not public.e_super_admin() then
    if (case when TG_OP <> 'INSERT' then old.chave in ('asaas.ambiente', 'documentos.acesso_restrito') else false end)
       or (case when TG_OP <> 'DELETE' then new.chave in ('asaas.ambiente', 'documentos.acesso_restrito') else false end) then
      raise exception 'Só o administrador principal pode mudar esta configuração.' using errcode = '42501';
    end if;
  end if;
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end
$$;

revoke all on function public.proteger_config_ambiente() from public, anon, authenticated;

drop trigger if exists proteger_config_ambiente on public.configuracoes;
create trigger proteger_config_ambiente
  before insert or update or delete on public.configuracoes
  for each row execute function public.proteger_config_ambiente();

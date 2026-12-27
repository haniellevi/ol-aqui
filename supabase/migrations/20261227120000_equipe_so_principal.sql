-- Etapa 1: só o administrador principal muda ou tira quem é da equipe, em qualquer papel, e só ele
-- cria, muda ou tira um administrador (decisões do dono, 27/12/2026).
-- Administrador comum continua podendo ADICIONAR alguém novo (ou reativar quem saiu) em outro papel.
-- Vale por qualquer caminho que grave na equipe: tela Equipe, franqueado na região e sincronização do perfil.
-- Ordem de subida: depois de 20261227110000. Antes de aplicar no ar, confirme que existe um administrador
-- principal (perfis.e_super_admin): sem ele, ninguém muda nem tira ninguém da equipe pelo painel.
-- O próprio sistema (chave de serviço e editor SQL do banco) continua podendo.
create or replace function public.pode_mexer_na_equipe()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.role(), '') = 'service_role'
      or (coalesce(auth.role(), '') = '' and session_user in ('postgres', 'supabase_admin'))
      or public.e_super_admin()
$$;
revoke all on function public.pode_mexer_na_equipe() from public, anon, authenticated;

create or replace function public.equipe_so_principal()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  administrador boolean := false;
  membro boolean := false;
begin
  -- Gravação que não muda quem é, o papel, a região, a situação ou a anotação não conta.
  if tg_op = 'UPDATE' and (new.usuario_id, new.papel, new.microrregiao_id, new.ativo, new.observacao)
       is not distinct from (old.usuario_id, old.papel, old.microrregiao_id, old.ativo, old.observacao) then
    return new;
  end if;
  if tg_op <> 'INSERT' then
    membro := old.ativo;
    administrador := old.papel = 'administrador' and old.ativo;
  end if;
  if tg_op <> 'DELETE' then administrador := administrador or (new.papel = 'administrador' and new.ativo); end if;
  if (membro or administrador) and not public.pode_mexer_na_equipe() then
    raise exception using errcode = '42501', message = case
      when administrador then 'Só o administrador principal cria, muda ou tira um administrador.'
      else 'Só o administrador principal muda ou tira quem é da equipe.' end;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists equipe_so_principal on public.equipe;
create trigger equipe_so_principal before insert or update or delete on public.equipe
  for each row execute function public.equipe_so_principal();
revoke all on function public.equipe_so_principal() from public, anon, authenticated;

create or replace function public.perfil_administrador_so_principal()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.e_admin is distinct from old.e_admin and not public.pode_mexer_na_equipe() then
    raise exception 'Só o administrador principal cria, muda ou tira um administrador.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists zz_so_principal_administrador on public.perfis;
create trigger zz_so_principal_administrador before update of e_admin on public.perfis
  for each row execute function public.perfil_administrador_so_principal();

revoke all on function public.perfil_administrador_so_principal() from public, anon, authenticated;

-- A mensagem de região ocupada dizia "tire a outra pessoa antes", o que o administrador comum não pode fazer.
-- Só o texto muda; a função parte da definição atual do banco. Pode rodar de novo.
do $migracao$
declare
  def text;
  antigo constant text := 'Esta região já tem um franqueado. Tire a outra pessoa da equipe antes.';
  novo constant text := 'Esta região já tem um franqueado. O administrador principal precisa tirar essa pessoa da equipe antes.';
begin
  select pg_get_functiondef('public.equipe_salvar(text,text,uuid,text)'::regprocedure) into strict def;
  if position(novo in def) > 0 then return; end if;
  if position(antigo in def) = 0 then
    raise exception 'Confira a definição de equipe_salvar antes de aplicar esta migração.';
  end if;
  execute replace(def, antigo, novo);
end
$migracao$;

-- Etapa 1: só o administrador principal cria, muda ou tira um administrador (decisão do dono, 27/12/2026).
-- Ordem de subida: depois de 20261227110000. Antes de aplicar no ar, confirme que existe um administrador
-- principal (perfis.e_super_admin): sem ele, ninguém cria nem tira administrador pelo painel.
-- O próprio sistema (chave de serviço e editor SQL do banco) continua podendo.

create or replace function public.pode_mexer_em_administrador()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.role(), '') = 'service_role'
      or (coalesce(auth.role(), '') = '' and session_user in ('postgres', 'supabase_admin'))
      or public.e_super_admin()
$$;
revoke all on function public.pode_mexer_em_administrador() from public, anon, authenticated;

-- A equipe é o lugar onde o papel mora: cobre equipe_salvar, equipe_desativar e a sincronização de perfis.e_admin.
create or replace function public.equipe_administrador_so_principal()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  envolve boolean := false;
begin
  if tg_op <> 'INSERT' then envolve := old.papel = 'administrador' and old.ativo; end if;
  if tg_op <> 'DELETE' then envolve := envolve or (new.papel = 'administrador' and new.ativo); end if;
  if envolve and not public.pode_mexer_em_administrador() then
    raise exception 'Só o administrador principal cria, muda ou tira um administrador.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists equipe_so_principal on public.equipe;
create trigger equipe_so_principal before insert or update or delete on public.equipe
  for each row execute function public.equipe_administrador_so_principal();

create or replace function public.perfil_administrador_so_principal()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.e_admin is distinct from old.e_admin and not public.pode_mexer_em_administrador() then
    raise exception 'Só o administrador principal cria, muda ou tira um administrador.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists zz_so_principal_administrador on public.perfis;
create trigger zz_so_principal_administrador before update of e_admin on public.perfis
  for each row execute function public.perfil_administrador_so_principal();

revoke all on function public.equipe_administrador_so_principal() from public, anon, authenticated;
revoke all on function public.perfil_administrador_so_principal() from public, anon, authenticated;

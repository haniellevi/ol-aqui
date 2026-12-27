-- Etapa 1: o identificador de uma conta (perfis.id) só é trocado pelo sistema.
-- A troca oficial é admin_trocar_id_usuario (só a chave de serviço), que roda como dona do banco e segue igual.
-- Uma sessão do site, mesmo de administrador, não muda o identificador: nenhuma tela faz isso.
-- Sem security definer de propósito: current_user precisa ser quem fala pelo site.
-- Ordem de subida: não depende das outras migrações desta etapa; aplicar na ordem do nome. Pode rodar de novo.
create or replace function public.perfil_id_so_pelo_sistema()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.id is distinct from old.id and current_user in ('authenticated', 'anon') then
    raise exception 'O identificador da conta só é trocado pelo sistema.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.perfil_id_so_pelo_sistema() from public, anon, authenticated;
drop trigger if exists aa_id_so_pelo_sistema on public.perfis;
create trigger aa_id_so_pelo_sistema before update of id on public.perfis
  for each row execute function public.perfil_id_so_pelo_sistema();

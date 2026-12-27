-- Etapa 1 · tarefa 2 (ações do painel, A-08): quem mexe no acesso de quem é da equipe.
-- 1. conta_da_equipe(p_id): a conta é administrador ou tem linha ativa na equipe. Só responde a administrador.
-- 2. admin_registrar_acesso e admin_bloquear_usuario: alvo da equipe só pelo administrador principal (42501).
--    A própria conta segue como antes. Os corpos vêm da definição atual do banco; só a checagem nova foi acrescentada.
-- 3. admin_excluir_loja: exclusão de vez só pelo administrador principal (antes, qualquer administrador).
-- 4. Gatilho em perfis: administrador comum não troca número, verificação do número, administrador ou
--    administrador principal de outra conta da equipe. O caminho oficial da equipe (equipe_salvar) segue igual,
--    porque ele marca olaki.equipe_sync enquanto muda o administrador.
-- Funções recriadas: admin_registrar_acesso(text,text,text), admin_bloquear_usuario(text,boolean,text),
-- admin_excluir_loja(uuid,timestamptz,text,text,jsonb). Gatilho novo: zz_proteger_conta_da_equipe em perfis.
-- Pode rodar de novo: create or replace, drop trigger if exists e grants repetidos não mudam nada.
-- Ordem de subida: depois de 20261224010000 e das funções de conta antigas; antes de 20261227100000 (que recria admin_salvar_usuario).

do $$
begin
  if to_regprocedure('public.e_super_admin(text)') is null or to_regprocedure('public.e_admin(text)') is null
     or to_regprocedure('public.admin_bloquear_usuario(text,boolean,text)') is null
     or to_regprocedure('public.admin_registrar_acesso(text,text,text)') is null
     or to_regprocedure('public.admin_excluir_loja(uuid,timestamptz,text,text,jsonb)') is null then
    raise exception 'Falta função de acesso da equipe. Aplique as migrações anteriores antes desta.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. Conta da equipe
-- ---------------------------------------------------------------------
create or replace function public.conta_da_equipe(p_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.e_admin() and (
    coalesce((select p.e_admin from public.perfis p where p.id = p_id), false)
    or exists(select 1 from public.equipe e where e.usuario_id = p_id and e.ativo)
  )
$$;

revoke all on function public.conta_da_equipe(text) from public, anon, authenticated;
grant execute on function public.conta_da_equipe(text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Registro de acesso (senha e e-mail) e bloqueio: alvo da equipe só pelo administrador principal
-- ---------------------------------------------------------------------
create or replace function public.admin_registrar_acesso(p_id text, p_acao text, p_motivo text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
   if not public.e_admin() then raise exception 'Acesso restrito ao administrador.' using errcode='42501'; end if;
   if not exists(select 1 from public.perfis where id=p_id) then raise exception 'Conta não encontrada.' using errcode='22023'; end if;
   if p_id is distinct from public.usuario_id() and public.conta_da_equipe(p_id) and not public.e_super_admin() then
     raise exception 'Só o administrador principal mexe no acesso de quem é da equipe.' using errcode='42501'; end if;
   if p_acao is null or p_acao not in ('email_solicitado','email_concluido','senha_solicitada','senha_concluida','acesso_falhou') then
     raise exception 'Ação inválida.' using errcode='22023'; end if;
   insert into public.admin_gestao_eventos(tipo,alvo,autor,acao,motivo) values('usuario',p_id,public.usuario_id(),p_acao,p_motivo);
 end $function$;

create or replace function public.admin_bloquear_usuario(p_id text, p_bloquear boolean, p_motivo text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 declare
   loja public.vitrines_lojas;
   bloqueio public.contas_bloqueadas;
   pausados uuid[];
   sistema text := coalesce(current_setting('olaki.sistema', true), '');
 begin
   if not public.e_admin() then raise exception 'Acesso restrito ao administrador.' using errcode='42501'; end if;
   perform 1 from public.perfis where id=p_id for update;
   if not found then raise exception 'Conta não encontrada.' using errcode='22023'; end if;
   if p_id=public.usuario_id() or public.e_admin(p_id) then
     raise exception 'Não é possível bloquear a própria conta ou um administrador. Ajuste as permissões na Equipe primeiro.' using errcode='23514'; end if;
   if public.conta_da_equipe(p_id) and not public.e_super_admin() then
     raise exception 'Só o administrador principal mexe no acesso de quem é da equipe.' using errcode='42501'; end if;
   if p_bloquear is null then raise exception 'Escolha bloquear ou desbloquear.' using errcode='22023'; end if;
   select * into loja from public.vitrines_lojas where dono_id=p_id for update;
   if p_bloquear then
     if exists(select 1 from public.contas_revogadas where usuario_id=p_id)
       and not exists(select 1 from public.contas_bloqueadas where usuario_id=p_id) then
       raise exception 'Esta conta já foi excluída.' using errcode='23514'; end if;
     if exists(select 1 from public.contas_bloqueadas where usuario_id=p_id) then return; end if;
     insert into public.contas_bloqueadas(usuario_id, loja_status_anterior)
       values(p_id, case when loja.id is not null and loja.excluida_em is null then loja.status end);
     insert into public.contas_revogadas(usuario_id,revogada_em)
       select usuario_id,bloqueada_em from public.contas_bloqueadas where usuario_id=p_id on conflict do nothing;
     if loja.id is not null and loja.excluida_em is null then
       perform set_config('olaki.sistema', '1', true);
       with p as (update public.anuncios set status='pausado' where vitrine_id=loja.id and status='ativo' returning id)
         select coalesce(array_agg(id), '{}') into pausados from p;
       update public.vitrines_lojas set status='suspensa' where id=loja.id;
       perform set_config('olaki.sistema', sistema, true);
       update public.contas_bloqueadas set anuncios_pausados=pausados where usuario_id=p_id;
     end if;
   else
     if exists(select 1 from public.contas_revogadas where usuario_id=p_id)
       and not exists(select 1 from public.contas_bloqueadas where usuario_id=p_id) then
       raise exception 'Esta conta foi excluída e não pode ser desbloqueada.' using errcode='23514'; end if;
     select * into bloqueio from public.contas_bloqueadas where usuario_id=p_id for update;
     if found and loja.id is not null and loja.excluida_em is null and loja.arquivada_em is null then
       perform set_config('olaki.sistema', '1', true);
       if bloqueio.loja_status_anterior is not null and loja.status='suspensa' then
         update public.vitrines_lojas set status=bloqueio.loja_status_anterior where id=loja.id;
       end if;
       update public.anuncios set status='ativo'
        where id=any(bloqueio.anuncios_pausados) and vitrine_id=loja.id and status='pausado';
       perform set_config('olaki.sistema', sistema, true);
     end if;
     delete from public.contas_revogadas r using public.contas_bloqueadas b
       where r.usuario_id=p_id and b.usuario_id=r.usuario_id and r.revogada_em=b.bloqueada_em;
     delete from public.contas_bloqueadas where usuario_id=p_id;
   end if;
   insert into public.admin_gestao_eventos(tipo,alvo,autor,acao,motivo)
     values('usuario',p_id,public.usuario_id(),case when p_bloquear then 'bloquear' else 'desbloquear' end,p_motivo);
 end $function$;

-- ---------------------------------------------------------------------
-- 3. Exclusão de loja para sempre: só o administrador principal
-- ---------------------------------------------------------------------
create or replace function public.admin_excluir_loja(p_id uuid, p_versao timestamp with time zone, p_confirmacao text, p_motivo text, p_impacto jsonb default null::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 declare loja public.vitrines_lojas;
 begin
   if not public.e_super_admin() then raise exception 'Só o administrador principal pode excluir a loja de vez.' using errcode='42501'; end if;
   select * into loja from public.vitrines_lojas where id=p_id for update;
   if not found then raise exception 'Esta loja já foi excluída ou não existe.' using errcode='22023'; end if;
   if p_versao is distinct from loja.atualizado_em then raise exception 'A loja mudou. Recarregue e confira o impacto antes de excluir.' using errcode='P0001'; end if;
   if p_confirmacao is distinct from loja.slug then raise exception 'Digite o endereço da loja para confirmar a exclusão.' using errcode='23514'; end if;
   if p_impacto is not null and p_impacto is distinct from jsonb_build_object(
     'anuncios',(select count(*) from public.anuncios where vitrine_id=p_id),
     'propostas',(select count(*) from public.radar_propostas where vitrine_id=p_id)) then
     raise exception 'Os anúncios ou propostas da loja mudaram. Recarregue e confira o impacto antes de excluir.' using errcode='P0001'; end if;
   if exists(select 1 from public.pagamentos where vitrine_id=p_id) or loja.gateway_assinatura_id is not null then
     raise exception 'Esta loja tem pagamentos ou assinatura vinculados. Suspenda a loja e resolva os vínculos financeiros antes da exclusão.' using errcode='23514'; end if;
   -- O lock da loja bloqueia novos filhos por FK. Os gatilhos existentes conferem retenções
   -- e serializam a exclusão dos anúncios/propostas com congelamentos concorrentes.
   insert into public.admin_gestao_eventos(tipo,alvo,autor,acao,motivo,detalhes)
     values('loja',p_id::text,public.usuario_id(),'excluir',p_motivo,
       jsonb_build_object('nome',loja.nome,'slug',loja.slug,'dono_id',loja.dono_id,
         'anuncios',(select count(*) from public.anuncios where vitrine_id=p_id)));
   delete from public.vitrines_lojas where id=p_id;
 end $function$;

-- ---------------------------------------------------------------------
-- 4. Gatilho em perfis: administrador comum não mexe no número, na verificação, no papel, no nome, na cidade,
--    no bairro, na região, no tipo de pessoa nem na foto de outra conta da equipe (a própria pessoa e o principal mexem).
-- ---------------------------------------------------------------------
create or replace function public.proteger_conta_da_equipe()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Caminho oficial da equipe (equipe_salvar) muda o administrador de propósito: passa como antes.
  if coalesce(current_setting('olaki.equipe_sync', true), '') = '1' then return new; end if;
  -- A própria conta, o administrador principal e os usos do sistema (webhooks, rotinas) passam.
  if old.id = public.usuario_id() or not public.e_admin() or public.e_super_admin() then return new; end if;
  if (new.whatsapp is distinct from old.whatsapp
      or new.whatsapp_verificado_em is distinct from old.whatsapp_verificado_em
      or new.e_admin is distinct from old.e_admin
      or new.e_super_admin is distinct from old.e_super_admin
      or new.nome is distinct from old.nome
      or new.cidade is distinct from old.cidade
      or new.bairro is distinct from old.bairro
      or new.microrregiao_id is distinct from old.microrregiao_id
      or new.tipo_pessoa is distinct from old.tipo_pessoa
      or new.avatar_url is distinct from old.avatar_url)
     and public.conta_da_equipe(old.id) then
    raise exception 'Só o administrador principal mexe nos dados de quem é da equipe.' using errcode = '42501';
  end if;
  return new;
end $$;

revoke all on function public.proteger_conta_da_equipe() from public, anon, authenticated;

drop trigger if exists zz_proteger_conta_da_equipe on public.perfis;
create trigger zz_proteger_conta_da_equipe
  before update on public.perfis
  for each row execute function public.proteger_conta_da_equipe();

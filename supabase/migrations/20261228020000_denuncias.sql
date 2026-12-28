-- Denúncias de anúncio (S6 do plano de otimização).
-- 1) Defeito, vale já: quem é dono do anúncio não consegue denunciá-lo.
-- 2) Regra nova, nasce desligada: com a chave 'denuncia.exigir_whatsapp' ligada no painel, só denuncia
--    quem confirmou o WhatsApp. Ações sem sessão de usuário (sistema, testes) não passam por esta trava.
-- Não muda o número de denúncias que tira o anúncio do ar (moderacao.denuncias_para_ocultar).

-- Chave nova do painel: desligada, dispensa a confirmação do WhatsApp só para denunciar.
insert into public.configuracoes (chave, microrregiao_id, valor, grupo, descricao, publico)
select 'denuncia.exigir_whatsapp', null, 'false'::jsonb, 'moderacao',
       'Exige WhatsApp confirmado para denunciar um anúncio. Desligada, qualquer conta com login pode denunciar.', false
 where not exists (
   select 1 from public.configuracoes where chave = 'denuncia.exigir_whatsapp' and microrregiao_id is null);

-- Gatilho novo na tabela de denúncias (função nova, sem grant a ninguém: só o gatilho a executa).
create or replace function public.denunciar_com_regras()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  uid  text := public.usuario_id();
  dono text;
begin
  -- Sem sessão de usuário (sistema, limpeza, testes do banco): não há quem denuncie.
  if uid is null or new.alvo_tipo <> 'anuncio' then return new; end if;

  select v.dono_id into dono
    from public.anuncios a
    join public.vitrines_lojas v on v.id = a.vitrine_id
   where a.id = new.alvo_id;
  if dono is not null and dono = uid then
    raise exception using errcode = '42501', message = 'Você não pode denunciar o seu próprio anúncio.';
  end if;

  if public.config('denuncia.exigir_whatsapp', null, 'false'::jsonb) = 'true'::jsonb
     and not public.whatsapp_confirmado(uid) then
    raise exception using errcode = '42501', message = 'Confirme seu WhatsApp para denunciar.', detail = 'campo:celular';
  end if;
  return new;
end $$;
revoke all on function public.denunciar_com_regras() from public, anon, authenticated;

drop trigger if exists denunciar_com_regras on public.denuncias;
create trigger denunciar_com_regras before insert on public.denuncias
  for each row execute function public.denunciar_com_regras();

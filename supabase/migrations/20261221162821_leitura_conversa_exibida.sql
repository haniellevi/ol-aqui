-- A interface confirma só a última mensagem que exibiu. Clientes antigos ainda
-- podem usar marcar_conversa_lida(uuid) até receberem a nova versão.
create or replace function public.marcar_conversa_lida_ate(p_conversa uuid, p_mensagem uuid)
returns void language plpgsql security definer
set search_path = ''
as $$
declare
  v_papel text := public.conversa_papel(p_conversa);
  v_ate timestamptz;
begin
  perform public.conversas_exigir_ligadas();
  if v_papel is null then
    raise exception 'Conversa não encontrada.' using errcode = 'P0002';
  end if;

  select m.criado_em into v_ate
    from public.conversa_mensagens m
   where m.conversa_id = p_conversa and m.id = p_mensagem;
  if v_ate is null then
    raise exception 'Mensagem não encontrada.' using errcode = 'P0002';
  end if;

  -- Duas abas (ou dois gerentes) podem confirmar em ordem inversa.
  if v_papel = 'cliente' then
    update public.conversas set cliente_lido_em = v_ate
     where id = p_conversa and (cliente_lido_em is null or cliente_lido_em < v_ate);
  elsif v_papel = 'loja' then
    update public.conversas set loja_lido_em = v_ate
     where id = p_conversa and (loja_lido_em is null or loja_lido_em < v_ate);
  end if;
end $$;

revoke all on function public.marcar_conversa_lida_ate(uuid, uuid) from public, anon, authenticated;
grant execute on function public.marcar_conversa_lida_ate(uuid, uuid) to authenticated, service_role;

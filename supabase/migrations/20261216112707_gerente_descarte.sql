-- Somente o nome de exibição, apenas enquanto o vínculo de gerente estiver ativo.
create function public.responsaveis_das_minhas_lojas()
returns table (loja_id uuid, responsavel text)
language sql stable security definer set search_path = '' as $$
  select v.id, p.nome::text
    from public.convites_gerente_loja c
    join public.vitrines_lojas v on v.id = c.vitrine_id
    join public.perfis p on p.id = v.dono_id
   where c.aceito_por = public.usuario_id() and c.revogado_em is null
     and v.tipo = 'loja' and v.status = 'ativa' and v.dono_id <> c.aceito_por
$$;
revoke all on function public.responsaveis_das_minhas_lojas() from public, anon;
grant execute on function public.responsaveis_das_minhas_lojas() to authenticated;

-- Mesma trava de reservar_criacao_asaas. Uma reserva sem resposta pode já ter
-- criado uma cobrança. Não a descarte antes da reconciliação com o provedor.
create function public.preparar_descarte_pagamento(p_id uuid, p_usuario text)
returns text language plpgsql security definer set search_path = '' as $$
declare pg public.pagamentos;
begin
  select p.* into pg from public.pagamentos p
    join public.vitrines_lojas v on v.id = p.vitrine_id
   where p.id = p_id and v.dono_id = p_usuario
   for update of p;
  if not found then return 'indisponivel'; end if;
  if pg.status = 'cancelado' then return 'cancelado'; end if;
  if pg.status <> 'pendente' then return 'indisponivel'; end if;
  if pg.asaas_cobranca_id is not null then return 'emitido'; end if;
  if exists(select 1 from public.asaas_criacoes where pagamento_id = pg.id) then
    return 'conferindo';
  end if;
  update public.pagamentos set status = 'cancelado' where id = pg.id;
  update public.destaques set status = 'cancelado', motivo = 'Pedido descartado'
    where pagamento_id = pg.id and status = 'aguardando_pagamento';
  return 'cancelado';
end $$;
revoke all on function public.preparar_descarte_pagamento(uuid,text) from public, anon, authenticated;
grant execute on function public.preparar_descarte_pagamento(uuid,text) to service_role;

-- A bolinha conta conversas, sem montar a prévia, o nome e os cartões da lista.
create or replace function public.conversas_nao_lidas()
returns integer language plpgsql stable security definer
set search_path = ''
as $$
declare
  uid text := public.usuario_id();
  lojas uuid[];
begin
  if uid is null or not public.conversas_ligadas() then
    return 0;
  end if;
  lojas := public.conversas_minhas_lojas();

  -- Mesmas 100 mais recentes de minhas_conversas(), antes de filtrar as não lidas.
  return (
    select least(count(*), 99)::integer
    from (
      select c.id, c.cliente_id = uid as cliente,
             case when c.cliente_id = uid then c.cliente_lido_em else c.loja_lido_em end as lido_em
        from public.conversas c
       where c.cliente_id = uid or c.vitrine_id = any(lojas)
       order by c.ultima_msg_em desc
       limit 100
    ) recentes
    where exists (
      select 1 from public.conversa_mensagens m
       where m.conversa_id = recentes.id
         and m.tipo in ('texto', 'proposta')
         and m.lado = case when recentes.cliente then 'loja' else 'cliente' end
         and m.criado_em > coalesce(recentes.lido_em, '-infinity')
    )
  );
end
$$;

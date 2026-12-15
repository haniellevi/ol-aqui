-- O painel pode trocar ou ocultar (zero) o atalho geral ou por praça.
insert into public.configuracoes (chave, valor, grupo, descricao, publico)
values ('busca.atalho_centavos', '10000', 'busca', 'Preço máximo do filtro rápido do início em centavos. Use zero para ocultar.', true)
on conflict do nothing;

-- Mantém os controles da loja e as políticas de leitura do chamador.
create function public.contagens_anuncios_loja(p_vitrine uuid)
returns table(situacao text, quantidade bigint)
language sql stable security invoker set search_path = ''
as $$
  select a.status::text, count(*) from public.anuncios a
   where a.vitrine_id = p_vitrine and (select public.pode_mexer_vitrine(p_vitrine))
   group by a.status
$$;
revoke all on function public.contagens_anuncios_loja(uuid) from public, anon;
grant execute on function public.contagens_anuncios_loja(uuid) to authenticated;

-- Mesmo motor de busca e mesma leitura dos extras. Uma única viagem para a página.
create function public.buscar_facetas_cards(
  q text default null, categoria_slug text default null, cidade text default null,
  preco_min bigint default null, preco_max bigint default null, filtros jsonb default null,
  ordem text default 'relevancia', microrregiao_slug text default null,
  limite integer default 24, deslocamento integer default 0
) returns jsonb language sql stable security invoker set search_path = ''
as $$
  with busca as materialized (
    select public.buscar_anuncios_com_facetas(q, categoria_slug, cidade, preco_min, preco_max,
      filtros, ordem, microrregiao_slug, limite, deslocamento) as r
  ), itens as materialized (
    select (item->>'id')::uuid as id, item, pos from busca,
      jsonb_array_elements(r->'anuncios') with ordinality as linhas(item, pos)
  )
  select jsonb_set(r, '{anuncios}', coalesce((
    select jsonb_agg(i.item || jsonb_build_object('uf', e.uf, 'preco_antes_centavos', e.preco_antes_centavos) order by i.pos)
      from itens i left join public.anuncios_cards_extra(array(select id from itens)) e using (id)
  ), '[]'::jsonb)) from busca
$$;
revoke all on function public.buscar_facetas_cards(text,text,text,bigint,bigint,jsonb,text,text,integer,integer) from public;
grant execute on function public.buscar_facetas_cards(text,text,text,bigint,bigint,jsonb,text,text,integer,integer) to anon, authenticated;

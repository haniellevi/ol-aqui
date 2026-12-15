-- Uma ida ao banco para a busca comum e os parecidos. Reaproveita a ordenação,
-- a visibilidade da busca e as permissões do visitante nos dados complementares.
create function public.buscar_anuncios_cards(
  q text default null, categoria_slug text default null, cidade text default null,
  preco_min bigint default null, preco_max bigint default null, filtros jsonb default null,
  ordem text default 'relevancia', microrregiao_slug text default null,
  limite integer default 24, deslocamento integer default 0
) returns setof jsonb
language sql stable security invoker
set search_path = public, pg_temp
as $$
  with cards as materialized (
    select * from public.buscar_anuncios(
      q, categoria_slug, cidade, preco_min, preco_max, filtros,
      ordem, microrregiao_slug, limite, deslocamento
    ) with ordinality
  )
  select (to_jsonb(c) - 'ordinality') || jsonb_build_object(
    'preco_antes_centavos', e.preco_antes_centavos, 'uf', e.uf
  )
  from cards c
  left join public.anuncios_cards_extra(array(select id from cards)) e on e.id = c.id
  order by c.ordinality
$$;

revoke all on function public.buscar_anuncios_cards(text,text,text,bigint,bigint,jsonb,text,text,integer,integer) from public;
grant execute on function public.buscar_anuncios_cards(text,text,text,bigint,bigint,jsonb,text,text,integer,integer) to anon, authenticated;

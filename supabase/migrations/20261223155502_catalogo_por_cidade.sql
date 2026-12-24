-- A cidade escolhida limita o catálogo antes de contar, ordenar e paginar.
-- Sem cidade, o recorte continua sendo a microrregião inteira.
do $migracao$
declare
  definicao text := pg_get_functiondef('public.catalogo_anuncios(uuid,text,text,text,integer,integer)'::regprocedure);
  prioridade text := 'coalesce(public.nome_comparavel(i.cidade) = public.nome_comparavel(p_cidade), false) desc,';
  recorte text := 'and a.microrregiao_id = p_regiao';
begin
  if strpos(definicao, prioridade) = 0 or strpos(definicao, recorte) = 0 then
    raise exception 'Confira a definição de catalogo_anuncios antes de alterar o filtro de cidade.';
  end if;
  definicao := replace(definicao, prioridade, '');
  execute replace(definicao, recorte, recorte || '
       and (p_cidade is null or public.nome_comparavel(a.cidade) = public.nome_comparavel(p_cidade))');
end $migracao$;

-- Preserva a consulta regional existente para os clientes anteriores.
create or replace function public.contagem_categorias_regiao(p_regiao uuid, p_cidade text)
returns table (categoria_id uuid, total bigint)
language sql stable security definer set search_path = ''
as $$
  select caminho.id, count(*)
    from public.anuncios a
    join public.vitrines_lojas v on v.id = a.vitrine_id and v.status = 'ativa'
    cross join lateral public.categoria_caminho(a.categoria_id) as caminho(id)
   where a.status = 'ativo' and a.microrregiao_id = p_regiao
     and public.nome_comparavel(a.cidade) = public.nome_comparavel(p_cidade)
     and a.categoria_id is not null
   group by caminho.id
$$;
revoke all on function public.contagem_categorias_regiao(uuid,text) from public;
grant execute on function public.contagem_categorias_regiao(uuid,text) to anon, authenticated, service_role;

create or replace function public.admin_usuarios(p_busca text default '', p_pagina integer default 1, p_ids text[] default null)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare resultado jsonb; busca_telefone text;
begin
  if not public.e_admin() then raise exception 'Acesso restrito ao administrador.' using errcode='42501'; end if;
  -- Números em nomes ou IDs não são trechos de um WhatsApp.
  if p_busca ~ '^[[:space:]]*[+]?[-()0-9.[:space:]]+$' then
    busca_telefone := nullif(regexp_replace(p_busca,'\D','','g'),'');
  end if;
  with filtrados as (
    select p.id,p.nome,p.whatsapp,p.cidade,p.tipo_pessoa,p.criado_em,
      exists(select 1 from public.contas_bloqueadas b where b.usuario_id=p.id) as bloqueado,
      (select v.id from public.vitrines_lojas v where v.dono_id=p.id) as loja_id
    from public.perfis p
    where (not exists(select 1 from public.contas_revogadas r where r.usuario_id=p.id)
      or exists(select 1 from public.contas_bloqueadas b where b.usuario_id=p.id))
      and (p_ids is null or p.id=any(p_ids))
      and (coalesce(p_busca,'')='' or p.id=p_busca or p.nome ilike '%'||left(p_busca,120)||'%'
           or (busca_telefone is not null and p.whatsapp like '%'||busca_telefone||'%'))
  )
  select jsonb_build_object('total',(select count(*) from filtrados),'itens',coalesce((
    select jsonb_agg(to_jsonb(f)) from (select * from filtrados order by criado_em desc,id
      limit 30 offset (greatest(1,least(coalesce(p_pagina,1),100000))-1)*30) f),'[]')) into resultado;
  return resultado;
end $$;

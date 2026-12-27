-- Linha de partida do cadastro e do primeiro anúncio, para o painel de lançamento (só administrador).
-- Ordem de subida: depois de 20261227060000; só leitura, não depende de outra migração desta etapa.
-- Somente leitura agregada: sem tabela nova, sem escrita e sem regra nova de medição.
-- Conta da equipe e administrador ficam de fora. Sem supressão de números pequenos: o painel mostra o que o banco conta.
-- Dia e fuso: America/Fortaleza. Lojas são as vitrines tipo 'loja'; contas de vendedor pf não entram.
create or replace function public.admin_linha_partida(p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path='' set timezone='America/Fortaleza' as $$
declare inicio timestamptz; fim timestamptz; resultado jsonb;
begin
 if not public.e_admin() then raise exception 'Acesso restrito.' using errcode='42501'; end if;
 if p_de is null or p_ate is null or not isfinite(p_de) or not isfinite(p_ate) or p_de>p_ate or p_ate-p_de>366 then
   raise exception 'Confira o período (até 367 dias).' using errcode='22023'; end if;
 inicio:=p_de::timestamp at time zone 'America/Fortaleza';
 fim:=(p_ate+1)::timestamp at time zone 'America/Fortaleza';
 with eventos as (
   select p.microrregiao_id as regiao_id,(p.criado_em at time zone 'America/Fortaleza')::date as dia,'contas' as tipo
   from public.perfis p
   where p.criado_em>=inicio and p.criado_em<fim and p.e_admin=false
     and not exists(select 1 from public.equipe e where e.usuario_id=p.id and e.ativo)
   union all
   select p.microrregiao_id,(p.whatsapp_verificado_em at time zone 'America/Fortaleza')::date,'whatsapp'
   from public.perfis p
   where p.whatsapp_verificado_em>=inicio and p.whatsapp_verificado_em<fim and p.e_admin=false
     and not exists(select 1 from public.equipe e where e.usuario_id=p.id and e.ativo)
   union all
   select v.microrregiao_id,(f.primeiro_criado at time zone 'America/Fortaleza')::date,'primeiro_anuncio_criado'
   from (select a.vitrine_id,min(a.criado_em) as primeiro_criado from public.anuncios a group by a.vitrine_id) f
   join public.vitrines_lojas v on v.id=f.vitrine_id and v.tipo='loja'
   where f.primeiro_criado>=inicio and f.primeiro_criado<fim
   union all
   select v.microrregiao_id,(f.primeiro_publicado at time zone 'America/Fortaleza')::date,'primeiro_anuncio_publicado'
   from (select a.vitrine_id,min(a.publicado_em) as primeiro_publicado from public.anuncios a where a.publicado_em is not null group by a.vitrine_id) f
   join public.vitrines_lojas v on v.id=f.vitrine_id and v.tipo='loja'
   where f.primeiro_publicado>=inicio and f.primeiro_publicado<fim
   union all
   select v.microrregiao_id,(v.criado_em at time zone 'America/Fortaleza')::date,'lojas'
   from public.vitrines_lojas v
   where v.tipo='loja' and v.criado_em>=inicio and v.criado_em<fim
 ), regioes as (
   select m.nome as regiao,
     count(*) filter(where e.tipo='contas') as contas,
     count(*) filter(where e.tipo='whatsapp') as whatsapp,
     count(*) filter(where e.tipo='primeiro_anuncio_criado') as primeiro_anuncio_criado,
     count(*) filter(where e.tipo='primeiro_anuncio_publicado') as primeiro_anuncio_publicado,
     count(*) filter(where e.tipo='lojas') as lojas
   from eventos e join public.microrregioes m on m.id=e.regiao_id
   group by m.id,m.nome
 ), dias as (
   select e.dia,m.nome as regiao,
     count(*) filter(where e.tipo='contas') as contas,
     count(*) filter(where e.tipo='whatsapp') as whatsapp,
     count(*) filter(where e.tipo='primeiro_anuncio_criado') as primeiro_anuncio_criado,
     count(*) filter(where e.tipo='primeiro_anuncio_publicado') as primeiro_anuncio_publicado,
     count(*) filter(where e.tipo='lojas') as lojas
   from eventos e join public.microrregioes m on m.id=e.regiao_id
   group by e.dia,m.id,m.nome
 )
 select jsonb_build_object(
   'de',p_de,'ate',p_ate,'gerado_em',now(),
   'total',(select jsonb_build_object(
     'contas',count(*) filter(where tipo='contas'),
     'whatsapp',count(*) filter(where tipo='whatsapp'),
     'primeiro_anuncio_criado',count(*) filter(where tipo='primeiro_anuncio_criado'),
     'primeiro_anuncio_publicado',count(*) filter(where tipo='primeiro_anuncio_publicado'),
     'lojas',count(*) filter(where tipo='lojas')) from eventos),
   'regioes',coalesce((select jsonb_agg(to_jsonb(r) order by r.regiao) from regioes r),'[]'::jsonb),
   'dias',coalesce((select jsonb_agg(to_jsonb(d) order by d.dia,d.regiao) from dias d),'[]'::jsonb)
 ) into resultado;
 return resultado;
end $$;
revoke all on function public.admin_linha_partida(date,date) from public,anon;
grant execute on function public.admin_linha_partida(date,date) to authenticated;

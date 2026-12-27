-- Conversas: quem sai não apaga a conversa do outro lado (Q11), a loja sem plano do Radar
-- Ordem de subida: depois de 20261224010000 e das migrações 20261227010000 a 20261227020000; não depende das migrações 20261227050000 em diante.
-- lê mas não responde na conversa que veio de proposta (S13) e a equipe só lê denúncia
-- decidida dentro de uma janela configurável (S28).
--
-- O que muda:
--  - conversas.cliente_id e vitrine_id aceitam vazio; ao apagar conta ou loja o vínculo vira vazio.
--    As funções mostram "Usuário excluído" / "Loja excluída" e recusam envio para o lado que saiu.
--  - Chave conversas.radar_exige_plano (padrão desligada): loja que não pode atender pelo Radar (selo,
--    plano em dia ou cortesia, a mesma regra da oferta) não responde na conversa que tem proposta do Radar.
--    Cliente não é barrado.
--  - Chave conversas.leitura_apos_decisao_dias (padrão 0): a equipe lê denúncia decidida só se a
--    janela for maior que zero e a decisão estiver dentro dela.
--  - A limpeza também apaga conversa com os dois lados vazios e sem denúncia aberta, e guarda a
--    conversa enquanto a denúncia decidida estiver dentro da janela da equipe.
--
-- Não muda: bloqueios (somem com a conta, como antes), a tabela de denúncias, conversa_papel,
-- abrir_conversa_anuncio, radar_propor e conversas_nao_lidas (já conta pelo mesmo critério).
-- Pré-condição: as funções de conversas e do Radar de 20261224010000 precisam existir.

do $$
begin
  if to_regprocedure('public.conversas_exigir_ligadas()') is null
     or to_regprocedure('public.conversas_ligadas()') is null
     or to_regprocedure('public.config(text,uuid,jsonb)') is null
     or to_regprocedure('public.config_inteiro(text,integer,integer,integer)') is null
     or to_regprocedure('public.plano_efetivo(public.vitrines_lojas)') is null
     or to_regprocedure('public.radar_cortesia_ativa(uuid)') is null
     or to_regprocedure('public.pode_atender_radar(text)') is null
     or to_regprocedure('public.admin_ler_conversa(uuid)') is null
     or to_regprocedure('public.minhas_conversas()') is null
     or to_regprocedure('public.conversa_detalhe(uuid)') is null
     or to_regprocedure('public.conversa_mensagens_ler(uuid,timestamp with time zone)') is null then
    raise exception 'Preflight necessário: conversas e Radar precisam estar no banco antes desta migração.';
  end if;
end $$;

-- 1) quem sai: vínculo vira vazio; a conversa e as mensagens continuam
alter table public.conversas alter column cliente_id drop not null;
alter table public.conversas alter column vitrine_id drop not null;
alter table public.conversas drop constraint if exists conversas_cliente_id_fkey;
alter table public.conversas add constraint conversas_cliente_id_fkey
  foreign key (cliente_id) references public.perfis (id) on update cascade on delete set null;
alter table public.conversas drop constraint if exists conversas_vitrine_id_fkey;
alter table public.conversas add constraint conversas_vitrine_id_fkey
  foreign key (vitrine_id) references public.vitrines_lojas (id) on delete set null;

-- 2) chaves novas: nascem no valor que mantém o comportamento de hoje
insert into public.configuracoes (chave, valor, grupo, publico, descricao) values
  ('conversas.radar_exige_plano', 'false'::jsonb, 'conversas', false,
   'Ligado: na conversa que veio de proposta do Radar, a loja sem plano em dia lê, mas não responde nem vê o WhatsApp do cliente.'),
  ('conversas.leitura_apos_decisao_dias', '0'::jsonb, 'conversas', false,
   'Dias depois da decisão em que a equipe ainda lê uma conversa denunciada. 0 = só enquanto a denúncia estiver aberta.')
on conflict do nothing;

-- 3) regra única do Radar para a loja: quem pode propor é exatamente quem pode responder na conversa.
--    Status ativa, cortesia (vale sem selo e sem plano), selo verificado e plano em dia com acesso ao Radar.
create or replace function public.radar_loja_pode_atender(v public.vitrines_lojas)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions
as $function$
declare
  p          public.planos;
  verificada boolean;
begin
  if v.id is null or v.status <> 'ativa' or v.arquivada_em is not null or v.excluida_em is not null then return false; end if;
  if public.radar_cortesia_ativa(v.id) then return true; end if;

  if v.tipo = 'loja' then
    verificada := v.selo_loja_verificada;
  else
    select coalesce(pf.selo_negociador_certificado and pf.verificacao_pf_em is not null, false)
      into verificada from public.perfis pf where pf.id = v.dono_id;
  end if;
  if not coalesce(verificada, false) then return false; end if;

  p := public.plano_efetivo(v);
  return p.codigo is not null and p.acesso_radar and not p.e_teste and (p.preco_centavos > 0 or p.codigo = 'promocional');
end
$function$;

revoke all on function public.radar_loja_pode_atender(public.vitrines_lojas) from public, anon, authenticated, service_role;

-- 4) a oferta do Radar (pode_atender_radar) usa a mesma regra; o comportamento não muda
create or replace function public.pode_atender_radar(uid text default usuario_id())
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions
as $function$
declare
  v public.vitrines_lojas;
begin
  select * into v from public.vitrines_lojas where dono_id = uid;
  return public.radar_loja_pode_atender(v);
end
$function$;

-- 5) a loja pode responder nesta conversa? Só muda quando a chave está ligada e a conversa tem proposta do Radar
create or replace function public.conversa_loja_pode_responder(p_conversa uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions
as $function$
declare
  c public.conversas;
  v public.vitrines_lojas;
begin
  if not coalesce((public.config('conversas.radar_exige_plano', null, 'false'::jsonb) #>> '{}')::boolean, false) then
    return true;
  end if;
  select * into c from public.conversas x where x.id = p_conversa;
  if c.id is null then return false; end if;
  -- proposta do Radar: vale a presença do cartão, não a origem gravada (uma conversa de anúncio também pode receber proposta)
  if not exists (select 1 from public.conversa_mensagens m where m.conversa_id = c.id and m.tipo = 'proposta') then
    return true;
  end if;
  if c.vitrine_id is null then return false; end if;
  select * into v from public.vitrines_lojas x where x.id = c.vitrine_id;
  if not public.radar_loja_pode_atender(v) then return false; end if;
  -- a região é a do pedido da proposta: pedido de outra região não libera a loja
  return not exists (
    select 1 from public.conversa_mensagens m
      join public.radar_pedidos p on p.id = m.pedido_id
     where m.conversa_id = c.id and m.tipo = 'proposta' and p.microrregiao_id <> v.microrregiao_id
  );
end
$function$;

revoke all on function public.conversa_loja_pode_responder(uuid) from public, anon, authenticated, service_role;

-- 6) aviso da conversa para quem está nela: 'saiu' (a outra parte saiu) ou 'plano' (loja sem plano em dia)
create or replace function public.conversa_aviso(p_conversa uuid)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions
as $function$
declare
  v_papel text := public.conversa_papel(p_conversa);
  c public.conversas;
begin
  if v_papel is null or not public.conversas_ligadas() then return null; end if;
  select * into c from public.conversas x where x.id = p_conversa;
  if c.cliente_id is null or c.vitrine_id is null then return 'saiu'; end if;
  if v_papel = 'loja' and not public.conversa_loja_pode_responder(p_conversa) then return 'plano'; end if;
  return null;
end
$function$;

revoke all on function public.conversa_aviso(uuid) from public, anon;
grant execute on function public.conversa_aviso(uuid) to authenticated, service_role;

-- 7) lista: o lado que saiu aparece com nome de aviso (LEFT JOIN, não some da lista)
create or replace function public.minhas_conversas()
returns table(id uuid, papel text, outro_nome text, vitrine_id uuid, ultima_texto text, ultima_em timestamp with time zone, nao_lidas integer, bloqueada boolean)
language sql
stable
security definer
set search_path = public, extensions
as $function$
  with eu as (select public.usuario_id() as uid, public.conversas_minhas_lojas() as lojas),
  minhas as (
    select c.*, case when c.cliente_id = eu.uid then 'cliente' else 'loja' end as meu_papel
      from public.conversas c, eu
     where eu.uid is not null and public.conversas_ligadas()
       and (c.cliente_id = eu.uid or c.vitrine_id = any(eu.lojas))
  )
  select c.id, c.meu_papel,
         case when c.meu_papel = 'cliente' then coalesce(v.nome, 'Loja excluída')
              else coalesce(public.mensagem_primeiro_nome(c.cliente_id), 'Usuário excluído') end,
         c.vitrine_id,
         case u.tipo when 'texto' then u.texto
                     when 'anuncio' then case when a.status in ('ativo', 'vendido') then 'Anúncio: ' || a.titulo else 'Anúncio fora do ar' end
                     when 'proposta' then 'Proposta: ' || coalesce(p.titulo, '')
                     else u.texto end,
         c.ultima_msg_em,
         (select count(*)::integer from public.conversa_mensagens m
           where m.conversa_id = c.id and m.tipo in ('texto', 'proposta')
             and m.lado = case when c.meu_papel = 'cliente' then 'loja' else 'cliente' end
             and m.criado_em > coalesce(case when c.meu_papel = 'cliente' then c.cliente_lido_em else c.loja_lido_em end, '-infinity')),
         public.conversa_bloqueada(c.cliente_id, c.vitrine_id)
    from minhas c
    left join public.vitrines_lojas v on v.id = c.vitrine_id
    left join lateral (select * from public.conversa_mensagens m where m.conversa_id = c.id
                        order by m.criado_em desc, m.id desc limit 1) u on true
    left join public.anuncios a on a.id = u.anuncio_id
    left join public.radar_pedidos p on p.id = u.pedido_id
   order by c.ultima_msg_em desc
   limit 100
$function$;

-- 8) detalhe: lado que saiu tem nome de aviso; número da cliente só com plano em dia (quando a chave estiver ligada)
create or replace function public.conversa_detalhe(p_conversa uuid)
returns table(id uuid, papel text, outro_nome text, loja_slug text, whatsapp_cliente text, whatsapp_liberado boolean, eu_bloqueei boolean, fui_bloqueado boolean)
language sql
stable
security definer
set search_path = public, extensions
as $function$
  with x as (select public.conversa_papel(p_conversa) as papel)
  select c.id, x.papel,
         case when x.papel = 'cliente' then coalesce(v.nome, 'Loja excluída')
              else coalesce(public.mensagem_primeiro_nome(c.cliente_id), 'Usuário excluído') end,
         v.slug,
         case when x.papel = 'loja' and c.whatsapp_liberado_em is not null and public.conversa_loja_pode_responder(c.id) then pf.whatsapp end,
         c.whatsapp_liberado_em is not null,
         exists (select 1 from public.conversa_bloqueios b where b.cliente_id = c.cliente_id and b.vitrine_id = c.vitrine_id and b.por = x.papel),
         exists (select 1 from public.conversa_bloqueios b where b.cliente_id = c.cliente_id and b.vitrine_id = c.vitrine_id and b.por <> x.papel)
    from public.conversas c
    cross join x
    left join public.vitrines_lojas v on v.id = c.vitrine_id
    left join public.perfis pf on pf.id = c.cliente_id
   where c.id = p_conversa and x.papel is not null and public.conversas_ligadas()
$function$;

-- 9) envio: quem ficou não envia para quem saiu; a loja sem plano em dia não responde na conversa do Radar
create or replace function public.enviar_mensagem(p_conversa uuid, p_texto text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $function$
declare
  uid     text := public.usuario_id();
  v_papel text;
  c       public.conversas;
  v_reg   uuid;
  v_texto text := btrim(coalesce(p_texto, ''));
  palavra text;
  v_id    uuid;
begin
  perform public.conversas_exigir_ligadas();
  v_papel := public.conversa_papel(p_conversa);
  if v_papel is null then
    raise exception 'Conversa não encontrada.' using errcode = 'P0002';
  end if;
  select * into c from public.conversas x where x.id = p_conversa for update;
  if c.cliente_id is null or c.vitrine_id is null then
    raise exception 'Esta conversa acabou: a outra parte saiu.' using errcode = '42501';
  end if;
  if public.conversa_bloqueada(c.cliente_id, c.vitrine_id) then
    raise exception 'Esta conversa está bloqueada.' using errcode = '42501';
  end if;
  if v_papel = 'loja' and not public.conversa_loja_pode_responder(p_conversa) then
    raise exception 'Seu plano do Radar não está em dia. Você pode ler esta conversa, mas não responder agora.' using errcode = '42501';
  end if;
  if char_length(v_texto) not between 1 and 1000 then
    raise exception 'Escreva uma mensagem de até 1.000 letras.' using errcode = '23514', detail = 'campo:texto';
  end if;
  select v.microrregiao_id into v_reg from public.vitrines_lojas v where v.id = c.vitrine_id;
  for palavra in select jsonb_array_elements_text(public.config('moderacao.palavras_bloqueadas', v_reg, '[]')) loop
    if public.sem_acento(lower(v_texto)) ~ ('\m' || public.sem_acento(lower(palavra)) || '\M') then
      raise exception using errcode = 'P0001', detail = 'campo:texto',
        message = format('Sua mensagem tem uma palavra que não pode no Mercado da Região ("%s"). Mude o texto e envie de novo.', palavra);
    end if;
  end loop;
  if (select count(*) from public.conversa_mensagens m
       where m.autor_id = uid and m.tipo = 'texto' and m.criado_em > clock_timestamp() - interval '1 hour')
     >= public.config_inteiro('conversas.mensagens_por_hora', 60, 1, 1000) then
    raise exception 'Muitas mensagens seguidas. Espere um pouco.' using errcode = 'P0001';
  end if;

  insert into public.conversa_mensagens (conversa_id, autor_id, lado, tipo, texto, alerta_golpe)
  values (p_conversa, uid, v_papel, 'texto', v_texto, public.conversa_texto_suspeito(v_texto))
  returning id into v_id;
  if v_papel = 'cliente' then
    update public.conversas set ultima_msg_em = clock_timestamp(), cliente_lido_em = clock_timestamp() where id = p_conversa;
  else
    update public.conversas set ultima_msg_em = clock_timestamp(), loja_lido_em = clock_timestamp() where id = p_conversa;
  end if;
  return v_id;
end
$function$;

-- 10) bloqueio: não existe com o lado vazio (a chave da tabela não aceita vazio)
create or replace function public.bloquear_conversa(p_conversa uuid, p_bloquear boolean)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $function$
declare
  v_papel text;
  c       public.conversas;
begin
  perform public.conversas_exigir_ligadas();
  v_papel := public.conversa_papel(p_conversa);
  if v_papel is null then
    raise exception 'Conversa não encontrada.' using errcode = 'P0002';
  end if;
  select * into c from public.conversas x where x.id = p_conversa;
  if c.cliente_id is null or c.vitrine_id is null then
    raise exception 'Esta conversa acabou: a outra parte saiu.' using errcode = '42501';
  end if;
  if coalesce(p_bloquear, true) then
    insert into public.conversa_bloqueios (cliente_id, vitrine_id, por)
    values (c.cliente_id, c.vitrine_id, v_papel) on conflict do nothing;
  else
    delete from public.conversa_bloqueios b
     where b.cliente_id = c.cliente_id and b.vitrine_id = c.vitrine_id and b.por = v_papel;
  end if;
end
$function$;

-- 11) denúncia: grava sempre; bloqueia só com o par completo
create or replace function public.denunciar_conversa(p_conversa uuid, p_motivo text, p_detalhes text default null::text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $function$
declare
  uid      text := public.usuario_id();
  v_det    text := nullif(btrim(coalesce(p_detalhes, '')), '');
  v_id     uuid;
begin
  perform public.conversas_exigir_ligadas();
  if public.conversa_papel(p_conversa) is null then
    raise exception 'Conversa não encontrada.' using errcode = 'P0002';
  end if;
  if p_motivo is null or p_motivo not in ('golpe', 'proibido', 'falso', 'ofensivo', 'duplicado', 'outro') then
    raise exception 'Escolha o motivo da denúncia.' using errcode = '23514', detail = 'campo:motivo';
  end if;
  if char_length(v_det) > 1000 then
    raise exception 'Escreva os detalhes em até 1.000 letras.' using errcode = '23514', detail = 'campo:detalhes';
  end if;
  insert into public.denuncias (alvo_tipo, alvo_id, denunciante_id, motivo, detalhes)
  values ('conversa', p_conversa, uid, p_motivo, v_det)
  on conflict (alvo_tipo, alvo_id, denunciante_id) do nothing
  returning id into v_id;
  if v_id is null then
    select d.id into v_id from public.denuncias d
     where d.alvo_tipo = 'conversa' and d.alvo_id = p_conversa and d.denunciante_id = uid;
  end if;
  if exists (select 1 from public.conversas c where c.id = p_conversa and c.cliente_id is not null and c.vitrine_id is not null) then
    perform public.bloquear_conversa(p_conversa, true);
  end if;
  return v_id;
end
$function$;

-- 12) WhatsApp do cliente: sem loja, não há para quem mostrar
create or replace function public.mostrar_meu_whatsapp(p_conversa uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $function$
declare v_papel text := public.conversa_papel(p_conversa);
begin
  perform public.conversas_exigir_ligadas();
  if v_papel is null then
    raise exception 'Conversa não encontrada.' using errcode = 'P0002';
  end if;
  if v_papel <> 'cliente' then
    raise exception 'Só o cliente pode mostrar o próprio WhatsApp.' using errcode = '42501';
  end if;
  if exists (select 1 from public.conversas c where c.id = p_conversa and c.vitrine_id is null) then
    raise exception 'Esta conversa acabou: a outra parte saiu.' using errcode = '42501';
  end if;
  update public.conversas set whatsapp_liberado_em = clock_timestamp(), ultima_msg_em = clock_timestamp()
   where id = p_conversa and whatsapp_liberado_em is null;
  if found then
    insert into public.conversa_mensagens (conversa_id, autor_id, lado, tipo, texto)
    values (p_conversa, public.usuario_id(), 'sistema', 'sistema', 'O cliente mostrou o WhatsApp para a loja.');
  end if;
end
$function$;

-- 13) leitura da equipe: denúncia aberta, ou decidida dentro da janela (padrão 0 = só aberta)
create or replace function public.admin_ler_conversa(p_conversa uuid)
returns table(id uuid, lado text, tipo text, texto text, alerta_golpe boolean, criado_em timestamp with time zone, anuncio_id uuid, anuncio_titulo text, anuncio_preco_centavos bigint, anuncio_foto text, anuncio_link text, pedido_id uuid, pedido_titulo text, proposta_preco_centavos bigint, autor_nome text, proposta_id_ref uuid, proposta_retirada boolean)
language plpgsql
security definer
set search_path = public, extensions
as $function$
declare
  v_dias integer := public.config_inteiro('conversas.leitura_apos_decisao_dias', 0, 0, 3650);
begin
  -- mesma equipe que resolve denúncias (resolver_denuncia)
  if not public.tem_papel('moderador') then
    raise exception 'Só a equipe de moderação pode ler conversas.' using errcode = '42501';
  end if;
  if not exists (
       select 1 from public.denuncias d
        where d.alvo_tipo = 'conversa' and d.alvo_id = p_conversa
          and (d.status = 'aberta'
               or (v_dias > 0 and d.resolvido_em >= now() - make_interval(days => v_dias)))) then
    raise exception 'Só dá para ler conversa denunciada.' using errcode = '42501';
  end if;
  insert into public.conversa_leituras_admin (conversa_id, admin_id) values (p_conversa, public.usuario_id());
  return query
    select l.id, l.lado, l.tipo, l.texto, l.alerta_golpe, l.criado_em, l.anuncio_id, l.anuncio_titulo,
           l.anuncio_preco_centavos, l.anuncio_foto, l.anuncio_link, l.pedido_id, l.pedido_titulo,
           l.proposta_preco_centavos,
           case when l.lado = 'sistema' then 'Sistema' else pf.nome end,
           l.proposta_id_ref, l.proposta_retirada
      from public.conversa_mensagens_ler(p_conversa, null) l
      left join public.perfis pf on pf.id = l.autor_id;
end
$function$;

-- 14) limpeza: além de quem passou do prazo, apaga par vazio (os dois lados saíram) sem denúncia aberta
create or replace function public.conversas_limpar()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $function$
declare
  n integer;
  v_dias integer := public.config_inteiro('conversas.leitura_apos_decisao_dias', 0, 0, 3650);
begin
  delete from public.conversas c
   where (c.ultima_msg_em < now() - make_interval(days => public.config_inteiro('conversas.guarda_dias', 180, 30, 3650))
          or (c.cliente_id is null and c.vitrine_id is null))
     and not exists (select 1 from public.denuncias d
                      where d.alvo_tipo = 'conversa' and d.alvo_id = c.id and d.status = 'aberta')
     -- denúncia decidida dentro da janela de leitura da equipe: a conversa fica até a janela acabar (S28)
     and not (v_dias > 0 and exists (select 1 from public.denuncias d
                      where d.alvo_tipo = 'conversa' and d.alvo_id = c.id
                        and d.resolvido_em >= now() - make_interval(days => v_dias)))
     -- conversa bloqueada fica: desbloquear só existe pela conversa (bloquear_conversa)
     and not exists (select 1 from public.conversa_bloqueios b
                      where b.cliente_id = c.cliente_id and b.vitrine_id = c.vitrine_id);
  get diagnostics n = row_count;
  return n;
end
$function$;

-- Mercado Premiado, ações: pegar o número do dia, anunciar, abrir loja, pedir no Radar e vender dão
-- números; apagar cedo e congelar tiram. Regras em docs/gestao/MERCADO-PREMIADO.md.
--
-- Os gatilhos rodam depois da ação principal e nunca a derrubam:
--   * qualquer erro vira aviso no registro do banco (WARNING "Mercado Premiado") e a ação segue. O que
--     a parte com erro já tinha feito é desfeito, inclusive as travas: a pessoa fica sem o número daquela
--     ação, nunca com uma parte dele;
--   * esperam pouco por uma trava: 450 ms pela pessoa e 450 ms pelo período. A soma é menos que o
--     1 segundo em que o Postgres escolhe quem cancelar quando duas transações se travam: quem desiste é
--     o Premiado, não a aprovação do anúncio nem a exclusão da conta. Quem desiste uma vez não espera
--     de novo na mesma transação, senão as esperas de vários anúncios se somariam. Por isso uma
--     transação pode aprovar anúncios de várias pessoas sem segurar antes todas as linhas de perfis.

-- "Este anúncio (loja, venda) já rendeu?", para qualquer dono, e os números de um anúncio.
create index premiado_numeros_origem_idx on public.premiado_numeros (origem, acao);

-- ---------------------------------------------------------------------
-- 1. Contas de apoio
-- ---------------------------------------------------------------------
-- Falha de um gatilho: avisa no registro do banco. Se foi por trava, esta transação não espera mais.
create function public.premiado_falhou(p_onde text, p_erro text, p_codigo text)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
begin
  if p_codigo in ('55P03', '40P01') then perform set_config('premiado.sem_espera', '1', true); end if;
  raise warning 'Mercado Premiado: % sem acerto de números: % (%)', p_onde, p_erro, p_codigo;
end $$;

-- Trava a pessoa até o fim da transação e devolve a região dela. Com a trava, contar e dar viram uma
-- coisa só: duas ações da mesma pessoa ao mesmo tempo esperam uma pela outra.
create function public.premiado_travar_pessoa(p_usuario text)
returns uuid language plpgsql security definer
set search_path = public, extensions
as $$
declare v_regiao uuid;
begin
  if current_setting('premiado.sem_espera', true) = '1' then
    raise exception 'outra ação já segurou a fila nesta transação' using errcode = '55P03';
  end if;
  select p.microrregiao_id into v_regiao from public.perfis p where p.id = p_usuario for no key update;
  return v_regiao;
end $$;

-- Região da pessoa, já travada; nulo se o programa está desligado para ela ou se ela não participa.
-- Desligado, sai antes de travar.
create function public.premiado_pessoa_regiao(p_usuario text)
returns uuid language plpgsql security definer
set search_path = public, extensions
as $$
declare v_regiao uuid;
begin
  select p.microrregiao_id into v_regiao from public.perfis p where p.id = p_usuario;
  if not found or not public.premiado_ligado(v_regiao) or not public.premiado_participa(p_usuario) then
    return null;
  end if;
  return public.premiado_travar_pessoa(p_usuario);
end $$;

-- Dia em que dá para pegar o número (0 é domingo e 6 é sábado).
create function public.premiado_dia_de_captura(p_dia date, p_regiao uuid)
returns boolean language sql stable security definer
set search_path = public, extensions
as $$ select public.config('premiado.dias_captura', p_regiao, '[1, 5]'::jsonb) @> to_jsonb(extract(dow from p_dia)::integer) $$;

-- Loja no ar com o mínimo de anúncios aprovados: rende uma vez por loja, mesmo que mude de dono.
create function public.premiado_dar_loja(p_dono text, p_vitrine uuid)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare v_regiao uuid := public.premiado_pessoa_regiao(p_dono);   -- trava antes de ler a loja e contar
begin
  if v_regiao is null
     or not exists (select 1 from public.vitrines_lojas v
                     where v.id = p_vitrine and v.dono_id = p_dono and v.tipo = 'loja' and v.status = 'ativa')
     or exists (select 1 from public.premiado_numeros n where n.acao = 'loja' and n.origem = p_vitrine::text)
     or (select count(*) from public.anuncios a where a.vitrine_id = p_vitrine and a.status in ('ativo', 'vendido'))
        < public.premiado_config_inteiro('premiado.loja_anuncios_minimo', v_regiao, 3) then
    return;
  end if;
  perform public.premiado_dar_numeros(p_dono, 'loja', p_vitrine::text,
                                      public.premiado_config_inteiro('premiado.numeros_loja', v_regiao));
end $$;

-- Cancela os números de um anúncio, com o período aberto. Apagado: só se foram dados há menos dias que
-- o mínimo. Congelado: sempre. O motivo diz por que saiu, para voltar só quando esse motivo acabar.
-- Não olha se o programa está ligado: desligar no meio do período não pode salvar o número de quem
-- apagou cedo. Sem número para o anúncio, é só uma busca no índice.
create function public.premiado_tirar_anuncio(p_anuncio uuid, p_motivo text)
returns void language sql security definer
set search_path = public, extensions
as $$
  update public.premiado_numeros n set estado = 'cancelado', motivo = p_motivo
    from public.premiado_edicoes e
   where n.acao = 'anuncio' and n.origem = p_anuncio::text and n.estado = 'valendo'
     and e.id = n.edicao_id and e.status = 'aberta' and e.fecha_em > now()
     and (p_motivo = 'anuncio_congelado'
          or n.criado_em > now() - make_interval(days =>
               public.premiado_config_inteiro('premiado.anuncio_dias_minimo', e.microrregiao_id, 7)))
$$;

-- Devolve os números cancelados por p_motivo, com o período aberto. Se a pessoa já tem outro anúncio
-- valendo, volta só a quantidade dos "outros": o bônus de primeiro pode já ter ido para ele.
-- p_inteiro: o anúncio volta junto com a loja inteira. O que valia junto antes volta junto, sem
-- depender da ordem em que o banco devolve os anúncios.
-- O que não volta fica com o motivo 'nao_devolvido' e não volta mais.
create function public.premiado_devolver_anuncio(p_anuncio uuid, p_motivo text, p_inteiro boolean)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare
  r        record;
  v_quanto integer := 100000;
  v_limite integer;
begin
  -- Os números de um anúncio nascem juntos: são sempre da mesma pessoa e do mesmo período.
  select n.usuario_id, n.edicao_id, e.sabado, e.microrregiao_id into r
    from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
   where n.acao = 'anuncio' and n.origem = p_anuncio::text and n.estado = 'cancelado' and n.motivo = p_motivo
     and n.usuario_id is not null and e.status = 'aberta' and e.fecha_em > now()
   limit 1;
  if not found then return; end if;
  -- A mesma trava de quem dá: publicar outro anúncio ao mesmo tempo espera.
  perform public.premiado_travar_pessoa(r.usuario_id);

  if not p_inteiro and exists (
       select 1 from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
        where n.usuario_id = r.usuario_id and n.acao = 'anuncio' and n.origem <> p_anuncio::text
          and n.estado <> 'cancelado' and e.sabado = r.sabado) then
    v_quanto := public.premiado_config_inteiro('premiado.numeros_anuncio_outros', r.microrregiao_id);
  end if;
  v_limite := public.premiado_config_inteiro('premiado.limite_periodo', r.microrregiao_id);
  if v_limite > 0 then
    v_quanto := least(v_quanto, v_limite - (
      select count(*)::integer from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
       where n.usuario_id = r.usuario_id and n.estado <> 'cancelado' and e.sabado = r.sabado));
  end if;

  update public.premiado_numeros n
     set estado = case when x.posicao <= v_quanto then 'valendo' else 'cancelado' end,
         motivo = case when x.posicao <= v_quanto then null else 'nao_devolvido' end
    from (select y.id, row_number() over (order by y.ordem) as posicao from public.premiado_numeros y
           where y.acao = 'anuncio' and y.origem = p_anuncio::text and y.estado = 'cancelado' and y.motivo = p_motivo) x
   where n.id = x.id;
end $$;

-- ---------------------------------------------------------------------
-- 2. Gatilhos
-- ---------------------------------------------------------------------
create function public.premiado_ao_mudar_anuncio()
returns trigger language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '450ms'
as $$
declare
  v_antes  text := case when tg_op = 'UPDATE' then old.status::text end;
  v_dono   text;
  v_regiao uuid;
  c        record;
begin
  -- a) Saiu ou voltou: tira ou devolve os números do anúncio.
  begin
    if new.status = 'congelado' then
      perform public.premiado_tirar_anuncio(new.id, 'anuncio_congelado');
    elsif new.status = 'excluido' then
      if v_antes <> 'vendido' then perform public.premiado_tirar_anuncio(new.id, 'anuncio_apagado'); end if;
    else
      if v_antes = 'excluido' then
        perform public.premiado_devolver_anuncio(new.id, 'anuncio_apagado', old.excluido_com_loja);
      end if;
      -- 'em_analise' entra porque o congelado pode passar pela conferência da equipe antes de voltar.
      if v_antes in ('congelado', 'em_analise') and new.status in ('ativo', 'pausado', 'vendido') then
        perform public.premiado_devolver_anuncio(new.id, 'anuncio_congelado', false);
      end if;
    end if;
  exception when others then
    perform public.premiado_falhou('anúncio ' || new.id, sqlerrm, sqlstate);
  end;

  if not (new.status = 'ativo' and (v_antes is null or v_antes in ('rascunho', 'em_analise')))
     and not (new.status = 'vendido' and v_antes not in ('excluido', 'congelado')) then
    return null;
  end if;
  select v.dono_id into v_dono from public.vitrines_lojas v where v.id = new.vitrine_id;

  -- b) Foi ao ar ou foi vendido: dá os números do anúncio. Cada anúncio rende uma vez, mesmo que mude de dono.
  begin
    v_regiao := public.premiado_pessoa_regiao(v_dono);
    if v_regiao is null then return null; end if;
    select * into c from public.premiado_calendario(now());

    if new.status = 'vendido' then
      if not exists (select 1 from public.premiado_numeros n where n.acao = 'vendido' and n.origem = new.id::text)
         and (select count(distinct n.origem) from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
               where n.usuario_id = v_dono and n.acao = 'vendido' and n.estado <> 'cancelado' and e.sabado = c.sabado)
             < public.premiado_config_inteiro('premiado.vendidos_maximo', v_regiao, 5) then
        perform public.premiado_dar_numeros(v_dono, 'vendido', new.id::text,
                                            public.premiado_config_inteiro('premiado.numeros_vendido', v_regiao));
      end if;
      return null;
    end if;

    -- Anúncio de antes do programa só vale se era rascunho e nunca tinha ido ao ar.
    if (v_antes is distinct from 'rascunho' or old.publicado_em is not null)
       and new.criado_em < coalesce((select min(e.abre_em) from public.premiado_edicoes e where e.microrregiao_id = v_regiao), c.abre_em) then
      return null;
    end if;
    if not exists (select 1 from public.premiado_numeros n where n.acao = 'anuncio' and n.origem = new.id::text) then
      perform public.premiado_dar_numeros(v_dono, 'anuncio', new.id::text, public.premiado_config_inteiro(
        case when exists (select 1 from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
                           where n.usuario_id = v_dono and n.acao = 'anuncio' and n.estado <> 'cancelado' and e.sabado = c.sabado)
             then 'premiado.numeros_anuncio_outros' else 'premiado.numeros_anuncio_primeiro' end, v_regiao));
    end if;
  exception when others then
    perform public.premiado_falhou('anúncio ' || new.id, sqlerrm, sqlstate);
  end;

  -- c) O anúncio pode ser o que faltava para a loja.
  begin
    perform public.premiado_dar_loja(v_dono, new.vitrine_id);
  exception when others then
    perform public.premiado_falhou('loja ' || new.vitrine_id, sqlerrm, sqlstate);
  end;
  return null;
end $$;
create trigger zz_premiado_anuncio_novo after insert on public.anuncios
  for each row when (new.status = 'ativo') execute function public.premiado_ao_mudar_anuncio();
-- Pausar, expirar e reativar (o que as rotinas do sistema fazem em massa) nem chamam a função.
create trigger zz_premiado_anuncio_mudou after update on public.anuncios
  for each row when (old.status is distinct from new.status
    and (new.status in ('vendido', 'excluido', 'congelado') or old.status in ('excluido', 'congelado', 'em_analise')
         or (old.status = 'rascunho' and new.status = 'ativo')))
  execute function public.premiado_ao_mudar_anuncio();

create function public.premiado_ao_abrir_loja()
returns trigger language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '450ms'
as $$
begin
  perform public.premiado_dar_loja(new.dono_id, new.id);
  return null;
exception when others then
  perform public.premiado_falhou('loja ' || new.id, sqlerrm, sqlstate);
  return null;
end $$;
create trigger zz_premiado_loja_nova after insert on public.vitrines_lojas
  for each row when (new.tipo = 'loja' and new.status = 'ativa') execute function public.premiado_ao_abrir_loja();
-- Trocar de dono (convite, painel ou troca do ID da conta) não é abrir loja.
create trigger zz_premiado_loja_mudou after update on public.vitrines_lojas
  for each row when (new.tipo = 'loja' and new.status = 'ativa' and (old.tipo, old.status) is distinct from (new.tipo, new.status)
    and old.dono_id is not distinct from new.dono_id)
  execute function public.premiado_ao_abrir_loja();

create function public.premiado_ao_pedir_radar()
returns trigger language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '450ms'
as $$
declare v_regiao uuid;
begin
  v_regiao := public.premiado_pessoa_regiao(new.comprador_id);
  if v_regiao is null then return null; end if;
  -- A origem é o sábado do período: um prêmio por período, em qualquer região.
  perform public.premiado_dar_numeros(new.comprador_id, 'radar', (public.premiado_calendario(now())).sabado::text,
                                      public.premiado_config_inteiro('premiado.numeros_radar', v_regiao));
  return null;
exception when others then
  perform public.premiado_falhou('pedido ' || new.id, sqlerrm, sqlstate);
  return null;
end $$;
create trigger zz_premiado_radar_novo after insert on public.radar_pedidos
  for each row when (new.status = 'aberto') execute function public.premiado_ao_pedir_radar();
create trigger zz_premiado_radar_mudou after update on public.radar_pedidos
  for each row when (new.status = 'aberto' and old.status is distinct from new.status) execute function public.premiado_ao_pedir_radar();

-- ---------------------------------------------------------------------
-- 3. Pegar o número do dia, ver os próprios e marcar como vistos
-- ---------------------------------------------------------------------
-- resultado: 'pegou' | 'ja_pegou' | 'fora_do_dia' | 'desligado' | 'sem_whatsapp' | 'nao_participa' | 'esgotado'.
-- 'esgotado' também é a resposta para quem chegou ao limite por pessoa. Com mais de um número por dia,
-- eles vêm juntos em "numero", separados por vírgula.
create function public.premiado_capturar_em(p_usuario text, p_quando timestamptz)
returns table(resultado text, numero text) language plpgsql security definer
set search_path = public, extensions
as $$
declare
  p        public.perfis;
  v_dia    date := (p_quando at time zone 'America/Fortaleza')::date;
  v_quanto integer;
begin
  numero := null;
  -- Dois toques juntos: o segundo espera aqui e já encontra o número do primeiro.
  select * into p from public.perfis x where x.id = p_usuario for no key update;
  v_quanto := public.premiado_config_inteiro('premiado.numeros_captura', p.microrregiao_id);
  resultado := case
    when not public.premiado_ligado(p.microrregiao_id) or v_quanto = 0 then 'desligado'
    when p_usuario is null then 'nao_participa'
    when p.whatsapp is null or p.whatsapp_verificado_em is null then 'sem_whatsapp'
    when not public.premiado_participa(p_usuario) then 'nao_participa'
    when not public.premiado_dia_de_captura(v_dia, p.microrregiao_id) then 'fora_do_dia' end;
  if resultado is null then
    select string_agg(n.numero, ', ' order by n.ordem) into numero from public.premiado_numeros n
     where n.usuario_id = p_usuario and n.acao = 'captura' and n.origem = v_dia::text;
    if numero is not null then
      resultado := 'ja_pegou';
    else
      numero := nullif(array_to_string(
        public.premiado_dar_numeros(p_usuario, 'captura', v_dia::text, v_quanto, 'valendo', p_quando), ', '), '');
      resultado := case when numero is null then 'esgotado' else 'pegou' end;
    end if;
  end if;
  return next;
end $$;

create function public.premiado_capturar()
returns table(resultado text, numero text) language sql security definer
set search_path = public, extensions
as $$ select * from public.premiado_capturar_em(public.usuario_id(), now()) $$;

-- Os números da pessoa no período aberto, em qualquer região. Só lê: período que ainda não existe vem
-- com edicao_id nulo. proximo_dia é sempre depois de hoje.
create function public.premiado_meus_numeros()
returns jsonb language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  v_eu     text := public.usuario_id();
  v_hoje   date := (now() at time zone 'America/Fortaleza')::date;
  v_regiao uuid;
  v_pegou  boolean;
  c        record;
begin
  select p.microrregiao_id into v_regiao from public.perfis p where p.id = v_eu;
  if not found or not public.premiado_ligado(v_regiao) then
    return jsonb_build_object('edicao_id', null, 'fecha_em', null, 'pode_pegar_hoje', false, 'ja_pegou_hoje', false,
                              'proximo_dia', null, 'numeros', '[]'::jsonb);
  end if;
  select * into c from public.premiado_calendario(now());
  v_pegou := exists (select 1 from public.premiado_numeros n
                      where n.usuario_id = v_eu and n.acao = 'captura' and n.origem = v_hoje::text);
  return jsonb_build_object(
    'edicao_id', (select e.id from public.premiado_edicoes e where e.microrregiao_id = v_regiao and e.sabado = c.sabado),
    'fecha_em', c.fecha_em,
    'pode_pegar_hoje', not v_pegou and public.premiado_dia_de_captura(v_hoje, v_regiao) and public.premiado_participa(v_eu)
                       and public.premiado_config_inteiro('premiado.numeros_captura', v_regiao) > 0,
    'ja_pegou_hoje', v_pegou,
    'proximo_dia', (select min(v_hoje + g) from generate_series(1, 7) g where public.premiado_dia_de_captura(v_hoje + g, v_regiao)),
    'numeros', coalesce((
      select jsonb_agg(jsonb_build_object('numero', n.numero, 'acao', n.acao, 'estado', n.estado, 'criado_em', n.criado_em)
                       order by n.criado_em desc, n.acao, n.origem, n.ordem)
        from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
       where n.usuario_id = v_eu and e.sabado = c.sabado), '[]'::jsonb));
end $$;

-- Número que outra transação está mudando fica para a próxima vez: a tela não espera.
create function public.premiado_marcar_vistos()
returns integer language plpgsql security definer
set search_path = public, extensions
as $$
declare v_quantos integer;
begin
  update public.premiado_numeros n set visto_em = now()
   where n.id in (select x.id from public.premiado_numeros x
                   where x.usuario_id = public.usuario_id() and x.visto_em is null for update skip locked);
  get diagnostics v_quantos = row_count;
  return v_quantos;
end $$;

-- ---------------------------------------------------------------------
-- 4. Permissões: a pessoa logada pega, lê e marca os próprios
-- ---------------------------------------------------------------------
revoke all on function
  public.premiado_falhou(text, text, text), public.premiado_travar_pessoa(text), public.premiado_pessoa_regiao(text), public.premiado_dia_de_captura(date, uuid), public.premiado_dar_loja(text, uuid),
  public.premiado_tirar_anuncio(uuid, text), public.premiado_devolver_anuncio(uuid, text, boolean),
  public.premiado_ao_mudar_anuncio(), public.premiado_ao_abrir_loja(), public.premiado_ao_pedir_radar(),
  public.premiado_capturar_em(text, timestamptz), public.premiado_capturar(),
  public.premiado_meus_numeros(), public.premiado_marcar_vistos()
  from public, anon, authenticated;
grant execute on function public.premiado_capturar(), public.premiado_meus_numeros(), public.premiado_marcar_vistos() to authenticated;

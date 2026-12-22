-- Uma janela por praça. Não cria assinaturas, cupons, pagamentos ou novos agendamentos.
-- A vigência é calculada na leitura. A configuração começa vazia.
create table public.campanhas_gratuidade (
  id uuid primary key default gen_random_uuid(),
  microrregiao_id uuid not null unique references public.microrregioes(id),
  inicio date not null,
  fim date not null,
  plano_codigo text not null references public.planos(codigo),
  ativa boolean not null default false,
  check (isfinite(inicio) and isfinite(fim) and inicio <= fim)
);
create index campanhas_gratuidade_plano_idx on public.campanhas_gratuidade(plano_codigo);
alter table public.campanhas_gratuidade enable row level security;
revoke all on public.campanhas_gratuidade from public, anon, authenticated, service_role;
grant select on public.campanhas_gratuidade to anon, authenticated, service_role;
create policy campanha_visivel on public.campanhas_gratuidade for select to anon, authenticated
using ((select public.e_super_admin()) or (
  ativa and (statement_timestamp() at time zone 'America/Fortaleza')::date between inicio and fim
  and exists (select 1 from public.microrregioes m where m.id=microrregiao_id and m.ativa)
));
create trigger log_gratuidade after insert or update or delete on public.campanhas_gratuidade
  for each row execute function public.registrar_log();

create function public.plano_apto_gratuidade(p public.planos)
returns boolean language sql immutable set search_path='' as $$
  select p.ativo and p.publico in ('pj','todos') and p.preco_centavos>0 and not p.e_teste
     and p.acesso_radar and p.propostas_radar_mes is distinct from 0 and p.limite_anuncios is distinct from 0
$$;
revoke all on function public.plano_apto_gratuidade(public.planos) from public, anon, authenticated, service_role;

-- Desativar o plano por outra tela não pode liberar cobranças no meio de uma campanha.
create function public.proteger_plano_gratuidade()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not public.plano_apto_gratuidade(new) and exists (
    select 1 from public.campanhas_gratuidade g where g.plano_codigo=old.codigo
      and g.ativa and g.fim >= (statement_timestamp() at time zone 'America/Fortaleza')::date
  ) then
    raise exception 'Encerre a gratuidade deste plano antes de desativá-lo ou retirar seus recursos.'
      using errcode='22023';
  end if;
  return new;
end $$;
revoke all on function public.proteger_plano_gratuidade() from public, anon, authenticated, service_role;
create trigger proteger_plano_gratuidade before update on public.planos
  for each row execute function public.proteger_plano_gratuidade();

create function public.configurar_gratuidade(p_regiao uuid, p_inicio date, p_fim date, p_ativa boolean, p_plano text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.e_super_admin() then raise exception 'Acesso restrito.' using errcode='42501'; end if;
  -- Mesma trava dos pedidos e reservas. Pausar não exige plano ou região ainda à venda.
  perform 1 from public.microrregioes where id=p_regiao and (ativa or not p_ativa) for update;
  if not found then raise exception 'Confira a região selecionada.' using errcode='22023'; end if;
  if not p_ativa then
    update public.campanhas_gratuidade set ativa=false
      where microrregiao_id=p_regiao and ativa and inicio=p_inicio and fim=p_fim and plano_codigo=p_plano;
    if not found then
      raise exception 'A campanha mudou. Atualize a página e confira os dados.' using errcode='22023';
    end if;
    return;
  end if;
  if p_ativa is null or p_inicio is null or p_fim is null or not isfinite(p_inicio) or not isfinite(p_fim)
     or p_inicio>p_fim or p_fim < (statement_timestamp() at time zone 'America/Fortaleza')::date then
    raise exception 'Confira o início e o fim da gratuidade.' using errcode='22023';
  end if;
  perform 1 from public.planos p where p.codigo=p_plano and public.plano_apto_gratuidade(p) for share;
  if not found then
    raise exception 'Escolha um plano ativo para lojas com anúncios e acesso ao Radar.' using errcode='22023';
  end if;
  insert into public.campanhas_gratuidade (microrregiao_id, inicio, fim, ativa, plano_codigo)
    values (p_regiao,p_inicio,p_fim,true,p_plano)
    on conflict (microrregiao_id) do update
      set inicio=excluded.inicio,fim=excluded.fim,ativa=true,plano_codigo=excluded.plano_codigo;
end $$;
revoke all on function public.configurar_gratuidade(uuid,date,date,boolean,text) from public, anon, service_role;
grant execute on function public.configurar_gratuidade(uuid,date,date,boolean,text) to authenticated;

-- Critério único para a conta, os direitos de uso e a emissão de cobranças.
create function public.gratuidade_da_loja(v public.vitrines_lojas, momento timestamptz)
returns public.campanhas_gratuidade language plpgsql stable set search_path='' as $$
declare campanha public.campanhas_gratuidade;
begin
  if v.tipo is distinct from 'loja' or v.status is distinct from 'ativa' or v.arquivada_em is not null
     or v.excluida_em is not null or v.dono_id is null then return null; end if;
  select * into campanha from public.campanhas_gratuidade g
    where g.microrregiao_id=v.microrregiao_id and g.ativa
      and (momento at time zone 'America/Fortaleza')::date between g.inicio and g.fim;
  if not found then return null; end if;
  if exists(select 1 from public.microrregioes m where m.id=v.microrregiao_id and m.ativa)
    and not exists(select 1 from public.contas_revogadas where usuario_id=v.dono_id)
    and not exists(select 1 from public.contas_bloqueadas where usuario_id=v.dono_id)
    and not exists(select 1 from public.lixeira_contas where usuario_id=v.dono_id)
  then return campanha; end if;
  return null;
end $$;
revoke all on function public.gratuidade_da_loja(public.vitrines_lojas,timestamptz) from public, anon, authenticated, service_role;

create function public.minha_gratuidade()
returns table (microrregiao_id uuid, inicio date, fim date, plano_codigo text)
language sql stable security definer set search_path='' as $$
  select g.microrregiao_id,g.inicio,g.fim,g.plano_codigo
  from public.vitrines_lojas v
  cross join lateral public.gratuidade_da_loja(v,statement_timestamp()) g
  where v.dono_id=public.usuario_id() and g.id is not null
$$;
revoke all on function public.minha_gratuidade() from public, anon, service_role;
grant execute on function public.minha_gratuidade() to authenticated;

-- O contrato, o cupom e o teste mantêm seus prazos. Ao terminar a campanha,
-- volta a valer o plano da conta. A rotina de limites já usa esta mesma função.
-- Reaproveita o resultado da base quando o cupom não se aplica. Evita uma
-- segunda consulta do plano em cada linha de listagens e rotinas de limite.
create function public.plano_sem_gratuidade_em(v public.vitrines_lojas, momento timestamptz)
returns public.planos language plpgsql stable security definer set search_path='' as $$
declare
  base public.planos := public.plano_efetivo_base(v);
  promocional public.planos;
begin
  if base.preco_centavos>0 then return base; end if;
  if v.status='ativa' and v.arquivada_em is null and v.excluida_em is null
     and exists (select 1 from public.voucher_atribuicoes a
       where a.dono_id=v.dono_id and a.acesso_promocional
         and a.concedido_de<=momento and a.concedido_ate>momento)
     and not exists (select 1 from public.contas_revogadas where usuario_id=v.dono_id)
     and not exists (select 1 from public.contas_bloqueadas where usuario_id=v.dono_id)
     and not exists (select 1 from public.lixeira_contas where usuario_id=v.dono_id) then
    select * into promocional from public.planos where codigo='promocional';
    if found then return promocional; end if;
  end if;
  return base;
end $$;
revoke all on function public.plano_sem_gratuidade_em(public.vitrines_lojas,timestamptz) from public, anon, authenticated, service_role;

create or replace function public.plano_efetivo_em(v public.vitrines_lojas, momento timestamptz)
returns public.planos language plpgsql stable security definer set search_path='' as $$
declare
  base public.planos := public.plano_sem_gratuidade_em(v,momento);
  campanha public.campanhas_gratuidade;
  p public.planos;
begin
  if v.tipo is distinct from 'loja' then return base; end if;
  campanha := public.gratuidade_da_loja(v,momento);
  if campanha.id is null or campanha.plano_codigo=base.codigo then return base; end if;
  select * into p from public.planos where codigo=campanha.plano_codigo;
  if base.codigo is null then return p; end if;

  -- Null é ilimitado e deve prevalecer mesmo quando o plano patrocinado tem teto.
  if base.limite_anuncios is null or base.limite_anuncios>p.limite_anuncios then
    p.limite_anuncios := base.limite_anuncios;
  end if;
  if base.acesso_radar and (base.propostas_radar_mes is null or base.propostas_radar_mes>p.propostas_radar_mes) then
    p.propostas_radar_mes := base.propostas_radar_mes;
  end if;
  if base.vitrine_secoes_max is null or base.vitrine_secoes_max>p.vitrine_secoes_max then
    p.vitrine_secoes_max := base.vitrine_secoes_max;
  end if;
  if base.vitrine_fixados_max is null or base.vitrine_fixados_max>p.vitrine_fixados_max then
    p.vitrine_fixados_max := base.vitrine_fixados_max;
  end if;
  p.aviso_radar_na_hora := p.aviso_radar_na_hora or base.aviso_radar_na_hora;
  p.vitrine_foto_fachada := p.vitrine_foto_fachada or base.vitrine_foto_fachada;
  return p;
end $$;

-- Trava comum ao salvar e ao emitir. A segunda consulta enxerga uma ativação
-- que já tenha confirmado enquanto o pedido esperava pela região.
create function public.exigir_assinatura_disponivel(v public.vitrines_lojas) returns void
language plpgsql set search_path='' as $$
begin
  if v.tipo='loja' then
    perform 1 from public.microrregioes where id=v.microrregiao_id for share;
    if (public.gratuidade_da_loja(v,clock_timestamp())).id is not null then
      raise exception 'A assinatura está gratuita na sua região. Confira a data em Meu plano.'
        using errcode='22023', detail='gratuidade_regional';
    end if;
  end if;
end $$;
revoke all on function public.exigir_assinatura_disponivel(public.vitrines_lojas) from public, anon, authenticated, service_role;

-- Mantém assinaturas, privilégios, regras anteriores e pedidos já emitidos.
-- Interrompe a instalação se um dos pontos de integração tiver mudado.
do $migracao$
declare
  alvo record;
  corpo text;
begin
  for alvo in select * from (values
    ('public.opcoes_assinatura()'::regprocedure,
     'ef := public.plano_efetivo_base(v);',
     $novo$if (public.gratuidade_da_loja(v,statement_timestamp())).id is not null then return; end if;
  ef := public.plano_efetivo_base(v);$novo$),
    ('public.pedir_assinatura(text,integer)'::regprocedure,
     'select * into p from public.planos x where x.codigo = p_plano;',
     $novo$perform public.exigir_assinatura_disponivel(v);
  select * into p from public.planos x where x.codigo = p_plano;$novo$),
    ('public.cobranca_pode_seguir(uuid)'::regprocedure,
     'select * into p from public.planos x where x.codigo = pg.plano_codigo;',
     $novo$if pg.asaas_cobranca_id is null and (public.gratuidade_da_loja(v,statement_timestamp())).id is not null then
      return 'A assinatura está gratuita na sua região. Confira a data em Meu plano.';
    end if;
    select * into p from public.planos x where x.codigo = pg.plano_codigo;$novo$),
    ('public.reservar_criacao_asaas(uuid,text)'::regprocedure,
     'insert into public.asaas_criacoes(pagamento_id,ambiente)',
     $novo$if pg.tipo='assinatura' then
    perform public.exigir_assinatura_disponivel(v) from public.vitrines_lojas v where v.id=pg.vitrine_id;
  end if;
  insert into public.asaas_criacoes(pagamento_id,ambiente)$novo$),
    -- Suprime só os avisos do teste, inclusive o aviso atrasado de um
    -- vencimento que ocorreu durante a campanha. Contratos pagos seguem iguais.
    ('public.mensagens_avisar_planos()'::regprocedure,
     'and (p.e_teste or p.preco_centavos > 0)',
     $novo$and (p.e_teste or p.preco_centavos > 0)
       and not (p.e_teste and (
          (public.gratuidade_da_loja(v,statement_timestamp())).id is not null or
          (v.teste_expira_em<=statement_timestamp() and (public.gratuidade_da_loja(v,v.teste_expira_em)).id is not null)
       ))$novo$)
  ) as t(funcao, trecho, substituto)
  loop
    corpo := pg_get_functiondef(alvo.funcao);
    if length(corpo)-length(replace(corpo, alvo.trecho, '')) <> length(alvo.trecho) then
      raise exception 'Confira a definição de % antes de instalar a gratuidade.', alvo.funcao;
    end if;
    execute replace(corpo, alvo.trecho, alvo.substituto);
  end loop;
end $migracao$;

-- Os saldos de uso têm regras próprias. Compare o saldo disponível em vez
-- de presumir que a campanha é sempre melhor. Não se somam franquias.
create or replace function public.destaque_creditos_restantes(p_vitrine uuid, p_tipo text)
returns integer language plpgsql stable security definer set search_path='' as $$
declare
  v public.vitrines_lojas;
  qtd integer;
  usados integer;
begin
  select * into v from public.vitrines_lojas where id=p_vitrine;
  if v.id is null or v.status<>'ativa' then return 0; end if;
  select max(c.quantidade_mes) into qtd from public.destaque_creditos_plano c
    where c.tipo=p_tipo and c.plano_codigo in (
      (public.plano_sem_gratuidade_em(v,statement_timestamp())).codigo,
      (public.gratuidade_da_loja(v,statement_timestamp())).plano_codigo
    );
  if coalesce(qtd,0)=0 then return 0; end if;
  select count(*) into usados from public.destaques d
    where d.vitrine_id=p_vitrine and d.tipo=p_tipo and d.origem='credito' and d.status<>'cancelado'
      and d.criado_em >= (date_trunc('month',now() at time zone 'America/Fortaleza') at time zone 'America/Fortaleza');
  return greatest(qtd-usados,0);
end $$;

create or replace function public.melhoria_ia_cota(v public.vitrines_lojas)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'limite',coalesce(max(public.numero_ou_nulo(
      public.config('vitrine_ia.melhorias_mes',v.microrregiao_id,'{}')->c.codigo)),0),
    'usadas',(select count(*) from public.melhorias_ia m
      where m.vitrine_id=v.id and m.criado_em>=public.robo_inicio('mes') and m.estado<>'falhou'))
  from (values ((public.plano_sem_gratuidade_em(v,statement_timestamp())).codigo),
               ((public.gratuidade_da_loja(v,statement_timestamp())).plano_codigo)) c(codigo)
  where c.codigo is not null
$$;

create or replace function public.aki_creditos_imagem(p_usuario text)
returns table (restantes integer, gratuito boolean, ligado boolean)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v public.vitrines_lojas;
  p public.planos;
  limite integer;
  inicio timestamptz;
  campanha text;
  saldo_gratuidade integer;
begin
  select * into v from public.vitrines_lojas where dono_id = p_usuario and tipo = 'loja';
  if v.id is null or v.status = 'suspensa' then return query select 0, true, false; return; end if;
  p := public.plano_sem_gratuidade_em(v,statement_timestamp());
  campanha := (public.gratuidade_da_loja(v,statement_timestamp())).plano_codigo;
  gratuito := coalesce(p.preco_centavos, 0) = 0 and p.codigo is distinct from 'promocional';
  limite := case when p.codigo = 'promocional' then public.aki_limite_configurado('robo.lojista_creditos_promocional', 1000)
                 when p.codigo = 'slim' and not gratuito then public.aki_limite_configurado('robo.lojista_creditos_slim', 1000)
                 when p.codigo = 'full' and not gratuito then public.aki_limite_configurado('robo.lojista_creditos_full', 1000)
                 when p.codigo is not null and gratuito then public.aki_limite_configurado('robo.lojista_creditos_gratis', 1000)
                 else 0 end;
  ligado := public.config('robo.ativo', v.microrregiao_id, 'false') is not distinct from 'true'::jsonb;

  if p.codigo = 'promocional' then
    inicio := public.robo_inicio('mes');
  elsif not gratuito and limite > 0 then
    v := public.vitrine_com_proximo(v);
    -- Uma assinatura pré-paga por vários meses tem uma janela por período do plano.
    inicio := v.plano_expira_em - make_interval(days => p.periodo_dias *
      greatest(1, ceil(extract(epoch from (v.plano_expira_em - now())) / (86400 * p.periodo_dias))::int));
  end if;

  select greatest(0, limite - count(*)::int) into restantes
    from public.aki_imagens i
    where i.usuario_id = p_usuario and (p.codigo = 'promocional' or i.gratuito = aki_creditos_imagem.gratuito
        -- Antes desta correção, o cupom registrava imagens como gratuitas até no Full.
        or (not aki_creditos_imagem.gratuito and exists (
          select 1 from public.voucher_atribuicoes a where a.dono_id=p_usuario and a.acesso_promocional
            and a.concedido_de<=i.criada_em and a.concedido_ate>i.criada_em)))
      and (inicio is null or i.criada_em >= inicio)
      and (i.estado = 'pronta' or (i.estado = 'reservada' and i.criada_em > now() - interval '5 minutes'));
  -- Sem uma assinatura real não há plano_expira_em para calcular o início.
  -- A campanha usa o mês corrente, como o cupom, e não duplica o mesmo plano.
  if campanha is not null and campanha is distinct from p.codigo then
    limite := public.aki_limite_configurado('robo.lojista_creditos_'||campanha,1000);
    select limite-count(*)::int into saldo_gratuidade from public.aki_imagens i
      where i.usuario_id=p_usuario and i.criada_em>=public.robo_inicio('mes')
        and (i.estado='pronta' or (i.estado='reservada' and i.criada_em>now()-interval '5 minutes'));
    if saldo_gratuidade>restantes then
      restantes := saldo_gratuidade;
      gratuito := false;
    end if;
  end if;
  return next;
end $$;

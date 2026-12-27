-- Etapa 1 · Tarefa 3: falhas e alarme.
-- Cria a tabela falhas_sistema (uma linha por tipo e dia, sem texto livre e sem dado de cliente),
-- a função única de registro (registrar_falha), as leituras só do administrador para a tela Hoje,
-- a checagem de saúde de hora em hora (só SQL, sem HTTP), a limpeza diária de cron.job_run_details e
-- uma linha por execução da limpeza de lixeira (limpezas_execucoes), que o cartão da tela Hoje mostra.
-- Não muda nenhuma regra de negócio. Tudo que depende de pg_cron só é agendado quando ele existe.
-- Pode rodar de novo: tabela e índice com "if not exists", funções com "create or replace",
-- semente com "on conflict do nothing" e agendamento só quando o job ainda não existe.

-- Pré-condição: depende de funções e tabelas criadas antes.
do $$
declare
  falta text;
begin
  foreach falta in array array['public.e_admin(text)', 'public.usuario_id()'] loop
    if to_regprocedure(falta) is null then
      raise exception 'Preflight necessário: %', falta;
    end if;
  end loop;
  foreach falta in array array['public.perfis', 'public.configuracoes', 'public.whatsapp_fila', 'public.verificacoes_loja', 'public.lixeira_contas', 'public.lixeira_lojas'] loop
    if to_regclass(falta) is null then
      raise exception 'Preflight necessário: tabela %', falta;
    end if;
  end loop;
end $$;

create table if not exists public.falhas_sistema (
  id           bigint generated always as identity primary key,
  tipo         text not null check (tipo in (
                 'cobranca_webhook', 'cobranca_criacao', 'limpeza_lixeira', 'limpeza_documento_pf',
                 'whatsapp_travada', 'whatsapp_incerta', 'whatsapp_webhook', 'rotina_nao_rodou',
                 'rotina_respondeu_erro', 'funil', 'medicao', 'erro_tela', 'erro_pagina_global',
                 'leitura_banco', 'webhook_conta')),
  dia          date not null,
  contagem     integer not null default 0 check (contagem >= 0),
  primeira_vez timestamptz not null default now(),
  ultima_vez   timestamptz not null default now(),
  resolvida_em timestamptz,
  resolvida_por text references public.perfis(id) on update cascade on delete set null,
  unique (tipo, dia)
);
create index if not exists falhas_sistema_abertas_idx on public.falhas_sistema (ultima_vez desc) where resolvida_em is null;
alter table public.falhas_sistema enable row level security;
revoke all on public.falhas_sistema from public, anon, authenticated;

-- Quando foi a última checagem de saúde (o cartão da tela Hoje mostra "Última checagem há …").
create table if not exists public.falhas_checagem (
  id          smallint primary key default 1 check (id = 1),
  checado_em  timestamptz not null
);
alter table public.falhas_checagem enable row level security;
revoke all on public.falhas_checagem from public, anon, authenticated;

-- Uma linha por execução da limpeza diária: quando rodou, quantos itens apagou e quantos falharam.
-- Sem nome, sem id de pessoa: só números. O cartão da tela Hoje mostra a última.
create table if not exists public.limpezas_execucoes (
  id           bigint generated always as identity primary key,
  executado_em timestamptz not null default now(),
  quantidade   integer not null default 0 check (quantidade >= 0),
  falhas       integer not null default 0 check (falhas >= 0)
);
create index if not exists limpezas_execucoes_quando_idx on public.limpezas_execucoes (executado_em desc);
alter table public.limpezas_execucoes enable row level security;
revoke all on public.limpezas_execucoes from public, anon, authenticated;

-- Chave de configuração (nasce desligada para o público e só o administrador vê).
insert into public.configuracoes (chave, valor, descricao, grupo, publico)
values ('falhas.rotina_sem_rodar_horas', '48'::jsonb,
  'Horas sem execução com sucesso para avisar que uma rotina diária do banco parou.', 'falhas', false)
on conflict do nothing;

-- Único ponto de escrita. Evento (p_estado = false) soma e reabre o registro do dia.
-- Situação atual (p_estado = true) define a contagem e resolve sozinha quando chega a zero.
-- Nunca grava texto livre, número de telefone, id de pessoa, IP ou URL: só tipo, dia e contagem.
create or replace function public.registrar_falha(p_tipo text, p_quantidade integer default 1, p_estado boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  q integer := greatest(coalesce(p_quantidade, 0), 0);
  hoje date := (now() at time zone 'America/Fortaleza')::date;
begin
  if p_tipo is null or p_tipo not in (
       'cobranca_webhook', 'cobranca_criacao', 'limpeza_lixeira', 'limpeza_documento_pf',
       'whatsapp_travada', 'whatsapp_incerta', 'whatsapp_webhook', 'rotina_nao_rodou',
       'rotina_respondeu_erro', 'funil', 'medicao', 'erro_tela', 'erro_pagina_global',
       'leitura_banco', 'webhook_conta') then
    raise exception 'Tipo de falha desconhecido.' using errcode = '22023';
  end if;

  if coalesce(p_estado, false) then
    -- Situação de outro dia que ainda está aberta é substituída pela de hoje (evita duplicar o cartão).
    update public.falhas_sistema set resolvida_em = now(), resolvida_por = null
      where tipo = p_tipo and dia <> hoje and resolvida_em is null;
    insert into public.falhas_sistema as f (tipo, dia, contagem, primeira_vez, ultima_vez, resolvida_em)
      values (p_tipo, hoje, q, now(), now(), case when q = 0 then now() end)
      on conflict (tipo, dia) do update set
        contagem = excluded.contagem,
        ultima_vez = now(),
        resolvida_em = case when excluded.contagem = 0 then coalesce(f.resolvida_em, now()) else null end,
        resolvida_por = case when excluded.contagem = 0 then f.resolvida_por else null end;
  else
    insert into public.falhas_sistema as f (tipo, dia, contagem, primeira_vez, ultima_vez)
      values (p_tipo, hoje, q, now(), now())
      on conflict (tipo, dia) do update set
        contagem = f.contagem + excluded.contagem,
        ultima_vez = now(),
        resolvida_em = null,
        resolvida_por = null;
  end if;
end $$;

-- Leituras e ações da tela Hoje: só administrador.
create or replace function public.admin_falhas_abertas()
returns table (tipo text, dia date, contagem integer, primeira_vez timestamptz, ultima_vez timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return query
    select f.tipo, f.dia, f.contagem, f.primeira_vez, f.ultima_vez
      from public.falhas_sistema f
     where f.resolvida_em is null and f.contagem > 0
     order by f.ultima_vez desc
     limit 50;
end $$;

create or replace function public.admin_falhas_checagem()
returns timestamptz
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return (select c.checado_em from public.falhas_checagem c where c.id = 1);
end $$;

create or replace function public.admin_resolver_falha(p_tipo text, p_dia date)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if not exists (select 1 from public.falhas_sistema f where f.tipo = p_tipo and f.dia = p_dia) then
    raise exception 'Falha não encontrada.' using errcode = 'P0002';
  end if;
  update public.falhas_sistema set resolvida_em = now(), resolvida_por = public.usuario_id()
    where tipo = p_tipo and dia = p_dia and resolvida_em is null;
end $$;

create or replace function public.registrar_limpeza(p_quantidade integer, p_falhas integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.limpezas_execucoes (quantidade, falhas)
    values (greatest(coalesce(p_quantidade, 0), 0), greatest(coalesce(p_falhas, 0), 0));
end $$;

create or replace function public.admin_ultima_limpeza()
returns table (executado_em timestamptz, quantidade integer, falhas integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return query
    select l.executado_em, l.quantidade, l.falhas
      from public.limpezas_execucoes l
     order by l.executado_em desc, l.id desc
     limit 1;
end $$;

-- Checagem de saúde (de hora em hora). Cada verificação roda em seu próprio bloco:
-- uma que falhar não impede as outras. Os trechos de pg_cron só rodam quando o cron existe.
create or replace function public.falhas_checar_saude()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer := 0;
  horas integer;
  tem_cron boolean := to_regclass('cron.job_run_details') is not null;
begin
  begin
    select (c.valor #>> '{}')::integer into horas from public.configuracoes c
      where c.chave = 'falhas.rotina_sem_rodar_horas' and c.microrregiao_id is null;
  exception when others then horas := null;
  end;
  if horas is null or horas < 1 then horas := 48; end if;

  -- Rotina diária (ou mais frequente) sem nenhuma execução bem-sucedida na janela.
  -- Rotinas semanais ou mensais ficam de fora desta checagem.
  if tem_cron then
    begin
      execute format($q$
        select count(*) from cron.job j
         where j.jobname like 'olaki-%%' and j.jobname <> 'olaki-saude-falhas' and j.active
           and split_part(j.schedule, ' ', 3) = '*' and split_part(j.schedule, ' ', 5) = '*'
           and not exists (select 1 from cron.job_run_details d
                            where d.jobid = j.jobid and d.status = 'succeeded'
                              and d.start_time > now() - make_interval(hours => %s))
      $q$, horas) into n;
      perform public.registrar_falha('rotina_nao_rodou', n, true);
    exception when others then
      raise warning 'Checagem de rotina sem execução falhou: %', sqlerrm;
    end;
  end if;

  -- Rotina que respondeu com erro na última hora (evento).
  if tem_cron then
    begin
      execute $q$
        select count(*) from cron.job_run_details d join cron.job j on j.jobid = d.jobid
         where j.jobname like 'olaki-%' and d.status = 'failed' and d.end_time > now() - interval '1 hour'
      $q$ into n;
      if n > 0 then perform public.registrar_falha('rotina_respondeu_erro', n, false); end if;
    exception when others then
      raise warning 'Checagem de erro de rotina falhou: %', sqlerrm;
    end;
  end if;

  -- Fila de WhatsApp travada: envio que está "enviando" há mais de 10 minutos (o banco o marca como incerto na próxima rodada).
  begin
    select count(*) into n from public.whatsapp_fila f
     where f.estado = 'enviando' and f.enviar_apos < now() - interval '10 minutes';
    perform public.registrar_falha('whatsapp_travada', n, true);
  exception when others then raise warning 'Checagem de WhatsApp travado falhou: %', sqlerrm;
  end;

  begin
    select count(*) into n from public.whatsapp_fila f where f.estado = 'incerta';
    perform public.registrar_falha('whatsapp_incerta', n, true);
  exception when others then raise warning 'Checagem de WhatsApp incerto falhou: %', sqlerrm;
  end;

  -- Documento de pessoa física guardado além de 7 dias (o job apaga a partir de 6 dias e 23 horas).
  begin
    select count(*) into n from public.verificacoes_loja v
     where v.titular = 'pf' and v.status = 'equipe' and v.comprovante is not null
       and v.criado_em < now() - interval '7 days';
    perform public.registrar_falha('limpeza_documento_pf', n, true);
  exception when others then raise warning 'Checagem de documento PF falhou: %', sqlerrm;
  end;

  -- Lixeira vencida há mais de um dia (a limpeza diária não apagou).
  begin
    select (select count(*) from public.lixeira_contas l where l.apagar_apos < now() - interval '1 day')
         + (select count(*) from public.lixeira_lojas l where l.apagar_apos < now() - interval '1 day')
      into n;
    perform public.registrar_falha('limpeza_lixeira', n, true);
  exception when others then raise warning 'Checagem de lixeira falhou: %', sqlerrm;
  end;

  insert into public.falhas_checagem (id, checado_em) values (1, now())
    on conflict (id) do update set checado_em = excluded.checado_em;
end $$;

-- Funções que engoliam erro e só deixavam aviso no log. Recriadas a partir da definição atual (corpo igual, com
-- um registro no bloco de exceção). Recriar com "create or replace" mantém o dono e os grants. O registro tem
-- o próprio bloco: se ele também falhar, a ação segue como antes.
create or replace function public.funil_loja_cadastrada()
returns trigger language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_etapa text := public.funil_etapa_config('funil.etapa_ao_cadastrar');
  v_id uuid;
begin
  begin
    if v_etapa is null then return null; end if;
    if new.whatsapp is not null then
      select id into v_id from public.funil_lojistas
       where whatsapp = new.whatsapp and vitrine_id is null order by criado_em limit 1;
    end if;
    if v_id is not null then
      update public.funil_lojistas f
         set vitrine_id = new.id,
             etapa = case when (select tipo from funil_etapas where codigo = f.etapa) = 'aberta'
                           and (select ordem from funil_etapas where codigo = f.etapa) < (select ordem from funil_etapas where codigo = v_etapa)
                          then v_etapa else f.etapa end
       where id = v_id;
    else
      insert into public.funil_lojistas (microrregiao_id, nome_loja, whatsapp, etapa, vitrine_id,
                                         cidade_id, origem)
      values (new.microrregiao_id, new.nome, new.whatsapp, v_etapa, new.id,
              (select c.id from cidades c where c.microrregiao_id = new.microrregiao_id and c.nome = new.cidade limit 1),
              (select origem_cadastro from perfis where id = new.dono_id));
    end if;
  exception when others then
    -- o funil nunca pode impedir o cadastro da loja
    raise warning 'funil_loja_cadastrada: %', sqlerrm;
    begin perform public.registrar_falha('funil'); exception when others then null; end;
  end;
  return null;
end $$;

create or replace function public.funil_loja_pagou()
returns trigger language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_etapa text := public.funil_etapa_config('funil.etapa_ao_pagar');
begin
  begin
    if v_etapa is null or current_setting('olaki.voucher', true) = '1' then return null; end if;
    if new.plano_expira_em is not null and new.plano_expira_em > now()
       and (old.plano is distinct from new.plano or old.plano_expira_em is distinct from new.plano_expira_em)
       and exists (select 1 from planos p where p.codigo = new.plano and not p.e_teste and p.preco_centavos > 0)
       and exists (select 1 from public.pagamentos pg where pg.vitrine_id=new.id and pg.tipo='assinatura'
         and pg.status='pago' and pg.valor_centavos>0 and pg.plano_codigo=new.plano
         and (pg.concedido_ate>now() or pg.pago_em=now())) then
      update public.funil_lojistas set etapa = v_etapa where vitrine_id = new.id and etapa <> v_etapa;
    end if;
  exception when others then
    raise warning 'funil_loja_pagou: %', sqlerrm;
    begin perform public.registrar_falha('funil'); exception when others then null; end;
  end;
  return null;
end $$;

create or replace function public.verificacao_loja_expirar_pf()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r record;
  l public.vitrines_lojas;
  v public.verificacoes_loja;
  espera boolean;
  n integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role' and session_user not in ('postgres', 'supabase_admin') then
    raise exception 'Acesso restrito.' using errcode = '42501';
  end if;
  for r in
    select x.id, x.vitrine_id from public.verificacoes_loja x
     where x.titular = 'pf' and x.status = 'equipe' and x.criado_em < now() - interval '6 days 23 hours'
     order by x.criado_em
  loop
    begin
      -- Loja primeiro, pedido depois, como na decisão da equipe.
      select * into l from public.vitrines_lojas x where x.id = r.vitrine_id for update;
      select * into v from public.verificacoes_loja x where x.id = r.id and x.status = 'equipe' for update;
      if not found then continue; end if;
      -- Só pede novo envio à loja que ainda espera esta conferência.
      espera := l.status = 'ativa' and l.tipo = 'loja' and not l.selo_loja_verificada and l.verificacao_estado = 'pendente';
      update public.verificacoes_loja
         set status = case when espera then 'correcao' else 'obsoleta' end, motivo = 'prazo_esgotado', decidido_em = now(), reserva = null,
             comprovante = null, tipo_comprovante = null, fachada = null, tipo_fachada = null
       where id = v.id;
      if espera then
        perform public.verificacao_loja_definir(l.id, 'correcao', 'prazo_esgotado', 'verificacao_correcao', null,
          jsonb_build_object('pedido', v.id, 'origem', 'prazo'));
      end if;
      n := n + 1;
    exception when others then
      -- Um pedido com problema não pode segurar o documento dos outros.
      raise warning 'Documento vencido não foi apagado (pedido %): %', r.id, sqlerrm;
      begin perform public.registrar_falha('limpeza_documento_pf'); exception when others then null; end;
    end;
  end loop;
  return n;
end $$;

-- Apaga do diário do pg_cron o que passou de 7 dias, em lotes (no máximo 20 lotes de 5 mil por dia).
create or replace function public.falhas_limpar_diario_cron()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  lote integer;
  total integer := 0;
  rodada integer := 0;
begin
  if to_regclass('cron.job_run_details') is null then return 0; end if;
  loop
    execute $q$
      with alvo as (select d.runid from cron.job_run_details d
                     where d.end_time < now() - interval '7 days' limit 5000)
      delete from cron.job_run_details d using alvo where d.runid = alvo.runid
    $q$;
    get diagnostics lote = row_count;
    total := total + lote;
    rodada := rodada + 1;
    exit when lote = 0 or rodada >= 20;
  end loop;
  return total;
end $$;

revoke all on function public.registrar_falha(text, integer, boolean) from public, anon, authenticated;
grant execute on function public.registrar_falha(text, integer, boolean) to service_role;
revoke all on function public.registrar_limpeza(integer, integer) from public, anon, authenticated;
grant execute on function public.registrar_limpeza(integer, integer) to service_role;
revoke all on function public.admin_ultima_limpeza() from public, anon;
grant execute on function public.admin_ultima_limpeza() to authenticated;
revoke all on function public.falhas_checar_saude() from public, anon, authenticated;
revoke all on function public.falhas_limpar_diario_cron() from public, anon, authenticated;
revoke all on function public.admin_falhas_abertas() from public, anon;
grant execute on function public.admin_falhas_abertas() to authenticated;
revoke all on function public.admin_falhas_checagem() from public, anon;
grant execute on function public.admin_falhas_checagem() to authenticated;
revoke all on function public.admin_resolver_falha(text, date) from public, anon;
grant execute on function public.admin_resolver_falha(text, date) to authenticated;

-- Agenda: só com pg_cron, com a mesma guarda de fuso das outras rotinas (agenda em UTC).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if coalesce(current_setting('cron.timezone', true), 'GMT') not in ('GMT', 'UTC', 'Etc/UTC') then
      raise exception 'Conferir fuso do pg_cron antes de instalar as checagens de falhas (agenda esperada UTC).';
    end if;
    if not exists (select 1 from cron.job where jobname = 'olaki-saude-falhas') then
      perform cron.schedule('olaki-saude-falhas', '35 * * * *', 'select public.falhas_checar_saude()');
    end if;
    if not exists (select 1 from cron.job where jobname = 'olaki-limpar-diario-cron') then
      perform cron.schedule('olaki-limpar-diario-cron', '30 5 * * *', 'select public.falhas_limpar_diario_cron()');
    end if;
  else
    raise notice 'pg_cron ausente: checagem de falhas definida, agendamento pendente.';
  end if;
end $$;
